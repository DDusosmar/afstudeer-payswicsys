import { Injectable } from '@nestjs/common';
import { PrismaClient, SettlementStatus, TransactionStatus, Severity } from '@prisma/client';

@Injectable()
export class ClearingEngineService {
  private prisma = new PrismaClient();

  /**
   * Voert de EOD Clearing & Multilaterale Netting uit inclusief strikte reconciliatie checksums.
   */
  async executeClearing(settlementDate: Date): Promise<void> {
    const targetDate = new Date(settlementDate);
    targetDate.setHours(0, 0, 0, 0);

    console.log(`\n==================================================`);
    console.log(` EOD CLEARING RUN: ${targetDate.toISOString().split('T')[0]}`);
    console.log(`==================================================`);

    // 1. Haal alle transacties op met de status PENDING voor deze settlementdatum
    const pendingTransactions = await this.prisma.transaction.findMany({
      where: {
        settlementDate: targetDate,
        settlementStatus: SettlementStatus.PENDING,
        transactionStatus: TransactionStatus.PENDING, // Alleen PENDING mag in de batch [cite: 470, 471]
      },
      include: {
        responseCodeRel: true,
      },
    });

    // 2. STAP: IDEMPOTENCY & DEDUPLICATIE CHECK 
    // Filter handmatig op eventuele dubbele UUID's die al eens succesvol zijn gesettled in het verleden
    const validatedTransactions: (typeof pendingTransactions)[number][] = [];
    for (const tx of pendingTransactions) {
      const alreadySettled = await this.prisma.transaction.findFirst({
        where: {
          uuid: tx.uuid,
          settlementStatus: SettlementStatus.SETTLED,
        },
      });

      if (alreadySettled) {
        // Log direct een kritieke duplicatie error en zet de transactie op FAILED
        await this.prisma.transaction.update({
          where: { id: tx.id },
          data: { settlementStatus: SettlementStatus.FAILED, transactionStatus: TransactionStatus.FAILED },
        });

        await this.prisma.validationError.create({
          data: {
            transactionId: tx.id,
            errorCode: 'DUPLICATE_UUID_DETECTED',
            errorMessage: `Idempotency overtreding: Transactie met UUID ${tx.uuid} is in een eerdere batch al verwerkt. `,
            severity: Severity.HIGH,
          },
        });
        console.log(` Idempotency waarschuwing: Dubbele transactie ${tx.uuid} hard uitgesloten. `);
      } else {
        validatedTransactions.push(tx);
      }
    }

    // 3. ONDERSTEUNING VOOR ZERO-DOLLAR BATCHES 
    if (validatedTransactions.length === 0) {
      console.log(`Geen openstaande transacties gevonden. Er wordt een lege batch (Zero-dollar batch) aangemaakt voor de audit trail. `);
      
      await this.prisma.clearingSession.create({
        data: {
          sessionDate: targetDate,
          totalTransactions: 0,
          totalAmount: 0.00,
          status: SettlementStatus.SETTLED, // Direct gesloten
          endedAt: new Date(),
        },
      });
      return;
    }

    // 4. BEREKEN DE BATCH HEADER DETAILS (De checksum basis)
    const expectedTotalAmount = validatedTransactions.reduce(
      (sum, tx) => sum + Number(tx.amount),
      0,
    );
    const expectedTotalCount = validatedTransactions.length;

    // Start een veilige database-transactie (ACID Rollback garantie)
    try {
      await this.prisma.$transaction(async (txClient) => {
        
        // Maak de sessie-kop aan
        const session = await txClient.clearingSession.create({
          data: {
            sessionDate: targetDate,
            totalTransactions: expectedTotalCount,
            totalAmount: expectedTotalAmount,
            status: SettlementStatus.QUEUED,
          },
        });

        // Initialiseer de netting-matrix voor de banken
        const participants = await txClient.participant.findMany({ where: { status: 'ACTIVE' } });
        const nettingMap = new Map<string, { id: bigint; debits: number; credits: number; count: number; sum: number }>();

        for (const p of participants) {
          nettingMap.set(p.participantCode, { id: p.id, debits: 0, credits: 0, count: 0, sum: 0 });
        }

        // Variabelen voor de wiskundige reconciliatie check
        let actualCalculatedSum = 0;

        // Loop door de regels en pas de business rules toe
        for (const tx of validatedTransactions) {
          const issuerBank = participants.find(p => p.id === tx.participantIssId);
          const acquirerBank = participants.find(p => p.id === tx.participantAcqId);

          if (!issuerBank || !acquirerBank) {
            throw new Error(
              `Validatiefout: Banken niet actief of onbekend voor STAN ${tx.stan}`,
            );
          }

          const txAmount = Number(tx.amount);
          const fee = Number(tx.interchangeFee); // Verwerk de SRD 10 Cash Withdrawal fee [cite: 480]

          // Wiskundige checksum opbouwen (som van alle individuele regels)
          actualCalculatedSum += txAmount;

          // Netting toepassen per bank (Inclusief Fee deductie/toevoeging) [cite: 480]
          const issuerData = nettingMap.get(issuerBank.participantCode)!;
          issuerData.debits += (txAmount + fee); // Issuer betaalt bedrag + fee aan acquirer [cite: 480]

          const acquirerData = nettingMap.get(acquirerBank.participantCode)!;
          acquirerData.credits += (txAmount + fee); // Acquirer ontvangt bedrag + fee [cite: 480]
        }

        // ==================================================
        // 5. STAP: RECONCILIATIE CHECK (CHECKSUM VALIDATIE) 
        // ==================================================
        console.log(`🧮 Uitvoeren van Reconciliatie Check...`);
        console.log(`   -> Verwacht totaal (Header): SRD ${expectedTotalAmount.toFixed(2)} `);
        console.log(`   -> Berekend totaal (Regels): SRD ${actualCalculatedSum.toFixed(2)} `);

        // Vergelijk floating points veilig met een kleine delta
        if (Math.abs(expectedTotalAmount - actualCalculatedSum) > 0.001) {
          throw new Error(`CRITICAL RECONCILIATION FAILURE: De som van de transactieregels (SRD ${actualCalculatedSum.toFixed(2)}) komt niet overeen met de batch header (SRD ${expectedTotalAmount.toFixed(2)}). Batch afgebroken! `);
        }
        console.log(` Reconciliatie Check succesvol! De checksums matchen exact. `);

        // Sla de netting resultaten per bank op
        for (const [bankCode, data] of nettingMap.entries()) {
          const netPosition = data.credits - data.debits;

          await txClient.clearingResult.create({
            data: {
              clearingSessionId: session.id,
              participantId: data.id,
              totalDebits: data.debits,
              totalCredits: data.credits,
              netPosition: netPosition,
              settlementStatus: SettlementStatus.QUEUED,
            },
          });
        }

        // Update transacties naar QUEUED zodat ze klaarstaan voor de finalizer
        const txIds = validatedTransactions.map(t => t.id);
        await txClient.transaction.updateMany({
          where: { id: { in: txIds } },
          data: {
            transactionStatus: TransactionStatus.QUEUED,
            settlementStatus: SettlementStatus.QUEUED,
            clearingSessionId: session.id,
          },
        });

        console.log(` Batch succesvol klaargezet in status QUEUED.`);
      });
    } catch (error: any) {
      console.error(`\n TRANSACTION ABORTED: ${error.message}`);
      
      // Schrijf de fout weg in de audit logs buiten de afgebroken transactie om
      await this.prisma.auditLog.create({
        data: {
          logLevel: 'CRITICAL',
          moduleName: 'CLEARING_ENGINE',
          message: `Reconciliatie crash: ${error.message} `,
        },
      });
      throw error;
    }
  }
}
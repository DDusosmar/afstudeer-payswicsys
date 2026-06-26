import { Injectable } from '@nestjs/common';
import { PrismaClient, SettlementStatus, TransactionStatus } from '@prisma/client';
import { ReportingService } from '../reporting/reporting.service';

// eslint-disable-next-line @typescript-eslint/no-unsafe-call
@Injectable()
export class SettlementFinalizerService {
  private prisma = new PrismaClient();
  
  constructor(private readonly reportingService: ReportingService) {}

  /**
   * Finaliseert de openstaande clearing-sessie en genereert direct alle managementrapporten.
   */
  async finalizeSettlement(settlementDate: Date): Promise<void> {
    const targetDate = new Date(settlementDate);
    targetDate.setHours(0, 0, 0, 0);

    console.log(`\n==================================================`);
    console.log(`START INTERBANK SETTLEMENT FINALIZATION (SUPABASE)`);
    console.log(`==================================================`);

    // 1. Zoek de openstaande (QUEUED) clearing-sessie
    const session = await this.prisma.clearingSession.findFirst({
      where: {
        sessionDate: targetDate,
        status: SettlementStatus.QUEUED,
      },
    });

    if (!session) {
      console.log(`⚠️  Geen geclearde sessie met status 'QUEUED' gevonden voor deze datum.`);
      return;
    }

    console.log(` Sessie gevonden (ID: ${session.id}). Starten van database transactie op Supabase...`);

    try {
      // We voegen expliciete timeouts toe { maxWait: 10000, timeout: 30000 } om cloud latency op te vangen
      await this.prisma.$transaction(async (txClient) => {
        
        // OPTIMALISATIE: Vervang de 'for'-loop door één updateMany query
        console.log(` Status van alle clearing resultaten omzetten naar SETTLED...`);
        await txClient.clearingResult.updateMany({
          where: { 
            clearingSessionId: session.id, 
            settlementStatus: SettlementStatus.QUEUED 
          },
          data: { 
            settlementStatus: SettlementStatus.SETTLED 
          },
        });

        // 2. Update alle transacties in deze batch naar SETTLED
        console.log(` Status van alle bijbehorende transacties omzetten naar SETTLED...`);
        await txClient.transaction.updateMany({
          where: { 
            clearingSessionId: session.id, 
            settlementStatus: SettlementStatus.QUEUED 
          },
          data: {
            transactionStatus: TransactionStatus.SETTLED,
            settlementStatus: SettlementStatus.SETTLED,
          },
        });

        // 3. Sluit de sessie officieel af
        console.log(`   ⚡ Sluiten van de clearing sessie kop...`);
        await txClient.clearingSession.update({
          where: { id: session.id },
          data: {
            status: SettlementStatus.SETTLED,
            endedAt: new Date(),
          },
        });

      }, {
        maxWait: 10000, // Maximale wachttijd om een connectie te krijgen (10s)
        timeout: 30000  // Maximale uitvoeringstijd voor de totale transactie (30s)
      });

      console.log(`--------------------------------------------------`);
      console.log(`🏁 SETTLEMENT IN CLOUD DATABASE SUCCESVOL VOLTOOID!`);

      // ==================================================
      //  TRIGGER DE REPORTING ENGINE NA DE TRANSACTIE
      // ==================================================
      console.log(`📊 Genereren van de 5 managementrapporten voor sessie ID: ${session.id}...`);
      await this.reportingService.generateAllReports(session.id);

    } catch (error: any) {
      console.error(`❌ [CRITICAL] Finalization afgebroken wegens databasefout:`, error.message);
      throw error;
    }
  }
}
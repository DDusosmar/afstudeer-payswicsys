import { Injectable } from '@nestjs/common';
import {
  PrismaClient,
  TransactionStatus,
  SettlementStatus,
  Severity,
} from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { SettlementDateService } from '../clearing/settlement-date.service';

@Injectable()
export class MockTransactionGenerator {
  private prisma = new PrismaClient();
  private settlementDateService = new SettlementDateService();

  async generateMockTransactions(count: number): Promise<void> {
    console.log(`🚀 Start met het genereren van ${count} mock transacties voor VANDAAG...`);

    const participants = await this.prisma.participant.findMany({ where: { status: 'ACTIVE' } });
    const mtiTypes = await this.prisma.isoMessageType.findMany();
    const txTypes = await this.prisma.transactionType.findMany();
    const responseCodes = await this.prisma.isoResponseCode.findMany();

    if (participants.length < 2 || mtiTypes.length === 0 || txTypes.length === 0 || responseCodes.length === 0) {
      throw new Error('❌ Stamgegevens incompleet. Run eerst het seed script!');
    }

    for (let i = 0; i < count; i++) {
      const issuer = participants[Math.floor(Math.random() * participants.length)];
      let acquirer = participants[Math.floor(Math.random() * participants.length)];
      while (acquirer.id === issuer.id) {
        acquirer = participants[Math.floor(Math.random() * participants.length)];
      }

      const txType = txTypes[Math.floor(Math.random() * txTypes.length)];
      const mti = mtiTypes.find(m => m.mti === '0200') || mtiTypes[0]; 

      let amount = 0.00;
      if (txType.code !== 'BAL') {
        amount = parseFloat((Math.random() * 1200 + 20).toFixed(2));
      }

      let interchangeFee = 0.00;
      if (txType.code === 'CWTD') {
        interchangeFee = 10.00;
      }

      // 80% kans op Approved (00)
      let selectedResponseCode = responseCodes.find(rc => rc.code === '00')!;
      if (Math.random() > 0.80) {
        const errorCodes = responseCodes.filter(rc => rc.code !== '00');
        selectedResponseCode = errorCodes[Math.floor(Math.random() * errorCodes.length)];
      }

      // De gegereerde transactie datum zal vandaag() zijn, maar met een willekeurig tijdstip om de cutoff logica te testen
      const txDatetime = this.generateDateTimeForToday();
      
      // Bereken de businessDate en settlementDate via je cutoff logica
      const { businessDate, settlementDate } = await this.settlementDateService.calculateSettlementDates(txDatetime);

      const stan = Math.floor(100000 + Math.random() * 900000).toString();
      const rrn = Math.floor(100000000000 + Math.random() * 900000000000).toString();

      const createdTx = await this.prisma.transaction.create({
        data: {
          uuid: uuidv4(),
          stan,
          rrn,
          participantIssId: issuer.id,
          participantAcqId: acquirer.id,
          transactionTypeId: txType.id,
          mtiId: mti.id,
          responseCodeId: selectedResponseCode.id,
          amount,
          interchangeFee,
          currency: 'SRD',
          terminalId: `${txType.code}ATM${Math.floor(1000 + Math.random() * 9000)}`,
          cardPanMasked: `4 transfer ** ${Math.floor(1000 + Math.random() * 9000)}`,
          transactionStatus: selectedResponseCode.isApproved ? TransactionStatus.PENDING : TransactionStatus.FAILED,
          transactionDatetime: txDatetime,
          businessDate,
          settlementDate,
          settlementStatus: selectedResponseCode.isApproved ? SettlementStatus.PENDING : SettlementStatus.FAILED,
        },
      });

      if (!selectedResponseCode.isApproved) {
        await this.prisma.validationError.create({
          data: {
            transactionId: createdTx.id,
            errorCode: `ISO_RC_${selectedResponseCode.code}`,
            errorMessage: `Transactie geweigerd door de Issuer: ${selectedResponseCode.description}`,
            severity: Severity.HIGH,
          },
        });
      }
    }

    console.log(`\n✅ Succesvol ${count} transacties gegenereerd voor vandaag!`);
  }

  /**
   * Genereert een tijdstip dat gegarandeerd VANDAAG plaatsvindt.
   * Soms vóór 15:00 en soms na 15:00 om je cutoff logica te testen.
   */
  private generateDateTimeForToday(): Date {
    const now = new Date();
    
    // Kies een willekeurig uur tussen 08:00 's ochtends en 18:00 's avonds
    const randomHour = Math.floor(Math.random() * 10) + 8; 
    const randomMinute = Math.floor(Math.random() * 60);

    const todayTxDate = new Date(now);
    todayTxDate.setHours(randomHour, randomMinute, 0, 0);
    
    return todayTxDate;
  }
}
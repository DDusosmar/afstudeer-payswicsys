import { Injectable } from '@nestjs/common';
import { PrismaClient, TransactionStatus, SettlementStatus, Severity } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { SettlementDateService } from '../clearing/settlement-date.service';

@Injectable()
export class MockTransactionGenerator {
  private prisma = new PrismaClient();
  private settlementDateService = new SettlementDateService();

  async generateMockTransactions(count: number): Promise<void> {
    console.log(`🚀 Start met het genereren van ${count} gedetailleerde mock transacties...`);

    const participants = await this.prisma.participant.findMany({ where: { status: 'ACTIVE' } });
    const mtiTypes = await this.prisma.isoMessageType.findMany();
    const txTypes = await this.prisma.transactionType.findMany();
    const responseCodes = await this.prisma.isoResponseCode.findMany(); // Haal de responscodes op

    if (participants.length < 2 || mtiTypes.length === 0 || txTypes.length === 0 || responseCodes.length === 0) {
      throw new Error('❌ Stamgegevens incompleet. Run eerst het bijgewerkte seed script!');
    }

    // Loop handmatig door de transacties om eventuele validation errors direct te kunnen koppelen
    for (let i = 0; i < count; i++) {
      const issuer = participants[Math.floor(Math.random() * participants.length)];
      let acquirer = participants[Math.floor(Math.random() * participants.length)];
      while (acquirer.id === issuer.id) {
        acquirer = participants[Math.floor(Math.random() * participants.length)];
      }

      const txType = txTypes[Math.floor(Math.random() * txTypes.length)];
      const mti = mtiTypes.find(m => m.mti === '0200') || mtiTypes[0]; 

      // Bedrag logica
      let amount = 0.00;
      if (txType.code !== 'BAL') {
        amount = parseFloat((Math.random() * 1200 + 20).toFixed(2));
      }

      // FEE LOGICA: Als het een Cash Withdrawal is, rekenen we SRD 10.00 fee
      let interchangeFee = 0.00;
      if (txType.code === 'CW') {
        interchangeFee = 10.00;
      }

      // Wegen van responscodes: we willen dat ~80% van de transacties Approved (00) is voor een leuke clearing run
      let selectedResponseCode = responseCodes.find(rc => rc.code === '00')!;
      if (Math.random() > 0.80) {
        const errorCodes = responseCodes.filter(rc => rc.code !== '00');
        selectedResponseCode = errorCodes[Math.floor(Math.random() * errorCodes.length)];
      }

      const txDatetime = this.generateRandomDateTimeWithinPastWeek();
      const { businessDate, settlementDate } = await this.settlementDateService.calculateSettlementDates(txDatetime);

      const stan = Math.floor(100000 + Math.random() * 900000).toString();
      const rrn = Math.floor(100000000000 + Math.random() * 900000000000).toString();

      // Maak de transactie aan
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
          interchangeFee, // Sla de fee op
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

      // Als de transactie is afgewezen, schrijven we dit direct weg als een error in de Validation Errors tabel
      if (!selectedResponseCode.isApproved) {
        await this.prisma.validationError.create({
          data: {
            transactionId: createdTx.id,
            errorCode: `ISO_RC_${selectedResponseCode.code}`,
            errorMessage: `Transactie geweigerd door de Issuer met code: ${selectedResponseCode.description}`,
            severity: Severity.HIGH,
          },
        });
      }
    }

    console.log(`✅ Succesvol ${count} transacties gegenereerd inclusief gerandomiseerde responscodes en processing fees!`);
  }

  private generateRandomDateTimeWithinPastWeek(): Date {
    const now = new Date();
    const daysAgo = Math.floor(Math.random() * 4); 
    const randomHour = Math.floor(Math.random() * 24); 
    const randomMinute = Math.floor(Math.random() * 60);

    const targetDate = new Date(now);
    targetDate.setDate(now.getDate() - daysAgo);
    targetDate.setHours(randomHour, randomMinute, 0, 0);
    return targetDate;
  }
}
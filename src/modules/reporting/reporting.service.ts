import { Injectable } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class ReportingService {
  private prisma = new PrismaClient();
  private reportDir = path.resolve(process.cwd(), 'reports');

  constructor() {
    if (!fs.existsSync(this.reportDir)) {
      fs.mkdirSync(this.reportDir, { recursive: true });
    }
  }

  async generateAllReports(sessionId: bigint) {
    try {
      const session = await this.prisma.clearingSession.findUnique({
        where: { id: sessionId },
        include: { 
          transactions: { 
            include: { issuer: true, acquirer: true, responseCodeRel: true, transactionType: true } 
          } 
        }
      });

      if (!session) {
        console.log(`❌ [Reporting Engine] Sessie ID ${sessionId} niet gevonden.`);
        return;
      }

      const participants = await this.prisma.participant.findMany({ where: { status: 'ACTIVE' } });
      const dateStr = session.sessionDate.toISOString().split('T')[0];

      console.log(`\n==================================================`);
      console.log(`📊 START GENEREREN RAPPORTEN PER BANK (SESSIE: ${sessionId})`);
      console.log(`==================================================`);

      // Genereer de 5 bestanden APPART voor iEDERE bank
      for (const bank of participants) {
        console.log(`\n🏦 Verwerken rapportages voor: ${bank.participantCode}`);
        
        await this.createIssuerReport(session, bank, dateStr);
        await this.createAcquirerReport(session, bank, dateStr);
        await this.createFeesReport(session, bank, dateStr);
        await this.createExceptionReport(session, bank, dateStr);
        await this.createRejectedReport(session, bank, dateStr);
      }

      console.log(`\n✨ REPORTING VOLTOOID: Alle fysieke bestanden staan in /reports`);

    } catch (error: any) {
      console.error(`❌ [Reporting Engine CRASH]:`, error.message);
    }
  }

  // 1. Bank as Issuer Activity Report[cite: 1]
  private async createIssuerReport(session: any, bank: any, dateStr: string) {
    const fileName = `${bank.participantCode}_ISSUER_ACTIVITY_${dateStr}.txt`;
    const fullPath = path.join(this.reportDir, fileName);
    console.log(`⚙️  Genereren: [Naam: ${fileName}] | [Type: Tekstbestand]`);

    const txs = session.transactions.filter((t: any) => t.participantIssId === bank.id);
    let total = 0;

    let content = `REPORT: BANK AS ISSUER ACTIVITY\nBANK: ${bank.participantName}\nDATE: ${dateStr}\n`;
    content += `----------------------------------------------------------------------\n`;
    content += `TIME     | STAN   | TYPE | AMOUNT      | FEE\n`;
    content += `----------------------------------------------------------------------\n`;
    txs.forEach((t: any) => {
      const amt = Number(t.amount);
      content += `${t.transactionDatetime.toLocaleTimeString()} | ${t.stan.padEnd(6)} | ${t.transactionType.code.padEnd(4)} | ${amt.toFixed(2).padStart(11)} | ${Number(t.interchangeFee).toFixed(2).padStart(6)}\n`;
      total += amt;
    });
    content += `----------------------------------------------------------------------\nTOTAL AMOUNT: ${total.toFixed(2)}\n`;

    fs.writeFileSync(fullPath, content, 'utf8');
  }

  // 2. Bank as Acquirer Activity Report[cite: 1]
  private async createAcquirerReport(session: any, bank: any, dateStr: string) {
    const fileName = `${bank.participantCode}_ACQUIRER_ACTIVITY_${dateStr}.txt`;
    const fullPath = path.join(this.reportDir, fileName);
    console.log(`⚙️  Genereren: [Naam: ${fileName}] | [Type: Tekstbestand]`);

    const txs = session.transactions.filter((t: any) => t.participantAcqId === bank.id);
    let total = 0;

    let content = `REPORT: BANK AS ACQUIRER ACTIVITY\nBANK: ${bank.participantName}\nDATE: ${dateStr}\n`;
    content += `----------------------------------------------------------------------\n`;
    content += `TIME     | STAN   | TYPE | AMOUNT      | FEE\n`;
    content += `----------------------------------------------------------------------\n`;
    txs.forEach((t: any) => {
      const amt = Number(t.amount);
      content += `${t.transactionDatetime.toLocaleTimeString()} | ${t.stan.padEnd(6)} | ${t.transactionType.code.padEnd(4)} | ${amt.toFixed(2).padStart(11)} | ${Number(t.interchangeFee).toFixed(2).padStart(6)}\n`;
      total += amt;
    });
    content += `----------------------------------------------------------------------\nTOTAL AMOUNT: ${total.toFixed(2)}\n`;

    fs.writeFileSync(fullPath, content, 'utf8');
  }

  // 3. Fees Report (Gefilterd per bank die de fee incasseert via haar ATM's)[cite: 1]
  private async createFeesReport(session: any, bank: any, dateStr: string) {
    const fileName = `${bank.participantCode}_FEES_REPORT_${dateStr}.txt`;
    const fullPath = path.join(this.reportDir, fileName);
    console.log(`⚙️  Genereren: [Naam: ${fileName}] | [Type: Tekstbestand]`);

    const txs = session.transactions.filter((t: any) => t.participantAcqId === bank.id && Number(t.interchangeFee) > 0);
    let totalFees = 0;

    let content = `REPORT: INTERCHANGE FEES RECEIVED\nBANK: ${bank.participantName}\nDATE: ${dateStr}\n`;
    content += `----------------------------------------------------------------------\n`;
    content += `PAN CARD NUMBER                | AMOUNT      | TERMINAL ID\n`; // Aangepaste kolommen zoals gevraagd
    content += `----------------------------------------------------------------------\n`;
    txs.forEach((t: any) => {
      const fee = Number(t.interchangeFee);
      content += `${t.cardPanMasked.padEnd(30)} | ${Number(t.amount).toFixed(2).padStart(11)} | ${t.terminalId.padEnd(15)}\n`;
      totalFees += fee;
    });
    content += `----------------------------------------------------------------------\nTOTAL FEES COLLECTED: ${totalFees.toFixed(2)}\n`;

    fs.writeFileSync(fullPath, content, 'utf8');
  }

  // 4. Exceptions Report (Geweigerde transacties/Wrong Pin enz. per bank)[cite: 1]
  private async createExceptionReport(session: any, bank: any, dateStr: string) {
    const fileName = `${bank.participantCode}_EXCEPTIONS_REPORT_${dateStr}.txt`;
    const fullPath = path.join(this.reportDir, fileName);
    console.log(`⚙️  Genereren: [Naam: ${fileName}] | [Type: Tekstbestand]`);

    // Geweigerde transacties vallen buiten de geslaagde batch, dus we zoeken direct in de transactietabel[cite: 1]
    const exceptions = await this.prisma.transaction.findMany({
      where: { 
        settlementDate: session.sessionDate, 
        participantIssId: bank.id, // Waar deze bank de kaartuitgever is
        responseCodeRel: { isApproved: false } 
      },
      include: { responseCodeRel: true, transactionType: true }
    });

    let content = `REPORT: EXCEPTIONS (DENIED TRANSACTIONS)\nBANK: ${bank.participantName}\nDATE: ${dateStr}\n`;
    content += `----------------------------------------------------------------------------------------------------\n`;
    content += `PAN CARD NUMBER                | AMOUNT      | TYPE | DENIED MESSAGE\n`; // Aangepaste kolommen zoals gevraagd
    content += `----------------------------------------------------------------------------------------------------\n`;
    
    let totalAmount = 0;
    exceptions.forEach(e => {
      content += `${e.cardPanMasked.padEnd(30)} | ${Number(e.amount).toFixed(2).padStart(11)} | ${e.transactionType.code.padEnd(4)} | ${e.responseCodeRel.description}\n`;
      totalAmount += Number(e.amount);
    });
    content += `----------------------------------------------------------------------------------------------------\nTOTAL AMOUNT: ${totalAmount.toFixed(2)}\n`;

    fs.writeFileSync(fullPath, content, 'utf8');
  }

  // 5. Rejected Items Report (Systeem/Validatie fouten per bank)[cite: 1]
  private async createRejectedReport(session: any, bank: any, dateStr: string) {
    const fileName = `${bank.participantCode}_REJECTED_ITEMS_${dateStr}.txt`;
    const fullPath = path.join(this.reportDir, fileName);
    console.log(`⚙️  Genereren: [Naam: ${fileName}] | [Type: Tekstbestand]`);

    // Haal alle validatiefouten op gekoppeld aan transacties van deze specifieke bank
    const rejs = await this.prisma.validationError.findMany({
      where: {
        transaction: {
          settlementDate: session.sessionDate,
          participantIssId: bank.id
        }
      },
      include: { transaction: { include: { transactionType: true } } }
    });

    let content = `REPORT: REJECTED ITEMS (SYSTEM REJECTS)\nBANK: ${bank.participantName}\nDATE: ${dateStr}\n`;
    content += `----------------------------------------------------------------------------------------------------\n`;
    content += `PAN CARD NUMBER                | AMOUNT      | TYPE | REJECT MESSAGE\n`; // Aangepaste kolommen zoals gevraagd
    content += `----------------------------------------------------------------------------------------------------\n`;
    
    let totalAmount = 0;
    rejs.forEach(r => {
      content += `${r.transaction.cardPanMasked.padEnd(30)} | ${Number(r.transaction.amount).toFixed(2).padStart(11)} | ${r.transaction.transactionType.code.padEnd(4)} | ${r.errorMessage}\n`;
      totalAmount += Number(r.transaction.amount);
    });
    content += `----------------------------------------------------------------------------------------------------\nTOTAL AMOUNT: ${totalAmount.toFixed(2)}\n`;

    fs.writeFileSync(fullPath, content, 'utf8');
  }
}
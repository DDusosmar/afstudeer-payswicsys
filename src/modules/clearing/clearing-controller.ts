import { Controller, Get, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { MockTransactionGenerator } from '../transactions/mock-generator.service';
import { ClearingEngineService } from './clearing-engine.service';
import { SettlementFinalizerService } from './settlement-finalizer.service';

@Controller('api/clearing')
export class ClearingController {
  private prisma = new PrismaClient();
  private generator = new MockTransactionGenerator();
  private clearingEngine = new ClearingEngineService();

  constructor(private readonly finalizer: SettlementFinalizerService) {}

  // 1. Haal alle transacties op voor het dashboard-overzicht
  @Get('transactions')
  async getTransactions() {
    return this.prisma.transaction.findMany({
      take: 50, // Laatste 50 transacties
      orderBy: { transactionDatetime: 'desc' },
      include: { issuer: true, acquirer: true, transactionType: true, responseCodeRel: true }
    });
  }

  // 2. Haal de laatste clearing sessies op (voor de status-kaarten)
  @Get('sessions')
  async getSessions() {
    return this.prisma.clearingSession.findMany({
      take: 5,
      orderBy: { sessionDate: 'desc' },
      include: { clearingResults: { include: { participant: true } } }
    });
  }

  // 3. Trigger de volledige pipeline vanaf het dashboard via een POST-request
  @Post('run-pipeline')
  @HttpCode(HttpStatus.OK)
  async runPipeline(@Body() body: { count?: number }) {
    const transactionCount = body.count || 30;
    const vandaag = new Date();

    console.log(` Pipeline getriggerd vanuit frontend voor ${transactionCount} transacties.`);
    
    // Stap A: Genereer mock data
    await this.generator.generateMockTransactions(transactionCount);
    
    // Stap B: Voer clearing uit
    await this.clearingEngine.executeClearing(vandaag);
    
    // Stap C: Finaliseer & Maak rapporten
    await this.finalizer.finalizeSettlement(vandaag);

    return { message: 'Clearing cyclus succesvol doorlopen en rapporten gegenereerd!' };
  }
}
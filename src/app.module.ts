import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';

// Controllers importeren
import { ClearingController } from './modules/clearing/clearing-controller';

// Services (Providers) importeren
import { ClearingEngineService } from './modules/clearing/clearing-engine.service';
import { SettlementDateService } from './modules/clearing/settlement-date.service';
import { SettlementFinalizerService } from './modules/clearing/settlement-finalizer.service';
import { ReportingService } from './modules/reporting/reporting.service';
import { MockTransactionGenerator } from './modules/transactions/mock-generator.service';

@Module({
  imports: [],
  controllers: [
    AppController, 
    ClearingController // <-- Voeg de controller hier toe voor de API endpoints
  ],
  providers: [
    AppService,
    ClearingEngineService,
    SettlementDateService,
    SettlementFinalizerService,
    ReportingService,
    MockTransactionGenerator // <-- Zorg dat deze hier staat voor de pipeline
  ],
})
export class AppModule {}
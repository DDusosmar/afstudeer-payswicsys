import { MockTransactionGenerator } from '../src/modules/transactions/mock-generator.service';
import { ClearingEngineService } from '../src/modules/clearing/clearing-engine.service';
import { SettlementFinalizerService } from '../src/modules/clearing/settlement-finalizer.service';
import { ReportingService } from '../src/modules/reporting/reporting.service';

async function runPipeline() {
  const reportingService = new ReportingService();
  const generator = new MockTransactionGenerator();
  const clearingEngine = new ClearingEngineService();
  const finalizer = new SettlementFinalizerService(reportingService);

  const vandaag = new Date();

  console.log('--- STAP 1: Mock data genereren voor Supabase ---');
  await generator.generateMockTransactions(30);

  console.log('\n--- STAP 2: Multilaterale Clearing uitvoeren ---');
  try {
    await clearingEngine.executeClearing(vandaag);
  } catch (e: any) {
    console.error(' Clearing mislukt:', e.message);
    process.exit(1);
  }

  console.log('\n--- STAP 3: Interbank Settlement finaliseren & Rapporten maken ---');
  try {
    await finalizer.finalizeSettlement(vandaag);
  } catch (e: any) {
    console.error(' Finalization mislukt:', e.message);
    process.exit(1);
  }
  
  console.log('\n De volledige cyclus is succesvol doorlopen!');
  console.log('  Sluiten van de actieve cloud-connecties...');
  
  // Dwing het script om netjes te stoppen en de terminal vrij te geven
  process.exit(0);
}

runPipeline().catch(err => {
  console.error(' Algemene pipeline crash:', err);
  process.exit(1);
});
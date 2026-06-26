import { ReportingService } from '../src/modules/reporting/reporting.service';
import { SettlementFinalizerService } from '../src/modules/clearing/settlement-finalizer.service';

async function test() {
  const reportingService = new ReportingService();
  const finalizerService = new SettlementFinalizerService(reportingService);

  await finalizerService.finalizeSettlement(new Date());
}

test().catch((err) => console.error(err));

import { ClearingEngineService } from '../src/modules/clearing/clearing-engine.service';

async function run() {
  const clearingEngine = new ClearingEngineService();

  // We pakken de datum van vandaag om de clearing te draaien
  const vandaag = new Date();

  await clearingEngine.executeClearing(vandaag);
}

void run();

import { MockTransactionGenerator } from '../src/modules/transactions/mock-generator.service';

async function run() {
  const generator = new MockTransactionGenerator();
  await generator.generateMockTransactions(100);
}

void run();

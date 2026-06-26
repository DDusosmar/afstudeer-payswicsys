import { MockTransactionGenerator } from '../src/modules/transactions/mock-generator2.service';

async function run() {
  const generator = new MockTransactionGenerator();
  await generator.generateMockTransactions(20);
}

void run();

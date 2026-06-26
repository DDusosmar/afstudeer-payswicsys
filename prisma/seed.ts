import { PrismaClient, ParticipantStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Start seeding database...');

  // 1. Clean existing data (volgorde is belangrijk i.v.m. Foreign Keys)
  await prisma.validationError.deleteMany({});
  await prisma.transaction.deleteMany({});
  await prisma.clearingResult.deleteMany({});
  await prisma.clearingSession.deleteMany({});
  await prisma.participant.deleteMany({});
  await prisma.isoMessageType.deleteMany({});
  await prisma.transactionType.deleteMany({});
  await prisma.holiday.deleteMany({});
  await prisma.settlementCalendar.deleteMany({});

  console.log('🧹 Database opgeschoond.');

  // 2. Seed Participants (Banken uit jouw documentatie)
  const participantsData = [
    { code: 'DSB', name: 'Delta Savings Bank', role: 'BOTH', acc: 'SRD-100200-001' }, // cite: 460
    { code: 'HKB', name: 'Hanseatic Commercial Bank', role: 'BOTH', acc: 'SRD-100200-002' }, // cite: 459
    { code: 'RBL', name: 'Roe Beacon Logistics Bank', role: 'BOTH', acc: 'SRD-100200-003' }, // cite: 458
    { code: 'SCB', name: 'Social Corporate Bank', role: 'BOTH', acc: 'SRD-100200-004' }, // cite: 461
    { code: 'TBA', name: 'Trust & Bond Alliance', role: 'BOTH', acc: 'SRD-100200-005' }, // cite: 462
    { code: 'FNB', name: 'First National Bank', role: 'BOTH', acc: 'SRD-100200-006' }, // cite: 463
    { code: 'SPB', name: 'Saki Postal Bank', role: 'BOTH', acc: 'SRD-100200-007' }, // cite: 464
    { code: 'GDO', name: 'Gold Deposit Organization', role: 'BOTH', acc: 'SRD-100200-008' }, // cite: 465
    { code: 'VCB', name: 'Vanguard Credit Bank', role: 'BOTH', acc: 'SRD-100200-009' }, // cite: 466
  ];

  for (const p of participantsData) {
    await prisma.participant.create({
      data: {
        participantCode: p.code,
        participantName: p.name,
        participantRole: p.role,
        settlementAccount: p.acc,
        status: ParticipantStatus.ACTIVE,
      },
    });
  }
  console.log('✅ Participants toegevoegd.');

  // 3. Seed ISO Message Types (MTI)
  const mtiData = [
    { mti: '0100', desc: 'Authorization Request' }, // cite: 39, 191
    { mti: '0110', desc: 'Authorization Response' }, // cite: 39, 191
    { mti: '0200', desc: 'Financial Request' }, // cite: 39, 191
    { mti: '0210', desc: 'Financial Response' }, // cite: 39, 191
    { mti: '0420', desc: 'Reversal' }, // cite: 39, 191
    { mti: '0800', desc: 'Network Management' }, // cite: 39, 191
  ];

  for (const m of mtiData) {
    await prisma.isoMessageType.create({
      data: {
        mti: m.mti,
        description: m.desc,
      },
    });
  }
  console.log('✅ ISO Message Types (MTIs) toegevoegd.');

  // Voeg dit toe aan de main() functie in prisma/seed.ts:

await prisma.isoResponseCode.deleteMany({}); // Schoonmaak

const responseCodesData = [
  { code: '00', desc: 'Approved or completed successfully', approved: true }, // Status ok 
  { code: '05', desc: 'Do not honor (General decline)', approved: false },
  { code: '12', desc: 'Invalid transaction', approved: false },
  { code: '14', desc: 'Invalid card number (PAN)', approved: false },
  { code: '51', desc: 'Insufficient funds', approved: false },
  { code: '54', desc: 'Expired card', approved: false },
  { code: '55', desc: 'Incorrect PIN', approved: false },
  { code: '91', desc: 'System error / Issuer unavailable', approved: false },
];

for (const rc of responseCodesData) {
  await prisma.isoResponseCode.create({
    data: {
      code: rc.code,
      description: rc.desc,
      isApproved: rc.approved,
    },
  });
}
console.log('✅ Officiële ISO responscodes geseed.');

  // 4. Seed Transaction Types
  const txTypesData = [
    { code: 'CWTD', desc: 'Cash Withdrawal' }, // cite: 41, 195
    { code: 'SPOS', desc: 'POS PIN Savings Purchase' }, // cite: 41
    { code: 'POS', desc: 'POS PIN Purchase' }, // cite: 195
    { code: 'INQA', desc: 'ATM Inquiry' }, // cite: 41, 195
    { code: 'INQS', desc: 'ATM Savings Inquiry' }, // cite: 41, 195
  ];

  for (const t of txTypesData) {
    await prisma.transactionType.create({
      data: {
        code: t.code,
        description: t.desc,
      },
    });
  }
  console.log('✅ Transaction Types toegevoegd.');

  // 5. Seed Mock Holidays voor de kalender-logica (2026)
  const holidaysData = [
    { date: new Date('2026-01-01'), name: 'New Year' }, // cite: 397
    { date: new Date('2026-03-25'), name: 'National Holiday' }, // cite: 397
    { date: new Date('2026-05-01'), name: 'Labour Day' },
    { date: new Date('2026-05-27'), name: 'EID AL ADHA' },
  ];

  for (const h of holidaysData) {
    await prisma.holiday.create({
      data: {
        holidayDate: h.date,
        holidayName: h.name,
        isActive: true,
      },
    });
  }
  console.log('✅ Nationale feestdagen toegevoegd.');

  console.log('🌿 Seeding succesvol afgerond!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
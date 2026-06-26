import * as fs from 'fs';
import * as path from 'path';

function auditFiles() {
  const reportDir = path.join(process.cwd(), 'reports');
  const files = fs.readdirSync(reportDir);

  console.log("🔍  Starting File Integrity Check...");

  files.forEach(file => {
    const content = fs.readFileSync(path.join(reportDir, file), 'utf8');

    // Check 1: Heeft het bestand een datum en tijd
    const hasDate = content.includes("DATE:");
    const hasTotal = content.includes("TOTAL");

    // Check 2: Wiskundige Reconciliatie (Checksum)[cite: 1]
    // We extraheren alle bedragen en vergelijken de som met het 'TOTAL' veld
    const lines = content.split('\n');
    const footerLine = lines.find(l => l.includes("TOTAL"));
    const reportedTotal = footerLine ? parseFloat(footerLine.split(': ')[1]) : 0;

    let calculatedSum = 0;
    lines.forEach(line => {
      if (line.includes('|')) {
        const parts = line.split('|');
        const amount = parseFloat(parts[3]);
        if (!isNaN(amount)) calculatedSum += amount;
      }
    });

    const isMatch = Math.abs(calculatedSum - reportedTotal) < 0.01;

    console.log(`File: ${file.padEnd(30)} | Date OK: ${hasDate} | Checksum OK: ${isMatch}`);
  });
}

auditFiles();
import { Injectable } from '@nestjs/common'; // Of gebruik een reguliere klasse als je geen NestJS gebruikt
import { PrismaClient } from '@prisma/client';

@Injectable()
export class SettlementDateService {
  private prisma = new PrismaClient();
  private readonly CUTOFF_HOUR = 15; // 15:00 Cutoff
  private readonly CUTOFF_MINUTE = 0;

  /**
   * Berekent de business_date en settlement_date voor een inkomende transactie.
   * @param transactionDatetime De datum en tijd van de transactie
   */
  async calculateSettlementDates(transactionDatetime: Date): Promise<{ businessDate: Date; settlementDate: Date }> {
    // Kopieer data om mutatie-side-effects te voorkomen
    const txDate = new Date(transactionDatetime);
    
    // 1. Bepaal de Business Date (De administratieve dag waartoe de transactie behoort)
    // Als een transactie na 15:00 binnenkomt, hoort hij bedrijfstechnisch bij de volgende dag
    const businessDate = new Date(txDate);
    if (this.isAfterCutoff(txDate)) {
      businessDate.setDate(businessDate.getDate()+1);
    }
    this.normalizeToMidnight(businessDate);

    // 2. Bepaal de Settlement Date (Wanneer de daadwerkelijke interbank netting plaatsvindt)
    let settlementDate = new Date(businessDate);

    // Blijf dagen toevoegen totdat we op een geldige bankwerkdag uitkomen
    while (!(await this.isBusinessDay(settlementDate))) {
      settlementDate.setDate(settlementDate.getDate() + 1);
    }
    this.normalizeToMidnight(settlementDate);

    return {
      businessDate,
      settlementDate,
    };
  }

  /**
   * Checkt of de tijd na de 15:00 cutoff ligt
   */
  private isAfterCutoff(date: Date): boolean {
    const hours = date.getHours();
    const minutes = date.getMinutes();
    
    if (hours > this.CUTOFF_HOUR) return true;
    if (hours ===this.CUTOFF_HOUR && minutes >= this.CUTOFF_MINUTE) return true;
    return false;
  }

  /**
   * Controleert of een specifieke datum een geldige werkdag is (geen weekend en geen feestdag)
   */
  private async isBusinessDay(date: Date): Promise<boolean> {
    const dayOfWeek = date.getDay();
    
    // Zondag = 0, Zaterdag = 6
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      return false;
    }

    // Check of de datum in de holidays tabel staat
    const holiday = await this.prisma.holiday.findUnique({
      where: {
        holidayDate: date,
      },
    });

    if (holiday && holiday.isActive) {
      return false;
    }

    return true;
  }

  /**
   * Zet de tijd op 00:00:00.000 voor zuivere DATE vergelijkingen in PostgreSQL
   */
  private normalizeToMidnight(date: Date): void {
    date.setHours(0, 0, 0, 0);
  }
}
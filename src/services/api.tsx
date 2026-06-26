import type { Transaction, ClearingResult } from '../types/api';

const API_BASE_URL = 'http://localhost:3000/api/clearing';

export const apiService = {
  // 1. Haal de laatste transacties op voor de tabel (Scherm 6)
  getTransactions: async (): Promise<Transaction[]> => {
    const response = await fetch(`${API_BASE_URL}/transactions`);
    if (!response.ok) throw new Error('Fout bij ophalen transacties');
    return response.json();
  },

  // 2. Haal de bankposities op voor het clearing-scherm (Scherm 5)
  getClearingSessions: async (): Promise<ClearingResult[]> => {
    const response = await fetch(`${API_BASE_URL}/sessions`);
    if (!response.ok) throw new Error('Fout bij ophalen sessies');
    return response.json();
  },

  // 3. Trigger de "Bereken Netting" knop vanaf het dashboard
  runClearingPipeline: async (transactionCount: number = 30): Promise<{ message: string }> => {
    const response = await fetch(`${API_BASE_URL}/run-pipeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count: transactionCount }),
    });
    if (!response.ok) throw new Error('Fout tijdens uitvoeren clearing pipeline');
    return response.json();
  }
};
export interface Participant {
  id: string;
  participantCode: string; // bijv. 'DSB', 'HAK'
  participantName: string;
}

export interface TransactionType {
  code: string; // 'CWTD', 'PM', 'BAL'
  description: string;
}

export interface ResponseCode {
  code: string;
  description: string;
  isApproved: boolean;
}

export interface Transaction {
  id: string;
  stan: string;
  cardPanMasked: string;
  amount: number;
  interchangeFee: number;
  terminalId: string;
  transactionDatetime: string;
  issuer: Participant;
  acquirer: Participant;
  transactionType: TransactionType;
  responseCodeRel: ResponseCode;
}

export interface ClearingResult {
  id: string;
  participant: Participant;
  issuingVolume: number; // Debet
  acquiringVolume: number; // Credit;
  netPosition: number; // Het verschil
  status: 'Settlement-ready' | 'Pending Validation' | 'Requires Funding';
}
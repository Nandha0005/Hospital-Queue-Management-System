export interface WaitingPatient {
  tokenNumber: number;
  name: string;
  estimatedWaitMinutes: number;
}

export interface QueueState {
  currentToken: number | null;
  waitingCount: number;
  waitingPatients: WaitingPatient[];
  sessionId: string;
}

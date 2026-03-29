import http from 'http';
import { Server } from 'socket.io';
import { Patient } from './models/Patient';
import { activeSession } from './services/queueService';
import { calcEstimatedWait } from './utils/waitTime';

export interface QueueState {
  currentToken: number | null;
  waitingCount: number;
  waitingPatients: Array<{ tokenNumber: number; name: string; estimatedWaitMinutes: number }>;
  sessionId: string;
}

let io: Server | null = null;

/**
 * Queries the DB for the current queue state using the active session.
 */
export async function buildQueueState(): Promise<QueueState> {
  if (!activeSession) {
    return { currentToken: null, waitingCount: 0, waitingPatients: [], sessionId: '' };
  }

  const waitingPatients = await Patient.find({
    sessionId: activeSession._id,
    status: 'waiting',
  }).sort({ tokenNumber: 1 });

  const avgMinutes = activeSession.avgConsultationMinutes;

  const waitingPatientsPayload = waitingPatients.map((p, index) => ({
    tokenNumber: p.tokenNumber,
    name: p.name,
    estimatedWaitMinutes: calcEstimatedWait(index + 1, avgMinutes),
  }));

  return {
    currentToken: activeSession.currentToken,
    waitingCount: waitingPatients.length,
    waitingPatients: waitingPatientsPayload,
    sessionId: activeSession._id.toString(),
  };
}

/**
 * Initializes the Socket.IO server attached to the given HTTP server.
 * On client connect, emits the current queue state via 'queue:state'.
 */
export function initSocketIO(httpServer: http.Server): void {
  io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', async (socket) => {
    try {
      const state = await buildQueueState();
      socket.emit('queue:state', state);
    } catch (err) {
      console.error('Socket.IO: failed to emit queue:state on connect', err);
    }
  });
}

/**
 * Broadcasts a queue state update to all connected clients via 'queue:update'.
 */
export function broadcastQueueUpdate(state: QueueState): void {
  if (!io) return;
  io.emit('queue:update', state);
}

import { Router, Request, Response } from 'express';
import { Patient } from '../models/Patient';
import { QueueSession } from '../models/QueueSession';
import { authenticateJWT } from '../middleware/authenticateJWT';
import { activeSession, setActiveSession } from '../services/queueService';
import { calcEstimatedWait } from '../utils/waitTime';
import { broadcastQueueUpdate, buildQueueState } from '../socket';
import { checkAndNotify } from '../services/notificationService';

const router = Router();

// GET /api/queue — public, no JWT required
// Returns current QueueState: { currentToken, waitingCount, waitingPatients, sessionId }
router.get('/', async (_req: Request, res: Response): Promise<void> => {
  try {
    if (!activeSession) {
      res.json({ currentToken: null, waitingCount: 0, waitingPatients: [], sessionId: null });
      return;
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

    res.json({
      currentToken: activeSession.currentToken,
      waitingCount: waitingPatients.length,
      waitingPatients: waitingPatientsPayload,
      sessionId: activeSession._id.toString(),
    });
  } catch (err) {
    res.status(500).json({ error: 'Database operation failed' });
  }
});

// POST /api/queue/call-next — JWT required
// Advances to the next waiting patient
router.post('/call-next', authenticateJWT, async (_req: Request, res: Response): Promise<void> => {
  try {
    if (!activeSession) {
      res.status(200).json({ message: 'Queue is empty', currentToken: null });
      return;
    }

    const nextPatient = await Patient.findOne({
      sessionId: activeSession._id,
      status: 'waiting',
    }).sort({ tokenNumber: 1 });

    if (!nextPatient) {
      res.status(200).json({ message: 'Queue is empty', currentToken: null });
      return;
    }

    // Persist to DB first — do not update in-memory state on failure
    nextPatient.status = 'serving';
    nextPatient.calledAt = new Date();
    await nextPatient.save();

    await QueueSession.findByIdAndUpdate(activeSession._id, {
      currentToken: nextPatient.tokenNumber,
    });

    // Update in-memory state only after successful DB writes
    activeSession.currentToken = nextPatient.tokenNumber;

    // Broadcast updated queue state to all connected clients
    buildQueueState().then(broadcastQueueUpdate).catch(() => {});

    // Notify patients near the front of the queue (fire-and-forget)
    const remainingWaiting = await Patient.find({
      sessionId: activeSession._id,
      status: 'waiting',
    }).sort({ tokenNumber: 1 });
    checkAndNotify(
      activeSession._id.toString(),
      remainingWaiting.map((p) => ({ tokenNumber: p.tokenNumber, name: p.name, phone: p.phone })),
      activeSession.avgConsultationMinutes
    ).catch(() => {});

    res.json({
      currentToken: nextPatient.tokenNumber,
      name: nextPatient.name,
    });
  } catch (err) {
    res.status(500).json({ error: 'Database operation failed' });
  }
});

// POST /api/queue/skip/:tokenNumber — JWT required
// Marks a patient as skipped and advances the queue
router.post('/skip/:tokenNumber', authenticateJWT, async (req: Request, res: Response): Promise<void> => {
  try {
    const tokenNumber = parseInt(req.params.tokenNumber, 10);

    if (isNaN(tokenNumber) || !activeSession) {
      res.status(404).json({ error: 'Patient not found or not in waiting status' });
      return;
    }

    const patient = await Patient.findOne({
      sessionId: activeSession._id,
      tokenNumber,
      status: 'waiting',
    });

    if (!patient) {
      res.status(404).json({ error: 'Patient not found or not in waiting status' });
      return;
    }

    // Mark as skipped
    patient.status = 'skipped';
    await patient.save();

    // Find next waiting patient: lowest tokenNumber > skipped, or any remaining waiting
    let nextPatient = await Patient.findOne({
      sessionId: activeSession._id,
      status: 'waiting',
      tokenNumber: { $gt: tokenNumber },
    }).sort({ tokenNumber: 1 });

    if (!nextPatient) {
      nextPatient = await Patient.findOne({
        sessionId: activeSession._id,
        status: 'waiting',
      }).sort({ tokenNumber: 1 });
    }

    const newCurrentToken = nextPatient ? nextPatient.tokenNumber : null;

    await QueueSession.findByIdAndUpdate(activeSession._id, {
      currentToken: newCurrentToken,
    });

    activeSession.currentToken = newCurrentToken;

    // Broadcast updated queue state to all connected clients
    buildQueueState().then(broadcastQueueUpdate).catch(() => {});

    // Notify patients near the front of the queue (fire-and-forget)
    const remainingWaitingAfterSkip = await Patient.find({
      sessionId: activeSession._id,
      status: 'waiting',
    }).sort({ tokenNumber: 1 });
    checkAndNotify(
      activeSession._id.toString(),
      remainingWaitingAfterSkip.map((p) => ({ tokenNumber: p.tokenNumber, name: p.name, phone: p.phone })),
      activeSession.avgConsultationMinutes
    ).catch(() => {});

    res.json({
      skippedToken: tokenNumber,
      currentToken: newCurrentToken,
    });
  } catch (err) {
    res.status(500).json({ error: 'Database operation failed' });
  }
});

// POST /api/queue/reset — JWT required
// Archives all patients, closes current session, creates a new active session
router.post('/reset', authenticateJWT, async (_req: Request, res: Response): Promise<void> => {
  try {
    if (!activeSession) {
      res.status(500).json({ error: 'No active session found' });
      return;
    }

    const sessionId = activeSession._id;

    // Archive all patients in the current session
    await Patient.updateMany(
      { sessionId },
      { $set: { status: 'archived' } }
    );

    // Close the current session
    await QueueSession.findByIdAndUpdate(sessionId, {
      currentToken: null,
      isActive: false,
      endedAt: new Date(),
    });

    // Create a new active session
    const newSession = await QueueSession.create({});

    // Update module-level activeSession to the new session
    setActiveSession(newSession);

    // Broadcast updated queue state to all connected clients
    buildQueueState().then(broadcastQueueUpdate).catch(() => {});

    res.json({
      message: 'Queue reset successfully',
      sessionId: newSession._id.toString(),
    });
  } catch (err) {
    res.status(500).json({ error: 'Database operation failed' });
  }
});

export default router;

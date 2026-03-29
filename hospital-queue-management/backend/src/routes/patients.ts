import { Router, Request, Response } from 'express';
import { Patient } from '../models/Patient';
import { QueueSession } from '../models/QueueSession';
import { activeSession } from '../services/queueService';
import { calcEstimatedWait } from '../utils/waitTime';
import { broadcastQueueUpdate, buildQueueState } from '../socket';
import { checkAndNotify } from '../services/notificationService';

const router = Router();

router.post('/', async (req: Request, res: Response): Promise<void> => {
  const { name, age, problemDescription, phone } = req.body;

  // Validate required fields
  for (const field of ['name', 'age', 'problemDescription'] as const) {
    if (req.body[field] === undefined || req.body[field] === null || req.body[field] === '') {
      res.status(400).json({ error: `Field '${field}' is required` });
      return;
    }
  }

  // Validate age
  const ageNum = Number(age);
  if (!Number.isInteger(ageNum) || ageNum <= 0 || ageNum > 150) {
    res.status(400).json({ error: 'Age must be a positive integer not exceeding 150' });
    return;
  }

  if (!activeSession) {
    res.status(500).json({ error: 'Database operation failed' });
    return;
  }

  try {
    // Atomically increment lastTokenIssued and get the updated session
    const updatedSession = await QueueSession.findOneAndUpdate(
      { _id: activeSession._id, isActive: true },
      { $inc: { lastTokenIssued: 1 } },
      { new: true }
    );

    if (!updatedSession) {
      res.status(500).json({ error: 'Database operation failed' });
      return;
    }

    const tokenNumber = updatedSession.lastTokenIssued;

    // Persist the patient record
    const patient = await Patient.create({
      sessionId: updatedSession._id,
      tokenNumber,
      name: String(name).trim(),
      age: ageNum,
      problemDescription: String(problemDescription).trim(),
      phone: phone ? String(phone).trim() : undefined,
      status: 'waiting',
    });

    // Count waiting patients to determine position (includes this patient)
    const waitingCount = await Patient.countDocuments({
      sessionId: updatedSession._id,
      status: 'waiting',
    });

    const position = waitingCount;
    const estimatedWaitMinutes = calcEstimatedWait(position, updatedSession.avgConsultationMinutes);

    // Update in-memory activeSession to reflect new lastTokenIssued
    activeSession.lastTokenIssued = updatedSession.lastTokenIssued;

    // Broadcast updated queue state to all connected clients
    buildQueueState().then(broadcastQueueUpdate).catch(() => {});

    // Notify patients near the front of the queue (fire-and-forget)
    const allWaiting = await Patient.find({
      sessionId: updatedSession._id,
      status: 'waiting',
    }).sort({ tokenNumber: 1 });
    checkAndNotify(
      updatedSession._id.toString(),
      allWaiting.map((p) => ({ tokenNumber: p.tokenNumber, name: p.name, phone: p.phone })),
      updatedSession.avgConsultationMinutes
    ).catch(() => {});

    res.status(201).json({ tokenNumber: patient.tokenNumber, position, estimatedWaitMinutes });
  } catch {
    res.status(500).json({ error: 'Database operation failed' });
  }
});

export default router;

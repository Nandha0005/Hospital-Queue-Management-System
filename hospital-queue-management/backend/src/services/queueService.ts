import { IQueueSession, QueueSession } from '../models/QueueSession';

/**
 * Module-level reference to the active queue session.
 * Populated on startup via initQueueService().
 */
export let activeSession: IQueueSession | null = null;

/**
 * Queries MongoDB for an active session. If none exists, creates a new one.
 */
export async function getOrCreateActiveSession(): Promise<IQueueSession> {
  const existing = await QueueSession.findOne({ isActive: true });
  if (existing) {
    return existing;
  }
  const newSession = await QueueSession.create({});
  return newSession;
}

/**
 * Initializes the queue service by restoring or creating the active session.
 * Should be called once on server startup after MongoDB connects.
 */
export async function initQueueService(): Promise<void> {
  activeSession = await getOrCreateActiveSession();
}

/**
 * Updates the module-level activeSession reference.
 * Used by the reset endpoint after creating a new session.
 */
export function setActiveSession(session: IQueueSession): void {
  activeSession = session;
}

import mongoose from 'mongoose';
import { QueueSession } from '../../src/models/QueueSession';
import {
  getOrCreateActiveSession,
  initQueueService,
  activeSession,
} from '../../src/services/queueService';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/hospital-queue-test';

beforeAll(async () => {
  await mongoose.connect(MONGO_URI);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

beforeEach(async () => {
  await QueueSession.deleteMany({});
});

describe('getOrCreateActiveSession', () => {
  it('creates a new session when none exists', async () => {
    const session = await getOrCreateActiveSession();
    expect(session).toBeDefined();
    expect(session.isActive).toBe(true);
    expect(session.lastTokenIssued).toBe(0);
    expect(session.currentToken).toBeNull();
  });

  it('returns the existing active session when one exists', async () => {
    const created = await QueueSession.create({ isActive: true });
    const session = await getOrCreateActiveSession();
    expect(session._id.toString()).toBe(created._id.toString());
  });

  it('does not create a duplicate session when one already exists', async () => {
    await getOrCreateActiveSession();
    await getOrCreateActiveSession();
    const count = await QueueSession.countDocuments({ isActive: true });
    expect(count).toBe(1);
  });
});

describe('initQueueService', () => {
  it('populates activeSession after init', async () => {
    await initQueueService();
    // Re-import to get updated module-level variable
    const mod = await import('../../src/services/queueService');
    expect(mod.activeSession).not.toBeNull();
    expect(mod.activeSession!.isActive).toBe(true);
  });
});

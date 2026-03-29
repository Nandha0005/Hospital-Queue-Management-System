import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { app } from '../../src/index';
import { Admin } from '../../src/models/Admin';
import { authenticateJWT } from '../../src/middleware/authenticateJWT';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/hospital-queue-test';
const JWT_SECRET = 'test-secret';

beforeAll(async () => {
  process.env.JWT_SECRET = JWT_SECRET;
  await mongoose.connect(MONGO_URI);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

beforeEach(async () => {
  await Admin.deleteMany({});
});

describe('POST /api/auth/login', () => {
  it('returns 200 with a JWT when credentials are valid', async () => {
    const passwordHash = await bcrypt.hash('secret123', 10);
    await Admin.create({ username: 'testadmin', passwordHash });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'testadmin', password: 'secret123' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');

    const decoded = jwt.verify(res.body.token, JWT_SECRET) as { username: string; exp: number };
    expect(decoded.username).toBe('testadmin');
    // 8h expiry: exp - iat should be ~28800 seconds
    expect(decoded.exp).toBeGreaterThan(Date.now() / 1000 + 28000);
  });

  it('returns 401 when password is wrong', async () => {
    const passwordHash = await bcrypt.hash('correct', 10);
    await Admin.create({ username: 'admin2', passwordHash });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin2', password: 'wrong' });

    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty('error');
    expect(res.body).not.toHaveProperty('token');
  });

  it('returns 401 when username does not exist', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nobody', password: 'pass' });

    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 401 when body is missing fields', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin' });

    expect(res.status).toBe(401);
  });
});

describe('authenticateJWT middleware', () => {
  // Mount a test-only protected route
  beforeAll(() => {
    app.get('/api/test-protected', authenticateJWT, (_req, res) => {
      res.json({ ok: true });
    });
  });

  it('returns 401 when Authorization header is missing', async () => {
    const res = await request(app).get('/api/test-protected');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Authorization token required');
  });

  it('returns 401 when token is malformed', async () => {
    const res = await request(app)
      .get('/api/test-protected')
      .set('Authorization', 'Bearer not.a.valid.token');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Token is invalid or expired');
  });

  it('returns 401 when token is expired', async () => {
    const expiredToken = jwt.sign({ adminId: 'x', username: 'x' }, JWT_SECRET, { expiresIn: -1 });
    const res = await request(app)
      .get('/api/test-protected')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Token is invalid or expired');
  });

  it('passes through with a valid token', async () => {
    const token = jwt.sign({ adminId: 'abc', username: 'admin' }, JWT_SECRET, { expiresIn: '8h' });
    const res = await request(app)
      .get('/api/test-protected')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});

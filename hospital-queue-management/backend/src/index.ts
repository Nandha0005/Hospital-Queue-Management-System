import 'dotenv/config';
import express from 'express';
import http from 'http';
import mongoose from 'mongoose';
import cors from 'cors';
import authRouter from './routes/auth';
import patientsRouter from './routes/patients';
import queueRouter from './routes/queue';
import { initQueueService } from './services/queueService';
import { initSocketIO } from './socket';

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRouter);
app.use('/api/patients', patientsRouter);
app.use('/api/queue', queueRouter);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/hospital-queue';
const PORT = parseInt(process.env.PORT || '5000', 10);

mongoose
  .connect(MONGO_URI)
  .then(async () => {
    console.log('Connected to MongoDB');
    await initQueueService();
    initSocketIO(server);
    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err);
    process.exit(1);
  });

export { app, server };

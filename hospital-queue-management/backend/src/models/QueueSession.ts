import { Schema, model, Document, Types } from 'mongoose';

export interface IQueueSession extends Document {
  _id: Types.ObjectId;
  startedAt: Date;
  endedAt?: Date;
  currentToken: number | null;
  lastTokenIssued: number;
  isActive: boolean;
  avgConsultationMinutes: number;
}

const QueueSessionSchema = new Schema<IQueueSession>({
  startedAt: { type: Date, default: () => new Date() },
  endedAt: { type: Date },
  currentToken: { type: Number, default: null },
  lastTokenIssued: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true, required: true },
  avgConsultationMinutes: { type: Number, default: 10 },
});

// Index for fast active session lookup
QueueSessionSchema.index({ isActive: 1 });

export const QueueSession = model<IQueueSession>('QueueSession', QueueSessionSchema);

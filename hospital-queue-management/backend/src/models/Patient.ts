import { Schema, model, Document, Types } from 'mongoose';

export type PatientStatus = 'waiting' | 'serving' | 'served' | 'skipped' | 'archived';

export interface IPatient extends Document {
  _id: Types.ObjectId;
  sessionId: Types.ObjectId;
  tokenNumber: number;
  name: string;
  age: number;
  problemDescription: string;
  phone?: string;
  status: PatientStatus;
  registeredAt: Date;
  calledAt?: Date;
  notificationSent?: boolean;
}

const PatientSchema = new Schema<IPatient>({
  sessionId: { type: Schema.Types.ObjectId, ref: 'QueueSession', required: true },
  tokenNumber: { type: Number, required: true },
  name: { type: String, required: true, trim: true },
  age: { type: Number, required: true },
  problemDescription: { type: String, required: true, trim: true },
  phone: { type: String, trim: true },
  status: {
    type: String,
    enum: ['waiting', 'serving', 'served', 'skipped', 'archived'],
    default: 'waiting',
    required: true,
  },
  registeredAt: { type: Date, default: () => new Date() },
  calledAt: { type: Date },
  notificationSent: { type: Boolean },
});

// Unique compound index: one token number per session
PatientSchema.index({ sessionId: 1, tokenNumber: 1 }, { unique: true });

// Index for efficient waiting-list queries
PatientSchema.index({ sessionId: 1, status: 1 });

export const Patient = model<IPatient>('Patient', PatientSchema);

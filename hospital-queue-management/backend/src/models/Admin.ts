import { Schema, model, Document, Types } from 'mongoose';

export interface IAdmin extends Document {
  _id: Types.ObjectId;
  username: string;
  passwordHash: string;
  createdAt: Date;
}

const AdminSchema = new Schema<IAdmin>({
  username: { type: String, required: true, trim: true },
  passwordHash: { type: String, required: true },
  createdAt: { type: Date, default: () => new Date() },
});

// Unique index on username
AdminSchema.index({ username: 1 }, { unique: true });

export const Admin = model<IAdmin>('Admin', AdminSchema);

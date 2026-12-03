import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

export const JOB_STATUS = ['RUNNING', 'SUCCESS', 'FAILED'] as const;

const scanJobSchema = new Schema(
  {
    accountId: { type: Schema.Types.ObjectId, ref: 'CloudAccount', required: true },
    status: { type: String, enum: JOB_STATUS, default: 'RUNNING' },
    provider: { type: String, required: true },
    discoveredCount: { type: Number, default: 0 },
    error: { type: String, default: null },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date, default: null },
    triggeredBy: { type: String, enum: ['manual', 'scheduler'], default: 'scheduler' },
  },
  { timestamps: true },
);

export type ScanJobDoc = HydratedDocument<InferSchemaType<typeof scanJobSchema>>;

export const ScanJob = model('ScanJob', scanJobSchema);

import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

export const ALERT_SEVERITY = ['INFO', 'WARNING', 'CRITICAL'] as const;

const alertSchema = new Schema(
  {
    type: { type: String, required: true }, // e.g. UNUSED_DB_DETECTED, COST_SPIKE, SCAN_FAILED
    severity: { type: String, enum: ALERT_SEVERITY, default: 'INFO' },
    message: { type: String, required: true },
    instanceId: { type: Schema.Types.ObjectId, ref: 'DatabaseInstance', default: null },
    accountId: { type: Schema.Types.ObjectId, ref: 'CloudAccount', default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true },
);

alertSchema.index({ severity: 1 });
alertSchema.index({ isRead: 1, createdAt: -1 });

export type AlertDoc = HydratedDocument<InferSchemaType<typeof alertSchema>>;

export const Alert = model('Alert', alertSchema);

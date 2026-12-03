import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

export const PROVIDERS = ['aws', 'azure', 'gcp', 'mongodb', 'simulated'] as const;
export type Provider = (typeof PROVIDERS)[number];

const cloudAccountSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    provider: { type: String, enum: PROVIDERS, required: true },
    // Credentials kept as an opaque object. In production, encrypt this field
    // (KMS / Vault / cloud Secret Manager) and store only a reference.
    credentials: { type: Schema.Types.Mixed, default: {} },
    regions: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
    lastScanAt: { type: Date, default: null },
    lastScanStatus: {
      type: String,
      enum: ['never', 'success', 'failed'],
      default: 'never',
    },
    lastScanError: { type: String, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

export type CloudAccountDoc = HydratedDocument<InferSchemaType<typeof cloudAccountSchema>>;

export const CloudAccount = model('CloudAccount', cloudAccountSchema);

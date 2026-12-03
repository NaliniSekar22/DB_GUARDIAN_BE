import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

export const RECOMMENDATION_TYPES = ['DELETE', 'RIGHTSIZE', 'PAUSE', 'KEEP'] as const;
export const RECOMMENDATION_STATUS = ['PENDING', 'APPROVED', 'REJECTED', 'APPLIED'] as const;

const recommendationSchema = new Schema(
  {
    instanceId: { type: Schema.Types.ObjectId, ref: 'DatabaseInstance', required: true },
    type: { type: String, enum: RECOMMENDATION_TYPES, required: true },
    status: { type: String, enum: RECOMMENDATION_STATUS, default: 'PENDING' },
    estimatedMonthlySavings: { type: Number, default: 0 },
    confidence: { type: Number, default: 0 }, // 0-100
    reason: { type: String, default: '' },
    details: { type: Schema.Types.Mixed, default: {} },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

recommendationSchema.index({ status: 1 });
recommendationSchema.index({ instanceId: 1 });

export type RecommendationDoc = HydratedDocument<InferSchemaType<typeof recommendationSchema>>;

export const Recommendation = model('Recommendation', recommendationSchema);

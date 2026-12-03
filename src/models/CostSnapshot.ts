import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const costSnapshotSchema = new Schema(
  {
    date: { type: Date, required: true, unique: true }, // start-of-day
    totalCostPerMonth: { type: Number, default: 0 },
    totalInstances: { type: Number, default: 0 },
    unusedInstances: { type: Number, default: 0 },
    potentialSavingsPerMonth: { type: Number, default: 0 },
    byProvider: {
      type: [
        {
          provider: String,
          cost: Number,
          count: Number,
        },
      ],
      default: [],
    },
    byEngine: {
      type: [
        {
          engine: String,
          cost: Number,
          count: Number,
        },
      ],
      default: [],
    },
  },
  { timestamps: true },
);

export type CostSnapshotDoc = HydratedDocument<InferSchemaType<typeof costSnapshotSchema>>;

export const CostSnapshot = model('CostSnapshot', costSnapshotSchema);

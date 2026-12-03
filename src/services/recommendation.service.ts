import type { RecommendationDoc } from '../models/Recommendation.js';
import type { DatabaseInstanceDoc } from '../models/DatabaseInstance.js';
import { Recommendation } from '../models/Recommendation.js';
import { DatabaseInstance } from '../models/DatabaseInstance.js';

export interface UnusedAssessment {
  unusedScore: number;
  isUnused: boolean;
  unusedReasons: string[];
}

interface ScoreInput {
  avgConnections: number;
  cpuUtilization: number;
  queryRate: number;
  lastAccessAt?: Date | null;
}

const UNUSED_THRESHOLD = 60;

export function computeUnusedScore(input: ScoreInput): UnusedAssessment {
  let score = 0;
  const reasons: string[] = [];
  const { avgConnections, cpuUtilization, queryRate, lastAccessAt } = input;

  if (queryRate === 0 && avgConnections === 0) {
    score += 30;
    reasons.push('No traffic detected (0 queries, 0 connections)');
  } else if (avgConnections < 5) {
    score += 15;
    reasons.push('Very few active connections');
  }

  if (cpuUtilization < 2) {
    score += 25;
    reasons.push('CPU utilization below 2%');
  } else if (cpuUtilization < 10) {
    score += 12;
    reasons.push('CPU utilization below 10%');
  }

  const daysSinceAccess = lastAccessAt
    ? (Date.now() - new Date(lastAccessAt).getTime()) / 86_400_000
    : Infinity;

  if (daysSinceAccess === Infinity) {
    score += 25;
    reasons.push('No recorded access in the last 60+ days');
  } else if (daysSinceAccess > 60) {
    score += 25;
    reasons.push('No access in over 60 days');
  } else if (daysSinceAccess > 30) {
    score += 20;
    reasons.push('No access in over 30 days');
  } else if (daysSinceAccess > 7) {
    score += 10;
    reasons.push('No access in over 7 days');
  }

  score = Math.min(100, score);
  return { unusedScore: score, isUnused: score >= UNUSED_THRESHOLD, unusedReasons: reasons };
}

export interface RecommendationDraft {
  type: 'DELETE' | 'RIGHTSIZE' | 'PAUSE' | 'KEEP';
  estimatedMonthlySavings: number;
  confidence: number;
  reason: string;
  details: Record<string, unknown>;
}

export function determineRecommendation(instance: DatabaseInstanceDoc): RecommendationDraft {
  const costPerMonth = instance.costPerMonth ?? 0;
  const metrics = instance.metrics;
  const unusedScore = instance.unusedScore ?? 0;

  if (instance.isUnused && unusedScore >= 75) {
    return {
      type: 'DELETE',
      estimatedMonthlySavings: round2(costPerMonth),
      confidence: unusedScore,
      reason: 'Idle database with no recent activity — safe deletion candidate',
      details: { unusedScore, reasons: instance.unusedReasons ?? [] },
    };
  }

  if (instance.isUnused) {
    return {
      type: 'PAUSE',
      estimatedMonthlySavings: round2(costPerMonth * 0.7),
      confidence: unusedScore,
      reason: 'Underutilized database — pause to reduce spend',
      details: { unusedScore, reasons: instance.unusedReasons ?? [] },
    };
  }

  if ((metrics?.cpuUtilization ?? 0) < 15 && (instance.vcpus ?? 0) >= 8) {
    return {
      type: 'RIGHTSIZE',
      estimatedMonthlySavings: round2(costPerMonth * 0.4),
      confidence: 70,
      reason: 'Over-provisioned instance — rightsize to a smaller class',
      details: { cpuUtilization: metrics?.cpuUtilization, vcpus: instance.vcpus },
    };
  }

  return {
    type: 'KEEP',
    estimatedMonthlySavings: 0,
    confidence: 100 - unusedScore,
    reason: 'Healthy utilization',
    details: {},
  };
}

export async function refreshRecommendations(accountId?: string): Promise<number> {
  const instances = await DatabaseInstance.find(accountId ? { accountId } : {});
  let touched = 0;

  for (const instance of instances) {
    const draft = determineRecommendation(instance);
    if (draft.type === 'KEEP') continue;

    // Respect a decision made within the last 7 days.
    const recentDecision = await Recommendation.findOne({
      instanceId: instance._id,
      status: { $in: ['APPROVED', 'APPLIED', 'REJECTED'] },
      decidedAt: { $gte: new Date(Date.now() - 7 * 86_400_000) },
    });
    if (recentDecision) continue;

    await Recommendation.findOneAndUpdate(
      { instanceId: instance._id, status: 'PENDING' },
      {
        $set: {
          type: draft.type,
          estimatedMonthlySavings: draft.estimatedMonthlySavings,
          confidence: draft.confidence,
          reason: draft.reason,
          details: draft.details,
        },
      },
      { upsert: true },
    );
    touched++;
  }

  return touched;
}

export async function listRecommendations(filter: {
  status?: string;
  type?: string;
  limit?: number;
  offset?: number;
}) {
  const query: Record<string, unknown> = {};
  if (filter.status) query.status = filter.status;
  if (filter.type) query.type = filter.type;

  const limit = filter.limit ?? 50;
  const offset = filter.offset ?? 0;

  const [items, total] = await Promise.all([
    Recommendation.find(query)
      .populate({
        path: 'instanceId',
        select: 'name engine provider region instanceClass costPerMonth unusedScore isUnused',
      })
      .sort({ estimatedMonthlySavings: -1 })
      .skip(offset)
      .limit(limit)
      .lean(),
    Recommendation.countDocuments(query),
  ]);

  return { items, total };
}

export async function updateRecommendationStatus(
  id: string,
  status: 'APPROVED' | 'REJECTED' | 'APPLIED',
  decidedBy: string,
): Promise<RecommendationDoc | null> {
  return Recommendation.findByIdAndUpdate(
    id,
    { status, decidedBy, decidedAt: new Date() },
    { new: true },
  );
}

export async function pendingSavingsTotal(): Promise<number> {
  const result = await Recommendation.aggregate([
    { $match: { status: 'PENDING' } },
    { $group: { _id: null, total: { $sum: '$estimatedMonthlySavings' } } },
  ]);
  return result.length ? result[0].total : 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

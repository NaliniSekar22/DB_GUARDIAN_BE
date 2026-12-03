import { Alert, type AlertDoc } from '../models/Alert.js';

interface CreateAlertInput {
  type: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  message: string;
  instanceId?: string | null;
  accountId?: string | null;
  metadata?: Record<string, unknown>;
}

class AlertService {
  async create(input: CreateAlertInput): Promise<AlertDoc> {
    return Alert.create(input);
  }

  async list(filter: {
    severity?: string;
    isRead?: boolean;
    limit?: number;
    offset?: number;
  }) {
    const query: Record<string, unknown> = {};
    if (filter.severity) query.severity = filter.severity;
    if (filter.isRead !== undefined) query.isRead = filter.isRead;

    const limit = filter.limit ?? 50;
    const offset = filter.offset ?? 0;

    const [items, total, unread] = await Promise.all([
      Alert.find(query)
        .populate({ path: 'instanceId', select: 'name provider engine' })
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit)
        .lean(),
      Alert.countDocuments(query),
      Alert.countDocuments({ isRead: false }),
    ]);

    return { items, total, unread };
  }

  async markRead(id: string): Promise<AlertDoc | null> {
    return Alert.findByIdAndUpdate(id, { isRead: true }, { new: true });
  }

  async markAllRead(): Promise<number> {
    const res = await Alert.updateMany({ isRead: false }, { isRead: true });
    return res.modifiedCount;
  }
}

export const alertService = new AlertService();

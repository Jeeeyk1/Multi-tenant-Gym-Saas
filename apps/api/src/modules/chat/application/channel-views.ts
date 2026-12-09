import type { JoinRequestStatus } from '../../../common/enums';
import type { ChannelRow } from '../infrastructure/persistence/channels.repository';

/** What staff see after creating, editing, archiving or restoring a channel. */
export interface ChannelSummary {
  id: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  requiresApproval: boolean;
  archived: boolean;
  createdAt: Date;
}

export interface JoinRequestView {
  id: string;
  status: JoinRequestStatus;
  createdAt: Date;
  decidedAt: Date | null;
}

/** A channel in the caller's list: where they stand in it, how many people are in it, and what they haven't read. */
export interface ChannelView extends ChannelSummary {
  memberCount: number;
  /** In the channel: General for everyone, every channel for moderators, otherwise after joining or approval. */
  joined: boolean;
  /** The caller's pending or declined request when they haven't joined; null otherwise. */
  joinRequest: JoinRequestView | null;
  unreadCount: number;
  lastReadAt: Date | null;
}

export function toChannelSummary(row: ChannelRow): ChannelSummary {
  return {
    id: row.id,
    name: row.name ?? '',
    description: row.description,
    isDefault: row.isDefault,
    requiresApproval: row.requiresApproval,
    archived: row.archivedAt !== null,
    createdAt: row.createdAt,
  };
}

export function toJoinRequestView(row: { id: string; status: string; createdAt: Date; decidedAt: Date | null }): JoinRequestView {
  return { id: row.id, status: row.status as JoinRequestStatus, createdAt: row.createdAt, decidedAt: row.decidedAt };
}

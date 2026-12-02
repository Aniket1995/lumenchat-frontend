/**
 * Chronological sidebar conversation grouping utility (`Pinned`, `Today`,
 * `Yesterday`, `Previous 7 Days`, `Older`).
 */

import type { ConversationOut } from "../types/chat";

/** Ordered section headings displayed in the conversation sidebar. */
export type ConversationGroupKey =
  | "Pinned"
  | "Today"
  | "Yesterday"
  | "Previous 7 Days"
  | "Older";

/** Non-empty section of grouped conversations. */
export interface ConversationGroupSection {
  key: ConversationGroupKey;
  items: ConversationOut[];
}

const GROUP_ORDER: readonly ConversationGroupKey[] = [
  "Pinned",
  "Today",
  "Yesterday",
  "Previous 7 Days",
  "Older",
];

const MS_PER_DAY = 86_400_000;

function toLocalDayTimestamp(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function resolveGroupKey(
  item: ConversationOut,
  todayDayStartMs: number,
): ConversationGroupKey {
  // WHY: Pinned conversations always stay at the top under "Pinned" regardless
  // of how old their `updated_at` timestamp is.
  if (item.is_pinned) {
    return "Pinned";
  }

  const parsedDate = new Date(item.updated_at);
  if (Number.isNaN(parsedDate.getTime())) {
    return "Older";
  }

  // WHY: Rounding the UTC-midnight difference between local calendar midnights
  // prevents DST 23-hour/25-hour transitions from shifting Yesterday/Today buckets.
  const diffDays = Math.round(
    (todayDayStartMs - toLocalDayTimestamp(parsedDate)) / MS_PER_DAY,
  );

  if (diffDays <= 0) {
    return "Today";
  }
  if (diffDays === 1) {
    return "Yesterday";
  }
  if (diffDays <= 6) {
    return "Previous 7 Days";
  }
  return "Older";
}

/**
 * Group conversations into ChatGPT-style chronological sections, omitting empty
 * groups while preserving the canonical display order.
 */
export function groupConversations(
  items: readonly ConversationOut[],
  now: Date = new Date(),
): ConversationGroupSection[] {
  const buckets = new Map<ConversationGroupKey, ConversationOut[]>();
  const todayDayStartMs = toLocalDayTimestamp(now);

  for (const item of items) {
    const key = resolveGroupKey(item, todayDayStartMs);
    const existing = buckets.get(key);
    if (existing) {
      existing.push(item);
    } else {
      buckets.set(key, [item]);
    }
  }

  return GROUP_ORDER.reduce<ConversationGroupSection[]>((sections, key) => {
    const groupItems = buckets.get(key);
    if (groupItems && groupItems.length > 0) {
      sections.push({ key, items: groupItems });
    }
    return sections;
  }, []);
}

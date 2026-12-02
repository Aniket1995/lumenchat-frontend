import { describe, expect, it } from "vitest";
import type { ConversationOut } from "../../src/types/chat";
import { groupConversations } from "../../src/utils/groupConversations";

function makeConversation(
  id: string,
  updatedAt: Date,
  isPinned = false,
): ConversationOut {
  return {
    id,
    user_id: "user-1",
    title: `Conversation ${id}`,
    model: "gemma4:e2b",
    is_pinned: isPinned,
    created_at: updatedAt.toISOString(),
    updated_at: updatedAt.toISOString(),
  };
}

describe("groupConversations", () => {
  const now = new Date(2026, 11, 10, 14, 30, 0); // Dec 10, 2026 local 14:30

  it("places pinned conversations in Pinned regardless of age and buckets others chronologically", () => {
    const todayMorning = new Date(2026, 11, 10, 8, 0, 0);
    const yesterday = new Date(2026, 11, 9, 21, 0, 0);
    const twoDaysAgo = new Date(2026, 11, 8, 12, 0, 0);
    const sixDaysAgo = new Date(2026, 11, 4, 9, 0, 0);
    const sevenDaysAgo = new Date(2026, 11, 3, 18, 0, 0);
    const thirtyDaysAgo = new Date(2026, 10, 10, 10, 0, 0);

    const items: ConversationOut[] = [
      makeConversation("old-pinned", thirtyDaysAgo, true),
      makeConversation("today-pinned", todayMorning, true),
      makeConversation("today-regular", todayMorning, false),
      makeConversation("yesterday", yesterday, false),
      makeConversation("two-days", twoDaysAgo, false),
      makeConversation("six-days", sixDaysAgo, false),
      makeConversation("seven-days", sevenDaysAgo, false),
      makeConversation("thirty-days", thirtyDaysAgo, false),
    ];

    const sections = groupConversations(items, now);

    expect(sections.map((section) => section.key)).toEqual([
      "Pinned",
      "Today",
      "Yesterday",
      "Previous 7 Days",
      "Older",
    ]);

    expect(sections[0]?.items.map((c) => c.id)).toEqual(["old-pinned", "today-pinned"]);
    expect(sections[1]?.items.map((c) => c.id)).toEqual(["today-regular"]);
    expect(sections[2]?.items.map((c) => c.id)).toEqual(["yesterday"]);
    expect(sections[3]?.items.map((c) => c.id)).toEqual(["two-days", "six-days"]);
    expect(sections[4]?.items.map((c) => c.id)).toEqual(["seven-days", "thirty-days"]);
  });

  it("omits empty sections while preserving canonical order", () => {
    const yesterday = new Date(2026, 11, 9, 12, 0, 0);
    const older = new Date(2026, 10, 1, 12, 0, 0);

    const sections = groupConversations(
      [makeConversation("older", older), makeConversation("yesterday", yesterday)],
      now,
    );

    expect(sections.map((section) => section.key)).toEqual(["Yesterday", "Older"]);
  });

  it("returns an empty array when given no conversations", () => {
    expect(groupConversations([], now)).toEqual([]);
  });
});

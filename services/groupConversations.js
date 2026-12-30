export const groupConversationKey = (groupId) => `group:${String(groupId)}`;

export function normalizeGroupConversation(group) {
  const groupId = String(group?._id || "");
  const muted = Boolean(group?.membership?.mutedUntil && new Date(group.membership.mutedUntil) > new Date());
  return {
    kind: "group",
    key: groupConversationKey(groupId),
    groupId,
    name: group?.name || "Group",
    profilePic: group?.picture?.url || "",
    memberCount: Number(group?.memberCount) || 0,
    lastActivityAt: group?.lastActivityAt || group?.updatedAt || group?.createdAt || null,
    lastMessagePreview: "Group conversation",
    unreadCount: muted ? 0 : Number(group?.unreadCount) || 0,
    muted,
    role: group?.membership?.role || "member",
    settings: group?.settings || {},
    membership: group?.membership || null,
  };
}

export function normalizeGroupConversations(groups) {
  return (Array.isArray(groups) ? groups : [])
    .map(normalizeGroupConversation)
    .filter((item) => item.groupId);
}

export function formatGroupMemberCount(count) {
  const value = Number(count) || 0;
  return `${value} member${value === 1 ? "" : "s"}`;
}

export function formatGroupRole(role) {
  if (role === "owner") return "Owner";
  if (role === "admin") return "Administrator";
  return "Member";
}

export function formatGroupMessageTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function formatGroupLastActivity(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function formatSettingValue(key, value) {
  if (key === "approveNewMembers") return value ? "Enabled" : "Disabled";
  if (key === "invitationsEnabled") return value ? "Enabled" : "Disabled";
  if (value === "admins") return "Only administrators";
  if (value === "everyone") return "Everyone";
  return String(value || "Not set");
}

export function formatInvitationUsage(uses, maxUses) {
  return maxUses ? `${uses || 0} of ${maxUses} uses` : `${uses || 0} uses`;
}

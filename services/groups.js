import * as ContactsAPI from "expo-contacts/legacy";
import { getLocales } from "expo-localization";
import { apiRequest, API_URL, getAuthToken } from "./api";
import { normalizePhoneNumber } from "./phoneUtils";

const encodeId = (value) => encodeURIComponent(String(value));

export const groupPath = (groupId, suffix = "") =>
  `/groups/${encodeId(groupId)}${suffix}`;

export function listGroups() {
  return apiRequest("/groups");
}

export function getGroup(groupId) {
  return apiRequest(groupPath(groupId));
}

export function createGroup(payload) {
  return apiRequest("/groups", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateGroup(groupId, patch) {
  return apiRequest(groupPath(groupId), {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function updateGroupSettings(groupId, settings) {
  return apiRequest(groupPath(groupId, "/settings"), {
    method: "PATCH",
    body: JSON.stringify({ settings }),
  });
}

export function getGroupMembers(groupId) {
  return apiRequest(groupPath(groupId, "/members"));
}

export function addGroupMembers(groupId, memberIds) {
  return apiRequest(groupPath(groupId, "/members"), {
    method: "POST",
    body: JSON.stringify({ memberIds }),
  });
}

export function removeGroupMember(groupId, userId) {
  return apiRequest(groupPath(groupId, `/members/${encodeId(userId)}`), {
    method: "DELETE",
  });
}

export function leaveGroup(groupId) {
  return apiRequest(groupPath(groupId, "/leave"), { method: "POST" });
}

export function promoteGroupAdmin(groupId, userId) {
  return apiRequest(groupPath(groupId, "/admins"), {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export function demoteGroupAdmin(groupId, userId) {
  return apiRequest(groupPath(groupId, `/admins/${encodeId(userId)}`), {
    method: "DELETE",
  });
}

export function createGroupInvitation(groupId, options = {}) {
  return apiRequest(groupPath(groupId, "/invitations"), {
    method: "POST",
    body: JSON.stringify(options),
  });
}

export function listGroupInvitations(groupId) {
  return apiRequest(groupPath(groupId, "/invitations"));
}

export function revokeGroupInvitation(groupId, invitationId) {
  return apiRequest(
    groupPath(groupId, `/invitations/${encodeId(invitationId)}`),
    { method: "DELETE" },
  );
}

export function previewGroupInvitation(token) {
  return apiRequest(`/groups/invitations/${encodeURIComponent(token)}`);
}

export function joinGroupByInvitation(token) {
  return apiRequest(`/groups/join/${encodeURIComponent(token)}`, {
    method: "POST",
  });
}

export function listGroupRequests(groupId) {
  return apiRequest(groupPath(groupId, "/requests"));
}

export function approveGroupRequest(groupId, requestId) {
  return apiRequest(groupPath(groupId, `/requests/${encodeId(requestId)}/approve`), {
    method: "POST",
  });
}

export function rejectGroupRequest(groupId, requestId) {
  return apiRequest(groupPath(groupId, `/requests/${encodeId(requestId)}/reject`), {
    method: "POST",
  });
}

export async function getGroupUserCandidates() {
  const permission = await ContactsAPI.requestPermissionsAsync();
  if (permission.status !== "granted") {
    const error = new Error("Contacts permission is required to select LinkApp members.");
    error.code = "CONTACTS_PERMISSION_REQUIRED";
    throw error;
  }

  const { data } = await ContactsAPI.getContactsAsync({
    fields: [ContactsAPI.Fields.PhoneNumbers, ContactsAPI.Fields.Name],
  });
  const countryCode = getLocales()[0]?.regionCode || "GH";
  const seen = new Set();
  const phoneNumbers = data
    .flatMap((contact) =>
      (contact.phoneNumbers || []).flatMap((entry) => {
        const raw = entry.number;
        return [normalizePhoneNumber(raw, countryCode), raw];
      }),
    )
    .filter((value) => {
      if (!value) return false;
      const key = String(value).replace(/\D/g, "");
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  if (!phoneNumbers.length) return [];
  const response = await apiRequest("/users", {
    method: "POST",
    body: JSON.stringify({ phoneNumbers, countryCode }),
  });
  return Array.isArray(response.users) ? response.users : [];
}

export function transferGroupOwnership(groupId, userId) {
  return apiRequest(groupPath(groupId, "/owner"), {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export function deleteGroup(groupId) {
  return apiRequest(groupPath(groupId), { method: "DELETE" });
}

export function updateGroupMembershipNotifications(groupId, payload) {
  return apiRequest(groupPath(groupId, "/membership"), {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function uploadGroupAttachment(groupId, file) {
  const token = (await getAuthToken()) || "";
  const form = new FormData();
  form.append("file", file);
  const response = await fetch(`${API_URL}${groupPath(groupId, "/attachments")}`, {
    method: "POST",
    headers: { Authorization: token ? `Bearer ${token}` : "" },
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "Upload failed.");
    error.status = response.status;
    error.code = data.code;
    throw error;
  }
  return data;
}

export async function uploadGroupPicture(groupId, file) {
  const token = (await getAuthToken()) || "";
  const form = new FormData();
  form.append("file", file);
  const response = await fetch(`${API_URL}${groupPath(groupId, "/picture")}`, {
    method: "POST",
    headers: { Authorization: token ? `Bearer ${token}` : "" },
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "Upload failed.");
    error.status = response.status;
    error.code = data.code;
    throw error;
  }
  return data;
}

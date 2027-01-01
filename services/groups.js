import * as ContactsAPI from "expo-contacts/legacy";
import { getLocales } from "expo-localization";
import {
  apiRequest,
  API_URL,
  getAuthToken,
  uploadWithProgress,
} from "./api";
import { Platform } from "react-native";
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
    body: JSON.stringify({ memberIds: Array.from(new Set((Array.isArray(memberIds) ? memberIds : []).map(String))) }),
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

const getUploadError = (response, data) => {
  const error = new Error(
    data?.message ||
      (response.status === 413
        ? "The selected file is too large."
        : response.status === 415
          ? "This file type is not supported."
          : "Upload failed."),
  );
  error.status = response.status;
  error.code = data?.code;
  error.data = data;
  return error;
};

async function buildGroupFormData(file) {
  const form = new FormData();
  let bodyFile = file;
  if (Platform.OS === "web") {
    if (bodyFile?.file instanceof Blob) bodyFile = bodyFile.file;
    if (!(bodyFile instanceof Blob)) {
      const response = await fetch(file.uri);
      if (!response.ok) throw new Error("Could not read the selected file.");
      bodyFile = await response.blob();
    }
    if (!bodyFile.name || bodyFile.name !== file.name) {
      bodyFile = new File([bodyFile], file.name || "file", {
        type: file.type || bodyFile.type || "application/octet-stream",
      });
    }
    form.append("file", bodyFile, file.name || "file");
  } else {
    form.append("file", {
      uri: file.uri,
      name: file.name || "file",
      type: file.type || "application/octet-stream",
    });
  }
  return form;
}

export async function uploadGroupAttachment(
  groupId,
  file,
  onProgress,
  cancelRef,
) {
  const form = await buildGroupFormData(file);
  if (Platform.OS !== "web") {
    const result = await uploadWithProgress(
      form,
      onProgress,
      cancelRef,
      groupPath(groupId, "/attachments"),
    );
    return result.data;
  }

  const token = await getAuthToken();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);
  if (cancelRef) cancelRef.current = controller;
  try {
    const response = await fetch(`${API_URL}${groupPath(groupId, "/attachments")}`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw getUploadError(response, data);
    onProgress?.(100);
    return data;
  } catch (error) {
    if (error?.name === "AbortError") {
      const aborted = new Error("Upload was aborted");
      aborted.code = "UPLOAD_ABORTED";
      throw aborted;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    if (cancelRef?.current === controller) cancelRef.current = null;
  }
}

export async function uploadGroupPicture(groupId, file) {
  const form = await buildGroupFormData(file);
  if (Platform.OS !== "web") {
    const result = await uploadWithProgress(form, undefined, undefined, groupPath(groupId, "/picture"));
    return result.data;
  }
  const token = await getAuthToken();
  const response = await fetch(`${API_URL}${groupPath(groupId, "/picture")}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw getUploadError(response, data);
  return data;
}

export function getGroupAttachmentDownloadUrl(groupId, messageId, attachmentIndex = 0) {
  return apiRequest(
    `${groupPath(groupId, `/messages/${encodeId(messageId)}/attachments/${attachmentIndex}/download`)}`,
  );
}

export function getGroupAttachmentPreviewUrl(groupId, messageId, attachmentIndex = 0) {
  return apiRequest(
    `${groupPath(groupId, `/messages/${encodeId(messageId)}/attachments/${attachmentIndex}/preview`)}`,
  );
}

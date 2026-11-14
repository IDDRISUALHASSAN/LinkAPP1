import { API_URL, apiRequest, getAuthHeaders } from "./api";
import { Platform } from "react-native";

export async function getSettings() {
  return apiRequest("/me/settings");
}

export async function updateSettings(payload) {
  return apiRequest("/me/settings", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function uploadProfilePicture(imageUri) {
  if (!imageUri) {
    throw new Error("Image required");
  }

  const formData = new FormData();
  if (Platform.OS === "web") {
    const imageResponse = await fetch(imageUri);
    if (!imageResponse.ok) {
      throw new Error("Could not read the selected image.");
    }
    const imageBlob = await imageResponse.blob();
    formData.append("picture", imageBlob, "profile.jpg");
  } else {
    formData.append("picture", {
      uri: imageUri,
      name: "profile.jpg",
      type: "image/jpeg",
    });
  }

  const headers = await getAuthHeaders();
  console.log("[uploadProfilePicture] Uploading to:", `${API_URL}/me/profile-picture`);
  console.log("[uploadProfilePicture] Auth header present:", !!headers.Authorization);
  const res = await fetch(`${API_URL}/me/profile-picture`, {
    method: "POST",
    headers,
    body: formData,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { message: text || "Invalid response" };
  }
  console.log("[uploadProfilePicture] Response status:", res.status, "data:", data);
  if (!res.ok) {
    const err = new Error(data.message || `Upload failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function blockUser(userId) {
  return apiRequest(`/users/${encodeURIComponent(userId)}/block`, { method: "POST" });
}

export async function unblockUser(userId) {
  return apiRequest(`/users/${encodeURIComponent(userId)}/block`, { method: "DELETE" });
}

export async function getBlockedUsers() {
  return apiRequest("/me/blocked");
}

export async function requestPhoneChangeOtp(phoneNumber) {
  return apiRequest("/me/phone/request-otp", {
    method: "POST",
    body: JSON.stringify({ phoneNumber }),
  });
}

export async function verifyPhoneChangeOtp(phoneNumber, otp) {
  return apiRequest("/me/phone/verify-otp", {
    method: "POST",
    body: JSON.stringify({ phoneNumber, otp }),
  });
}

export async function logoutAllDevices() {
  return apiRequest("/me/logout-all", { method: "POST" });
}

export async function deleteAccount(payload) {
  return apiRequest("/me", {
    method: "DELETE",
    body: JSON.stringify(payload || {}),
  });
}

export async function requestDeleteOtp(phoneNumber) {
  return apiRequest("/me/delete/request-otp", {
    method: "POST",
    body: JSON.stringify({ phoneNumber }),
  });
}

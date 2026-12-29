import {
  API_URL,
  apiRequest,
  getAuthHeaders,
  getUploadErrorMessage,
  parseUploadResponse,
  uploadWithProgress,
} from "./api";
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
    const imageFile =
      imageBlob instanceof File
        ? imageBlob
        : new File([imageBlob], "profile.jpg", { type: "image/jpeg" });
    formData.append("picture", imageFile);
  } else {
    formData.append("picture", {
      uri: imageUri,
      name: "profile.jpg",
      type: "image/jpeg",
    });
  }

  let data;
  if (Platform.OS === "web") {
    const headers = await getAuthHeaders();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60_000);
    let res;
    try {
      res = await fetch(`${API_URL}/me/profile-picture`, {
        method: "POST",
        headers,
        body: formData,
        signal: controller.signal,
      });
      const text = await res.text();
      data = parseUploadResponse(text);
      if (!res.ok) {
        const error = new Error(getUploadErrorMessage(res.status, data));
        error.status = res.status;
        error.data = data;
        throw error;
      }
    } catch (error) {
      if (error?.name === "AbortError") {
        const timeoutError = new Error(
          "Photo upload timed out. Please try again.",
        );
        timeoutError.code = "UPLOAD_TIMEOUT";
        throw timeoutError;
      }
      if (error?.status) throw error;
      throw new Error(
        "Could not upload your photo. Check your connection and try again.",
      );
    } finally {
      clearTimeout(timeoutId);
    }
  } else {
    const result = await uploadWithProgress(
      formData,
      undefined,
      undefined,
      "/me/profile-picture",
    );
    data = result.data || {};
  }

  if (data.success === false) {
    throw new Error(
      data.message || "The server could not save your profile photo.",
    );
  }

  const profilePic =
    data.profilePic || data.imageUrl || data.settings?.profilePic;
  if (typeof profilePic !== "string" || !profilePic.trim()) {
    throw new Error(
      data.message || "The server did not return the saved profile photo.",
    );
  }

  return {
    ...data,
    profilePic,
    settings: data.settings
      ? { ...data.settings, profilePic }
      : data.settings,
  };
}

export async function blockUser(userId) {
  return apiRequest(`/users/${encodeURIComponent(userId)}/block`, {
    method: "POST",
  });
}

export async function unblockUser(userId) {
  return apiRequest(`/users/${encodeURIComponent(userId)}/block`, {
    method: "DELETE",
  });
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

import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { unregisterCurrentDeviceForPush } from "./notifications";

const API_URL = Constants.expoConfig.extra.API_URL;
const authStateListeners = new Set();

export { API_URL };

export function subscribeToAuthState(listener) {
  authStateListeners.add(listener);
  return () => authStateListeners.delete(listener);
}

export function notifyAuthStateChanged(userId) {
  authStateListeners.forEach((listener) => listener(userId));
}

export function isAuthError(err) {
  if (!err) return false;
  if (err.status === 401) return true;
  if (err.status === 403) return false;

  const msg = (err.message || "").toLowerCase();
  return (
    msg.includes("invalid token") ||
    msg.includes("unauthorized") ||
    msg.includes("session expired") ||
    msg.includes("no token")
  );
}

export function getUploadErrorMessage(status, data) {
  if (status === 401) return "Your session has expired. Please sign in again.";
  if (status === 413) return "The selected file is too large.";
  if (status === 415) return "This file type is not supported.";
  if (status >= 500) return "The server could not process the file. Please try again.";

  const message = typeof data?.message === "string" ? data.message.trim() : "";
  if (message && !/^</.test(message) && message.length <= 240) return message;
  return `Upload failed${status ? ` (${status})` : ""}. Please try again.`;
}

export function parseUploadResponse(text) {
  if (!text) return {};

  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export async function clearAuth() {
  try {
    await unregisterCurrentDeviceForPush(API_URL);
  } catch (error) {
    console.warn("Push token removal during logout failed:", error.message);
  }

  await AsyncStorage.multiRemove([
    "token",
    "userToken",
    "userId",
    "phoneNumber",
    "pushToken",
  ]);
  authStateListeners.forEach((listener) => listener(null));
}

export async function getAuthToken() {
  return (
    (await AsyncStorage.getItem("token")) ||
    (await AsyncStorage.getItem("userToken"))
  );
}

export async function getAuthHeaders() {
  const token = await getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function getUserId() {
  return await AsyncStorage.getItem("userId");
}

const DEFAULT_TIMEOUT = 60000;

export async function apiRequest(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(await getAuthHeaders()),
    ...(options.headers || {}),
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, options.timeout ?? DEFAULT_TIMEOUT);

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Request timed out. Please check your connection and try again.");
    }
    throw new Error("Network error. Please check your connection and try again.");
  } finally {
    clearTimeout(timeoutId);
  }

  let data;
  try {
    data = await res.json();
  } catch {
    data = {};
  }

  if (!res.ok) {
    const error = new Error(data.message || `Request failed with ${res.status}`);
    error.status = res.status;
    error.data = data;
    error.isAuthError = res.status === 401;
    throw error;
  }

  return data;
}

export function getThumbnailUrl(originalUrl) {
  if (!originalUrl) return null;
  return originalUrl.replace(/\.(mp4|mov|webm)$/i, "_thumb.jpg");
}

export async function uploadWithProgress(
  formData,
  onProgress,
  cancelRef,
  path = "/videos",
  timeout = DEFAULT_TIMEOUT,
) {
  const token = await getAuthToken();

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;

    const clearCancelRef = () => {
      if (cancelRef && cancelRef.current === xhr) cancelRef.current = null;
    };
    const settle = (callback, value) => {
      if (settled) return;
      settled = true;
      clearCancelRef();
      callback(value);
    };

    if (cancelRef && typeof cancelRef === "object") {
      cancelRef.current = xhr;
    }

    if (typeof onProgress === "function") {
      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) {
          onProgress((event.loaded / event.total) * 100);
        }
      });
    }

    xhr.addEventListener("load", () => {
      const responseData = parseUploadResponse(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300) {
        settle(resolve, { status: xhr.status, data: responseData });
        return;
      }

      const error = new Error(getUploadErrorMessage(xhr.status, responseData));
      error.status = xhr.status;
      error.data = responseData;
      settle(reject, error);
    });

    xhr.addEventListener("error", () => {
      const error = new Error("Network error during upload");
      settle(reject, error);
    });

    xhr.addEventListener("abort", () => {
      const error = new Error("Upload was aborted");
      error.code = "UPLOAD_ABORTED";
      settle(reject, error);
    });

    xhr.addEventListener("timeout", () => {
      const error = new Error("Upload timed out. Please try again.");
      error.code = "UPLOAD_TIMEOUT";
      settle(reject, error);
    });

    xhr.open("POST", `${API_URL}${path}`);
    xhr.timeout = timeout;
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.send(formData);
  });
}

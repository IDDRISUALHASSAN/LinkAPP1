import { io } from "socket.io-client";
import Constants from "expo-constants";
import { getAuthToken } from "./api";

const API_URL = Constants.expoConfig.extra.API_URL;
const ACK_TIMEOUT_MS = 12000;

let socket = null;
let socketUserId = null;
const activeGroupIds = new Set();
const listeners = new Map();

function notify(event, payload) {
  const callbacks = listeners.get(event) || new Set();
  Array.from(callbacks).forEach((callback) => callback(payload));
}

function bindForwardedEvents(activeSocket) {
  [
    "group:message:new",
    "group:message:deleted",
    "group:typing:update",
    "group:read:update",
    "group:message:reaction:update",
    "group:access:revoked",
    "group:error",
  ].forEach((event) => {
    activeSocket.on(event, (payload) => {
      if (socket === activeSocket) notify(event, payload);
    });
  });
}

function waitForConnection(target, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      const error = new Error("Group chat is not connected.");
      error.code = "GROUP_SOCKET_DISCONNECTED";
      reject(error);
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      target.off("connect", onConnect);
      target.off("disconnect", onDisconnect);
      target.off("connect_error", onError);
    };
    const onConnect = () => { cleanup(); resolve(); };
    const onDisconnect = () => { cleanup(); const error = new Error("Group chat is not connected."); error.code = "GROUP_SOCKET_DISCONNECTED"; reject(error); };
    const onError = (socketError) => { cleanup(); reject(socketError || new Error("Group chat connection failed.")); };
    target.on("connect", onConnect);
    target.on("disconnect", onDisconnect);
    target.on("connect_error", onError);
  });
}

async function emitWithAck(event, payload) {
  if (!socket) {
    const error = new Error("Group chat is not connected.");
    error.code = "GROUP_SOCKET_DISCONNECTED";
    throw error;
  }
  if (!socket.connected) {
    await waitForConnection(socket, ACK_TIMEOUT_MS);
  }
  if (!socket.connected) {
    const error = new Error("Group chat is not connected.");
    error.code = "GROUP_SOCKET_DISCONNECTED";
    throw error;
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const error = new Error("Group chat request timed out.");
      error.code = "GROUP_SOCKET_TIMEOUT";
      reject(error);
    }, ACK_TIMEOUT_MS);

    socket.emit(event, payload, (response = {}) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (response.ok === false) {
        const error = new Error(response.message || "Group chat request failed.");
        error.code = response.code;
        error.data = response;
        reject(error);
        return;
      }
      resolve(response);
    });
  });
}

export function initGroupSocket(userId) {
  const normalizedUserId = userId ? String(userId) : "";
  if (!normalizedUserId) return null;
  if (socket && socketUserId === normalizedUserId) {
    if (!socket.connected) socket.connect();
    return socket;
  }

  disconnectGroupSocket();
  socketUserId = normalizedUserId;
  const activeSocket = io(API_URL, {
    transports: ["websocket"],
    auth: async (callback) => {
      try {
        callback({ token: await getAuthToken() });
      } catch (error) {
        console.error("Could not read auth token for group socket:", error);
        callback({ token: null });
      }
    },
  });
  socket = activeSocket;
  bindForwardedEvents(activeSocket);

  activeSocket.on("connect", async () => {
    if (socket !== activeSocket) return;
    for (const groupId of activeGroupIds) {
      try {
        await emitWithAck("group:join", { groupId });
      } catch (error) {
        notify("group:join:error", { groupId, error });
      }
    }
    notify("group:connection", { status: "connected" });
  });
  activeSocket.on("disconnect", () => {
    if (socket === activeSocket) notify("group:connection", { status: "disconnected" });
  });
  activeSocket.on("connect_error", (error) => {
    if (socket === activeSocket) notify("group:connection", { status: "error", error });
  });

  return activeSocket;
}

export function subscribeGroupEvent(event, callback) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  const callbacks = listeners.get(event);
  callbacks.add(callback);
  return () => callbacks.delete(callback);
}

export async function joinGroupSocket(groupId) {
  const id = String(groupId || "");
  if (!id) throw new Error("Group ID is required.");
  activeGroupIds.add(id);
  if (!socket?.connected) return { ok: true, pending: true, groupId: id };
  return emitWithAck("group:join", { groupId: id });
}

export async function leaveGroupSocket(groupId) {
  const id = String(groupId || "");
  activeGroupIds.delete(id);
  if (!socket?.connected) return { ok: true, groupId: id };
  try {
    return await emitWithAck("group:leave", { groupId: id });
  } finally {
    activeGroupIds.delete(id);
  }
}

export function loadGroupHistory(groupId, options = {}) {
  return emitWithAck("group:history", { groupId, ...options });
}

export function sendGroupMessage(payload) {
  return emitWithAck("group:message:send", payload);
}

export function markGroupRead(groupId, messageId) {
  return emitWithAck("group:read", { groupId, messageId });
}

export function reactToGroupMessage(groupId, messageId, emoji) {
  return emitWithAck("group:message:reaction", { groupId, messageId, emoji });
}

export function deleteGroupMessage(groupId, messageId) {
  return emitWithAck("group:message:delete", { groupId, messageId });
}

export function setGroupTyping(groupId, isTyping) {
  if (!socket?.connected) return false;
  socket.emit("group:typing", { groupId, isTyping: Boolean(isTyping) });
  return true;
}

export function getGroupSocket() {
  return socket;
}

export function disconnectGroupSocket() {
  activeGroupIds.clear();
  if (socket) socket.disconnect();
  socket = null;
  socketUserId = null;
}

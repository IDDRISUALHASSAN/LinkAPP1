import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { apiRequest } from "./api";

let unreadCount = 0;
const listeners = new Set();
let refreshSequence = 0;

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

function setUnreadCount(count) {
  unreadCount = Math.max(0, Number(count) || 0);
  notifyListeners();
}

export function resetUnreadChats() {
  refreshSequence += 1;
  setUnreadCount(0);
}

export async function refreshUnreadChats() {
  const sequence = ++refreshSequence;
  const storedPhone = await AsyncStorage.getItem("phoneNumber");
  let phoneNumber = storedPhone;
  if (storedPhone) {
    try {
      phoneNumber = JSON.parse(storedPhone);
    } catch {
      phoneNumber = storedPhone;
    }
  }

  if (!phoneNumber) {
    setUnreadCount(0);
    return 0;
  }

  const response = await apiRequest(
    `/conversations/${encodeURIComponent(phoneNumber)}`,
  );
  const conversations = Array.isArray(response.conversations)
    ? response.conversations
    : [];
  const count = conversations.reduce(
    (total, conversation) => total + (Number(conversation.unreadCount) || 0),
    0,
  );

  if (sequence === refreshSequence) setUnreadCount(count);
  return count;
}

export function useUnreadChats() {
  const [count, setCount] = useState(unreadCount);

  useEffect(() => {
    const update = () => setCount(unreadCount);
    listeners.add(update);
    return () => listeners.delete(update);
  }, []);

  return count;
}

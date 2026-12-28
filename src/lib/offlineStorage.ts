import AsyncStorage from "@react-native-async-storage/async-storage";

const CACHE_PREFIX = "hris_cache_v1:";
const LEAVE_QUEUE_PREFIX = "hris_leave_queue_v1:";

export interface QueuedLeaveRequest {
  id: string;
  userId: string;
  type: string;
  start_date: string;
  end_date: string;
  reason: string;
  createdAt: string;
}

export function generateClientUuid(): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }

  // RFC 4122 v4 fallback for runtimes without crypto.randomUUID.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const value = char === "x" ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function isNetworkError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  return /network request failed|failed to fetch|networkerror|fetch failed|timed out|offline|unable to resolve host/i.test(
    message,
  );
}

export async function readCache<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function writeCache<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore cache write errors so main flows continue working.
  }
}

export async function removeCache(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(`${CACHE_PREFIX}${key}`);
  } catch {
    // Ignore cache removal errors.
  }
}

export async function getQueuedLeaveRequests(
  userId: string,
): Promise<QueuedLeaveRequest[]> {
  try {
    const raw = await AsyncStorage.getItem(`${LEAVE_QUEUE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedLeaveRequest[]) : [];
  } catch {
    return [];
  }
}

export async function enqueueLeaveRequest(
  item: QueuedLeaveRequest,
): Promise<QueuedLeaveRequest[]> {
  const current = await getQueuedLeaveRequests(item.userId);
  const next = [item, ...current.filter((entry) => entry.id !== item.id)];
  await AsyncStorage.setItem(
    `${LEAVE_QUEUE_PREFIX}${item.userId}`,
    JSON.stringify(next),
  );
  return next;
}

export async function removeQueuedLeaveRequest(
  userId: string,
  id: string,
): Promise<QueuedLeaveRequest[]> {
  const current = await getQueuedLeaveRequests(userId);
  const next = current.filter((entry) => entry.id !== id);
  await AsyncStorage.setItem(
    `${LEAVE_QUEUE_PREFIX}${userId}`,
    JSON.stringify(next),
  );
  return next;
}

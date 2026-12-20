// Client-side watch history: playback progress per episode and the last episode per content.
// Stored in localStorage so it works for anonymous visitors; every access is guarded because
// storage can be unavailable (private mode, quota) and playback must keep working regardless.

import type { ContentType } from "@/lib/content";

export type Progress = { time: number; duration: number; at: number };

// Enough to render the history list without refetching each content.
export type HistorySnapshot = {
  type: ContentType;
  title: string;
  author: string | null;
  coverKey: string | null;
  itemTitle: string;
  itemCount: number;
};
type History = { itemId: string; at: number; snapshot?: HistorySnapshot };
export type HistoryEntry = Required<History> & { contentId: string };

const PROGRESS_KEY = "kineoir:progress";
const HISTORY_KEY = "kineoir:history";
const PREFS_KEY = "kineoir:player";
const MAX_ENTRIES = 300;

function read<T>(key: string): Record<string, T> {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function write<T extends { at: number }>(key: string, map: Record<string, T>) {
  const entries = Object.entries(map);
  const kept =
    entries.length > MAX_ENTRIES
      ? Object.fromEntries(
          entries.toSorted(([, a], [, b]) => b.at - a.at).slice(0, MAX_ENTRIES),
        )
      : map;
  try {
    localStorage.setItem(key, JSON.stringify(kept));
  } catch {
    // Storage unavailable: skip persistence.
  }
}

export const getProgress = (itemId: string): Progress | undefined =>
  read<Progress>(PROGRESS_KEY)[itemId];

export const getAllProgress = () => read<Progress>(PROGRESS_KEY);

export function saveProgress(itemId: string, time: number, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) return;
  const map = read<Progress>(PROGRESS_KEY);
  map[itemId] = { time, duration, at: Date.now() };
  write(PROGRESS_KEY, map);
}

/** Within the last few seconds (credits), an episode counts as finished. */
export const isFinished = (progress: Progress | undefined) =>
  !!progress && progress.time >= progress.duration - 10;

/** Where to resume, or `undefined` to start from the beginning. */
export function resumeTime(itemId: string) {
  const progress = getProgress(itemId);
  if (!progress || progress.time < 5 || isFinished(progress)) return undefined;
  return progress.time;
}

export const getHistory = (contentId: string): History | undefined =>
  read<History>(HISTORY_KEY)[contentId];

export function saveHistory(
  contentId: string,
  itemId: string,
  snapshot?: HistorySnapshot,
) {
  const map = read<History>(HISTORY_KEY);
  map[contentId] = {
    itemId,
    at: Date.now(),
    snapshot: snapshot ?? map[contentId]?.snapshot,
  };
  write(HISTORY_KEY, map);
}

/** Most recent first; entries saved before snapshots existed are skipped. */
export const getHistoryList = (): HistoryEntry[] =>
  Object.entries(read<History>(HISTORY_KEY))
    .filter(
      (entry): entry is [string, Required<History>] => !!entry[1].snapshot,
    )
    .map(([contentId, entry]) => ({ ...entry, contentId }))
    .toSorted((a, b) => b.at - a.at);

export function removeHistory(contentId: string) {
  const map = read<History>(HISTORY_KEY);
  delete map[contentId];
  write(HISTORY_KEY, map);
}

export function clearHistory() {
  write(HISTORY_KEY, {});
}

type PlayerPrefs = {
  volume?: number;
  muted?: boolean;
  rate?: number;
  autoNext?: boolean;
};

export function getPlayerPrefs(): PlayerPrefs {
  try {
    const value = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

export function savePlayerPrefs(patch: PlayerPrefs) {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({ ...getPlayerPrefs(), ...patch }),
    );
  } catch {
    // Storage unavailable: skip persistence.
  }
}

export function formatTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

const relative = new Intl.RelativeTimeFormat("zh-CN", { numeric: "auto" });
const steps = [
  [60, "second"],
  [60, "minute"],
  [24, "hour"],
  [30, "day"],
] as const;

export function formatRelative(value: Date | string | number) {
  const date = new Date(value);
  let delta = (date.getTime() - Date.now()) / 1000;
  if (Math.abs(delta) < 60) return "刚刚";
  for (const [size, unit] of steps) {
    if (Math.abs(delta) < size) return relative.format(Math.round(delta), unit);
    delta /= size;
  }
  return date.toLocaleDateString("zh-CN");
}

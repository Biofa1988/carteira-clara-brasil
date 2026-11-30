import { useSyncExternalStore } from "react";

/** Dividend yield the user wants to be paid (percent a year) for the price-ceiling column. */
export const TARGET_YIELD_OPTIONS = [6, 7, 8, 9, 10, 11, 12] as const;
export const DEFAULT_TARGET_YIELD = 8;

const STORAGE_KEY = "trackfii:target-yield";
const listeners = new Set<() => void>();
let cached: number | null = null;

function isOption(v: number): boolean {
  return Number.isFinite(v) && v >= 1 && v <= 30;
}

function read(): number {
  if (typeof window === "undefined") return DEFAULT_TARGET_YIELD;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const n = raw == null ? NaN : Number(raw.replace(",", "."));
    return isOption(n) ? n : DEFAULT_TARGET_YIELD;
  } catch {
    return DEFAULT_TARGET_YIELD;
  }
}

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1 && typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY) return;
  cached = read();
  emit();
}

function getSnapshot(): number {
  if (cached == null) cached = read();
  return cached;
}

export function setTargetYield(value: number) {
  if (!isOption(value)) return;
  cached = value;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // Storage can be blocked (private mode); the value still applies for this session.
  }
  emit();
}

export function useTargetYield(): number {
  return useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_TARGET_YIELD);
}

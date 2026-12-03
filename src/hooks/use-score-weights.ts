import { useSyncExternalStore } from "react";
import { DEFAULT_SCORE_WEIGHTS, type ScoreWeightConfig } from "@/lib/fii";

const STORAGE_KEY = "trackfii:radar-score-weights";
const listeners = new Set<() => void>();
let cached: ScoreWeightConfig | null = null;

function sanitize(raw: unknown): ScoreWeightConfig {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_SCORE_WEIGHTS };
  for (const k of Object.keys(DEFAULT_SCORE_WEIGHTS) as Array<keyof ScoreWeightConfig>) {
    const v = Number(obj[k]);
    if (Number.isFinite(v) && v >= 0) out[k] = v;
  }
  const total = Object.values(out).reduce((s, v) => s + v, 0);
  if (total <= 0) return { ...DEFAULT_SCORE_WEIGHTS };
  return out;
}

function read(): ScoreWeightConfig {
  if (typeof window === "undefined") return { ...DEFAULT_SCORE_WEIGHTS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SCORE_WEIGHTS };
    return sanitize(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SCORE_WEIGHTS };
  }
}

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1 && typeof window !== "undefined")
    window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined")
      window.removeEventListener("storage", onStorage);
  };
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY) return;
  cached = read();
  emit();
}

function getSnapshot(): ScoreWeightConfig {
  if (cached == null) cached = read();
  return cached;
}

export function setScoreWeights(weights: ScoreWeightConfig) {
  cached = sanitize(weights);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
  } catch {
    // Storage can be blocked; value still applies for this session.
  }
  emit();
}

export function resetScoreWeights() {
  cached = { ...DEFAULT_SCORE_WEIGHTS };
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  emit();
}

export function useScoreWeights(): ScoreWeightConfig {
  return useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_SCORE_WEIGHTS);
}

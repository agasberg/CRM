"use client";
/**
 * Besøgstur (fase 16): the stops are kept in this browser (localStorage), so
 * the tour survives moving between pages and closing the app. Nothing about
 * the tour is stored on the server until visits are planned.
 */
import { useSyncExternalStore } from "react";
import { TOUR_MAX, type TourStop } from "@/domain/geo/tour";

const KEY = "crm-besoegstur";
const listeners = new Set<() => void>();
const EMPTY: TourStop[] = [];
let cache: { raw: string | null; stops: TourStop[] } = { raw: null, stops: EMPTY };

function read(): TourStop[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return cache.stops; // private mode: keep the tour in memory only
  }
  if (raw === cache.raw) return cache.stops;
  let stops: TourStop[] = EMPTY;
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      stops = parsed
        .filter((s) => s && typeof s.id === "string" && Number.isFinite(s.latitude) && Number.isFinite(s.longitude))
        .slice(0, TOUR_MAX)
        .map((s) => ({ id: s.id, name: String(s.name ?? ""), details: String(s.details ?? ""), address: String(s.address ?? ""), latitude: s.latitude, longitude: s.longitude }));
    }
  } catch {
    stops = EMPTY;
  }
  cache = { raw, stops };
  return stops;
}

function write(stops: TourStop[]) {
  const raw = JSON.stringify(stops);
  cache = { raw, stops };
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    // private mode: in memory only
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const tour = {
  get: read,
  /** False when the tour is already full. */
  add(stop: TourStop): boolean {
    const stops = read();
    if (stops.some((s) => s.id === stop.id)) return true;
    if (stops.length >= TOUR_MAX) return false;
    write([...stops, stop]);
    return true;
  },
  remove(id: string) {
    write(read().filter((s) => s.id !== id));
  },
  move(id: string, by: -1 | 1) {
    const stops = [...read()];
    const i = stops.findIndex((s) => s.id === id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= stops.length) return;
    [stops[i], stops[j]] = [stops[j], stops[i]];
    write(stops);
  },
  set(stops: TourStop[]) {
    write(stops.slice(0, TOUR_MAX));
  },
  clear() {
    write([]);
  },
};

/** The current tour; updates when it changes (also in other tabs). */
export function useTour(): TourStop[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

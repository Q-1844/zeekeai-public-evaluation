import { clamp } from "./math.js?v=4";

export const RAIN_CONTROLS = {
  contrast: [.70, 1.85],
  density: [.52, 1],
  length: [.48, 1.32],
  mist: [.30, 1.48]
};

export const RAIN_PRESETS = {
  soft: { contrast: .91, density: .78, length: 1.10, mist: 1.26 },
  balanced: { contrast: 1.32, density: .94, length: .83, mist: .90 },
  clear: { contrast: 1.66, density: 1, length: .62, mist: .56 }
};

export const DEFAULT_TUNING = RAIN_PRESETS.balanced;

export function rainTuning(value) {
  return Object.fromEntries(Object.entries(RAIN_CONTROLS).map(([key, [min, max]]) => {
    const level = value?.[key];
    return [key, Number.isFinite(level) ? clamp(level, min, max) : DEFAULT_TUNING[key]];
  }));
}

export function residentMode(value) {
  return value === "still" || value === "hidden" ? value : "live";
}

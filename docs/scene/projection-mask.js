import { clamp } from "./math.js?v=4";

export const LIGHT_SHAPES = ["heart", "half", "crescent", "ring", "spark", "ridge", "text"];
export const LIGHT_TRANSITION_MS = 780;

export function lightWeights(shape) {
  const weights = new Float32Array(LIGHT_SHAPES.length);
  weights[Math.max(0, LIGHT_SHAPES.indexOf(shape))] = 1;
  return weights;
}

export class LightTransition {
  constructor(shape) {
    this.shape = shape;
    this.to = lightWeights(shape);
    this.from = this.to.slice();
    this.current = this.to.slice();
    this.started = -Infinity;
  }

  select(shape, now, instant = false) {
    if (shape === this.shape && !instant) return;
    this.from.set(this.sample(now));
    this.to = lightWeights(shape);
    this.shape = shape;
    this.started = instant ? -Infinity : now;
  }

  sample(now) {
    const elapsed = clamp((now - this.started) / LIGHT_TRANSITION_MS, 0, 1);
    if (elapsed === 1) return this.to;
    const eased = elapsed * elapsed * (3 - 2 * elapsed);
    for (let i = 0; i < this.current.length; i++) {
      this.current[i] = this.from[i] + (this.to[i] - this.from[i]) * eased;
    }
    return this.current;
  }
}

export const DEFAULT_PROJECTION = { shape: "heart", size: 1.18, text: "雨中实验室", fire: false };
export const lightWidth = 6.15;
export const lightHeight = 3.7;
export const lightCenter = 7.65;
export const halfOffset = -1.35;

export function projectionSettings(value = {}) {
  value ??= {};
  const size = Number.isFinite(value.size) ? clamp(value.size, .70, 1.80) : DEFAULT_PROJECTION.size;
  return {
    shape: LIGHT_SHAPES.includes(value.shape) ? value.shape : "heart",
    size,
    text: typeof value.text === "string" ? Array.from(value.text.trim()).slice(0, 16).join("") : DEFAULT_PROJECTION.text,
    fire: value.fire === true
  };
}

export function paintTextMask(canvas, text, readPixels = false) {
  const ctx = canvas.getContext("2d", { willReadFrequently: readPixels });
  if (!ctx) return null;
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  if (!text) return null;
  ctx.font = '750 120px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.min(9.0, 6.0 + text.length * .42);
  const metrics = ctx.measureText(text);
  const y = (height + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
  ctx.strokeText(text, width / 2, y, width - 36);
  ctx.fillText(text, width / 2, y, width - 36);
  return readPixels ? ctx.getImageData(0, 0, width, height) : null;
}

export function textCoverage(pixels, u, v) {
  if (!pixels || u <= 0 || u >= 1 || v <= 0 || v >= 1) return 0;
  const x = Math.floor(u * pixels.width);
  const y = Math.floor((1 - v) * pixels.height);
  return pixels.data[(y * pixels.width + x) * 4 + 3] / 255;
}

export function viewSetup(width, height) {
  const portrait = width < height;
  return {
    distance: portrait ? 22.8 + Math.min(12, (height / width - 1) * 12) : 22.8,
    aim: portrait ? 2.15 : 1.36,
    height: 5.8,
    fov: portrait ? 54 : 42,
    fire: portrait ? [7.0, -14.7] : [10.75, -12.7]
  };
}

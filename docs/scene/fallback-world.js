import { makeRainData } from "./rain-data.js?v=7";
import { heartPosition, heartTurn, makeCurtainData } from "./curtain-data.js?v=7";
import { clamp, seeded, TAU } from "./math.js?v=4";

function sampleDrops(rain, count) {
  const random = seeded(90521);
  return Array.from({ length: count }, () => {
    const index = Math.floor(random() * rain.count);
    const location = index * 3;
    const motion = index * 4;
    return {
      x: rain.locations[location], z: rain.locations[location + 1], phase: rain.locations[location + 2],
      roof: rain.fall[motion], rate: rain.fall[motion + 1], length: rain.fall[motion + 2],
      floor: rain.floor?.[index] ?? 0, seed: rain.appearance[index * 2 + 1]
    };
  });
}

// Canvas 2D keeps the three compositions and their fixed camera when WebGL2
// cannot start. The pane uses small highlights and shadows on this path.
export class FallbackWorld {
  constructor(canvas, compact) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", {alpha: false});
    this.compact = compact;
    this.intensity = .85;
    const random = seeded(29466);
    this.pane = Array.from({length: compact ? 100 : 190}, (_, index) => ({
      x: random(), y: random(), radius: .8 + random() ** 2 * 2.9, speed: index % 18 === 0 ? .034 + random() * .029 : 0
    }));
  }

  setMode(mode) {
    this.mode = mode;
    if (mode !== "curtain" && !this.wide) {
      this.wide = sampleDrops(makeRainData(true), this.compact ? 650 : 1200);
    }
    if (mode !== "wide" && !this.heart) {
      this.heart = sampleDrops(makeCurtainData(true), this.compact ? 1750 : 3650);
    }
  }

  resize(width, height) {
    if (!this.ctx) return;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const ratio = Math.min(devicePixelRatio || 1, this.compact ? 1 : 1.25);
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  setIntensity(value) {
    this.intensity = clamp(value, .22, 1.2);
  }

  render(time) {
    const { ctx, width, height } = this;
    if (!ctx || !width || !height) return;
    if (!this.mode) this.setMode("curtain");
    const portrait = width / height < 1;
    const fov = portrait ? 54 : 42;
    const camera = portrait ? 18.6 + Math.min(12, (height / width - 1) * 12) : 18.6;
    const focal = height / (2 * Math.tan(fov * Math.PI / 360));
    const project = (x, y, z) => {
      const scale = focal / Math.max(1, camera - z);
      return [width * .5 + (x - .45) * scale, height * .425 + (5.35 - y) * scale, scale];
    };
    const [floorX, floorY, scale] = project(heartPosition[0], 0, heartPosition[1]);
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#060809");
    sky.addColorStop(.63, this.mode === "curtain" ? "#0a0d0f" : "#141b21");
    sky.addColorStop(1, "#080c10");
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(floorX, floorY);
    ctx.scale(scale * 9, height * .071);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, "rgba(135,153,164,.32)");
    glow.addColorStop(1, "rgba(72,94,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();

    ctx.globalCompositeOperation = "screen";
    if (this.mode !== "wide") this.paintRain(this.heart, time, project, true, 1);
    if (this.mode !== "curtain") this.paintRain(this.wide, time, project, false, this.mode === "mixed" ? .46 : 1);

    ctx.globalCompositeOperation = "source-over";
    for (const bead of this.pane) {
      const x = bead.x * width;
      const y = ((bead.y + time * bead.speed) % 1) * height;
      const r = bead.radius;
      ctx.fillStyle = "#04090c81";
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (bead.speed ? 1.7 : 1.09), 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "#b7cfde42";
      ctx.lineWidth = .65;
      ctx.beginPath();
      ctx.ellipse(x - .1, y - .15, r * .79, r * 1.03, 0, 3.45, 4.96);
      ctx.stroke();
    }
  }

  paintRain(drops, time, project, heart, strength) {
    const ctx = this.ctx;
    const turn = heart ? time * heartTurn + .14 : 0;
    const sin = Math.sin(turn), cos = Math.cos(turn);
    const layers = [[], [], []];
    const slope = heart ? .003 : .039;
    for (const drop of drops) {
      const phase = (drop.phase + time * drop.rate) % 1;
      const y = drop.roof - (drop.roof - drop.floor) * phase;
      const tail = Math.min(drop.roof, y + drop.length);
      const x = cos * drop.x + sin * drop.z + (heart ? heartPosition[0] : 0);
      const z = -sin * drop.x + cos * drop.z + (heart ? heartPosition[1] : 0);
      const start = project(x + y * slope, y, z);
      const end = project(x + tail * slope, tail, z);
      if (start[0] < -4 || start[0] > this.width + 4) continue;
      layers[Math.min(2, Math.floor(drop.seed * 3))].push([start, end]);
      if (!heart && phase < .09 && drop.seed > .86) {
        const [floorX, floorY, scale] = project(x, 0, z);
        const radius = (.09 + phase * 13) * scale;
        ctx.globalAlpha = strength * this.intensity * .33 * (1 - phase / .09);
        ctx.strokeStyle = "#aabdc8";
        ctx.lineWidth = .6;
        ctx.beginPath();
        ctx.ellipse(floorX, floorY, radius, Math.max(.35, radius * .19), 0, 0, TAU);
        ctx.stroke();
      }
    }

    const tint = heart ? "#d3d7da" : "#bbced8";
    for (let level = 0; level < layers.length; level++) {
      const alpha = strength * this.intensity * (.13 + .08 * level);
      ctx.strokeStyle = tint;
      ctx.lineWidth = heart ? .73 : .69 + .14 * level;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      for (const [start, end] of layers[level]) {
        ctx.moveTo(start[0], start[1]);
        ctx.lineTo(end[0], end[1]);
      }
      ctx.stroke();
      ctx.globalAlpha = alpha * .82;
      ctx.beginPath();
      for (const [start, end] of layers[level]) {
        ctx.moveTo(start[0], start[1]);
        ctx.lineTo(start[0] + (end[0] - start[0]) * .29, start[1] + (end[1] - start[1]) * .29);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  dispose() {}
}

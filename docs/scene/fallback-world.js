import { makeRainData } from "./rain-data.js?v=8";
import { heartLight, heartPosition, makeCurtainData } from "./curtain-data.js?v=8";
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
      seed: rain.appearance[index * 2 + 1]
    };
  });
}

// Canvas 2D samples the same falling volume and fixed light when WebGL2 is unavailable.
export class FallbackWorld {
  constructor(canvas, compact) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", {alpha: false});
    this.compact = compact;
    this.intensity = { heart: 1.08, wide: .59 };
    this.wide = sampleDrops(makeRainData(true), compact ? 650 : 1200);
    this.heart = sampleDrops(makeCurtainData(false), compact ? 2550 : 4850);
    const random = seeded(29466);
    this.pane = Array.from({length: compact ? 100 : 190}, (_, index) => ({
      x: random(), y: random(), radius: .8 + random() ** 2 * 2.9, speed: index % 18 === 0 ? .034 + random() * .029 : 0
    }));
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

  setIntensity(layer, value) {
    this.intensity[layer] = clamp(value, 0, 1.2);
  }

  render(time) {
    const { ctx, width, height } = this;
    if (!ctx || !width || !height) return;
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
    sky.addColorStop(.63, "#101418");
    sky.addColorStop(1, "#080c10");
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(floorX, floorY);
    ctx.scale(scale * 10, height * .066);
    ctx.globalAlpha = Math.min(1, this.intensity.heart * .72);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, "rgba(135,153,164,.32)");
    glow.addColorStop(1, "rgba(72,94,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "screen";
    if (this.intensity.heart) this.paintRain(this.heart, time, project, true, this.intensity.heart);
    if (this.intensity.wide) this.paintRain(this.wide, time, project, false, this.intensity.wide);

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
    const layers = [[], [], [], [], []];
    const slope = heart ? .003 : .039;
    const originX = heart ? heartPosition[0] : 0;
    const originZ = heart ? heartPosition[1] : 0;
    for (const drop of drops) {
      if (drop.seed * .77 > strength + .08) continue;
      const phase = (drop.phase + time * drop.rate) % 1;
      const y = drop.roof * (1 - phase);
      const tail = Math.min(drop.roof, y + drop.length);
      const x = originX + drop.x + (heart ? .023 : .075) * Math.sin(drop.seed * 18 + time * .8);
      const z = originZ + drop.z;
      let start = project(x + y * slope, y, z);
      if (start[0] < -4 || start[0] > this.width + 4) continue;
      const steps = heart ? 3 : 1;
      for (let n = 0; n < steps; n++) {
        const from = y + (tail - y) * n / steps;
        const next = y + (tail - y) * (n + 1) / steps;
        const end = project(x + next * slope, next, z);
        const light = heart ? heartLight(drop.x, (from + next) / 2, drop.z) : .46 + drop.seed * .44;
        const level = Math.min(4, Math.floor(light * 4.5 * (1 - n * .11)));
        layers[level].push([start, end]);
        start = end;
      }
      if (phase < .09 && drop.seed > .79) {
        const [floorX, floorY, scale] = project(x, 0, z);
        const radius = (.09 + phase * 13) * scale;
        const light = heart ? heartLight(drop.x, 0, drop.z) : .38;
        ctx.globalAlpha = strength * light * (1 - phase / .09) * .58;
        ctx.strokeStyle = "#aabdc8";
        ctx.lineWidth = .6;
        ctx.beginPath();
        ctx.ellipse(floorX, floorY, radius, Math.max(.35, radius * .19), 0, 0, TAU);
        ctx.stroke();
      }
    }

    const intensity = heart ? [.065, .18, .30, .43, .65] : [.027, .055, .105, .18, .26];
    ctx.strokeStyle = heart ? "#d3d7da" : "#a5bac8";
    for (let level = 0; level < layers.length; level++) {
      ctx.lineWidth = .67 + .06 * level;
      ctx.globalAlpha = strength * intensity[level];
      ctx.beginPath();
      for (const [start, end] of layers[level]) {
        ctx.moveTo(start[0], start[1]);
        ctx.lineTo(end[0], end[1]);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  dispose() {}
}

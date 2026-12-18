import { makeRainData } from "./rain-data.js?v=8";
import { projectedLight, heartPosition, makeCurtainData } from "./curtain-data.js?v=11";
import { DEFAULT_TUNING } from "./rain-tuning.js?v=1";
import { clamp, seeded, TAU } from "./math.js?v=4";
import { DEFAULT_PROJECTION, LIGHT_SHAPES, lightWeights, paintTextMask, viewSetup } from "./projection-mask.js?v=11";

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
    this.projection = DEFAULT_PROJECTION;
    this.tuning = DEFAULT_TUNING;
    this.rainColor = "#a5bac8";
    this.projectionWeights = lightWeights(DEFAULT_PROJECTION.shape);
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

  setTuning(tuning) {
    this.tuning = tuning;
  }

  setProjection(settings) {
    this.projection = settings;
    this.projectionWeights = lightWeights(settings.shape);
    if (settings.shape === "text" && this.maskText !== settings.text) {
      if (!this.maskCanvas) {
        this.maskCanvas = document.createElement("canvas");
        this.maskCanvas.width = 768;
        this.maskCanvas.height = 192;
      }
      this.maskText = settings.text;
      this.maskPixels = paintTextMask(this.maskCanvas, settings.text, true);
    }
  }

  render(time, delta, instant, weights = this.projectionWeights) {
    const { ctx, width, height } = this;
    if (!ctx || !width || !height) return;
    const view = viewSetup(width, height);
    const angle = Math.atan2(view.height - view.aim, view.distance + 12);
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const focal = height / (2 * Math.tan(view.fov * Math.PI / 360));
    const project = (x, y, z) => {
      const distance = view.distance - z;
      const rise = y - view.height;
      const scale = focal / Math.max(1, distance * cos - rise * sin);
      return [width * .5 + (x - .45) * scale, height * .5 - (rise * cos + distance * sin) * scale, scale];
    };
    const [floorX, floorY, scale] = project(heartPosition[0], 0, heartPosition[1]);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    const sky=ctx.createLinearGradient(0,0,0,height);
    sky.addColorStop(0,"#060809");sky.addColorStop(.36,"#101418");sky.addColorStop(1,"#080c10");
    ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);

    ctx.save();
    ctx.translate(floorX, floorY);
    ctx.scale(scale * 10, height * .066);
    ctx.globalAlpha = Math.min(1, this.intensity.heart * .72 * this.tuning.mist);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, "rgba(135,153,164,.32)");
    glow.addColorStop(1, "rgba(72,94,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "screen";
    if (this.intensity.heart) {
      const shapes = LIGHT_SHAPES.map((shape, index) => [shape, weights[index]]).filter(([, weight]) => weight > .0001);
      this.paintRain(this.heart, time, project, this.intensity.heart, shapes, view.distance - heartPosition[1]);
    }
    if (this.projection.fire) this.paintFire(time, project(view.fire[0], 0, view.fire[1]));
    if (this.intensity.wide) this.paintRain(this.wide, time, project, this.intensity.wide);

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

  paintRain(drops, time, project, strength, shapes = null, eyeDistance = 38.6) {
    const heart = shapes !== null;
    const ctx = this.ctx;
    const layers = [[], [], [], [], []];
    const reflected = [[], [], [], [], []];
    const { size } = this.projection;
    const slope = heart ? .003 : .039;
    const originX = heart ? heartPosition[0] : 0;
    const originZ = heart ? heartPosition[1] : 0;
    const density = heart ? this.tuning.density : 1;
    const limit = Math.round(drops.length * density);
    const { length, contrast } = this.tuning;
    const textWeight = heart ? this.projectionWeights[LIGHT_SHAPES.indexOf("text")] : 0;
    for (let i = 0; i < limit; i++) {
      const drop = drops[i];
      if (drop.seed * .77 > strength + .08) continue;
      const phase = (drop.phase + time * drop.rate) % 1;
      const y = drop.roof * (1 - phase);
      const tail = Math.min(drop.roof, y + drop.length * (heart ? length * (1 - .33 * textWeight) : 1));
      const x = originX + drop.x + (heart ? .023 : .075) * Math.sin(drop.seed * 18 + time * .8);
      const z = originZ + drop.z;
      let start = project(x + y * slope, y, z);
      if (start[0] < -4 || start[0] > this.width + 4) continue;
      const steps = heart ? 3 : 1;
      for (let n = 0; n < steps; n++) {
        const from = y + (tail - y) * n / steps;
        const next = y + (tail - y) * (n + 1) / steps;
        const end = project(x + next * slope, next, z);
        const light = heart ? projectedLight(drop.x, (from + next) / 2, drop.z, size, shapes, this.maskPixels, contrast, eyeDistance) : (.46 + drop.seed * .44) *
          (1 - Math.min(.74,.41 + (contrast - 1) * .38) * Math.min(1,this.intensity.heart) * Math.exp(-(((drop.x - heartPosition[0]) / 10) ** 2) - ((y - 7.65) / 5.7) ** 2));
        const level = Math.min(4, Math.floor(light * 4.5 * (1 - n * .11)));
        layers[level].push([start, end]);
        if (heart && level >= 1) {
          const wave = Math.sin(from * 13 + z * .64 + time * 2.1) * 1.6;
          const mirrorStart = project(x + from * slope, -from, z);
          const mirrorEnd = project(x + next * slope, -next, z);
          mirrorStart[0] += wave;
          mirrorEnd[0] += wave;
          reflected[level].push([mirrorStart, mirrorEnd]);
        }
        start = end;
      }
      if (phase < .09 && drop.seed > .79) {
        const [floorX, floorY, scale] = project(x, 0, z);
        const radius = (.09 + phase * 13) * scale;
        const light = heart ? projectedLight(drop.x, 0, drop.z, size, shapes, this.maskPixels, contrast, eyeDistance) : .38;
        ctx.globalAlpha = strength * light * (1 - phase / .09) * .58;
        ctx.strokeStyle = "#aabdc8";
        ctx.lineWidth = .6;
        ctx.beginPath();
        ctx.ellipse(floorX, floorY, radius, Math.max(.35, radius * .19), 0, 0, TAU);
        ctx.stroke();
      }
    }

    const intensity = heart ? [.065, .18, .30, .43, .65] : [.027, .055, .105, .18, .26];
    ctx.strokeStyle = heart ? "#d3d7da" : this.rainColor;
    for (let level = 0; level < layers.length; level++) {
      ctx.lineWidth = .67 + .06 * level;
      ctx.globalAlpha = strength * intensity[level];
      ctx.beginPath();
      for (const [start, end] of layers[level]) {
        ctx.moveTo(start[0], start[1]);
        ctx.lineTo(end[0], end[1]);
      }
      ctx.stroke();
      ctx.globalAlpha = strength * intensity[level] * .42;
      ctx.beginPath();
      for (const [start, end] of reflected[level]) {
        ctx.moveTo(start[0], start[1]);
        ctx.lineTo(end[0], end[1]);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  paintFire(time, [x, y, scale]) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 2.6);
    glow.addColorStop(0, "#c9783e51");
    glow.addColorStop(1, "#c9783e00");
    ctx.save();
    ctx.scale(1, .40);
    ctx.fillStyle = glow;
    ctx.fillRect(-2.6, -2.6, 5.2, 5.2);
    ctx.restore();

    for (const direction of [-1, 1]) {
      ctx.save();
      ctx.scale(1, direction);
      ctx.globalAlpha = direction === 1 ? 1 : .39;
      for (let i = 0; i < 6; i++) {
        const tip = -1.28 - .72 * Math.sin(time * (4.1 + i * .27) + i * 1.27) ** 2 - i * .07;
        const lean = .32 * Math.sin(time * 2.4 + i * 3.1) + .19;
        const root = (i - 2.5) * .16;
        const warm = ctx.createLinearGradient(0, -.12, 0, tip);
        warm.addColorStop(0, i > 2 ? "#f4b878af" : "#e17d43af");
        warm.addColorStop(.64, "#e8622c76");
        warm.addColorStop(1, "#b1321500");
        ctx.fillStyle = warm;
        ctx.beginPath();
        ctx.moveTo(root - .29, -.10);
        ctx.bezierCurveTo(root - .6, tip * .57, root + lean, tip * .8, root + lean, tip);
        ctx.bezierCurveTo(root + .38, tip * .68, root + .45, tip * .27, root + .26, -.12);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  dispose() {}
}

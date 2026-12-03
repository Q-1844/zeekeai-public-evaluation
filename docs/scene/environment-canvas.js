import { ENVIRONMENTS, ENVIRONMENT_KEYS } from "./environment.js?v=1";
import { makeBackdrops } from "./environment-backdrops.js?v=1";

function colorMix(weights, pick) {
  const rgb = [0, 0, 0];
  for (const [index, key] of ENVIRONMENT_KEYS.entries()) {
    const hex = parseInt(pick(ENVIRONMENTS[key]).slice(1), 16);
    rgb[0] += (hex >> 16) * weights[index];
    rgb[1] += (hex >> 8 & 255) * weights[index];
    rgb[2] += (hex & 255) * weights[index];
  }
  return `rgb(${rgb.map(Math.round).join(",")})`;
}

function paintAurora(ctx, width, height, time, strength) {
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const horizon = height * .32;
  for (let layer = 0; layer < 2; layer++) {
    const center = horizon - height * (.071 + layer * .097);
    const span = height * .147;
    const shine = ctx.createLinearGradient(0, center - span, 0, center + span * .42);
    shine.addColorStop(0, "#58438100");
    shine.addColorStop(.47, "#437b8b70");
    shine.addColorStop(.80, "#63b99e92");
    shine.addColorStop(1, "#63b99e05");
    ctx.fillStyle = shine;
    for (const direction of [1,-1]) {
      ctx.save();
      ctx.translate(0,horizon * (1 - direction));
      ctx.scale(1,direction);
      ctx.globalAlpha = strength * (direction === 1 ? .80 : .26) / (1 + layer * .72);
      ctx.beginPath();
      ctx.moveTo(0, center - span);
      ctx.lineTo(width,center - span);
      for (let n = 48; n >= 0; n--) {
        const x = n / 48;
        const wave = Math.sin(x * 7.3 + time * .12 + layer) * .056
          + Math.sin(x * 14.4 - time * .09) * .025;
        ctx.lineTo(x * width, center + wave * height);
      }
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

export class CanvasEnvironment {
  constructor() {
    this.backdrops = new Map();
  }

  paint(ctx, width, height, project, time, weights) {
    const color = ctx.createLinearGradient(0,0,0,height);
    for (const [index, stop] of [0,.36,1].entries()) {
      color.addColorStop(stop,colorMix(weights, look => look.sky[index]));
    }
    ctx.fillStyle = color;
    ctx.fillRect(0,0,width,height);
    if (weights[3] > .001) paintAurora(ctx,width,height,time,weights[3]);

    for (const [i,key] of ENVIRONMENT_KEYS.entries()) {
      const weight = weights[i];
      if (i === 0 || weight <= .001) continue;
      if (!this.backdrops.has(key)) this.backdrops.set(key,makeBackdrops(key));
      for (const layer of this.backdrops.get(key)) {
        const x = width < height ? layer.portraitShift : 0;
        const [left, bottom, scale] = project(x - layer.width / 2,0,layer.z);
        const top = project(x,layer.height,layer.z)[1];
        ctx.save();
        ctx.globalAlpha = weight;
        ctx.drawImage(layer.canvas,left,top,layer.width*scale,bottom-top);
        ctx.translate(0,bottom + (bottom - top));
        ctx.scale(1,-1);
        ctx.globalAlpha = weight * .46;
        ctx.drawImage(layer.canvas,left + Math.sin(time * .5) * 1.2,0,layer.width*scale,bottom-top);
        ctx.restore();
      }
    }
    return colorMix(weights, look => look.fallbackRain);
  }
}

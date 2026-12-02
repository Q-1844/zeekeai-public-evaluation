import { CHANNELS, clamp, lerp, TAU, makeProjection, makeParticles, seeded, closestChannel } from "./studio-geometry.js?v=2";

const neutral = [141, 185, 195];
const color = (rgb, alpha) => `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${clamp(alpha,0,1)})`;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

/* Physical-looking 3D rain, expressed with a bounded two-dimensional drawing
   pipeline. Geometry and camera live in world space; every floor ring, drop,
   reflection and star is projected from that same coordinate system. */
export class StudioRenderer {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.width = 0;
    this.height = 0;
    this.yaw = this.targetYaw = -.17;
    this.tilt = this.targetTilt = 0;
    this.selected = new Set();
    this.hover = -1;
    this.running = false;
    this.activeLane = -1;
    this.progress = null;
    this.mode = "rain";
    this.power = CHANNELS.map(() => .44);
    this.pulses = [];
    this.time = 0;
    this.project = makeProjection(1, 1);
  }

  resize(width, height, dpr = 1) {
    width = Math.max(1, Math.round(width));
    height = Math.max(1, Math.round(height));
    const compact = width < 575;
    const ratio = Math.min(dpr || 1, compact ? 1.2 : 1.5);
    if (this.width === width && this.height === height && this.ratio === ratio) return false;
    this.width = width; this.height = height; this.ratio = ratio;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (this.compact !== compact || !this.data) {
      this.compact = compact;
      this.data = makeParticles(compact);
      this.rainGroups = CHANNELS.map((_, lane) => [0,1,2,3].map(tier => this.data.rain.filter(p => p.lane === lane && p.tier === tier)));
      this.starGroups = CHANNELS.map((_, lane) => [0,1,2,3].map(tier => this.data.stars.filter(p => p.lane === lane && p.tier === tier)));
      const rand = seeded(512);
      this.farStars = Array.from({length: compact ? 65 : 145}, () => ({ x: rand(), y: rand()*.75, size: .3 + rand()*.7, phase: rand() }));
    }
    return true;
  }

  setMode(mode) { this.mode = mode === "stars" ? "stars" : "rain"; }
  setSelected(ids) {
    const next = new Set(ids);
    CHANNELS.forEach((channel, lane) => {
      if (next.has(channel.id) && !this.selected.has(channel.id)) this.pulses.push({lane, born: this.time});
    });
    this.selected = next;
  }
  setHover(index) { this.hover = index; }
  setCamera(yaw, tilt) { this.targetYaw = clamp(yaw,-.58,.58); this.targetTilt = clamp(tilt,-.22,.22); }
  resetCamera() { this.setCamera(-.17,0); }
  channelAt(x, y) { return closestChannel(this.project, x, y, this.width, this.height); }

  paint(time = this.time, dt = 0, instant = false) {
    if (!this.width || !this.height || !this.data) return;
    this.time = time;
    const ease = instant ? 1 : 1 - Math.exp(-dt * 10);
    this.yaw = lerp(this.yaw, this.targetYaw, ease);
    this.tilt = lerp(this.tilt, this.targetTilt, ease);
    this.power = this.power.map((v, lane) => lerp(v, this.selected.has(CHANNELS[lane].id) ? 1 : lane === this.activeLane ? .91 : this.hover === lane ? .77 : .43, ease));
    this.pulses = this.pulses.filter(p => time - p.born < 1.7).slice(-10);
    this.project = makeProjection(this.width, this.height, this.yaw, this.tilt);
    const {ctx, width, height} = this;
    ctx.clearRect(0,0,width,height);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    if (this.mode === "stars") this.drawStars();
    else this.drawRain();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  glow(x, y, rx, ry, rgb, alpha) {
    const ctx = this.ctx;
    if (rx < 1 || ry < 1) return;
    ctx.save(); ctx.translate(x,y); ctx.scale(1,ry/rx);
    const grad = ctx.createRadialGradient(0,0,0,0,0,rx);
    grad.addColorStop(0,color(rgb, alpha));
    grad.addColorStop(.24,color(rgb, alpha*.47));
    grad.addColorStop(1,color(rgb,0));
    ctx.fillStyle = grad;
    ctx.fillRect(-rx,-rx,rx*2,rx*2);
    ctx.restore();
  }

  line(a, b) { this.ctx.moveTo(a.x,a.y); this.ctx.lineTo(b.x,b.y); }
  ring(x, z, radius, shade, alpha, y = 0) {
    const ctx = this.ctx, project = this.project;
    ctx.strokeStyle = color(shade,alpha);
    ctx.beginPath();
    const steps = this.compact ? 24 : 36;
    for (let i = 0; i <= steps; i++) {
      const a = i * TAU / steps;
      const p = project(x+Math.cos(a)*radius, y, z+Math.sin(a)*radius);
      i === 0 ? ctx.moveTo(p.x,p.y) : ctx.lineTo(p.x,p.y);
    }
    ctx.stroke();
  }

  progressRing(channel, ratio) {
    if (!Number.isFinite(ratio)) return;
    const {ctx,project} = this;
    ctx.strokeStyle = color([241,219,172],.84);
    ctx.lineWidth=1.4;ctx.beginPath();
    const steps=Math.max(1,Math.ceil(42*ratio));
    for(let i=0;i<=steps;i++){
      const a=-Math.PI/2+TAU*ratio*i/steps,p=project(channel.x+Math.cos(a)*1.28,0,Math.sin(a)*1.28);
      if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
    }
    ctx.stroke();
  }

  drawAir(starry) {
    const ctx = this.ctx, project = this.project;
    ctx.fillStyle = color(starry ? [182,205,242] : [159,194,206],.27);
    for (const p of this.data.air) {
      const point = project(p.x, p.y + Math.sin(this.time*.35+p.phase*TAU)*.11, p.z);
      const pulse = .4 + .6*(.5+.5*Math.sin(this.time*.9+p.phase*TAU));
      ctx.globalAlpha = pulse;
      ctx.fillRect(point.x,point.y,p.size,p.size);
    }
    ctx.globalAlpha = 1;
  }

  drawFloor(starry = false) {
    const {ctx,width,height,project} = this;
    const ground = project(0,0,0);
    const shade = starry ? [110,147,205] : [127,180,189];
    // A far horizontal seam and a projected plane; the far field is deliberately
    // barely visible so the moving light curtain remains the visual focus.
    this.glow(width*.52,ground.y-4,width*.51,height*.15,shade,starry ? .10 : .17);
    ctx.lineWidth = .75;
    ctx.strokeStyle = color(shade,.045);
    ctx.beginPath();
    for (let z = -6; z <= 5; z += 1.3) this.line(project(-8.6,0,z),project(8.6,0,z));
    for (let x = -8.4; x <= 8.5; x += 1.4) this.line(project(x,0,-6.5),project(x,0,5.3));
    ctx.stroke();
    const horizon = ctx.createLinearGradient(0,0,width,0);
    horizon.addColorStop(0,color(shade,0)); horizon.addColorStop(.15,color(shade,.08));
    horizon.addColorStop(.6,color(shade,.62)); horizon.addColorStop(1,color(shade,0));
    ctx.strokeStyle = horizon;
    ctx.lineWidth = .9;
    ctx.beginPath(); this.line(project(-9,0,0),project(9,0,0)); ctx.stroke();
    for (let lane = 0; lane < CHANNELS.length; lane++) {
      const channel = CHANNELS[lane], p = project(channel.x,0,0), energy = this.power[lane];
      const tint = starry ? [167,192,237] : mix(neutral,channel.tint,energy);
      this.glow(p.x,p.y,p.scale*1.6,p.scale*.30,tint,.11+energy*.15);
      ctx.lineWidth = .9;
      this.ring(channel.x,0,.99,tint,.12+energy*.16);
      this.ring(channel.x,0,1.15,tint,.04+energy*.09);
      if(lane===this.activeLane && this.progress!==null){ this.progressRing(channel,this.progress); ctx.lineWidth=.9; }
      // Shallow rippling rings spread at distinct phases, never representing
      // nonexistent model events. These are a calm scene texture.
      for (let i=0;i<3;i++) {
        const phase = (this.time*.32 + i/3 + lane*.18)%1;
        this.ring(channel.x,0,.15+phase*1.09,tint,(1-phase)*(.055+energy*.15));
      }
      if (!this.compact || this.selected.has(channel.id) || this.hover === lane) {
        const label = project(channel.x,0,-1.55);
        ctx.font = `${this.compact?10:11}px system-ui,sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.fillStyle = color(tint,.45+energy*.38);
        ctx.fillText(channel.name,label.x,label.y+3);
      }
    }
    for (const pulse of this.pulses) {
      const phase = clamp((this.time-pulse.born)/1.7,0,1), channel = CHANNELS[pulse.lane];
      for (let i=0;i<2;i++) this.ring(channel.x,0,.42+phase*1.5+i*.17,channel.tint,(1-phase)*.64);
    }
  }

  drawRain() {
    const {ctx,width,height,project,time} = this;
    this.drawAir(false);
    this.drawFloor(false);
    // Low reflected filaments underneath the water plane.
    ctx.globalCompositeOperation = "screen";
    ctx.lineWidth = .65;
    for (let lane=0;lane<CHANNELS.length;lane++) {
      const tint = mix(neutral,CHANNELS[lane].tint,this.power[lane]);
      ctx.strokeStyle = color(tint,.035 + this.power[lane]*.075);
      ctx.beginPath();
      for (const group of this.rainGroups[lane]) {
        for (const p of group) {
          const head = p.roof*(1-(p.phase+time*p.speed)%1);
          if (head>1.35) continue;
          this.line(project(p.x,-head*.52,p.z),project(p.x-.055,-Math.min(1.8,(head+p.length)*.55),p.z));
        }
      }
      ctx.stroke();
    }
    // Vary the brightness and width in four bounded batches per channel.
    // Geometric depth, overlapping light, and reflections supply the volume.
    const tiers = [.13,.24,.43,.77];
    for (let lane=0;lane<CHANNELS.length;lane++) {
      const energy = this.power[lane], tint = mix(neutral,CHANNELS[lane].tint,energy);
      const well = project(CHANNELS[lane].x,0,0);
      this.glow(well.x,well.y-1,well.scale*1.5,well.scale*.75,tint,.075+energy*.10);
      // The soft, longer filaments give the rain curtain a distinct density and
      // silhouette behind the individual drops. They share the same envelope.
      const roof = project(CHANNELS[lane].x,5.1,0);
      const veil = ctx.createLinearGradient(0,roof.y,0,well.y);
      veil.addColorStop(0,color(tint,0));
      veil.addColorStop(.22,color(tint,.07+energy*.065));
      veil.addColorStop(.72,color(tint,.09+energy*.08));
      veil.addColorStop(1,color(tint,0));
      ctx.strokeStyle = veil;ctx.lineWidth=.65;ctx.beginPath();
      for (const p of this.rainGroups[lane][0]) {
        const phase=(p.phase+time*p.speed*.52)%1;
        const end=Math.max(0,p.roof*(1-phase)-.85);
        this.line(project(p.x+p.slant*p.roof,p.roof,p.z),project(p.x+p.slant*end,end,p.z));
      }
      ctx.stroke();
      for (let tier=0;tier<4;tier++) {
        ctx.lineWidth = tier===3 ? .94 : tier===2 ? .71 : .49;
        ctx.strokeStyle = color(tint,tiers[tier]*(.48+energy*.6));
        ctx.beginPath();
        for (const p of this.rainGroups[lane][tier]) {
          const head = p.roof*(1-(p.phase+time*p.speed)%1);
          const tail = Math.min(p.roof+.05,head+p.length);
          if (tail-head<.04) continue;
          const wind = Math.sin(p.z*1.2+time*.55)*.035;
          this.line(project(p.x+wind+p.slant*tail,tail,p.z),project(p.x+wind+p.slant*head,head,p.z));
        }
        ctx.stroke();
      }
      // Glints at the water contact point. Only the rendered light changes with
      // the real model selection or current run state, not a progress estimate.
      ctx.fillStyle = color(tint,.42+energy*.28);
      for (const p of this.rainGroups[lane][3]) {
        const head = p.roof*(1-(p.phase+time*p.speed)%1);
        if (head>.17) continue;
        const q = project(p.x,0,p.z);
        ctx.fillRect(q.x-.6,q.y-.5,1.2,1);
      }
      const spread = well.scale*.5;
      this.glow(well.x,well.y,spread*1.6,Math.max(2,spread*.22),tint,(this.running ? .42 : .30)*energy);
    }
    ctx.globalCompositeOperation = "source-over";
    // Filmic negative space: fade only the very top and the lower floor edge.
    const fade = ctx.createLinearGradient(0,0,0,height);
    fade.addColorStop(0,"rgba(5,13,18,.45)");fade.addColorStop(.18,"rgba(5,13,18,0)");
    fade.addColorStop(.82,"rgba(5,13,18,0)");fade.addColorStop(1,"rgba(5,13,18,.38)");
    ctx.fillStyle = fade; ctx.fillRect(0,0,width,height);
  }

  drawStars() {
    const {ctx,width,height,time,project} = this;
    for (const star of this.farStars) {
      const a = .13 + .24*(.5+.5*Math.sin(time*.5+star.phase*TAU));
      ctx.fillStyle = color([181,204,241],a);
      ctx.fillRect(star.x*width,star.y*height,star.size,star.size);
    }
    this.drawAir(true); this.drawFloor(true);
    ctx.globalCompositeOperation = "screen";
    const palette = [[107,157,226],[151,191,244],[211,223,247],[249,218,151]];
    for (let lane=0;lane<CHANNELS.length;lane++) {
      const channel = CHANNELS[lane], strength = this.power[lane];
      const center = project(channel.x,3.18,0), radius = center.scale*1.48;
      this.glow(center.x,center.y,radius*1.6,radius*.88,[94,143,223],.12+strength*.15);
      for (let tier=0;tier<4;tier++) {
        ctx.strokeStyle = color(palette[tier],([.17,.30,.48,.70][tier])*(.5+strength*.5));
        ctx.lineWidth = tier===3?.95:.68;
        ctx.beginPath();
        for (const p of this.starGroups[lane][tier]) {
          const angle = p.angle + time*(.11 + (1-p.r/1.65)*.13) + lane*.38;
          const r = p.r*(1+.018*Math.sin(time+p.phase*TAU));
          const point = (a) => project(channel.x+Math.cos(a)*r, p.height+Math.sin(a)*r*.73,
            p.z+Math.sin(a*.7)*r*.5);
          this.line(point(angle-.061-p.r*.054),point(angle));
        }
        ctx.stroke();
      }
      const halo = radius*.25;
      this.glow(center.x,center.y,halo,halo,[230,210,158],.18+strength*.2);
      ctx.fillStyle = color([255,237,192],.62+strength*.26);
      ctx.beginPath();ctx.arc(center.x,center.y,1.3+strength*.8,0,TAU);ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }
}

import { makeRainData } from "./rain-data.js?v=4";
import { curtainBanks, makeCurtainData } from "./curtain-data.js?v=6";
import { clamp, seeded, TAU } from "./math.js?v=4";

function sampleDrops(rain, count) {
  const random = seeded(90521);
  const drops = [];
  for (let i = 0; i < count; i++) {
    const index = Math.floor(random() * rain.count);
    const location = index * 3;
    const motion = index * 4;
    const appearance = index * 2;
    const z = rain.locations[location + 1];
    drops.push({
      x: rain.locations[location], z, phase: rain.locations[location + 2],
      roof: rain.fall[motion], rate: rain.fall[motion + 1], length: rain.fall[motion + 2],
      seed: rain.appearance[appearance + 1], tier: z > 6 ? 2 : z > -9 ? 1 : 0
    });
  }
  return drops;
}

// This path is used only when WebGL2 cannot create a context. It preserves
// the same continuous rain volume, depth order, light direction and water
// impact timing. All control-panel functionality remains independent of it.
export class FallbackWorld {
  constructor(canvas,compact){
    this.canvas=canvas;this.ctx=canvas.getContext("2d",{alpha:false});this.compact=compact;
    this.intensity=.85;this.width=0;this.height=0;
    this.modes = new Map();
  }
  setMode(mode) {
    if (mode === this.mode) return;
    if (!this.modes.has(mode)) {
      const curtain = mode === "curtain";
      const rain = curtain ? makeCurtainData(true) : makeRainData(this.compact);
      const drops = sampleDrops(rain, this.compact ? 1350 : 3500);
      const ripples = drops.filter((drop, index) => index % 9 === 0 && (curtain || drop.z > -13))
        .slice(0, this.compact ? 85 : 180);
      this.modes.set(mode, { drops, ripples });
    }
    this.mode = mode;
    ({drops: this.drops, ripples: this.ripples} = this.modes.get(mode));
  }
  resize(width,height){
    if(!this.ctx)return;
    this.width=Math.max(1,width);this.height=Math.max(1,height);
    const ratio=Math.min(devicePixelRatio||1,this.compact?1:1.25);
    this.canvas.width=Math.round(width*ratio);this.canvas.height=Math.round(height*ratio);
    this.ctx.setTransform(ratio,0,0,ratio,0,0);
  }
  setIntensity(value){this.intensity=clamp(value,.22,1.2);}
  render(time,px=0,py=0){
    const {ctx,width:w,height:h}=this;if(!ctx||!w||!h)return;
    if(!this.mode)this.setMode("curtain");
    const curtain=this.mode==="curtain";
    const horizon=h*.425+py*6,focal=h/(2*Math.tan((w<620?49:42)*Math.PI/360));
    const project=(x,y,z)=>{const d=Math.max(1,18.6-z),s=focal/d;return{x:w*.5+(x-px*.8-(curtain?.35:0))*s,y:horizon+(5.15-y+py*.2)*s,s,d};};
    const sky=ctx.createLinearGradient(0,0,0,h);
    const stops=curtain ? [[0,"#050608"],[.49,"#080a0d"],[.70,"#0c1014"],[1,"#050608"]]
      : [[0,"#040710"],[.32,"#0b1520"],[.49,"#152936"],[.60,"#15242f"],[.76,"#09141d"],[1,"#050b13"]];
    for(const [stop,color] of stops)sky.addColorStop(stop,color);
    ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    // A low, wide pool of backlight and two soft mist banks create a lit
    // volume above the water, without a hard artificial horizon line.
    const pools=curtain ? curtainBanks.map(bank=>{
      const point=project(bank.center[0],0,bank.center[1]);
      return [point.x/w,point.y/h,bank.spread[0]*point.s*2.0/w,.055,bank.share*.67];
    }) : [[.51,.59,.66,.12,.53],[.24,.51,.40,.19,.23],[.78,.57,.43,.10,.25]];
    for(const [x,y,sx,sy,opacity] of pools){
      ctx.save();ctx.translate(w*x,h*y);ctx.scale(w*sx,h*sy);
      const glow=ctx.createRadialGradient(0,0,0,0,0,1);glow.addColorStop(0,`rgba(155,186,202,${opacity})`);glow.addColorStop(.42,`rgba(99,144,168,${opacity*.45})`);glow.addColorStop(1,"rgba(13,35,51,0)");ctx.fillStyle=glow;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    ctx.globalCompositeOperation="screen";
    // Reflection takes the same x/z and fall phase as the rain above.
    // It is shorter and softer, following the water's perspective.
    ctx.strokeStyle="#bddbeb";ctx.lineWidth=.78;
    for(let group=0;group<3;group++){
      ctx.globalAlpha=(.06+group*.045)*this.intensity*(curtain?.54:1);ctx.beginPath();
      for(const p of this.drops){if(Math.min(2,Math.floor(p.seed*3))!==group)continue;const y=p.roof*(1-(p.phase+time*p.rate)%1);if(y>(curtain?2.0:6.4))continue;
        const a=project(p.x+.035*y,-y*.66,p.z),b=project(p.x-.035,-(y+p.length)*.70,p.z);
        if(a.x<-3||a.x>w+3||a.y>h)continue;ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
      }ctx.stroke();
    }
    // Pre-project all visible streaks once and batch by depth/highlight.
    // A luminous short head over a softer tail imitates a lit moving drop,
    // rather than drawing every drop as a uniform gray bar.
    const batches=Array.from({length:9},()=>[]);
    const slope=curtain ? .010 : .045;
    for(const p of this.drops){
      const y=p.roof*(1-(p.phase+time*p.rate)%1),tail=Math.min(p.roof,y+p.length);
      const x=p.x+slope*y+.075*Math.sin(p.seed*18+time*.8);
      const a=project(x,y,p.z),b=project(x+slope*(tail-y),tail,p.z);
      if(a.x<-10||a.x>w+10||a.y<0||b.y>h)continue;
      batches[p.tier*3+Math.min(2,Math.floor(p.seed*3))].push([a,b]);
    }
    for(let tier=0;tier<3;tier++){
      ctx.strokeStyle=["rgb(150,180,195)","rgb(184,211,226)","rgb(213,234,245)"][tier];
      ctx.lineWidth=curtain?.72:[.54,.88,1.45][tier];
      for(let group=0;group<3;group++){
        const streaks=batches[tier*3+group],alpha=(.095+group*.095)*(tier*.24+1)*this.intensity*(curtain?1.55:1);
        ctx.globalAlpha=alpha*.55;
        ctx.beginPath();
        for(const [a,b] of streaks){ctx.moveTo(b.x,b.y);ctx.lineTo(a.x,a.y);}ctx.stroke();
        ctx.globalAlpha=Math.min(.7,alpha*1.28);ctx.beginPath();
        for(const [a,b] of streaks){ctx.moveTo(a.x+(b.x-a.x)*.32,a.y+(b.y-a.y)*.32);ctx.lineTo(a.x,a.y);}ctx.stroke();
      }
    }
    for(const p of this.ripples){const phase=(p.phase+time*p.rate)%1;if(phase>.36)continue;const age=phase/.36,a=project(p.x,0,p.z);if(a.x<0||a.x>w||a.y>h)continue;const r=(.12+age*(curtain?.40:.95))*a.s,fade=(1-age)*(1-age)*this.intensity;
      ctx.globalAlpha=fade*.43;ctx.strokeStyle="#d6eaf3";ctx.lineWidth=.7;ctx.beginPath();ctx.ellipse(a.x,a.y,r,Math.max(.8,r*.19),0,0,TAU);ctx.stroke();
      ctx.globalAlpha=fade*.16;ctx.beginPath();ctx.ellipse(a.x,a.y,r*.61,Math.max(.8,r*.12),0,0,TAU);ctx.stroke();
      if(age<.20){ctx.globalAlpha=(1-age/.20)*.44*this.intensity;ctx.fillStyle="#e4f1f8";ctx.fillRect(a.x-.5,a.y-.5,1.4,1.4);}
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
    const vignette=ctx.createRadialGradient(w*.50,h*.52,h*.23,w*.50,h*.52,Math.max(w,h)*.72);vignette.addColorStop(0,"rgba(3,8,15,0)");vignette.addColorStop(1,"rgba(3,8,15,.41)");ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h);
  }
  dispose(){}
}

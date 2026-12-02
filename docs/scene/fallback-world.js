import { makeRainData } from "./rain-data.js?v=3";
import { clamp, seeded, TAU } from "./math.js?v=3";

// This path is used only when WebGL2 cannot create a context. It preserves
// the same continuous rain volume, depth order, light direction and water
// impact timing. All control-panel functionality remains independent of it.
export class FallbackWorld {
  constructor(canvas,compact){
    this.canvas=canvas;this.ctx=canvas.getContext("2d",{alpha:false});this.compact=compact;
    this.intensity=.85;this.width=0;this.height=0;
    const rain=makeRainData(compact),count=compact?820:2050;
    const random=seeded(90521);this.drops=[];
    for(let i=0;i<count;i++){
      const index=Math.floor(random()*rain.count),l=index*3,f=index*4,a=index*2;
      this.drops.push({x:rain.locations[l],z:rain.locations[l+1],phase:rain.locations[l+2],roof:rain.fall[f],rate:rain.fall[f+1],length:rain.fall[f+2],weight:rain.appearance[a],seed:rain.appearance[a+1],tier:rain.locations[l+1]>6?2:rain.locations[l+1]>-9?1:0});
    }
    this.ripples=this.drops.filter((_,i)=>i%16===0).slice(0,compact?55:100);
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
    const horizon=h*.425+py*6,focal=h/(2*Math.tan((w<620?49:42)*Math.PI/360));
    const project=(x,y,z)=>{const d=Math.max(1,18.6-z),s=focal/d;return{x:w*.5+(x-px*.8)*s,y:horizon+(5.15-y+py*.2)*s,s,d};};
    const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,"#050a13");sky.addColorStop(.36,"#0a1725");sky.addColorStop(.52,"#243747");sky.addColorStop(.70,"#0a1622");sky.addColorStop(1,"#050c14");
    ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    ctx.save();ctx.translate(w*.52,horizon+9);ctx.scale(1,.23);
    const glow=ctx.createRadialGradient(0,0,0,0,0,w*.55);glow.addColorStop(0,"rgba(138,172,192,.24)");glow.addColorStop(.44,"rgba(70,115,146,.105)");glow.addColorStop(1,"rgba(13,35,51,0)");ctx.fillStyle=glow;ctx.fillRect(-w,-w,w*2,w*2);ctx.restore();
    // The plane begins at the true distant horizon; a dim silver seam and
    // horizontal highlights make the reflected space continuous.
    const seam=ctx.createLinearGradient(0,0,w,0);seam.addColorStop(0,"rgba(136,183,210,0)");seam.addColorStop(.55,"rgba(164,201,224,.22)");seam.addColorStop(1,"rgba(136,183,210,0)");ctx.fillStyle=seam;ctx.fillRect(0,horizon+2,w,1);
    ctx.globalCompositeOperation="screen";
    for(let tier=0;tier<3;tier++){
      ctx.strokeStyle=["rgb(112,151,179)","rgb(158,194,217)","rgb(195,222,240)"][tier];
      ctx.lineWidth=[.45,.72,1.3][tier];
      for(let group=0;group<3;group++){
        ctx.globalAlpha=(.075+group*.063)*(tier===2?1.05:1)*this.intensity;
        ctx.beginPath();
        for(const p of this.drops){
          if(p.tier!==tier||Math.min(2,Math.floor(p.seed*3))!==group)continue;
          const y=p.roof*(1-(p.phase+time*p.rate)%1),tail=Math.min(p.roof,y+p.length);
          const x=p.x+.045*y+.075*Math.sin(p.seed*18+time*.8);
          const a=project(x,y,p.z),b=project(x+.045*(tail-y),tail,p.z);
          if(a.x<-10||a.x>w+10||a.y<0||b.y>h)continue;
          ctx.moveTo(b.x,b.y);ctx.lineTo(a.x,a.y);
        }ctx.stroke();
      }
    }
    ctx.globalAlpha=.058*this.intensity;ctx.strokeStyle="#bddbeb";ctx.lineWidth=.65;ctx.beginPath();
    for(const p of this.drops){const y=p.roof*(1-(p.phase+time*p.rate)%1);if(y>3.1)continue;const a=project(p.x,-y*.52,p.z),b=project(p.x-.035,-(y+p.length)*.52,p.z);if(a.x<0||a.x>w||a.y>h)continue;ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);}
    ctx.stroke();
    for(const p of this.ripples){const phase=(p.phase+time*p.rate)%1;if(phase>.36)continue;const age=phase/.36,a=project(p.x,0,p.z);if(a.x<0||a.x>w||a.y>h)continue;const r=(.12+age*.95)*a.s;ctx.globalAlpha=(1-age)*(1-age)*.27*this.intensity;ctx.strokeStyle="#bdddea";ctx.lineWidth=.65;ctx.beginPath();ctx.ellipse(a.x,a.y,r,Math.max(1.2,r*.19),0,0,TAU);ctx.stroke();}
    ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
    const vignette=ctx.createRadialGradient(w*.50,h*.52,h*.22,w*.50,h*.52,Math.max(w,h)*.72);vignette.addColorStop(0,"rgba(3,8,15,0)");vignette.addColorStop(1,"rgba(3,8,15,.63)");ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h);
  }
  dispose(){}
}

import { seeded } from "./math.js?v=4";
import { ENVIRONMENTS } from "./environment.js?v=1";

const shoreSound = [
  [100,680,.047],
  [88,1090,.044],
  [150,1510,.13],
  [94,790,.045]
];

/* Local, optional sound. No recordings, microphone access, or network reads.
   A low-amplitude, filtered noise bed is intended as texture, not playback of
   a real field recording. The context is created only after a user gesture. */
export function createAtmosphereAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  let ctx, source, high, low, gain, wanted = false, mode = "rain", generation = 0, suspendTimer;
  const shore=[0,0,0,0];
  function configure() {
    if (!ctx || ctx.state === "closed") return;
    const now = ctx.currentTime;
    const base=(ENVIRONMENTS[mode] ?? ENVIRONMENTS.rain).sound;
    const original=1-shore[0]-shore[1]-shore[2]-shore[3];
    const [bass,treble,volume]=base.map((value,j)=>shore.reduce(
      (mixed,weight,i)=>mixed+weight*shoreSound[i][j],value*original));
    high.frequency.setTargetAtTime(bass,now,.28);
    low.frequency.setTargetAtTime(treble,now,.36);
    gain.gain.setTargetAtTime(wanted ? volume : 0,now,.16);
  }
  function init() {
    if (!Audio || ctx) return;
    ctx = new Audio();
    const seconds = 6, count = ctx.sampleRate * seconds, buffer = ctx.createBuffer(1,count,ctx.sampleRate);
    const output = buffer.getChannelData(0), random = seeded(17939);
    let a=0,b=0,c=0;
    for(let i=0;i<count;i++) {
      const white=(random()*2-1);
      a=.997*a+white*.023;b=.96*b+white*.074;c=.77*c+white*.19;
      output[i]=Math.max(-1,Math.min(1,(a+b+c+white*.15)*.46));
    }
    // Crossfade the ends to remove a perceptible loop seam.
    const seam=Math.min(Math.round(ctx.sampleRate*.042),Math.floor(count/4));
    for(let i=0;i<seam;i++) {
      const t=i/seam;
      output[i]=output[count-seam+i]*(1-t)+output[i]*t;
    }
    source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;
    high=ctx.createBiquadFilter();high.type="highpass";high.Q.value=.55;
    low=ctx.createBiquadFilter();low.type="lowpass";low.Q.value=.55;
    gain=ctx.createGain();gain.gain.value=0;
    source.connect(high);high.connect(low);low.connect(gain);gain.connect(ctx.destination);
    source.start();
  }
  async function setEnabled(on) {
    const id=++generation; wanted=on;
    clearTimeout(suspendTimer);
    try {
      if (on) {
        init();
        if (!ctx) { wanted=false; return false; }
        await ctx.resume();
      }
      if(id!==generation) return wanted;
      configure();
      if (!on && ctx) suspendTimer=setTimeout(()=>{if (!wanted && id===generation)void ctx.suspend().catch(()=>{});},480);
      return wanted;
    } catch { if(id===generation)wanted=false; return false; }
  }
  async function setVisible(visible) {
    if(!ctx) return;
    try { if(!visible)await ctx.suspend();else if(wanted)await ctx.resume(); } catch { /* browser gesture rules */ }
  }
  function setShore(weights){
    const next=weights ? [weights.x,weights.y,weights.z,weights.w] : [0,0,0,0];
    if(next.every((value,i)=>value===shore[i] || (value>0 && value<1 && Math.abs(value-shore[i])<.015)))return;
    for (let i=0;i<shore.length;i++) shore[i]=next[i];
    configure();
  }
  return { supported:Boolean(Audio),setEnabled,setVisible,setShore,setMode(value){mode=value;configure();},get enabled(){return wanted;} };
}

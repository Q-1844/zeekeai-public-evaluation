import { CHANNELS } from "./studio-geometry.js?v=2";
import { StudioRenderer } from "./studio-renderer.js?v=2";
import { createAtmosphereAudio } from "./studio-audio.js?v=2";

const $ = id => document.getElementById(id);
const canvas = $("atmosphere-canvas");
const stage = $("scene-stage");
const observatory = $("observatory");
const modelButtons = [...document.querySelectorAll("#model-choices [data-model]")];
const sceneButtons = [...document.querySelectorAll("[data-atmosphere]")];
const motionButton = $("scene-motion");
const soundButton = $("scene-sound");
const resetButton = $("scene-reset");
const fullscreenButton = $("scene-fullscreen");
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const safeGet = key => { try { return localStorage.getItem(key); } catch { return null; } };
const safeSet = (key,value) => { try { localStorage.setItem(key,value); } catch { /* storage disabled */ } };
const MOTION = "zeeke.studio.motion.v2", MODE = "zeeke.studio.scene.v2";

function init() {
  if (!canvas || !stage || !observatory || !motionButton) return;
  const ctx = canvas.getContext("2d", {alpha:true});
  const renderer = ctx ? new StudioRenderer(canvas,ctx) : null;
  const audio = createAtmosphereAudio();
  let scene = safeGet(MODE) === "stars" ? "stars" : "rain";
  let motion = Boolean(renderer) && !motionPreference.matches && safeGet(MOTION) !== "off";
  let visible = true, frame = 0, lastPaint = 0, clock = 0, pointer = null;
  let chosen = new Set(), pending = null, running = null;

  function statusCount(id) {
    const val = $(id)?.textContent.trim() || "";
    return /^\d+$/.test(val) ? Number(val) : null;
  }

  function sync() {
    chosen = new Set(modelButtons.filter(button => button.getAttribute("aria-pressed") === "true").map(button=>button.dataset.model));
    renderer?.setSelected(chosen);
    pending = statusCount("count-pending"); running = statusCount("count-running");
    const active = $("active-run");
    const activeIndex = running > 0 && !active?.hidden ? CHANNELS.findIndex(channel=>channel.id===active?.dataset.activeModel) : -1;
    const completed=Number(active?.dataset.completedRounds),total=Number(active?.dataset.totalRounds);
    const confirmed=activeIndex>=0&&Number.isInteger(completed)&&Number.isInteger(total)&&total>0&&completed>=0&&completed<=total;
    if (renderer) { renderer.running = running > 0; renderer.activeLane=activeIndex; renderer.progress=confirmed ? completed/total : null; }
    modelButtons.forEach(button=>{button.dataset.runActive=String(activeIndex>=0 && button.dataset.model===CHANNELS[activeIndex].id);});
    observatory.dataset.running = String(running > 0);
    $("scene-status").textContent = confirmed ? `${CHANNELS[activeIndex].name} · ${completed}/${total} 轮已确认` : running > 0 ? `运行中 · ${running} 项` : running === null ? "运行状态待更新"
      : pending > 0 ? `待执行 · ${pending} 项` : pending === null ? "队列状态待更新" : "工作台空闲";
    paintIfPaused();
  }

  function switchMode(value, persist = false) {
    scene = value === "stars" ? "stars" : "rain";
    observatory.dataset.scene = scene;
    renderer?.setMode(scene); audio.setMode(scene);
    sceneButtons.forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.atmosphere===scene)));
    $("scene-title").textContent = scene === "stars" ? "星流" : "雨域";
    const caption = $("scene-caption");
    caption.replaceChildren(document.createTextNode(scene === "stars" ? "五个轨道，独立的思考。" : "五条光束，五种视角。"),
      document.createElement("br"),document.createTextNode(scene === "stars" ? "让问题在星光中展开。" : "在流动中开始一次实验。"));
    if (persist) safeSet(MODE,scene);
    if (renderer) renderer.paint(clock,0,true);
  }

  function renderMotionButton() {
    motionButton.setAttribute("aria-pressed",String(motion));
    motionButton.setAttribute("aria-label",motion?"暂停场景动画":"播放场景动画");
    motionButton.title = motion ? "暂停动画" : "播放动画";
  }
  function shouldDraw() { return Boolean(renderer) && motion && visible && !document.hidden && !document.querySelector("dialog[open]"); }
  function paintIfPaused() { if (renderer && !frame) renderer.paint(clock,0,true); }
  function reconcile() {
    if (shouldDraw()) {
      if (!frame) { lastPaint = 0; frame=requestAnimationFrame(tick); }
    } else {
      if (frame) cancelAnimationFrame(frame);
      frame=0;lastPaint=0;paintIfPaused();
    }
  }
  function tick(now) {
    frame=0;
    if (!shouldDraw()) return;
    const period=renderer.compact ? 1000/24 : 1000/30;
    if (!lastPaint || now-lastPaint>=period-1) {
      const dt=lastPaint?Math.min(.12,(now-lastPaint)/1000):0;
      lastPaint=now;clock+=dt;
      renderer.paint(clock,dt,false);
    }
    frame=requestAnimationFrame(tick);
  }
  function resize() {
    if (!renderer) return;
    const box=stage.getBoundingClientRect();
    if (!(box.width>0&&box.height>0)) return;
    if(renderer.resize(box.width,box.height,devicePixelRatio))renderer.paint(clock,0,true);
    reconcile();
  }
  function hover(index) {
    if(renderer && renderer.hover!==index) { renderer.setHover(index);paintIfPaused(); }
  }
  function canvasPoint(event) {
    const rect=canvas.getBoundingClientRect();
    return {x:event.clientX-rect.left,y:event.clientY-rect.top};
  }

  modelButtons.forEach((button,index)=>{
    button.addEventListener("pointerenter",()=>hover(index));
    button.addEventListener("pointerleave",()=>hover(-1));
    button.addEventListener("focus",()=>hover(index));
    button.addEventListener("blur",()=>hover(-1));
  });
  if(renderer){
    canvas.addEventListener("pointerdown",event=>{
      if(event.button!==0) return;
      const point=canvasPoint(event);
      pointer={...point,id:event.pointerId,yaw:renderer.targetYaw,tilt:renderer.targetTilt,dragged:false};
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener("pointermove",event=>{
      const point=canvasPoint(event);
      if(pointer?.id===event.pointerId){
        const dx=point.x-pointer.x,dy=point.y-pointer.y;
        if(Math.hypot(dx,dy)>5)pointer.dragged=true;
        if(pointer.dragged){renderer.setCamera(pointer.yaw+dx*.0036,pointer.tilt-dy*.0018);hover(-1);paintIfPaused();}
      } else if(event.pointerType!=="touch") hover(renderer.channelAt(point.x,point.y));
    });
    canvas.addEventListener("pointerup",event=>{
      if(pointer?.id!==event.pointerId)return;
      if(!pointer.dragged){
        const point=canvasPoint(event),channel=renderer.channelAt(point.x,point.y);
        if(channel>=0)modelButtons.find(button=>button.dataset.model===CHANNELS[channel].id)?.click();
      }
      pointer=null;
      if(canvas.hasPointerCapture?.(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointercancel",()=>{pointer=null;hover(-1);});
    canvas.addEventListener("pointerleave",()=>{if(!pointer)hover(-1);});
    canvas.addEventListener("dblclick",()=>{renderer.resetCamera();paintIfPaused();});
  } else {
    motionButton.disabled=true;resetButton.disabled=true;
  }
  sceneButtons.forEach(button=>button.addEventListener("click",()=>switchMode(button.dataset.atmosphere,true)));
  motionButton.addEventListener("click",()=>{
    if(!renderer)return;
    motion=!motion;safeSet(MOTION,motion?"on":"off");renderMotionButton();reconcile();
  });
  soundButton.disabled=!audio.supported;
  soundButton.addEventListener("click",async()=>{
    const enabled=await audio.setEnabled(!audio.enabled);
    soundButton.setAttribute("aria-pressed",String(enabled));
    soundButton.setAttribute("aria-label",enabled?"关闭环境声音":"开启环境声音");
  });
  resetButton.addEventListener("click",()=>{renderer?.resetCamera();paintIfPaused();});
  if (!observatory.requestFullscreen) fullscreenButton.hidden=true;
  else {
    const syncFullscreen=()=>{
      const active=document.fullscreenElement===observatory;
      fullscreenButton.setAttribute("aria-pressed",String(active));
      fullscreenButton.setAttribute("aria-label",active?"退出全屏观测":"全屏观测");
      fullscreenButton.title=active?"退出全屏观测":"全屏观测";
    };
    syncFullscreen();document.addEventListener("fullscreenchange",syncFullscreen);
    fullscreenButton.addEventListener("click",async()=>{
      try { if(document.fullscreenElement===observatory)await document.exitFullscreen();else await observatory.requestFullscreen(); } catch { /* unsupported embedded preview */ }
    });
  }
  const preferenceChanged=event=>{motion=Boolean(renderer)&&!event.matches&&safeGet(MOTION)!=="off";renderMotionButton();reconcile();};
  if(motionPreference.addEventListener)motionPreference.addEventListener("change",preferenceChanged);
  else motionPreference.addListener(preferenceChanged);
  if("MutationObserver" in window){
    const observer=new MutationObserver(sync);
    observer.observe($("model-choices"),{attributes:true,subtree:true,attributeFilter:["aria-pressed"]});
    ["count-pending","count-running"].forEach(id=>{const element=$(id);if(element)observer.observe(element,{childList:true,characterData:true,subtree:true});});
    const active=$("active-run");
    if(active)observer.observe(active,{attributes:true,attributeFilter:["data-active-model","data-completed-rounds","data-total-rounds","hidden"]});
    const dialogs=new MutationObserver(reconcile);
    document.querySelectorAll("dialog").forEach(dialog=>dialogs.observe(dialog,{attributes:true,attributeFilter:["open"]}));
  }
  document.addEventListener("visibilitychange",()=>{void audio.setVisible(!document.hidden);reconcile();});
  if("IntersectionObserver" in window)new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting!==false;reconcile();},{threshold:0}).observe(stage);
  if("ResizeObserver" in window)new ResizeObserver(resize).observe(stage);
  else window.addEventListener("resize",resize,{passive:true});
  switchMode(scene);renderMotionButton();sync();resize();
}

init();

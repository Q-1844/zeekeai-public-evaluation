import { FallbackWorld } from "./fallback-world.js?v=6";
import { createAtmosphereAudio } from "./audio.js?v=4";
import { clamp } from "./math.js?v=4";

const $=id=>document.getElementById(id);
const root=$("rain-world"),fallbackCanvas=$("rain-fallback"),motionButton=$("scene-motion"),soundButton=$("scene-sound"),focusButton=$("scene-focus"),intensityInput=$("scene-intensity");
const glassButton=$("scene-glass"),effectsButton=$("scene-effects");
const modeButtons=[...document.querySelectorAll("[data-scene-mode]")];
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const read=k=>{try{return localStorage.getItem(k);}catch{return null;}};
const save=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
const MODELS=new Map([["gemini-4-argon","Gemini"],["glm-5.3","GLM"],["kimi-k3.1-pro","Kimi"],["qwen3.8-max","Qwen"],["deepseek-v4.1-flash","DeepSeek"]]);

async function init(){
  if(!root||!fallbackCanvas)return;
  const compact=innerWidth<820||matchMedia("(pointer:coarse)").matches;
  const fallback=new FallbackWorld(fallbackCanvas,compact);let world=fallback,webgl=null;
  const audio=createAtmosphereAudio();audio.setMode("rain");
  const saved=Number(read("zeeke.rain.intensity.v3"));
  let intensity=Number.isFinite(saved)&&saved>=.22&&saved<=1.2?saved:.85;
  let motion=!reduced.matches&&read("zeeke.rain.motion.v3")!=="off",frame=0,last=0,time=0,px=0,py=0,tx=0,ty=0;
  let focused=false,disposed=false,slowFrames=0;
  let mode=read("zeeke.rain.mode")==="wide"?"wide":"curtain";
  function setMode(value){
    mode=value;
    root.dataset.mode=mode;
    document.body.dataset.rainMode=mode;
    for(const button of modeButtons)button.setAttribute("aria-pressed",String(button.dataset.sceneMode===mode));
    world.setMode(mode);
  }
  let effects=read("zeeke.rain.effects.v2")!=="off", glass=read("zeeke.rain.glass.v2")!=="off";
  function applyEffects(){
    root.hidden=!effects;
    document.body.dataset.rainEffects=effects?"on":"off";
    effectsButton.setAttribute("aria-pressed",String(effects));
    glassButton.setAttribute("aria-pressed",String(glass&&effects&&Boolean(webgl)));
    glassButton.disabled=!webgl||!effects;
    motionButton.disabled=!effects;
    intensityInput.disabled=!effects;
    for(const button of modeButtons)button.disabled=!effects;
    if(webgl)webgl.glassEnabled=glass;
  }
  function dimensions(){return {w:Math.max(1,root.clientWidth||innerWidth),h:Math.max(1,root.clientHeight||innerHeight)};}
  function resize(){const {w,h}=dimensions();world.resize(w,h);paint(true);}
  function setBackend(kind){root.dataset.renderer=kind;$("scene-engine").textContent=kind==="webgl"?"实时雨景":kind==="loading"?"雨景加载中":"轻量雨景";applyEffects();}
  function intensityLabel(){const label=intensity<.5?"细雨":intensity<.8?"小雨":intensity<1.02?"密雨":"大雨";$("scene-intensity-label").textContent=label;intensityInput.value=String(Math.round(intensity*100));}
  function setIntensity(value){intensity=clamp(value,.22,1.2);world.setIntensity(intensity);intensityLabel();paint(true);}
  function renderMotion(){motionButton.setAttribute("aria-pressed",String(motion));motionButton.setAttribute("aria-label",motion?"暂停雨景动画":"播放雨景动画");motionButton.title=motion?"暂停雨景":"播放雨景";}
  function shouldDraw(){return !disposed&&effects&&motion&&!document.hidden;}
  function paint(instant=false,delta=.033){
    if(!effects||document.hidden)return;
    try{world.render(time,px,py,delta,instant);}
    catch(err){if(world===webgl){console.warn("3D atmosphere unavailable; using the local compatibility renderer.");useFallback();}else{console.warn("Rain compatibility renderer unavailable.");motion=false;renderMotion();}}
  }
  function useFallback(){
    if(webgl){try{webgl.dispose();}catch{}webgl=null;}
    world=fallback;setMode(mode);fallbackCanvas.hidden=false;setBackend("compatibility");
    world.setIntensity(intensity);const {w,h}=dimensions();world.resize(w,h);paint(true);
  }
  function tick(now){
    frame=0;if(!shouldDraw())return;
    const editing=Boolean(document.querySelector("dialog[open]"));
    const period=1000/(editing?18:compact?30:world===fallback?30:45);
    if(!last||now-last>=period-1){
      if(!editing&&world===webgl&&last&&webgl.renderScale>.60){
        slowFrames=now-last>84?slowFrames+1:Math.max(0,slowFrames-1);
        if(slowFrames>=7){
          const {w,h}=dimensions();webgl.reduceResolution(w,h);slowFrames=0;
        }
      }
      const delta=last?Math.min(.12,(now-last)/1000):.033;last=now;time+=delta;const ease=editing?0:1-Math.exp(-delta*3);px+=(tx-px)*ease;py+=(ty-py)*ease;
      document.documentElement.style.setProperty("--float-x",`${(px*8).toFixed(2)}px`);document.documentElement.style.setProperty("--float-y",`${(py*5.4).toFixed(2)}px`);
      document.documentElement.style.setProperty("--float-rx",`${(-py*.65).toFixed(2)}deg`);document.documentElement.style.setProperty("--float-ry",`${(px*.85).toFixed(2)}deg`);paint(false,delta);}
    frame=requestAnimationFrame(tick);
  }
  function reconcile(){if(shouldDraw()){if(!frame){last=0;slowFrames=0;frame=requestAnimationFrame(tick);}}else{if(frame)cancelAnimationFrame(frame);frame=0;last=0;tx=ty=px=py=0;document.documentElement.style.setProperty("--float-x","0px");document.documentElement.style.setProperty("--float-y","0px");document.documentElement.style.setProperty("--float-rx","0deg");document.documentElement.style.setProperty("--float-ry","0deg");paint(true);}}
  function readCount(id){const text=$(id)?.textContent.trim()||"";return /^\d+$/.test(text)?Number(text):null;}
  function sync(){
    const pending=readCount("count-pending"),running=readCount("count-running"),active=$("active-run");
    let detail="同步实验记录中";
    if(running!==null){if(running>0){detail=`运行中 · ${running} 项`;const model=MODELS.get(active?.dataset.activeModel);const done=Number(active?.dataset.completedRounds),total=Number(active?.dataset.totalRounds);if(model&&Number.isInteger(done)&&Number.isInteger(total)&&total>0&&done>=0&&done<=total)detail=`${model} · ${done}/${total} 轮已确认`;}else detail=pending===null?"队列状态待更新":pending>0?`待执行 · ${pending} 项`:"工作台空闲";}
    $("scene-status").textContent=detail;document.body.dataset.running=String(running>0);
    for(const button of document.querySelectorAll("#model-choices [data-model]"))button.dataset.runActive=String(running>0&&button.dataset.model===active?.dataset.activeModel);
  }
  const observer=new MutationObserver(sync);
  for(const id of ["count-pending","count-running"])if($(id))observer.observe($(id),{childList:true,characterData:true,subtree:true});
  if($("active-run"))observer.observe($("active-run"),{attributes:true,attributeFilter:["data-active-model","data-completed-rounds","data-total-rounds","hidden"]});
  const pointer=event=>{if(compact||reduced.matches||!motion||!effects||document.querySelector("dialog[open]"))return;tx=clamp(event.clientX/Math.max(innerWidth,1)*2-1,-1,1);ty=clamp(event.clientY/Math.max(innerHeight,1)*2-1,-1,1);};
  window.addEventListener("pointermove",pointer,{passive:true});
  document.addEventListener("pointerleave",()=>{tx=ty=0;},{passive:true});
  for(const button of modeButtons)button.addEventListener("click",()=>{
    if(mode===button.dataset.sceneMode)return;
    setMode(button.dataset.sceneMode);
    save("zeeke.rain.mode",mode);
    paint(true);
  });
  glassButton.addEventListener("click",()=>{
    glass=!glass;save("zeeke.rain.glass.v2",glass?"on":"off");applyEffects();paint(true);
  });
  effectsButton.addEventListener("click",()=>{
    effects=!effects;save("zeeke.rain.effects.v2",effects?"on":"off");applyEffects();resize();reconcile();
  });
  motionButton.addEventListener("click",()=>{motion=!motion;save("zeeke.rain.motion.v3",motion?"on":"off");renderMotion();reconcile();});
  reduced.addEventListener?.("change",event=>{motion=!event.matches&&read("zeeke.rain.motion.v3")!=="off";renderMotion();reconcile();});
  intensityInput.addEventListener("input",()=>{setIntensity(Number(intensityInput.value)/100);save("zeeke.rain.intensity.v3",String(intensity));});
  soundButton.disabled=!audio.supported;
  soundButton.addEventListener("click",async()=>{const enabled=await audio.setEnabled(!audio.enabled);soundButton.setAttribute("aria-pressed",String(enabled));soundButton.setAttribute("aria-label",enabled?"关闭环境声音":"开启环境声音");});
  function setFocus(value){focused=value;document.body.classList.toggle("rain-focus",value);focusButton.setAttribute("aria-pressed",String(value));$("scene-focus-label").textContent=value?"返回工作台":"沉浸观雨";if(value)window.scrollTo({top:0,behavior:"instant"});}
  focusButton.addEventListener("click",()=>setFocus(!focused));
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&focused&&!document.querySelector("dialog[open]")){setFocus(false);}});
  document.addEventListener("visibilitychange",()=>{void audio.setVisible(!document.hidden);reconcile();});
  const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(root);
  window.addEventListener("pagehide",event=>{
    if(event.persisted){if(frame)cancelAnimationFrame(frame);frame=0;void audio.setVisible(false);return;}
    disposed=true;if(frame)cancelAnimationFrame(frame);observer.disconnect();resizeObserver.disconnect();void audio.setEnabled(false);try{webgl?.dispose();}catch{}
  });
  window.addEventListener("pageshow",event=>{if(event.persisted){void audio.setVisible(!document.hidden);resize();reconcile();}});
  setMode(mode);setBackend("loading");sync();renderMotion();intensityLabel();setIntensity(intensity);resize();reconcile();
  // Keep the initial UI responsive and the fallback visible until the actual
  // GPU renderer has rendered a frame successfully.
  try{
    const {WebGLWorld}=await import("./webgl-world.js?v=6");
    if(disposed)return;
    webgl=new WebGLWorld(root,compact,()=>{if(!disposed)useFallback();});
    const {w,h}=dimensions();webgl.resize(w,h);webgl.setIntensity(intensity);webgl.glassEnabled=glass;webgl.setMode(mode);
    if(effects)webgl.render(time,px,py,.033,true);
    world=webgl;fallbackCanvas.hidden=true;setBackend("webgl");
  }catch{useFallback();}
}

void init();

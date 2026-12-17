import { FallbackWorld } from "./fallback-world.js?v=12";
import { createAtmosphereAudio } from "./audio.js?v=8";
import { EnvironmentBlend, environmentKey } from "./environment.js?v=1";
import { clamp } from "./math.js?v=4";
import { DEFAULT_TUNING, RAIN_PRESETS, rainTuning, residentMode } from "./rain-tuning.js?v=1";
import { connectResidentActions } from "./actors/resident-api.js";
import { LightTransition, projectionSettings } from "./projection-mask.js?v=11";

const $=id=>document.getElementById(id);
const root=$("rain-world"),fallbackCanvas=$("rain-fallback"),motionButton=$("scene-motion"),soundButton=$("scene-sound"),focusButton=$("scene-focus");
const effectsButton=$("scene-effects"),environmentControl=$("scene-environment");
const cameraControl=$("scene-camera"),cameraField=$("observer-control"),locationLabel=$("scene-location");
const shapeControl=$("light-shape"), sizeControl=$("light-size"), messageControl=$("light-message"), fireControl=$("scene-fire");
const sliders=[...document.querySelectorAll("[data-rain-layer]")];
const projectionLabels={
  heart:"心形雨",half:"半心雨",crescent:"月牙雨",ring:"环形雨",spark:"星芒雨",ridge:"山脊雨",text:"文字雨"
};
const tunePanel=$("scene-tuning"),tuneReset=$("tuning-reset");
const residentControls=[...tunePanel.querySelectorAll("[data-resident]")];
const tuneSliders=[...tunePanel.querySelectorAll("[data-tune]")];
const presets=[...tunePanel.querySelectorAll("[data-rain-preset]")];
const foldouts=[...document.querySelectorAll(".scene-folds details")];
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const read=k=>{try{return localStorage.getItem(k);}catch{return null;}};
const save=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
const MODELS=new Map([["gemini-4-argon","Gemini"],["glm-5.3","GLM"],["kimi-k3.1-pro","Kimi"],["qwen3.8-max","Qwen"],["deepseek-v4.1-flash","DeepSeek"]]);

async function init(){
  if(!root||!fallbackCanvas)return;
  const compact=innerWidth<820||matchMedia("(pointer:coarse)").matches;
  const fallback=new FallbackWorld(fallbackCanvas,compact);let world=fallback,webgl=null,disconnectResidents;
  const audio=createAtmosphereAudio();
  let tuning=rainTuning();
  try{tuning=rainTuning(JSON.parse(read("zeeke.rain.tuning")));}catch{}
  for(const control of residentControls)control.value=residentMode(read(control.dataset.storage));

  function renderTuning(){
    for(const input of tuneSliders){
      input.value=String(Math.round(tuning[input.dataset.tune]*100));
      const label=`${input.value}%`;
      input.setAttribute("aria-valuetext",label);
      input.parentElement.querySelector("output").value=label;
    }
    for(const button of presets){
      const selected=Object.entries(RAIN_PRESETS[button.dataset.rainPreset])
        .every(([key,value])=>tuning[key]===value);
      button.setAttribute("aria-pressed",String(selected));
    }
  }

  function updateTuning(value){
    tuning=rainTuning(value);
    renderTuning();
    world.setTuning(tuning);
    save("zeeke.rain.tuning",JSON.stringify(tuning));
    if(!shouldDraw())paint(true);
  }
  renderTuning();
  for(const input of tuneSliders)input.addEventListener("input",()=>{
    updateTuning({...tuning,[input.dataset.tune]:Number(input.value)/100});
  });
  for(const button of presets)button.addEventListener("click",()=>updateTuning(RAIN_PRESETS[button.dataset.rainPreset]));
  tuneReset.addEventListener("click",()=>updateTuning(DEFAULT_TUNING));
  for(const control of residentControls)control.addEventListener("change",()=>{
    if(world===webgl)world.setResident(control.dataset.resident,control.value);
    save(control.dataset.storage,control.value);
    if (control.value === "hidden" && cameraControl.selectedOptions[0]?.dataset.subject === control.dataset.resident) {
      cameraControl.value = "vista";
      setCamera();
    }
    renderCameraControl();
    if(!shouldDraw())paint(true);
  });
  for(const fold of foldouts) fold.querySelector("summary").addEventListener("click",()=>{
    if(!fold.open)for(const other of foldouts)if(other!==fold)other.open=false;
  });
  const initialEnvironment=environmentKey(read("zeeke.rain.environment"));
  const atmosphere=new EnvironmentBlend(initialEnvironment);
  environmentControl.value=initialEnvironment;
  audio.setMode(initialEnvironment);
  let projection=projectionSettings();
  try{projection=projectionSettings(JSON.parse(read("zeeke.rain.projection")));}catch{}
  const light=new LightTransition(projection.shape);
  shapeControl.value=projection.shape;
  sizeControl.value=String(Math.round(projection.size*100));
  messageControl.value=projection.text;
  fireControl.checked=projection.fire;

  function renderProjectionControls(){
    const size=`${Math.round(projection.size*100)}%`;
    sizeControl.parentElement.querySelector("output").value=size;
    sizeControl.setAttribute("aria-valuetext",size);
    $("light-message-field").hidden=projection.shape!=="text";
    const label=projectionLabels[projection.shape];
    const slider=$("scene-heart");
    slider.setAttribute("aria-label",label);
    slider.parentElement.querySelector("span").textContent=label;
  }
  function updateProjection(){
    projection=projectionSettings({
      shape:shapeControl.value,size:Number(sizeControl.value)/100,
      text:messageControl.value,fire:fireControl.checked
    });
    renderProjectionControls();
    light.select(projection.shape,performance.now(),!shouldDraw());
    world.setProjection(projection);
    save("zeeke.rain.projection",JSON.stringify(projection));
    if(!shouldDraw())paint(true);
  }
  renderProjectionControls();
  shapeControl.addEventListener("change",updateProjection);
  sizeControl.addEventListener("input",updateProjection);
  fireControl.addEventListener("change",updateProjection);
  messageControl.addEventListener("input",event=>{if(!event.isComposing)updateProjection();});
  messageControl.addEventListener("compositionend",updateProjection);
  const intensity={};
  const legacy=Number(read("zeeke.rain.intensity.v3"));
  const previous=legacy>=.22&&legacy<=1.2?legacy:null;
  for(const slider of sliders){
    const layer=slider.dataset.rainLayer;
    const saved=read(`zeeke.rain.${layer}.intensity`);
    const initial=saved===null&&previous!==null?Math.round(previous*(layer==="wide"?55:100))/100:Number(slider.value)/100;
    const value=saved===null?initial:Number(saved);
    intensity[layer]=Number.isFinite(value)?clamp(value,0,1.2):initial;
  }
  let motion=!reduced.matches&&read("zeeke.rain.motion.v3")!=="off",frame=0,last=0,time=0;
  let focused=false,disposed=false,slowFrames=0,layoutFrame=0;
  function refreshOptics(){
    if(layoutFrame||motion||!effects||world===fallback||document.hidden)return;
    layoutFrame=requestAnimationFrame(()=>{
      layoutFrame=0;
      paint(true,0,true);
      if(document.querySelector("dialog.in-flight"))refreshOptics();
    });
  }
  let effects=read("zeeke.rain.effects.v2")!=="off";
  function applyEffects(){
    root.hidden=!effects;
    document.body.dataset.rainEffects=effects?"on":"off";
    effectsButton.setAttribute("aria-pressed",String(effects));
    motionButton.disabled=!effects;
    environmentControl.disabled=!effects;
    for(const control of [...tuneSliders,...presets,tuneReset])control.disabled=!effects;
    for(const control of residentControls)control.disabled=!effects||root.dataset.renderer!=="webgl";
    $("resident-compat").hidden=root.dataset.renderer!=="compatibility";
    renderCameraControl();
    for(const control of [...sliders,shapeControl,sizeControl,messageControl,fireControl])control.disabled=!effects;
  }
  function dimensions(){return {w:Math.max(1,root.clientWidth||innerWidth),h:Math.max(1,root.clientHeight||innerHeight)};}
  function resize(){const {w,h}=dimensions();world.resize(w,h);paint(true);}
  function setBackend(kind){root.dataset.renderer=kind;$("scene-engine").textContent=kind==="webgl"?"实时雨景":kind==="loading"?"雨景加载中":"轻量雨景";applyEffects();}
  function renderSlider(slider){
    const level=Math.round(intensity[slider.dataset.rainLayer]*100);
    slider.value=String(level);
    slider.parentElement.querySelector("output").value=`${level}%`;
    slider.setAttribute("aria-valuetext",level?`${level}%`:"关闭");
  }
  function applyIntensity(renderer){
    for(const [layer,value] of Object.entries(intensity))renderer.setIntensity(layer,value);
  }
  function renderMotion(){motionButton.setAttribute("aria-pressed",String(motion));motionButton.setAttribute("aria-label",motion?"暂停雨景动画":"播放雨景动画");motionButton.title=motion?"暂停雨景":"播放雨景";}
  function shouldDraw(){return !disposed&&effects&&motion&&!document.hidden;}
  function paint(instant=false,delta=.033,opticsOnly=false){
    if(!effects||document.hidden)return;
    try{
      if(opticsOnly&&world===webgl)world.renderOptics(instant?0:delta);
      else {
        const now=performance.now();
        world.render(time,delta,instant,light.sample(now),atmosphere.sample(now));
        if(world===webgl){
          renderLocation();
          if(audio.enabled)audio.setShore(webgl.journey.weights);
          const traveler=webgl.lumen;
          audio.followChimes(traveler.resident.visible ? traveler.state?.interaction : null,
            traveler.mode==="live" && !instant && webgl.journey.weights.z>.65);
        }
      }
    }
    catch(err){if(world===webgl){console.warn("3D atmosphere unavailable; using the local compatibility renderer.");useFallback();}else{console.warn("Rain compatibility renderer unavailable.");motion=false;renderMotion();}}
  }
  function useFallback(){
    disconnectResidents?.();
    if(webgl){try{webgl.dispose();}catch{}webgl=null;}
    world=fallback;audio.setShore(null);fallbackCanvas.hidden=false;setBackend("compatibility");
    applyIntensity(world);world.setProjection(projection);world.setTuning(tuning);const {w,h}=dimensions();world.resize(w,h);paint(true);
  }
  function tick(now){
    frame=0;if(!shouldDraw())return;
    const dialog=document.querySelector("dialog[open]");
    const inFlight=dialog?.classList.contains("in-flight");
    const tuning=$("scene-controls").querySelector("details[open]");
    const period=1000/(inFlight?30:dialog?18:tuning?24:compact||world===fallback?30:45);
    if(!last||now-last>=period-1){
      if(!inFlight&&world===webgl&&last&&webgl.renderScale>.60){
        slowFrames=now-last>(dialog?100:72)?slowFrames+1:Math.max(0,slowFrames-1);
        if(slowFrames>=5){
          const {w,h}=dimensions();webgl.reduceResolution(w,h);slowFrames=0;
        }
      }
      const elapsed = last ? (now - last) / 1000 : .033;
      last = now;
      time += Math.min(.32, elapsed);
      // A flying dialog uses the last environment texture. Its continuous
      // edge refraction only needs the lightweight window composition pass.
      paint(false,Math.min(.12,elapsed),inFlight);
    }
    frame=requestAnimationFrame(tick);
  }
  function reconcile(){
    if(shouldDraw()){
      if(!frame){last=0;slowFrames=0;frame=requestAnimationFrame(tick);}
    }else{
      light.select(projection.shape,performance.now(),true);
      atmosphere.select(environmentControl.value,performance.now(),true);
      if(layoutFrame)cancelAnimationFrame(layoutFrame);
      layoutFrame=0;
      if(frame)cancelAnimationFrame(frame);
      frame=0;last=0;paint(true);
    }
  }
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
  environmentControl.addEventListener("change",()=>{
    const key=environmentKey(environmentControl.value);
    atmosphere.select(key,performance.now(),!shouldDraw());
    audio.setMode(key);
    save("zeeke.rain.environment",key);
    if(!shouldDraw())paint(true);
  });
  effectsButton.addEventListener("click",()=>{
    effects=!effects;save("zeeke.rain.effects.v2",effects?"on":"off");applyEffects();resize();reconcile();
  });
  motionButton.addEventListener("click",()=>{motion=!motion;save("zeeke.rain.motion.v3",motion?"on":"off");renderMotion();reconcile();});
  reduced.addEventListener?.("change",event=>{motion=!event.matches&&read("zeeke.rain.motion.v3")!=="off";renderMotion();reconcile();});
  for(const slider of sliders){
    const layer=slider.dataset.rainLayer;
    renderSlider(slider);
    slider.addEventListener("input",()=>{
      intensity[layer]=clamp(Number(slider.value)/100,0,1.2);
      world.setIntensity(layer,intensity[layer]);
      renderSlider(slider);
      save(`zeeke.rain.${layer}.intensity`,String(intensity[layer]));
      paint(true);
    });
  }
  soundButton.disabled=!audio.supported;
  soundButton.addEventListener("click",async()=>{
    if(world===webgl)audio.setShore(webgl.journey.weights);
    const enabled=await audio.setEnabled(!audio.enabled);
    soundButton.setAttribute("aria-pressed",String(enabled));
    soundButton.setAttribute("aria-label",enabled?"关闭环境声音":"开启环境声音");
  });
  function renderCameraControl(){
    cameraField.hidden = !focused || !effects || world !== webgl;
    for (const control of residentControls) {
      for (const option of cameraControl.options) {
        if(option.dataset.subject===control.dataset.resident)option.disabled=control.value==="hidden";
      }
    }
    renderLocation();
  }
  function renderLocation(){
    const followsLumen = cameraControl.selectedOptions[0]?.dataset.subject === "lumen";
    const followsHome = cameraControl.value.startsWith("home-");
    const followsForest = cameraControl.value.startsWith("forest-");
    locationLabel.hidden = cameraField.hidden || (!followsLumen && !followsHome && !followsForest);
    if (!locationLabel.hidden && webgl?.journey.location) {
      const resident=webgl.lumen.resident.visible ? webgl.lumen.state : null;
      let name=followsForest ? "雾杉谷" : followsHome ? "旅人的家" : webgl.journey.location.name;
      const room=resident?.room;
      if ((room && followsLumen) || (room==="home" && followsHome) || (room==="cabin" && followsForest)) {
        const building=room==="cabin" ? "木屋" : "小屋";
        const floor=resident.state==="stairs" ? "楼梯" : resident.level>1 ? "二楼" : "一楼";
        name=building+floor;
        const use=resident.interaction;
        if(use?.id==="cinema" && use.phase==="watching" && (followsLumen || cameraControl.value==="home-section"))
          name=use.program==="ascent"?"《云上来信》":"《归航》";
      }
      if (locationLabel.value !== name) locationLabel.value = name;
    }
  }
  function setCamera(){
    if (world !== webgl || !webgl) return;
    world.setCamera(focused ? cameraControl.value : "vista", !shouldDraw());
    if (!shouldDraw()) paint(true);
    else renderLocation();
  }
  cameraControl.addEventListener("change", setCamera);
  function setFocus(value){
    focused = value;
    document.body.classList.toggle("rain-focus", value);
    focusButton.setAttribute("aria-pressed", String(value));
    $("scene-focus-label").textContent = value ? "返回工作台" : "沉浸观雨";
    if (value) window.scrollTo({top:0, behavior:"instant"});
    else cameraControl.value = "vista";
    renderCameraControl();
    setCamera();
    refreshOptics();
  }
  focusButton.addEventListener("click",()=>setFocus(!focused));
  document.addEventListener("keydown",event=>{
    if(event.key!=="Escape"||event.isComposing||document.querySelector("dialog[open]"))return;
    const controls=foldouts.find(fold=>fold.open&&fold.contains(document.activeElement));
    if(controls){
      controls.open=false;
      controls.querySelector("summary").focus({preventScroll:true});
    }else if(focused)setFocus(false);
  });
  document.addEventListener("visibilitychange",()=>{void audio.setVisible(!document.hidden);reconcile();});
  const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(root);
  const panelObserver=new ResizeObserver(()=>{if(!motion)refreshOptics();});
  const dialogObserver=new MutationObserver(()=>{if(!motion)refreshOptics();});
  for(const panel of document.querySelectorAll(".float-card, .weather-controls, .task-dialog")){
    panelObserver.observe(panel);
    if(panel.matches("dialog"))dialogObserver.observe(panel,{attributes:true,attributeFilter:["class","open"]});
  }
  window.addEventListener("scroll",()=>{if(!motion)refreshOptics();},{passive:true});

  window.addEventListener("pagehide",event=>{
    if(event.persisted){if(frame)cancelAnimationFrame(frame);frame=0;void audio.setVisible(false);return;}
    disconnectResidents?.();
    disposed=true;if(frame)cancelAnimationFrame(frame);if(layoutFrame)cancelAnimationFrame(layoutFrame);observer.disconnect();resizeObserver.disconnect();panelObserver.disconnect();dialogObserver.disconnect();void audio.setEnabled(false);try{webgl?.dispose();}catch{}
  });
  window.addEventListener("pageshow",event=>{if(event.persisted){void audio.setVisible(!document.hidden);resize();reconcile();}});
  setBackend("loading");sync();renderMotion();applyIntensity(world);world.setProjection(projection);world.setTuning(tuning);resize();reconcile();
  // Keep the initial UI responsive and the fallback visible until the actual
  // GPU renderer has rendered a frame successfully.
  try{
    const {WebGLWorld}=await import("./webgl-world.js?v=25");
    if(disposed)return;
    webgl=new WebGLWorld(root,compact,()=>{if(!disposed)useFallback();},()=>{
      if(!disposed && !shouldDraw() && world===webgl)paint(true);
    });
    const {w,h}=dimensions();webgl.resize(w,h);applyIntensity(webgl);webgl.setProjection(projection);webgl.setTuning(tuning);
    for(const control of residentControls)webgl.setResident(control.dataset.resident,control.value);
    if(effects)webgl.render(time,.033,true,light.sample(performance.now()),atmosphere.sample(performance.now()));
    world=webgl;disconnectResidents=connectResidentActions(webgl.inhabitants,shouldDraw);fallbackCanvas.hidden=true;setBackend("webgl");
  }catch(err){console.warn("3D atmosphere could not start; using the local compatibility renderer.",err);useFallback();}
}

void init();

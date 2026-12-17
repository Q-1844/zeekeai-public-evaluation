import idle from "./idle.js?v=1";
import walk from "./walk.js?v=2";
import stairs from "./stairs.js?v=1";
import turn from "./turn.js?v=1";
import survey from "./survey.js?v=1";
import watchWater from "./watch-water.js?v=1";
import rest from "./rest.js?v=1";
import touch from "./rain-touch.js?v=1";
import lantern,{carry} from "./lantern.js?v=1";
import shelterLantern from "./shelter-lantern.js?v=1";
import braceWind from "./brace-wind.js?v=1";
import listen from "./listen.js?v=1";

import shakeRain from "./shake-rain.js?v=1";
import raiseLantern from "./raise-lantern.js?v=2";
import warmGlove from "./warm-glove.js?v=1";
import slowBreath from "./slow-breath.js?v=1";
import studySky from "./study-sky.js?v=1";
import greetEmber from "./greet-ember.js?v=1";

import quietJoy from "./quiet-joy.js?v=1";
import downcast from "./downcast.js?v=1";

export const actions=new Map([
  idle,walk,stairs,turn,survey,watchWater,rest,touch,carry,lantern,shelterLantern,braceWind,listen,
  shakeRain,raiseLantern,warmGlove,slowBreath,studySky,greetEmber,quietJoy,downcast
].map(clip=>[clip.id,clip]));

export function poseLayers(requests,state,capabilities) {
  const active=new Map();
  for (const request of requests) {
    const clip=actions.get(request.id);
    if(!clip || clip.channel==="locomotion" || clip.requires?.some(key=>!capabilities.has(key)))continue;
    const u=request.t/(request.duration??clip.duration);
    if(!clip.loop && (u<0 || u>1))continue;
    const layer=active.get(clip.channel);
    if(!layer || layer.clip.priority<=clip.priority)active.set(clip.channel,{clip,request,u:clip.loop?u%1:u});
  }
  const pose={};
  for(const {clip,request,u} of active.values()){
    const values=clip.sample({...state,...request,u});
    for(const [key,value] of Object.entries(values))pose[key]=(pose[key]||0)+value;
  }
  return pose;
}

import { angle, ease, plant, stride, unit } from "./feet.js?v=1";

export default {
  id:"turn",channel:"locomotion",duration:1.8,loop:false,priority:5,requires:["footing"],
  sample({motion:{at,yaw,toYaw},u}) {
    const change=angle(yaw,toYaw);
    const feet=[-1,1].map((side,index)=>{
      const lead=change>0?1-index:index;
      if(u*4<lead+1)return stride(plant(at,yaw,side),plant(at,yaw+change*.50,side),unit(u*4-lead),.077,side*.041,yaw);
      return stride(plant(at,yaw+change*.50,side),plant(at,yaw+change,side),unit(u*4-2-lead),.071,side*.034,yaw+change*.5);
    });
    const pivot=Math.sin(Math.PI*u);
    return {x:at[0],z:at[1],yaw:yaw+change*ease(u),feet,velocity:0,sway:0,bob:-.03*pivot,turn:change*pivot};
  }
};

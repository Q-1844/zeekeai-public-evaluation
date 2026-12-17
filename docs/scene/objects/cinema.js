import * as THREE from "../../vendor/three/three.module.min.js";
import { house, upstairs, upstairsSeat } from "../home/plan.js?v=2";
import { seatSwitch } from "./interactions.js?v=1";
import { paintReel } from "./reels.js?v=1";

export function createCinema(kit,{dark,iron,brass,wood}) {
  const {box,mesh,group}=kit;
  const stand=new THREE.Group();
  stand.position.set(house.x+8.64,upstairs,house.front-4.43);
  stand.rotation.y=.40;
  group.add(stand);
  box(dark,[0,1.78,0],[3.94,2.25,.34],undefined,stand);
  box(brass,[0,1.78,.17],[3.76,2.11,.025],undefined,stand);
  box(iron,[0,1.78,.19],[3.72,2.08,.022],undefined,stand);
  box(wood,[0,.61,0],[4.08,.10,.62],undefined,stand);
  for(const x of [-1.61,1.61]){
    for(const z of [-.18,.18])
      box(dark,[x,.285,z],[.11,.59,.104],[z*.57,0,Math.sign(x)*.11],stand);
    box(wood,[x,.38,0],[.09,.075,.46],undefined,stand);
  }
  box(dark,[0,.37,0],[3.28,.07,.12],undefined,stand);
  const [x,z]=upstairsSeat;
  const keyY=upstairs+seatSwitch.top;
  const keyZ=z+seatSwitch.z;
  box(wood,[x+.02,keyY-.105,keyZ],[.86,.086,.19]);
  box(dark,[x+.18,keyY-.28,keyZ],[.075,.32,.12]);
  box(brass,[x+seatSwitch.x,keyY-.056,keyZ],[.16,.029,.16]);
  const key=mesh(new THREE.CylinderGeometry(.062,.062,.066,12),
    kit.finish(0xe39b53,0xb6592d,.54),[x+seatSwitch.x,keyY-.033,keyZ]);

  const display=new THREE.MeshBasicMaterial({color:0x16212b,toneMapped:false});
  const screen=mesh(new THREE.PlaneGeometry(3.60,2.025),display,[0,1.78,.204],undefined,stand);
  screen.name="Loft screen";
  screen.visible=false;
  let use,context,frame=-1,program;
  // Culled displays do no canvas work. Reflection and main camera share
  // exactly one upload, even when a resident is paused mid-screening.
  screen.onBeforeRender=()=>{
    if(!use?.power || typeof document==="undefined")return;
    if(!context){
      const canvas=document.createElement("canvas");
      canvas.width=480;canvas.height=270;
      context=canvas.getContext("2d",{alpha:false});
      if(!context)return;
      const map=new THREE.CanvasTexture(canvas);
      map.colorSpace=THREE.SRGBColorSpace;
      map.generateMipmaps=false;
      map.minFilter=THREE.LinearFilter;
      display.map=map;
      display.needsUpdate=true;
    }
    const tick=Math.floor(use.progress*192);
    if(tick===frame && program===use.program)return;
    frame=tick;program=use.program;
    paintReel(context,program,tick/192);
    display.map.needsUpdate=true;
  };
  return {
    update(interaction){
      use=interaction?.id==="cinema"?interaction:null;
      key.position.y=keyY-.033-.024*(use?.press??0);
      const power=use?.power??0;
      screen.visible=power>0;
      display.color.setScalar(.009+.86*power);
      return power;
    },
    dispose(){display.map?.dispose();display.dispose();}
  };
}

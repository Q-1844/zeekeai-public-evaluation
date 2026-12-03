export const unit = x => Math.max(0,Math.min(1,x));
export const ease = x => { const t=unit(x);return t*t*(3-2*t); };
export const mix = (a,b,t) => a+(b-a)*t;
export const angle = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a));

export function plant(point,yaw,side) {
  return {x:point[0]+side*.187*Math.cos(yaw),z:point[1]-side*.187*Math.sin(yaw),y:0,yaw,roll:0};
}

export function stride(a,b,q,height,bank=0,yaw=0) {
  const t=ease(q), swing=Math.sin(Math.PI*q)**2;
  return {
    x:mix(a.x,b.x,t)+Math.cos(yaw)*bank*swing,z:mix(a.z,b.z,t)-Math.sin(yaw)*bank*swing,
    y:swing*height,yaw:a.yaw+angle(a.yaw,b.yaw)*t,roll:Math.sin(q*2*Math.PI)*swing*.24
  };
}

export function repose(at,yaw) {
  return {x:at[0],z:at[1],yaw,feet:[plant(at,yaw,-1),plant(at,yaw,1)],velocity:0,sway:0,bob:0,turn:0};
}

export const envelope = (q,enter=.23,exit=.24) => ease(q/enter)*ease((1-q)/exit);

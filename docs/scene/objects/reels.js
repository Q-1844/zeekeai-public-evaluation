// A small screen on a rainy loft wall. Two silent journeys through layered
// indigo water and apricot skies. The skiff rides the waves, the gondola
// hangs from the envelope, and the moon and lighthouse ripple in the bay.
const {sin,cos,PI}=Math;
function disc(c,x,y,r,color) {
  c.fillStyle=color;
  c.beginPath();c.arc(x,y,r,0,2*PI);c.fill();
}
function polygon(c,color,...points) {
  c.fillStyle=color;
  c.beginPath(); c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++) c.lineTo(...points[i]);
  c.closePath();c.fill();
}
function gradient(c,top,bottom,a,b){
  const g=c.createLinearGradient(0,top,0,bottom);
  g.addColorStop(0,a);g.addColorStop(1,b);
  c.fillStyle=g;c.fillRect(0,top,480,bottom-top);
}
function mountain(c,h,depth,pan,color){
  c.fillStyle=color;c.beginPath();c.moveTo(0,270);
  for(let x=0;x<=484;x+=4){
    const p=(x+pan)*.022;
    const r=.54*sin(p)+.29*cos(2.71*p)+.12*sin(6.18*p)+.05*cos(12*p);
    c.lineTo(x,h-depth*r);
  }
  c.lineTo(484,270);c.fill();
}
function flock(c,t,x,y,color){
  c.strokeStyle=color;c.lineWidth=2;
  for(let i=0;i<5;i++){
    const px=x-i*22,py=y+sin(t*3+i)*6+Math.abs(i-1)*6;
    const lift=sin(t*41+i*1.8)*6;
    c.beginPath();c.moveTo(px-8,py-lift);
    c.quadraticCurveTo(px-3,py-3,px,py+1);
    c.quadraticCurveTo(px+4,py-4,px+9,py-lift);c.stroke();
  }
}
function beacon(c,u){
  gradient(c,0,179,"#11233e","#7aaaae");
  for(let i=0;i<64;i++)disc(c,i*137%480,i*i*13%127,1+.5*cos(12*u+i),"#ffeac999");
  disc(c,149+22*u,76-14*u,52,"#ffdfb421");
  disc(c,149+22*u,76-14*u,40,"#ffedbe");
  mountain(c,147,33,u*36,"#48738b");
  mountain(c,161,24,120+u*60,"#2c5067");
  gradient(c,173,270,"#477a88","#122941");
  for(let i=0;i<85;i++){
    const y=174+i*13%95,w=6+19*(1+sin(i*1.3+u*19));
    const x=i%4 ? 144+22*u+28*cos(i+u*20)-w*.5 : 378+20*sin(i+u*13)-w*.5;
    c.fillStyle=i%4 ? "#ffe8b973":"#ffac5e85";
    c.fillRect(x,y,w,1+(i%3)*.45);
  }
  polygon(c,"#152f42",[294,177],[323,155],[352,153],[386,131],[423,145],[455,141],[480,147],[480,181]);
  polygon(c,"#e9ccb2",[364,146],[371,79],[387,79],[395,140]);
  polygon(c,"#ce644b",[367,114],[369,99],[390,99],[392,114]);
  c.fillStyle="#193646";c.fillRect(365,76,28,6);c.fillRect(370,58,18,18);
  polygon(c,"#193646",[365,59],[379,46],[393,59]);
  const sweep=sin(u*PI*3.2);
  const ray=c.createLinearGradient(379,0,30,0);
  ray.addColorStop(0,"#ffdb90ab");ray.addColorStop(1,"#ffebbd00");
  polygon(c,ray,[378,63],[29,67+42*sweep-26],[29,67+42*sweep+26],[378,72]);
  disc(c,379,67,18,"#ffc47445");disc(c,379,67,7,"#fff6be");
  const x=25+272*u,y=221-u*29+2*sin(u*30);
  c.save();c.translate(x,y);c.rotate(.055*sin(u*22));
  polygon(c,"#102336",[-38,-7],[43,-10],[25,2],[-27,3]);
  polygon(c,"#f3b672",[-5,-77],[-5,-12],[-31,-13]);
  polygon(c,"#fff1c6",[-1,-67],[33,-15],[0,-12]);
  c.fillStyle="#ffecab";c.fillRect(-21,-5,6,3);c.fillRect(-12,-5,6,3);c.restore();
  for(let i=0;i<8;i++){
    c.fillStyle="#ffeabb80";c.fillRect(x-32-i*8+sin(i+u*32)*5,y+4+i%3*2,17,1.7);
  }
  flock(c,u,65+212*u,110-27*u,"#203141");
}
function ascent(c,u){
  gradient(c,0,270,"#9c5975","#ffce87");
  disc(c,295,110-u*32,64,"#ffd39749");disc(c,295,110-u*32,48,"#fff2c8");
  for(let i=0;i<10;i++){
    const x=((i*59+510-u*143)%600)-99,y=20+i*i%97;
    c.fillStyle="#ffdaa75b";c.fillRect(x,y,47+i*4,3+i%3);c.fillRect(x+34,y+7,71,1.4);
  }
  mountain(c,157,51,u*58,"#c97e77");
  mountain(c,191,47,197+u*116,"#945f71");
  for(let i=0;i<24;i++)disc(c,i*36-166*u,217+20*cos(i*2.4),33+10*sin(i),"#fcba8985");
  mountain(c,220,46,350+u*183,"#4a435b");
  flock(c,u,511-280*u,55+u*51,"#4b3b55");
  c.save();c.translate(79+274*u,152-86*u+6*sin(u*10));c.rotate(.064*sin(13*u));
  for(const sign of [-1,1]){
    polygon(c,"#502d42",[sign*15,27],[sign*6,57],[sign*4,57],[sign*13,27]);
  }
  for(const [w,color] of [[38,"#913447"],[28,"#ffe2a6"],[15,"#e65942"]]){
    c.fillStyle=color;c.beginPath();c.moveTo(0,-40);
    c.bezierCurveTo(w*1.33,-40,w*1.24,8,w*.26,37);
    c.lineTo(-w*.26,37);c.bezierCurveTo(-w*1.24,8,-w*1.33,-40,0,-40);c.fill();
  }
  disc(c,0,39,4,"#fff08e");
  c.fillStyle="#563348";c.fillRect(-8,51,16,11);
  c.fillStyle="#ffcb87";c.fillRect(-9,52,18,2);c.restore();
  mountain(c,259,51,41+u*292,"#203246");
}
export function paintReel(c,program,progress) {
  (program==="ascent"?ascent:beacon)(c,progress);
  const border=c.createRadialGradient(240,135,60,240,135,282);
  border.addColorStop(0,"#14152b00");border.addColorStop(1,"#1214278a");
  c.fillStyle=border;c.fillRect(0,0,480,270);
}

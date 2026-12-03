export default {
  id:"idle", channel:"body", duration:4.7, loop:true, priority:0,
  sample({time}) {
    const breath=Math.sin(time*1.34);
    const blink=.24+.76*Math.min(1,Math.abs((time+.93)%5.13-2.77)*16);
    return {breath,blink,headX:.045+breath*.015,headY:Math.sin(time*.53)*.065};
  }
};

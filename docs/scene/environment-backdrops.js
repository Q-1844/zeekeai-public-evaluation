import { seeded } from "./math.js?v=4";

// Rain observatory, looking across open water after dark. The central basin
// is clear for the projection. Shorelines meet y=0; every tree, rock and
// structure sits on its own distant bank. The water mirrors the same layers.
const WIDTH = 1280;
const HEIGHT = 240;
const layers = {
  pines: [
    { z: -105, width: 239, height: 31, colors: ["#2b4448", "#304a4a"], skyline: [[0,.54],[.16,.72],[.30,.43],[.41,.61],[.57,.27],[.68,.48],[.78,.53],[.89,.68],[1,.53]], jagged: .065 },
    { z: -74, width: 184, height: 25, colors: ["#162f33", "#263f3e"], skyline: [[0,.70],[.15,.72],[.26,.50],[.32,.37],[.44,.15],[.57,.13],[.69,.36],[.82,.68],[1,.57]], jagged: .042, trees: [115, .047, .22] },
    { z: -45, width: 130, height: 19, colors: ["#0c1e22", "#142a2a"], skyline: [[0,.48],[.18,.47],[.28,.29],[.35,.16],[.42,.08],[.55,.057],[.65,.16],[.74,.41],[.89,.49],[1,.57]], jagged: .025, trees: [95, .044, .29] }
  ],
  harbor: [
    { z: -106, width: 224, height: 27, colors: ["#343743", "#3b403f"], skyline: [[0,.36],[.14,.46],[.27,.34],[.41,.15],[.53,.18],[.65,.22],[.74,.41],[.94,.52],[1,.49]], jagged: .04 },
    { z: -70, width: 162, height: 16, buildings: true },
    { z: -43, width: 111, height: 17, lighthouse: true, portraitShift: -10.2 }
  ],
  aurora: [
    { z: -126, width: 253, height: 39, colors: ["#26344d", "#324257"], skyline: [[0,.53],[.13,.65],[.21,.40],[.36,.32],[.44,.49],[.56,.34],[.65,.72],[.72,.51],[.79,.66],[.88,.42],[1,.57]], jagged: .082, snow: true },
    { z: -70, width: 166, height: 23, colors: ["#101c32", "#23324b"], skyline: [[0,.58],[.15,.63],[.25,.39],[.34,.31],[.41,.12],[.51,.072],[.63,.16],[.72,.35],[.83,.55],[.91,.37],[1,.61]], jagged: .047, snow: true }
  ]
};

function drawLand(ctx, layer, random) {
  let segment = 0;
  const shore = Array.from({length: 129}, (_, n) => {
    const u = n / 128;
    if (u > layer.skyline[segment + 1][0]) segment++;
    const [x, a] = layer.skyline[segment], [next, b] = layer.skyline[segment + 1];
    const y = a + (b - a) * (u - x) / (next - x);
    return HEIGHT * (.98 - y - (random() - .5) * layer.jagged - Math.sin(u * 67) * layer.jagged * .27);
  });

  const tone = ctx.createLinearGradient(0, HEIGHT, 0, 22);
  tone.addColorStop(0, layer.colors[0]);
  tone.addColorStop(1, layer.colors[1]);
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT);
  shore.forEach((y, i) => ctx.lineTo(i * (WIDTH / 128), y));
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.fill();

  if (layer.snow) {
    for (let n = 1; n < 128; n++) {
      if (shore[n] > HEIGHT * .69 || shore[n - 1] < shore[n] + 2.3 || random() < .33) continue;
      const x = n * WIDTH / 128;
      ctx.fillStyle = random() < .21 ? "#70829b70" : "#62748a58";
      ctx.beginPath();
      ctx.moveTo(x - 4, shore[n] + 1);
      ctx.lineTo(x + 9, shore[n + 1] + 4);
      ctx.lineTo(x + 4 + random() * 9, shore[n] + 9 + random() * 16);
      ctx.lineTo(x + 1, shore[n] + 7);
      ctx.fill();
    }
  }

  if (layer.trees) {
    const [count, short, tall] = layer.trees;
    for (let n = 0; n < count; n++) {
      const u = (n + .42 + (random() - .5) * .8) / count;
      const x = u * WIDTH, i = Math.min(127, Math.floor(u * 128));
      const y = shore[i] + (shore[i + 1] - shore[i]) * (u * 128 - i) + 6 + random() * 14;
      const h = HEIGHT * (short + (tall - short) * random() ** 2.4) * Math.min(1, (HEIGHT - y) / 45);
      const twin = (random() - .5) * h * .18;
      ctx.fillStyle = random() < .25 ? layer.colors[1] : layer.colors[0];
      ctx.fillRect(x - .6, y - h * .80, 1.2, h * .8 + 2);
      ctx.beginPath();
      ctx.moveTo(x + twin, y - h);
      for (let tip = 1; tip <= 5; tip++) {
        const age = tip / 5;
        ctx.lineTo(x - h * age * (.14 + random() * .12), y - h * (1 - age * .80));
        ctx.lineTo(x - h * age * .064, y - h * (1.09 - age * .81));
      }
      for (let tip = 5; tip >= 1; tip--) {
        const age = tip / 5;
        ctx.lineTo(x + h * age * (.14 + random() * .12), y - h * (1 - age * .77));
        ctx.lineTo(x + h * age * .064, y - h * (1.08 - age * .81));
      }
      ctx.fill();
    }
  }
}

function drawHarbor(ctx, random) {
  ctx.fillStyle = "#161e27";
  ctx.fillRect(0, 222, WIDTH, 18);
  for (let x = 0; x < WIDTH;) {
    const w = 12 + random() * 36;
    const middle = 1 - Math.exp(-(((x - 625) / 193) ** 2));
    const h = 10 + random() ** 2 * 102 * middle;
    const y = 226 - h;
    ctx.fillStyle = random() < .35 ? "#30363e" : "#202933";
    ctx.fillRect(x, y, w, h);
    if (random() < .26) {
      ctx.fillRect(x + w * .21, y - 6, w * .51, 6);
      ctx.fillRect(x + w * .51, y - 15, 1.2, 13);
    }
    for (let yy = y + 7; yy < 219; yy += 7) {
      for (let xx = x + 4; xx < x + w - 2; xx += 6) {
        if (random() < .25) {
          ctx.fillStyle = random() < .21 ? "#eac58bcd" : "#ba94697c";
          ctx.fillRect(xx, yy, 2.5 + random(), 1.6);
        }
      }
    }
    x += w + 2 + random() * 5;
  }
  for (const x of [170, 285, 868, 1080]) {
    const y = 155 + random() * 39;
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#151d25";
    ctx.beginPath();
    ctx.moveTo(x, 228);
    ctx.lineTo(x + 7, y);
    ctx.lineTo(x + 55, y + 16);
    ctx.lineTo(x + 31, y + 18);
    ctx.lineTo(x + 31, y + 50);
    ctx.moveTo(x + 10, y + 15);
    ctx.lineTo(x + 52, y + 16);
    ctx.stroke();
  }
  for (let x = 24; x < WIDTH; x += 33 + random() * 17) {
    ctx.fillStyle = "#ddaf78a0";
    ctx.fillRect(x, 225 - random() * 5, 4 + random() * 5, 1.6);
  }
}

function drawLighthouse(ctx, random) {
  const x = 878, y = 136;
  ctx.fillStyle = "#121b24";
  ctx.beginPath();
  ctx.moveTo(WIDTH, HEIGHT);
  ctx.lineTo(x - 57, HEIGHT);
  for (let i = 0; i < 31; i++) ctx.lineTo(x - 51 + i * 14.9, 208 + random() * 10 - 8 * Math.sin(i * .32));
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.fill();

  const halo = ctx.createRadialGradient(x,y - 10,3,x,y - 10,44);
  halo.addColorStop(0,"#d9a16a5a");
  halo.addColorStop(.38,"#c9955b20");
  halo.addColorStop(1,"#a8764900");
  ctx.save();
  ctx.translate(x,y - 10);
  ctx.scale(1.21,.74);
  ctx.translate(-x,-y + 10);
  ctx.fillStyle = halo;
  ctx.fillRect(x - 46,y - 56,92,92);
  ctx.restore();

  ctx.fillStyle = "#283541";
  ctx.beginPath();
  ctx.moveTo(x - 12, y);
  ctx.lineTo(x + 11, y);
  ctx.lineTo(x + 16, 213);
  ctx.lineTo(x - 17, 213);
  ctx.fill();
  ctx.fillStyle = "#697577";
  ctx.fillRect(x - 5, y + 5, 2, 53);
  ctx.fillStyle = "#222931";
  ctx.fillRect(x - 15, y - 21, 30, 22);
  ctx.fillRect(x - 18, y, 36, 3);
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 21);
  ctx.lineTo(x, y - 34);
  ctx.lineTo(x + 16, y - 21);
  ctx.fill();
  ctx.fillStyle = "#f5d49b";
  ctx.fillRect(x - 10, y - 16, 20, 12);
  ctx.fillStyle = "#675e46";
  ctx.fillRect(x - 3, y - 16, 1.6, 12);
  ctx.fillRect(x + 4, y - 16, 1.6, 12);
}

export function makeBackdrops(key, createCanvas = () => document.createElement("canvas")) {
  return (layers[key] ?? []).map((layer, i) => {
    const canvas = createCanvas();
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d");
    const random = seeded(43987 + 7347 * i);
    if (layer.buildings) drawHarbor(ctx, random);
    else if (layer.lighthouse) drawLighthouse(ctx, random);
    else drawLand(ctx, layer, random);
    if (layer.skyline) {
      const bank = ctx.createLinearGradient(0,HEIGHT - 17,0,HEIGHT);
      bank.addColorStop(0,"#0000");
      bank.addColorStop(1,"#000e");
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = bank;
      ctx.fillRect(0,HEIGHT - 17,WIDTH,17);
    }
    return { canvas, z: layer.z, width: layer.width, height: layer.height, portraitShift: layer.portraitShift ?? 0 };
  });
}

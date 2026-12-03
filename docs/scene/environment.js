export const ENVIRONMENTS = {
  rain: {
    water: 0x131c23, rain: 0x9bb8ca, glass: .72, swell: 1, sound: [170, 2400, .095],
    sky: ["#060809", "#101418", "#080c10"], fallbackRain: "#a5bac8"
  },
  pines: {
    water: 0x162c2c, rain: 0xa6c7b3, glass: .75, swell: .69, sound: [95, 1620, .092],
    sky: ["#0d1f23", "#355050", "#111f22"], fallbackRain: "#afc8bd"
  },
  harbor: {
    water: 0x262825, rain: 0xc2bac2, glass: .81, swell: 1.24, sound: [53, 1140, .10],
    sky: ["#111a26", "#434341", "#171d22"], fallbackRain: "#bdb7c2"
  },
  aurora: {
    water: 0x102538, rain: 0x94b9cb, glass: .70, swell: .57, sound: [74, 840, .084],
    sky: ["#0b1027", "#263953", "#101829"], fallbackRain: "#9dbdce"
  }
};
export const ENVIRONMENT_KEYS = Object.keys(ENVIRONMENTS);

export function environmentKey(value) {
  return Object.hasOwn(ENVIRONMENTS, value) ? value : "rain";
}

// The mix is sampled once per frame, including when another environment
// interrupts the transition. Both the sky and its mirrored camera use it.
export class EnvironmentBlend {
  constructor(key) {
    this.target = environmentKey(key);
    this.current = new Float32Array(ENVIRONMENT_KEYS.length);
    this.current[ENVIRONMENT_KEYS.indexOf(this.target)] = 1;
    this.from = this.current.slice();
    this.started = -Infinity;
  }

  select(key, now, instant = false) {
    if (key === this.target && !instant) return;
    this.from.set(this.sample(now));
    this.target = environmentKey(key);
    this.started = instant ? -Infinity : now;
  }

  sample(now) {
    const t = Math.max(0, Math.min(1, (now - this.started) / 970));
    const ease = t * t * (3 - 2 * t);
    const target = ENVIRONMENT_KEYS.indexOf(this.target);
    for (let i = 0; i < this.current.length; i++) {
      this.current[i] = this.from[i] * (1 - ease) + (i === target ? ease : 0);
    }
    return this.current;
  }
}

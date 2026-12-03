// All color values in this shader are linear. The same sky radiance is
// used by the horizon of the water and by the mirrored scene.
export const ENVIRONMENT_SKY = /* glsl */ `
  float airHash(vec2 p) {
    return fract(sin(dot(p, vec2(51.7, 113.9))) * 43758.54);
  }

  float airNoise(vec2 p) {
    vec2 tile = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(airHash(tile), airHash(tile + vec2(1,0)), f.x),
      mix(airHash(tile + vec2(0,1)), airHash(tile + vec2(1,1)), f.x), f.y);
  }

  float airCloud(vec2 p) {
    return airNoise(p) * .58 + airNoise(p * 2.07 + 7.2) * .28
      + airNoise(p * 4.2 + vec2(1.6, 13.9)) * .14;
  }

  vec3 valleySky(vec3 d, float time) {
    float altitude = max(0.0, d.y);
    float haze = exp(-abs(d.y - .02) * 7.4);
    float cloud = airCloud(vec2(d.x * 7.2 + time * .014, d.y * 32.0));
    float clearing = exp(-pow(abs(d.x + .22) * 2.2, 2.0));
    return mix(vec3(.004, .014, .018),vec3(.047, .092, .086), haze * (.70 + clearing * .30))
      * (.66 + cloud * .48) + vec3(.015,.025,.024) * cloud * exp(-altitude * 14.0);
  }

  vec3 harborSky(vec3 d, float time) {
    float low = exp(-abs(d.y + .014) * 8.4);
    float broad = exp(-pow(abs(d.x - .40) * 2.0, 2.0));
    float clouds = airCloud(vec2(d.x * 8.0 - time * .012, d.y * 42.0));
    vec3 dusk = mix(vec3(.005,.011,.024), vec3(.052,.058,.058), low);
    dusk += vec3(.040,.023,.012) * broad * low * low;
    return dusk * (.65 + clouds * .48);
  }

  vec3 auroraSky(vec3 d, float time) {
    float height = d.y;
    float horizon = exp(-abs(height) * 8.0);
    vec3 color = mix(vec3(.007,.010,.033), vec3(.031,.063,.094), horizon * .64);
    vec2 q = vec2(d.x * 47.0, height * 40.0);
    vec2 index = floor(q);
    vec2 star = fract(q) - vec2(airHash(index + 4.1),airHash(index + 11.8)) * .78 - .11;
    float starSeed = airHash(index);
    float point = exp(-dot(star,star) * (170.0 + 110.0 * starSeed));
    color += vec3(.67,.78,1.0) * point * smoothstep(.79,.98,starSeed)
      * smoothstep(.04,.18,height) * .35;

    float x = d.x;
    float drift = time * .090;
    float form = sin(x * 5.4 + .27 + drift) * .044 + sin(x * 11.3 - drift * .63) * .019;
    float gate = (1.0 - smoothstep(.23,.83,abs(x + .06)));
    for (int layer=0; layer<2; layer++) {
      float k = float(layer);
      float y = height - (.137 + form + k * .091 + k * sin(x * 8.8 + drift) * .033);
      float ribs = airNoise(vec2(x * (72.0 + k * 22.0) + drift * (2.0 + k), k + 7.0));
      float lower = smoothstep(-.009, .006, y);
      float falloff = .043 + ribs * .071;
      float curtain = lower * exp(-max(y,0.0) / falloff) * (1.0 - smoothstep(.075,.19,y));
      float edge = exp(-pow(abs(y) * 83.0, 2.0)) * .55;
      float folds = .30 + ribs * .63 + sin(x * 205.0 + drift + ribs * 2.0) * .10;
      vec3 tint = mix(vec3(.032,.35,.215), vec3(.098,.065,.31), smoothstep(.019,.155,y));
      color += tint * (curtain + edge) * folds * gate * (k == 0.0 ? .81 : .45);
    }
    return color;
  }

  vec3 atmosphereRadiance(vec3 d, vec4 environment, float curtain, float time) {
    vec3 light = vec3(0.0);
    if (environment.x > .001) light = skyRadiance(d, curtain) * environment.x;
    if (environment.y > .001) light += valleySky(d,time) * environment.y;
    if (environment.z > .001) light += harborSky(d,time) * environment.z;
    if (environment.w > .001) light += auroraSky(d,time) * environment.w;
    return light;
  }
`;

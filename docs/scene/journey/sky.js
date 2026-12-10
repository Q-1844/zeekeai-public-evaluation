export const JOURNEY_SKY = /* glsl */ `
  vec3 campSky(vec3 d, float time) {
    float haze = exp(-abs(d.y-.015)*7.2);
    vec3 sky = mix(vec3(.004,.009,.024),vec3(.012,.036,.057),haze);
    vec2 cell = vec2(d.x*101.,d.y*83.);
    vec2 grid = floor(cell);
    vec2 point = fract(cell)-vec2(airHash(grid + 2.3),airHash(grid - 3.6))*.68-.17;
    float star = exp(-dot(point,point)*205.)*smoothstep(.82,.99,airHash(grid + 8.9));
    float cloud = airCloud(vec2(d.x*7.5 + time*.008,d.y*30.));
    sky += vec3(.30,.42,.59)*star*smoothstep(.04,.18,d.y)*(.86-.48*cloud);
    vec2 moon = (d.xy-vec2(-.16,.16))*vec2(.96,1.);
    float m = length(moon);
    float crescent = (1.-smoothstep(.016,.022,m))*smoothstep(.016,.021,length(moon-vec2(.009,.004)));
    sky += vec3(.50,.68,.83)*crescent + vec3(.045,.068,.096)*exp(-m*27.);
    return sky;
  }

  vec3 afterglowSky(vec3 d, float time) {
    float horizon = exp(-abs(d.y-.015)*5.5);
    float warmth = exp(-pow((d.x-.13)*1.9,2.));
    float cloud = airCloud(vec2(d.x*8.3 + time*.017,d.y*32.));
    vec3 sky = mix(vec3(.062,.083,.135),vec3(.255,.107,.071),horizon*(.60+.40*warmth));
    sky += vec3(.31,.112,.037)*warmth*exp(-abs(d.y-.025)*12.);
    float gap = airCloud(vec2(d.x*6.7-time*.009,d.y*55. + 21.0));
    sky = mix(sky,sky*vec3(.67,.62,.72),smoothstep(.46,.70,cloud)*.63);
    sky += vec3(.17,.081,.053)*smoothstep(.49,.74,gap)*horizon*.46;
    float sun = length((d.xy-vec2(.118,.13))*vec2(1.05,1.));
    sky += vec3(.80,.46,.19)*(1.-smoothstep(.025,.030,sun))*(.86-.25*cloud);
    sky += vec3(.22,.103,.034)*exp(-sun*16.);
    return sky;
  }

  vec3 windSky(vec3 d, float time) {
    float horizon = exp(-abs(d.y-.045)*6.4);
    vec2 p = vec2(d.x*8.9+time*.119,d.y*31.+time*.022);
    float low = airCloud(p);
    float upper = airCloud(vec2(d.x*7.3 + time*.057, d.y*54.-18.5));
    vec3 sky = mix(vec3(.046,.068,.100),vec3(.23,.29,.31),horizon*(.89-.37*low));
    sky *= .68 + .52*smoothstep(.28,.72,upper);
    sky += vec3(.095,.105,.093)*smoothstep(.45,.74,low)*horizon*.42;
    return sky;
  }

  vec3 forestSky(vec3 d, float time) {
    float low=exp(-abs(d.y-.032)*4.8);
    float light=exp(-pow((d.x+.19)*1.82,2.0)-pow((d.y-.137)*3.5,2.0));
    float cloud=airCloud(vec2(d.x*7.3+time*.012,d.y*21.0));
    vec3 sky=mix(vec3(.069,.118,.126),vec3(.218,.267,.199),low);
    sky += light*vec3(.194,.151,.086)*(.66+cloud*.45);
    float disc=length((d.xy-vec2(-.16,.173))*vec2(.98,1.));
    sky += vec3(.58,.43,.256)*(1.-smoothstep(.027,.036,disc))*(.57+.32*cloud);
    sky += vec3(.20,.133,.064)*exp(-disc*14.0);
    return sky*(.92+.095*cloud);
  }

  vec3 shorelineSky(vec3 d, vec4 environment, float curtain, float time, vec4 weights) {
    float base = 1.0 - dot(weights,vec4(1.));
    vec3 sky = vec3(0.);
    if (base > .001) sky += atmosphereRadiance(d,environment,curtain,time)*base;
    if (weights.x > .001) sky += campSky(d,time)*weights.x;
    if (weights.y > .001) sky += afterglowSky(d,time)*weights.y;
    if (weights.z > .001) sky += windSky(d,time)*weights.z;
    if (weights.w > .001) sky += forestSky(d,time)*weights.w;
    return sky;
  }
`;

// World-facing vocabulary. The same intent can resolve to distinct rigs,
// gestures and prop interactions; nothing here owns a joint or a scene node.
export const residentMoods = Object.freeze([
  "calm", "curious", "weary", "wary", "playful", "friendly", "happy", "sad"
]);

export const residentBehaviors = Object.freeze([
  ["observe", "观察", "安静地看周围环境"],
  ["listen", "倾听", "停下侧耳听环境的声音"],
  ["rest", "放松", "在原地缓一缓，不强制改变位置或寻找座位"],
  ["shelter", "保护自己", "护住灯火、身体或自己的火苗"],
  ["express-joy", "欣喜", "以角色自己的方式流露愉快"],
  ["express-sadness", "低落", "以克制的姿态表现低落"],
  ["greet", "问候", "向可感知范围内的另一位居民打招呼"]
].map(([id,label,description])=>Object.freeze({id,label,description})));

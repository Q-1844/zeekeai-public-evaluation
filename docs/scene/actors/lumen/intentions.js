import { actions } from "./actions/index.js?v=8";

export const lumenIntentions = new Map([
  ["survey", "巡视四周", ["curious"], ["observe"]],
  ["listen", "驻足侧耳", ["calm", "wary"], ["listen"]],
  ["watch-water", "俯看湖水", ["calm"], ["observe"], ["rain", "dusk"]],
  ["check-lantern", "看看提灯", ["curious", "wary"], ["observe"]],
  ["rain-touch", "伸手接雨", ["curious", "playful"], ["observe"], ["rain"]],
  ["shelter-lantern", "护住灯火", ["wary"], ["shelter"], ["camp", "wind"]],
  ["brace-wind", "迎风拢斗篷", ["wary"], ["shelter"], ["wind"]],
  ["shake-rain", "甩掉手套上的雨水", ["weary", "playful"], [], ["rain"]],
  ["raise-lantern", "举灯照向雾里", ["curious", "wary"], ["observe"], ["camp", "forest"]],
  ["warm-glove", "借灯暖手", ["weary", "calm"], ["rest"], ["camp", "home", "cabin"]],
  ["slow-breath", "慢慢吐出一口气", ["weary", "calm"], ["rest"]],
  ["study-sky", "抬头望天", ["calm", "curious"], ["observe"], ["rain", "camp", "dusk", "wind", "forest"]],
  ["greet-ember", "向余烬打招呼", ["friendly"], ["greet"], ["rain"]],
  ["quiet-joy", "欣喜地提起灯", ["happy", "playful"], ["express-joy"]],
  ["downcast", "低头收拢提灯", ["sad"], ["express-sadness"]]
].map(([id, label, moods, behaviors, sites]) => {
  const {duration, requires} = actions.get(id);
  return [id, {id, label, duration, requires, moods, sites, behaviors}];
}));

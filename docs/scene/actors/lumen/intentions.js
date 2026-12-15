import { actions } from "./actions/index.js?v=7";

export const lumenIntentions = new Map([
  ["survey", "巡视四周", ["curious"]],
  ["listen", "驻足侧耳", ["calm", "wary"]],
  ["watch-water", "俯看湖水", ["calm"], ["rain", "dusk"]],
  ["check-lantern", "看看提灯", ["curious", "wary"]],
  ["rain-touch", "伸手接雨", ["curious", "playful"], ["rain"]],
  ["shelter-lantern", "护住灯火", ["wary"], ["camp", "wind"]],
  ["brace-wind", "迎风拢斗篷", ["wary"], ["wind"]],
  ["shake-rain", "甩掉手套上的雨水", ["weary", "playful"], ["rain"]],
  ["raise-lantern", "举灯照向雾里", ["curious", "wary"], ["camp", "forest"]],
  ["warm-glove", "借灯暖手", ["weary", "calm"], ["camp", "home", "cabin"]],
  ["slow-breath", "慢慢吐出一口气", ["weary", "calm"]],
  ["study-sky", "抬头望天", ["calm", "curious"], ["rain", "camp", "dusk", "wind", "forest"]],
  ["greet-ember", "向余烬打招呼", ["friendly"], ["rain"]]
].map(([id, label, moods, sites]) => {
  const {duration, requires} = actions.get(id);
  return [id, {id, label, duration, requires, moods, sites}];
}));

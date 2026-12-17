import { actions, poseLayers } from "./actions/index.js?v=8";
import { repose } from "./actions/feet.js?v=1";
import { bridgeHeight } from "../encounter-layout.js?v=1";
import { encounterPulse as pulse } from "../resident-encounter.js?v=1";

const capabilities = new Set(["lantern"]);

export function poseLumenEncounter(frame, rain) {
  const { base, motion, end, facing, time, beat, weight, kind } = frame;
  const local = motion ? actions.get(motion.step.id).sample({
    motion: { ...motion.step, at: motion.step.from }, u: motion.u
  }) : repose(end, facing);
  const layers = [{ id: "idle", t: time }, { id: "carry", t: time }];
  const neutral = poseLayers(layers, { time, move: local.velocity, turn: local.turn }, capabilities);
  const lantern = kind === "lantern";
  const greeting = weight * pulse(beat, lantern ? .1 : .95, lantern ? 3.9 : 4.35);
  const nod = weight * pulse(beat, lantern ? .65 : 1.45, lantern ? 2.05 : 2.75, .35, .52);
  const shared = weight * pulse(beat, 4.60, 8.46, .95, 1.15);
  const lift = greeting * (lantern ? .33 : .066);
  return {
    ...base, ...local, ...neutral,
    feet: local.feet.map(foot => ({ ...foot, y: foot.y + bridgeHeight(foot.x, foot.z) })),
    y: bridgeHeight(local.x, local.z),
    headX: neutral.headX + nod * .17 + greeting * .13 - shared * (lantern ? .06 : .21),
    headY: neutral.headY + greeting * .20 - shared * (lantern ? .52 : .60),
    headZ: -.07 * shared,
    lanY: lift + shared * .06,
    lanZ: neutral.lanZ + lift * .46,
    lanX: -.16 * greeting,
    swing: neutral.swing - .28 * lift,
    handY: greeting * (lantern ? .035 : .25),
    handZ: greeting * .12,
    open: greeting * (lantern ? .15 : .63),
    state: motion?.step.id ?? (greeting > .01 ? (lantern ? "lantern-salute" : "greet-ember") : shared > .01 ? "share-rain" : "idle"),
    capabilities: [...base.capabilities.filter(key => key !== "ember-nearby"),
      ...(frame.phase === "meeting" ? ["ember-nearby"] : [])],
    time, wet: rain, meetingStop: false
  };
}

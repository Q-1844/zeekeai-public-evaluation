import { residentBehaviors, residentMoods } from "./behavior-library.js?v=1";
export { residentBehaviors, residentMoods };
const waitLimit = 45;

export function fitsAction(action, {site, capabilities}) {
  return (!action.sites || action.sites.includes(site))
    && (!action.requires || action.requires.every(key => capabilities.has(key)));
}

export class ActionDirector {
  constructor(catalog, random = Math.random) {
    this.catalog = catalog;
    this.random = random;
    this.sequence = 0;
    this.current = null;
    this.override = null;
    this.previous = null;
  }

  list() {
    return Array.from(this.catalog.values(), action => ({
      id: action.id, label: action.label, duration: action.duration,
      moods: [...action.moods], behaviors: [...(action.behaviors ?? [])], sites: [...(action.sites ?? [])], requires: [...(action.requires ?? [])]
    }));
  }

  listBehaviors(context) {
    const actions = this.list();
    return residentBehaviors.map(behavior => {
      const variants = actions.filter(action => action.behaviors.includes(behavior.id));
      const eligible = context ? variants.filter(action => fitsAction(this.catalog.get(action.id), context)) : null;
      return {...behavior, actions: variants.map(action => action.id),
        eligibleHere: eligible?.map(action => action.id) ?? null};
    }).filter(behavior => behavior.actions.length);
  }

  status() {
    return this.current && {requestId: this.current.id, status: this.current.status,
      action: this.current.action ?? null, behavior: this.current.behavior ?? null, mood: this.current.mood ?? null};
  }

  request(intent, time) {
    const {action, mood, behavior} = intent ?? {};
    if ((action !== undefined && (behavior !== undefined || mood !== undefined))
        || (action === undefined && mood === undefined && behavior === undefined))
      return {ok: false, reason: "invalid-intent"};
    if (action !== undefined && !this.catalog.has(action)) return {ok: false, reason: "unknown-action"};
    if (mood !== undefined && !residentMoods.includes(mood)) return {ok: false, reason: "unknown-mood"};
    if (behavior !== undefined && !residentBehaviors.some(item => item.id === behavior))
      return {ok: false, reason: "unknown-behavior"};
    if (!Array.from(this.catalog.values()).some(item =>
      (mood === undefined || item.moods.includes(mood))
      && (behavior === undefined || item.behaviors?.includes(behavior))))
      return {ok: false, reason: behavior !== undefined ? "unsupported-behavior" : "unsupported-mood"};
    if (this.current?.status === "queued" || this.current?.status === "playing") return {ok: false, reason: "busy"};
    this.current = {id: ++this.sequence, status: "queued", action, mood, behavior, since: time};
    return {ok: true, ...this.status()};
  }

  cancel(requestId) {
    if (this.current?.id !== requestId || this.current?.status !== "queued") return false;
    this.current.status = "cancelled";
    return true;
  }

  hide() {
    if (this.current?.status === "queued" || this.current?.status === "playing") this.current.status = "cancelled";
    this.override = null;
  }

  select(time, progress, context) {
    const request = this.current;
    if (this.override) {
      const {id, start, ends, duration, target} = this.override;
      const elapsed = time - start;
      if (request.status === "playing" && elapsed >= duration - 1e-7) request.status = "completed";
      if (time < ends - 1e-7) return {id, elapsed: Math.max(0, elapsed), duration, ...(target === undefined ? {} : {target})};
      this.override = null;
    }
    if (request?.status !== "queued") return null;
    if (time - request.since >= waitLimit) {
      request.status = "expired";
      return null;
    }
    const start = time - progress.elapsed;
    // An existing standing pause owns the feet. Use its first frame and leave
    // enough room for the gesture to return to neutral before the next step.
    if (!context.standing || progress.elapsed > .13 || start < request.since - 1e-7) return null;
    const remaining = progress.duration - progress.elapsed;
    const options = (request.action !== undefined ? [this.catalog.get(request.action)]
      : Array.from(this.catalog.values()).filter(action =>
          (request.mood === undefined || action.moods.includes(request.mood))
          && (request.behavior === undefined || action.behaviors?.includes(request.behavior))))
      .filter(action => remaining >= action.duration * .75 && fitsAction(action, context));
    const fresh = options.filter(action => action.id !== this.previous);
    const candidates = fresh.length ? fresh : options;
    const action = candidates[Math.floor(this.random() * candidates.length)];
    if (!action) return null;
    const duration = Math.min(action.duration, remaining);
    this.previous = request.action = action.id;
    request.status = "playing";
    // Hold the gaze target of a started greeting, even if its recipient
    // subsequently moves out of view. Return to neutral without a snap.
    const target = action.behaviors?.includes("greet") ? context.target : undefined;
    this.override = {id: action.id, start: time, ends: start + progress.duration, duration, target};
    return {id: action.id, elapsed: 0, duration, ...(target === undefined ? {} : {target})};
  }
}

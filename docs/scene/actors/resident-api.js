import { residentBehaviors } from "./behavior-library.js?v=1";
export { residentBehaviors, residentMoods } from "./behavior-library.js?v=1";

let session;

export function connectResidentActions(inhabitants, isPlaying) {
  const connection = {inhabitants, isPlaying};
  session = connection;
  return () => { if (session === connection) session = undefined; };
}

const resident = id => session?.inhabitants.actors.get(id);

// Importable by same-page integrations. Return plain data, without exposing
// scene nodes, the renderer, the actor's route or its joint targets.
export const residentActions = Object.freeze({
  listResidents() {
    return session ? [...session.inhabitants.actors.keys()] : [];
  },

  listBehaviors(id) {
    if (id === undefined) return residentBehaviors.map(behavior => ({...behavior}));
    const seen = session?.inhabitants.observations.get(id);
    const context = seen?.capabilities ? {site: seen.site, capabilities: new Set(seen.capabilities)} : undefined;
    return resident(id)?.director?.listBehaviors(context) ?? [];
  },

  listActions(id) {
    return resident(id)?.director?.list() ?? [];
  },

  getState(id) {
    const actor = resident(id);
    if (!actor?.director) return null;
    const seen = session.inhabitants.observations.get(id);
    return {
      id, mode: actor.mode,
      playing: actor.mode === "live" && session.isPlaying(),
      position: seen ? {x: seen.x, y: seen.y, z: seen.z} : null,
      action: seen?.state ?? null, site: seen?.site ?? null,
      wet: seen?.wet ?? null, capabilities: [...(seen?.capabilities ?? [])],
      behaviors: [...(actor.director.catalog.get(seen?.state)?.behaviors ?? [])],
      encounter: seen?.encounter ? {...seen.encounter} : null,
      interaction: seen?.interaction ? {...seen.interaction} : null,
      request: actor.director.status()
    };
  },

  request(id, intent) {
    const actor = resident(id);
    if (!session) return {ok: false, reason: "unavailable"};
    if (!actor?.director) return {ok: false, reason: "unknown-resident"};
    if (actor.mode === "hidden") return {ok: false, reason: "hidden"};
    if (actor.mode !== "live" || !session.isPlaying()) return {ok: false, reason: "paused"};
    if (session.inhabitants.encounters?.frame(id) || session.inhabitants.observations.get(id)?.interaction) return {ok: false, reason: "busy"};
    return actor.director.request(intent, actor.clock);
  },

  cancel(id, requestId) {
    return resident(id)?.director?.cancel(requestId) ?? false;
  }
});

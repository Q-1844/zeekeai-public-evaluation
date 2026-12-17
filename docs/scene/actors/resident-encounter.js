import { angle, ease } from "./lumen/actions/feet.js?v=1";
import { bridgeLanding, emberMeetingSpot, emberShoreOffset, headingTo } from "./encounter-layout.js?v=1";

const quietTime = 8.7;
const repeatAfter = 72;

function route(from, yaw, to, facing, stride, beat, settle = 0) {
  const travel = headingTo(from, to);
  const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const steps = Math.max(3, Math.ceil(distance / stride) + 1);
  const turn = (at, fromYaw, toYaw) => ({
    id: "turn", from: at, yaw: fromYaw, toYaw,
    duration: .92 + Math.abs(angle(fromYaw, toYaw)) * .29
  });
  const leg = (a, aYaw, b, bYaw, direction) => [
    turn(a, aYaw, direction),
    { id: "walk", from: a, to: b, yaw: direction, steps, duration: steps * beat },
    turn(b, direction, bYaw)
  ];
  const approach = leg(from, yaw, to, facing, travel);
  const departure = leg(to, facing, from, yaw, travel + Math.PI);
  if (settle) {
    approach.unshift({id:"settle", from, yaw, duration:settle});
    departure.push({id:"settle", from, yaw, duration:settle, reverse:true});
  }
  return { approach, departure, end: to, facing,
    arrival: approach.reduce((sum, step) => sum + step.duration, 0) };
}

function segmentAt(steps, time) {
  for (const step of steps) {
    if (time < step.duration) return { step, u: time / step.duration };
    time -= step.duration;
  }
  return null;
}

function ready(actor) {
  const request = actor?.director?.status();
  return actor?.mode === "live" && actor.state && request?.status !== "queued" && request?.status !== "playing";
}

export class ResidentEncounter {
  constructor() {
    this.clock = 0;
    this.nextAt = 0;
    this.count = 0;
    this.active = null;
  }

  update(delta, actors) {
    this.clock += delta;
    const current = this.active;
    if (current) {
      const interrupted = current.roles.some(role => actors.get(role.id)?.mode !== "live");
      for (const role of current.roles) {
        if (role.done) continue;
        const mode = actors.get(role.id)?.mode;
        if (mode === "hidden" || !mode) {
          role.done = true;
          continue;
        }
        if (interrupted && role.cutAt === undefined) {
          role.cutAt = role.time;
          role.leaveAt = Math.min(role.leaveAt, Math.max(role.path.arrival, role.time + .55));
        }
        if (mode === "live") role.time += delta;
        if (role.time >= role.leaveAt && !segmentAt(role.path.departure, role.time - role.leaveAt))
          role.done = true;
      }
      if (current.roles.every(role => role.done)) {
        this.active = null;
        this.nextAt = this.clock + repeatAfter;
      }
      return;
    }

    if (delta <= 0 || this.clock < this.nextAt) return;
    const lumen = actors.get("lumen"), ember = actors.get("ember");
    if (!ready(lumen) || !ready(ember)) return;
    const a = lumen.state, b = ember.state;
    if (!a.meetingStop || a.progress.duration - a.progress.elapsed < .3 || !b.meetingReady) return;
    const bWorld = [emberMeetingSpot[0] + emberShoreOffset[0], emberMeetingSpot[1] + emberShoreOffset[1]];
    const aFacing = headingTo(bridgeLanding, [bWorld[0], bWorld[1] + .56]);
    const bFacing = headingTo(bWorld, [bridgeLanding[0], bridgeLanding[1] + .56]);
    const roles = [
      { id: "lumen", base: a, path: route([a.x, a.z], a.yaw, bridgeLanding, aFacing, .39, .58) },
      { id: "ember", base: b, path: route([b.x, b.z], b.yaw, emberMeetingSpot, bFacing, .41, .53, .82) }
    ];
    const meetAt = Math.max(...roles.map(role => role.path.arrival)) + .35;
    for (const role of roles) {
      role.time = 0;
      role.leaveAt = meetAt + quietTime + (role.id === "lumen" ? .12 : .60);
    }
    this.active = { id: ++this.count, kind: this.count % 2 ? "lantern" : "rain", meetAt, roles };
  }

  frame(id) {
    const current = this.active;
    const role = current?.roles.find(item => item.id === id && !item.done);
    if (!role) return null;
    const { path, time, leaveAt, cutAt, base } = role;
    const approach = time < path.arrival;
    const leaving = time >= leaveAt;
    const motion = approach ? segmentAt(path.approach, time)
      : leaving ? segmentAt(path.departure, time - leaveAt) : null;
    const phase = cutAt !== undefined || leaving ? "leaving" : time >= current.meetAt ? "meeting" : "approach";
    const beat = Math.min(time, cutAt ?? time) - current.meetAt;
    return {
      id: current.id, kind: current.kind, phase, base, motion,
      end: path.end, facing: path.facing, time: base.time + time,
      beat, weight: motion ? 0 : cutAt === undefined ? 1 : 1 - ease((time - cutAt) / .55)
    };
  }
}

export function encounterPulse(beat, start, end, attack = .52, release = .64) {
  return ease((beat - start) / attack) * ease((end - beat) / release);
}

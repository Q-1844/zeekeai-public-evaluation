const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const compact = matchMedia("(max-width: 820px), (pointer: coarse)");
const flights = new WeakMap();
const perspective = 1280;
const duration = 740;

function bounds(element) {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  if (!rect.width || rect.bottom < 18 || rect.top > innerHeight - 18) return null;
  const style = getComputedStyle(element);
  const width = element.offsetWidth;
  const height = element.offsetHeight;
  const matrix = new DOMMatrix(style.transform === "none" ? undefined : style.transform);
  const project = (x, y) => {
    const point = matrix.transformPoint(new DOMPoint(x, y));
    return [point.x / point.w, point.y / point.w];
  };
  const corners = [-1,1].flatMap(x => [-1,1].map(y => project(x * width / 2, y * height / 2)));
  const [axisX, axisY] = project(0, 0);
  const number = name => parseFloat(style.getPropertyValue(name)) || 0;
  return {
    width, height,
    centerX: rect.x + axisX - Math.min(...corners.map(point => point[0])),
    centerY: rect.y + axisY - Math.min(...corners.map(point => point[1])),
    xAngle: number("--pose-rx") + number("--float-rx") * number("--sway"),
    yAngle: number("--pose-ry") + number("--float-ry") * number("--sway"),
    zAngle: number("--pose-rz"),
    depth: number("--pose-z")
  };
}

function projection(x, y, depth, rx, ry, rz, sx, sy) {
  // Place the projection axis at the point along the flight path. This
  // preserves the resting face's shape even far from the viewport center.
  return `translate3d(${x}px, ${y}px, 0) perspective(${perspective}px) translateZ(${depth}px)
    rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale3d(${sx}, ${sy}, 1)`;
}

function previewFace(dialog, source, origin) {
  const preview = document.createElement("div");
  preview.className = "flight-preview";
  preview.setAttribute("aria-hidden", "true");
  preview.inert = true;
  const face = source.cloneNode(true);
  face.removeAttribute("id");
  const slot = face.querySelector(".station-placeholder");
  const liveRecords = dialog.querySelector(".station-records");
  if (slot && liveRecords) slot.replaceWith(liveRecords.cloneNode(true));
  for (const element of face.querySelectorAll("[id]")) element.removeAttribute("id");
  for (const element of face.querySelectorAll("[hidden]")) element.remove();
  face.style.width = `${origin.width}px`;
  face.style.height = `${origin.height}px`;
  face.style.transform = `scale(${dialog.clientWidth / origin.width}, ${dialog.clientHeight / origin.height})`;
  preview.append(face);
  dialog.append(preview);
  return preview;
}

function settle(dialog, flight) {
  flight.panel.cancel();
  flight.skin?.cancel();
  flight.preview?.remove();
  flight.source?.classList.remove("flight-source");
  dialog.classList.remove("in-flight");
  flights.delete(dialog);
}

function watchFinish(dialog, flight) {
  flight.panel.onfinish = () => {
    const closing = flight.closing;
    settle(dialog, flight);
    if (closing) dialog.close();
  };
}

function animate(dialog, source, origin, closing) {
  if (!origin || typeof dialog.animate !== "function" || compact.matches || reduced.matches) return false;
  const target = dialog.getBoundingClientRect();
  if (!target.width || !target.height) return false;
  const centerX = origin.centerX - target.x - target.width / 2;
  const centerY = origin.centerY - target.y - target.height / 2;
  const fromStation = source.matches(".float-card, .result-row");
  const depth = fromStation ? origin.depth : -285;
  const magnification = perspective / (perspective - depth);
  const sizeX = fromStation ? origin.width / target.width : Math.max(.16, origin.width / target.width / magnification);
  const sizeY = fromStation ? origin.height / target.height : Math.max(.09, origin.height / target.height / magnification);
  const turn = origin.yAngle || (centerX < 0 ? 12 : -12);
  const preview = fromStation ? previewFace(dialog, source, origin) : null;
  if (preview) source.classList.add("flight-source");
  dialog.classList.add("in-flight");
  const panel = dialog.animate([
    { transform: projection(centerX, centerY, depth,
        origin.xAngle, fromStation ? origin.yAngle : turn, origin.zAngle, sizeX, sizeY), offset: 0, easing: "cubic-bezier(.24,.12,.23,1)" },
    { transform: projection(centerX * .49, centerY * .44 - 25, depth * .31,
        -4.4, turn * .54, offsetRoll(centerX), .70 + sizeX * .19, .74 + sizeY * .15), offset: .48, easing: "cubic-bezier(.2,.66,.2,1)" },
    { transform: projection(0, 0, 0, 0, 0, 0, 1, 1), offset: 1 }
  ], { duration, fill: "both" });
  const skin = preview?.animate([{opacity: 1, offset: 0}, {opacity: 1, offset: .28},
    {opacity: 0, offset: .78}, {opacity: 0, offset: 1}], { duration, fill: "both" });
  const flight = { panel, skin, preview, source, closing };
  flights.set(dialog, flight);
  if (closing) {
    panel.currentTime = duration;
    if (skin) skin.currentTime = duration;
    panel.reverse();
    skin?.reverse();
  }
  watchFinish(dialog, flight);
  return true;
}

function offsetRoll(x) {
  return x < 0 ? -2.4 : 2.4;
}

const origins = new WeakMap();

export function openSpatial(dialog, source, trigger = source) {
  if (dialog.open) {
    const flight = flights.get(dialog);
    if (flight?.closing) {
      flight.closing = false;
      flight.panel.reverse();
      flight.skin?.reverse();
    }
    return;
  }
  if (source && !bounds(source) && trigger !== source) source = trigger;
  const origin = bounds(source);
  if (trigger instanceof HTMLElement && document.activeElement !== trigger) trigger.focus({ preventScroll: true });
  origins.set(dialog, { source, trigger });
  const scrollPosition = { left: scrollX, top: scrollY, behavior: "instant" };
  dialog.showModal();
  window.scrollTo(scrollPosition);
  animate(dialog, source, origin, false);
}

export function closeSpatial(dialog) {
  if (!dialog.open) return;
  const flight = flights.get(dialog);
  if (flight) {
    if (flight.closing) return;
    // Reversing a pending animation at its first frame starts it at the far
    // end of its timeline. Close immediately while the face is at its origin.
    if ((flight.panel.currentTime ?? 0) <= 1) {
      settle(dialog, flight);
      dialog.close();
      return;
    }
    flight.closing = true;
    flight.panel.reverse();
    flight.skin?.reverse();
    return;
  }
  const source = origins.get(dialog)?.source;
  if (!animate(dialog, source, bounds(source), true)) dialog.close();
}

export function registerSpatial(dialog) {
  dialog.addEventListener("cancel", event => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    closeSpatial(dialog);
  });
  dialog.addEventListener("close", () => {
    const flight = flights.get(dialog);
    if (flight) settle(dialog, flight);
    const trigger = origins.get(dialog)?.trigger;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  });
  dialog.addEventListener("keydown", event => {
    const flight = flights.get(dialog);
    if (event.key === "Tab" && flight && !flight.closing) flight.panel.finish();
  });
  const finish = () => flights.get(dialog)?.panel.finish();
  reduced.addEventListener("change", finish);
  compact.addEventListener("change", finish);
}

export function bindStations() {
  const dialog = document.getElementById("station-dialog");
  if (!dialog) return;
  const title = document.getElementById("station-title");
  const content = document.getElementById("station-content");
  let restore = null;
  registerSpatial(dialog);
  document.getElementById("station-close").addEventListener("click", () => closeSpatial(dialog));
  dialog.addEventListener("close", () => {
    restore?.();
    restore = null;
  });
  for (const source of document.querySelectorAll(".float-card")) {
    source.addEventListener("click", event => {
      if (event.target.closest("a, button, input, select, textarea, summary, .station-records")) return;
      if (!window.getSelection()?.isCollapsed) return;
      source.querySelector(".station-open, .card-heading a")?.click();
    });
  }
  for (const trigger of document.querySelectorAll("[data-station]")) {
    trigger.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || dialog.open) return;
      const source = document.getElementById(trigger.dataset.station);
      const contents = source.querySelector(".station-records");
      const heading = source.querySelector("h2");
      event.preventDefault();
      title.textContent = heading.textContent.replace(/\s+/g, " ").trim();
      dialog.dataset.station = source.id;
      // Only the original records move into the reader. Live updates, filters,
      // downloads and listeners therefore have a single owner.
      const placeholder = document.createElement("div");
      placeholder.className = "station-placeholder";
      placeholder.style.height = `${contents.offsetHeight}px`;
      contents.after(placeholder);
      openSpatial(dialog, bounds(source) ? source : trigger, trigger);
      content.append(contents);
      restore = () => placeholder.replaceWith(contents);
      document.getElementById("station-close").focus({ preventScroll: true });
    });
  }
}

bindStations();

// Low-poly models built from primitives (no model files): the Vencejo fighter, its shadow,
// every kind of target, the base with its runway, and the carrier for the space scenario.
// Models face three.js -Z (forward), +X is right and +Y is up.
import * as THREE from "three";
import { C } from "./config.js";
import { TAU, place } from "./util.js";

// --- Materials ---

const matCache = new Map();

/** A flat-shaded Lambert material for an sRGB 0..255 colour (cached). */
export function mat(color, opts = {}) {
  const key = color.join(",") + JSON.stringify(opts);
  let m = matCache.get(key);
  if (!m) {
    const { emissive, ...rest } = opts;
    m = new THREE.MeshLambertMaterial({ flatShading: true, ...rest });
    m.color.setRGB(color[0] / 255, color[1] / 255, color[2] / 255, THREE.SRGBColorSpace);
    if (emissive) m.emissive.setRGB(emissive[0] / 255, emissive[1] / 255, emissive[2] / 255, THREE.SRGBColorSpace);
    matCache.set(key, m);
  }
  return m;
}

/** An unlit material for lights and glows. */
export function glowMat(color, additive = false, opacity = 1) {
  const m = new THREE.MeshBasicMaterial({
    transparent: additive || opacity < 1, opacity, depthWrite: !additive, fog: !additive,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  m.color.setRGB(color[0] / 255, color[1] / 255, color[2] / 255, THREE.SRGBColorSpace);
  return m;
}

export const BURNT = mat([46, 42, 40]);

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  return m;
}

/** A cylinder lying along the Z axis (its "top" toward -Z, forward). */
function tube(rFront, rBack, length, segments = 8) {
  return new THREE.CylinderGeometry(rFront, rBack, length, segments).rotateX(-Math.PI / 2);
}

/** A flat plate from a polygon in the horizontal plane: points are [x right, z back]. */
function plate(points, thickness) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  return new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false })
    .rotateX(Math.PI / 2).translate(0, thickness / 2, 0);
}

// --- The fighter ---

const HULL = [200, 204, 210];
const TRIM = [214, 118, 58];
const DARK = [70, 74, 82];

/** The Vencejo: a swept-wing attack fighter with two engines and twin tail fins. */
export function buildFighter() {
  const g = new THREE.Group();
  const hull = mat(HULL), trim = mat(TRIM), dark = mat(DARK);
  g.add(mesh(tube(0.35, 1.0, 8, 8), hull, 0, 0, 0));
  g.add(mesh(new THREE.ConeGeometry(0.35, 2.6, 8).rotateX(-Math.PI / 2), hull, 0, 0, -5.3));
  g.add(mesh(new THREE.BoxGeometry(2.2, 1.3, 3.4), hull, 0, 0.05, 3.4));
  const canopy = mesh(new THREE.SphereGeometry(0.75, 10, 8), mat([60, 90, 130], { emissive: [20, 40, 70] }), 0, 0.62, -1.7);
  canopy.scale.set(0.85, 0.65, 1.9);
  g.add(canopy);
  // Swept wings with an orange stripe and a laser cannon on each tip
  for (const s of [-1, 1]) {
    const pts = [[0.9, -1.2], [6.0, 1.4], [6.0, 2.5], [0.9, 3.4]].map(([x, z]) => [s * x, z]);
    if (s < 0) pts.reverse();
    g.add(mesh(plate(pts, 0.22), hull, 0, -0.25, 0));
    const stripe = mesh(new THREE.BoxGeometry(0.6, 0.06, 1.4), trim, s * 4.6, -0.12, 1.55);
    stripe.rotation.y = -s * 0.45;
    g.add(stripe);
    g.add(mesh(tube(0.11, 0.16, 4.2, 6), dark, s * 6.1, -0.2, -0.2));
    g.add(mesh(new THREE.BoxGeometry(0.35, 0.35, 1.6), dark, s * 6.1, -0.2, 1.7));
    // Engines and their glow
    g.add(mesh(tube(0.5, 0.6, 3.0, 10), dark, s * 1.0, 0.05, 3.6));
    // Twin fins, canted outward
    const finGeo = new THREE.BufferGeometry();
    finGeo.setAttribute("position", new THREE.Float32BufferAttribute([
      0, 0, 2.4, 0, 0, 5.0, 0, 2.4, 5.2, 0, 2.4, 5.2, 0, 2.2, 4.0, 0, 0, 2.4,
    ], 3));
    finGeo.computeVertexNormals();
    const fin = new THREE.Mesh(finGeo, mat(HULL, { side: THREE.DoubleSide }));
    fin.position.set(s * 1.05, 0.5, 0);
    fin.rotation.z = -s * 0.28;
    g.add(fin);
    const tipTrim = mesh(new THREE.BoxGeometry(0.08, 0.5, 0.9), trim, s * 1.05 + s * 0.67, 2.65, 4.9);
    tipTrim.rotation.z = -s * 0.28;
    g.add(tipTrim);
  }
  // Engine glows: scaled with the throttle each frame
  const glows = [];
  for (const s of [-1, 1]) {
    const glow = mesh(new THREE.ConeGeometry(0.48, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
      glowMat([120, 180, 255], true, 0.9), s * 1.0, 0.05, 5.1);
    g.add(glow);
    g.add(mesh(new THREE.CircleGeometry(0.46, 12), glowMat([90, 150, 255], true, 0.6), s * 1.0, 0.05, 5.11));
    glows.push(glow);
  }
  // Stores under the wings: bomb inboard, missile in the middle, rocket pod outboard.
  // Order matches Game.stores(): left bomb, missile, pod, then right bomb, missile, pod.
  const stores = [];
  for (const s of [-1, 1]) {
    [2.3, 3.3, 4.3].forEach((x, k) => {
      const pylon = mesh(new THREE.BoxGeometry(0.12, 0.3, 1.2), dark, s * x, -0.45, 1.2);
      g.add(pylon);
      let store;
      if (k === 0) store = mesh(tube(0.22, 0.28, 2.0, 8), mat([96, 102, 84]), s * x, -0.85, 1.2);
      else if (k === 1) {
        store = new THREE.Group();
        store.add(mesh(tube(0.13, 0.13, 2.4, 6), mat([226, 228, 224]), 0, 0, 0));
        store.add(mesh(new THREE.ConeGeometry(0.13, 0.5, 6).rotateX(-Math.PI / 2), mat([200, 70, 50]), 0, 0, -1.45));
        store.position.set(s * x, -0.75, 1.2);
      } else store = mesh(tube(0.3, 0.3, 1.6, 8), mat([120, 124, 112]), s * x, -0.85, 1.3);
      g.add(store);
      stores.push(store);
    });
  }
  // Navigation lights: red on the left wing, green on the right
  const nav = [
    mesh(new THREE.SphereGeometry(0.18, 6, 4), glowMat([255, 60, 50]), -6.1, -0.2, 1.0),
    mesh(new THREE.SphereGeometry(0.18, 6, 4), glowMat([60, 255, 110]), 6.1, -0.2, 1.0),
  ];
  for (const n of nav) g.add(n);
  // Landing gear, shown near the ground
  const gear = new THREE.Group();
  for (const [x, z] of [[0, -3.6], [-1.6, 1.6], [1.6, 1.6]]) {
    gear.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 5), dark, x, -1.0, z));
    gear.add(mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 8).rotateZ(Math.PI / 2), mat([30, 30, 32]), x, -1.5, z));
  }
  g.add(gear);
  return { group: g, glows, stores, nav, gear };
}

/** The fighter's shadow: a flat silhouette laid on the ground below it. */
export function buildShadow() {
  const shape = new THREE.Shape([
    [0, -6.6], [0.5, -4.5], [1.0, -1.2], [6.0, 1.4], [6.0, 2.5], [1.6, 3.4], [2.6, 5.0], [1.2, 5.2], [0.8, 5.2],
    [-0.8, 5.2], [-1.2, 5.2], [-2.6, 5.0], [-1.6, 3.4], [-6.0, 2.5], [-6.0, 1.4], [-1.0, -1.2], [-0.5, -4.5],
  ].map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({
    color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const shadow = new THREE.Mesh(geo, m);
  shadow.renderOrder = 1;
  return shadow;
}

// --- Targets ---

function lattice(radius, height, colors, levels = 5) {
  const g = new THREE.Group();
  const corner = (k, sx, sz) => {
    const s = radius * (1 - (0.82 * k) / (levels - 1));
    return new THREE.Vector3(sx * s, (height * k) / (levels - 1), sz * s);
  };
  const beam = (a, b, w, material) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, d.length(), w), material);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(m);
  };
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k < levels - 1; k++) {
    const material = mat(colors[k % colors.length]);
    for (let m = 0; m < 4; m++) {
      beam(corner(k, ...cs[m]), corner(k + 1, ...cs[m]), 0.45, material);
      beam(corner(k, ...cs[m]), corner(k + 1, ...cs[(m + 1) % 4]), 0.2, material);
      beam(corner(k + 1, ...cs[m]), corner(k + 1, ...cs[(m + 1) % 4]), 0.2, material);
    }
  }
  return g;
}

function vehicle(t, color, turret = true, big = false) {
  const g = new THREE.Group();
  const L = big ? 7 : 3.6, W = big ? 3.4 : 1.7, H = big ? 4.2 : 1.7;
  const body = mat(color);
  g.add(mesh(new THREE.BoxGeometry(W * 2, H, L * 2), body, 0, H / 2 + (big ? 0.8 : 0.3), 0));
  if (big) { // tracks
    for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(1.1, 1.6, L * 2.1), mat([50, 52, 56]), s * (W + 0.4), 0.8, 0));
    g.add(mesh(new THREE.BoxGeometry(W * 1.2, 1.6, 3), mat([90, 96, 110]), 0, H + 1.6, -L + 1.5));
  }
  if (turret) {
    const top = new THREE.Group();
    top.add(mesh(new THREE.BoxGeometry(2.8, 0.9, 2.8), mat(color.map((v) => Math.min(255, v * 1.1))), 0, 0.45, 0));
    top.add(mesh(tube(0.15, 0.2, 5, 6), mat([60, 62, 58]), 0, 0.6, -2.8));
    top.position.y = H + (big ? 0.8 : 0.3);
    g.add(top);
  }
  g.rotation.y = t.alongX ? Math.PI / 2 : 0;
  return g;
}

/** Twin barrels or launch tubes that turn to follow the fighter (rotated in Targets.update). */
function mount(barrelColor, barrelLen, gap, width) {
  const yawG = new THREE.Group();
  const pitchG = new THREE.Group();
  for (const s of [-1, 1]) {
    const b = mesh(tube(width, width, barrelLen, 6).translate(0, 0, -barrelLen / 2), mat(barrelColor), s * gap, 0, 0);
    pitchG.add(b);
  }
  yawG.add(pitchG);
  return { yawG, pitchG };
}

/** A three.js group for a target, placed at its position. */
export function buildTarget(t) {
  const g = new THREE.Group();
  const c = t.color;
  switch (t.kind) {
    case "storage":
    case "depot":
    case "module": {
      g.add(mesh(new THREE.CylinderGeometry(t.radius, t.radius, t.height, 14), mat(c), 0, t.height / 2, 0));
      const cap = mesh(new THREE.SphereGeometry(t.radius, 14, 6, 0, TAU, 0, Math.PI / 2), mat(c), 0, t.height, 0);
      cap.scale.y = 0.3;
      g.add(cap);
      if (t.kind === "module") g.add(mesh(new THREE.BoxGeometry(2, 2, t.radius * 2.6), mat([120, 120, 120]), 0, t.height * 0.5, 0));
      break;
    }
    case "column": {
      g.add(mesh(new THREE.CylinderGeometry(t.radius, t.radius, t.height, 10), mat(c), 0, t.height / 2, 0));
      for (let k = 1; k <= 3; k++) {
        g.add(mesh(new THREE.CylinderGeometry(t.radius * 1.3, t.radius * 1.3, 0.6, 10), mat([120, 122, 118]), 0, (t.height * k) / 4, 0));
      }
      break;
    }
    case "flare": {
      g.add(mesh(new THREE.CylinderGeometry(0.6, 0.9, t.height, 6), mat(c), 0, t.height / 2, 0));
      g.userData.flame = t.height + 2;
      break;
    }
    case "derrick":
      g.add(lattice(t.radius, t.height, [c]));
      break;
    case "tower": {
      g.add(lattice(t.radius, t.height, [[210, 50, 40], [235, 235, 235]]));
      const light = mesh(new THREE.SphereGeometry(0.7, 6, 4), glowMat([255, 60, 50]), 0, t.height, 0);
      g.add(light);
      g.userData.blink = light;
      break;
    }
    case "radar": {
      g.add(mesh(new THREE.CylinderGeometry(t.radius * 0.5, t.radius * 0.7, t.height * 0.6, 8), mat([150, 150, 145]), 0, t.height * 0.3, 0));
      const dish = new THREE.Group();
      const d = mesh(new THREE.SphereGeometry(t.radius, 12, 6, 0, TAU, 0, 1.1), mat(c, { side: THREE.DoubleSide }), 0, 0, 0);
      d.rotation.x = -1.2;
      dish.add(d);
      dish.position.y = t.height * 0.75;
      g.add(dish);
      g.userData.spin = dish;
      break;
    }
    case "generator": {
      g.add(mesh(new THREE.CylinderGeometry(t.radius * 1.15, t.radius * 1.25, 3, 16), mat([120, 124, 132]), 0, 1.5, 0));
      g.add(mesh(new THREE.SphereGeometry(t.radius, 18, 8, 0, TAU, 0, Math.PI / 2), mat(c, { emissive: [30, 60, 110] }), 0, 3, 0));
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU + 0.4;
        g.add(mesh(new THREE.BoxGeometry(1.6, t.height + 6, 1.6), mat([100, 104, 112]),
          Math.cos(a) * (t.radius + 4), (t.height + 6) / 2, Math.sin(a) * (t.radius + 4)));
        g.add(mesh(new THREE.SphereGeometry(1.1, 8, 6), glowMat([120, 200, 255]),
          Math.cos(a) * (t.radius + 4), t.height + 6.5, Math.sin(a) * (t.radius + 4)));
      }
      break;
    }
    case "bunker": {
      g.add(mesh(new THREE.BoxGeometry(t.radius * 1.8, t.height, t.radius * 1.4), mat(c), 0, t.height / 2, 0));
      g.add(mesh(new THREE.BoxGeometry(t.radius * 1.2, 0.5, 0.3), mat([20, 20, 20]), 0, t.height * 0.65, -t.radius * 0.71));
      g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 6, 4), mat([60, 60, 60]), t.radius * 0.6, t.height + 3, 0));
      break;
    }
    case "vent": {
      g.add(mesh(new THREE.CylinderGeometry(t.radius, t.radius * 1.2, t.height, 8), mat(c), 0, t.height / 2, 0));
      g.add(mesh(new THREE.CircleGeometry(t.radius * 0.7, 12).rotateX(-Math.PI / 2), glowMat([255, 140, 60]), 0, t.height + 0.05, 0));
      break;
    }
    case "container": {
      const box = mesh(new THREE.BoxGeometry(t.radius * 1.6, t.height, t.radius * 3.2), mat(c), 0, t.height / 2, 0);
      box.rotation.y = t.alongX ? Math.PI / 2 : 0;
      g.add(box);
      break;
    }
    case "vehicle":
      g.add(vehicle(t, c));
      break;
    case "crawler":
      g.add(vehicle(t, c, true, true));
      break;
    case "aaa": {
      g.add(mesh(new THREE.CylinderGeometry(t.radius, t.radius * 1.1, 1.2, 10), mat([150, 130, 95]), 0, 0.6, 0));
      g.add(mesh(new THREE.BoxGeometry(2.2, 1.0, 2.2), mat(c), 0, 1.7, 0));
      const { yawG, pitchG } = mount([55, 58, 52], 4.5, 0.45, 0.13);
      yawG.position.y = 2.2;
      g.add(yawG);
      g.userData.mount = { yawG, pitchG };
      break;
    }
    case "sam": {
      g.add(vehicle(t, c, false));
      const { yawG, pitchG } = mount([200, 204, 190], 5.5, 0.7, 0.32);
      yawG.position.y = 2.2;
      g.add(yawG);
      g.userData.mount = { yawG, pitchG, fixedPitch: 0.6 };
      break;
    }
  }
  if (t.floating) {
    const r = Math.max(8, t.radius * 1.8 + 4);
    g.add(mesh(new THREE.CylinderGeometry(r, r * 0.8, 2, 6), mat([84, 88, 98]), 0, -1, 0));
    g.add(mesh(new THREE.CircleGeometry(r * 0.5, 6).rotateX(Math.PI / 2), glowMat([110, 170, 255], true, 0.8), 0, -2.05, 0));
  }
  place(g, t.x, t.y, t.z);
  return g;
}

/** Turn a target's model into a burnt-out wreck. */
export function wreck(t, g) {
  g.traverse((o) => {
    if (o.isMesh && !(o.material && o.material.blending === THREE.AdditiveBlending)) o.material = BURNT;
    if (o.isMesh && o.material.blending === THREE.AdditiveBlending) o.visible = false;
  });
  const squash = { derrick: 0.25, tower: 0.25, column: 0.2, flare: 0.2, storage: 0.3, module: 0.35, generator: 0.4 }[t.kind] || 0.6;
  for (const child of g.children) child.scale.y *= squash;
  g.userData.blink = null;
  g.userData.flame = null;
  g.userData.spin = null;
  g.userData.mount = null;
}

// --- The base ---

function runwayTexture(length, width, deck) {
  const W = 128, H = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  g.fillStyle = deck ? "#4c525c" : "#4a4c52";
  g.fillRect(0, 0, W, H);
  if (deck) { // plating seams
    g.fillStyle = "rgba(0,0,0,0.25)";
    for (let y = 0; y < H; y += 64) g.fillRect(0, y, W, 2);
    g.fillRect(W / 2 - 1, 0, 2, H);
  }
  const mx = W / width, my = H / length;
  g.fillStyle = deck ? "#e8c040" : "#e8e8e2";
  g.fillRect(mx * 1, 0, mx * 0.8, H);
  g.fillRect(W - mx * 1.8, 0, mx * 0.8, H);
  for (let z = 90; z < length - 90; z += 60) g.fillRect(W / 2 - mx * 0.5, z * my, mx, 30 * my);
  for (const end of [0, 1]) {
    for (let s = 0; s < 8; s++) {
      const x = mx * 5 + (s * (W - mx * 10)) / 7.5;
      const y = end ? H - 62 * my : 32 * my;
      g.fillRect(x, y, mx * 2.2, 26 * my);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * The base: runway (or flight deck) with edge lights and PAPI lights, hangars and a control
 * tower on the ground, or a whole carrier in space. Solid parts are added to the world.
 */
export function buildBase(world) {
  const rw = world.runway, sc = world.sc;
  const g = new THREE.Group();
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(rw.width, rw.length).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({
      map: runwayTexture(rw.length, rw.width, sc.space), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
  place(strip, rw.x, rw.y + 0.1, rw.z);
  g.add(strip);

  // Edge lights, green at the ends and warm white along the sides
  const lights = new THREE.Group();
  const bulb = new THREE.SphereGeometry(0.45, 6, 4);
  const white = glowMat([255, 236, 180]), green = glowMat([120, 255, 140]);
  for (let z = -rw.length / 2; z <= rw.length / 2 + 1; z += 60) {
    for (const x of [-rw.width / 2 - 2, rw.width / 2 + 2]) {
      const end = Math.abs(Math.abs(z) - rw.length / 2) < 1;
      const m = new THREE.Mesh(bulb, end ? green : white);
      place(m, rw.x + x, rw.y + 0.5, rw.z + z);
      lights.add(m);
    }
  }
  g.add(lights);

  // PAPI: four lights left of each threshold, coloured every frame
  const papi = [];
  for (const direction of [1, -1]) {
    const z = rw.z - (direction * rw.length) / 2 + direction * 300;
    [0.5, 0.17, -0.17, -0.5].forEach((offset, k) => {
      const x = rw.x - direction * (rw.width / 2 + 12 + k * 9);
      const m = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), glowMat([255, 255, 255]));
      place(m, x, rw.y + 0.9, z);
      g.add(m);
      papi.push({ mesh: m, x, z, offset });
    });
  }

  if (sc.space) {
    // The carrier: a long hull under the flight deck, a bridge tower to starboard and engines astern
    const hullDepth = 60;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(rw.width + 10, hullDepth, rw.length), mat([92, 98, 110]));
    place(hull, rw.x, rw.y - hullDepth / 2 - 0.2, rw.z);
    g.add(hull);
    const keel = new THREE.Mesh(new THREE.BoxGeometry(rw.width * 0.6, 40, rw.length * 0.8), mat([70, 74, 86]));
    place(keel, rw.x, rw.y - hullDepth - 20, rw.z);
    g.add(keel);
    const bow = new THREE.Mesh(new THREE.ConeGeometry((rw.width + 10) * 0.72, 160, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4),
      mat([92, 98, 110]));
    bow.scale.y = hullDepth / (rw.width + 10);
    place(bow, rw.x, rw.y - hullDepth / 2, rw.z + rw.length / 2 + 80);
    g.add(bow);
    const tx = rw.x + rw.width / 2 + 22;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(24, 50, 90), mat([110, 116, 128]));
    place(tower, tx, rw.y + 25, rw.z + 100);
    g.add(tower);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(30, 8, 40), mat([60, 90, 120], { emissive: [40, 70, 100] }));
    place(bridge, tx, rw.y + 54, rw.z + 110);
    g.add(bridge);
    for (const s of [-1, 1]) {
      const eng = new THREE.Mesh(new THREE.CircleGeometry(12, 16), glowMat([120, 180, 255], true));
      place(eng, rw.x + s * 18, rw.y - 30, rw.z - rw.length / 2 - 0.5);
      eng.rotation.y = Math.PI;
      g.add(eng);
    }
    world.addExtra({ blocks: (x, y, z) => Math.abs(x - rw.x) < rw.width / 2 + 5 && Math.abs(z - rw.z) < rw.length / 2
      && y < rw.y - 0.5 && y > rw.y - hullDepth - 40 });
    world.addExtra({ blocks: (x, y, z) => Math.abs(x - tx) < 15 && Math.abs(z - (rw.z + 105)) < 45 && y < rw.y + 60 && y > rw.y - 1 });
  } else {
    // Hangars and a control tower beside the runway
    const side = rw.x + rw.width / 2 + 70;
    for (let k = 0; k < 3; k++) {
      const z = rw.z - 200 + k * 70;
      const hangar = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 50, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2)
        .rotateY(Math.PI / 2), mat([150, 154, 160]));
      place(hangar, side, rw.y, z);
      g.add(hangar);
      world.addExtra({ blocks: (x, y, zz) => Math.abs(x - side) < 25 && Math.abs(zz - z) < 18 && y < rw.y + 18 && y > rw.y - 2 });
    }
    const tz = rw.z + 150;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 30, 8), mat([190, 190, 186]));
    place(tower, side, rw.y + 15, tz);
    g.add(tower);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(7, 5, 5, 8), mat([60, 90, 120], { emissive: [30, 50, 70] }));
    place(cab, side, rw.y + 32.5, tz);
    g.add(cab);
    world.addExtra({ blocks: (x, y, z) => Math.hypot(x - side, z - tz) < 7 && y < rw.y + 36 && y > rw.y - 2 });
  }
  return { group: g, lights, papi };
}

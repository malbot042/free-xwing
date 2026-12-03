// 3D models of the fighters, training drones, capital ships and asteroids, built from primitives.
// Fighters face three.js -Z (forward), +X is right and +Y up; 1 unit = 1 m.
// La Coalición: light hulls with orange trim and warm engines. El Dominio: dark hulls, red trim,
// forward-swept wings and blue engines.
import * as THREE from 'three';
import { glowMat, mat } from '../models.js';
import { FAC } from './data.js';

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  return m;
}
/** A cylinder along Z, its narrow end (rFront) toward -Z. */
const tube = (rFront, rBack, length, seg = 8) => new THREE.CylinderGeometry(rFront, rBack, length, seg).rotateX(-Math.PI / 2);
/** A flat plate from [x right, z back] points, `t` thick. */
function plate(points, t = 0.3) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, t / 2, 0);
}
const mirror = (pts) => pts.map(([x, z]) => [-x, z]).reverse();
/** A vertical fin: a quad from root (z0..z1 at y 0) to tip (z2..z3 at height h). */
function fin(material, z0, z1, z2, z3, h) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, z0, 0, 0, z1, 0, h, z3, 0, 0, z0, 0, h, z3, 0, h, z2], 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

function engine(g, glows, x, y, z, r, len, darkMat, glowCol) {
  g.add(mesh(tube(r * 0.85, r, len, 10), darkMat, x, y, z));
  const cone = mesh(new THREE.ConeGeometry(r * 0.9, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), glowMat(glowCol, true, 0.9), x, y, z + len / 2);
  g.add(cone);
  g.add(mesh(new THREE.CircleGeometry(r * 0.85, 12), glowMat(glowCol.map((v) => v * 0.7), true, 0.7), x, y, z + len / 2 + 0.01));
  glows.push(cone);
}
const cannon = (g, m, x, y, z, len = 4, r = 0.14) => g.add(mesh(tube(r, r * 1.3, len, 6), m, x, y, z));

const BUILD = {
  lanza(g, M, glows) {
    g.add(mesh(tube(0.5, 1.2, 11), M.hull, 0, 0, 0));
    g.add(mesh(new THREE.ConeGeometry(0.5, 2.4, 8).rotateX(-Math.PI / 2), M.hull, 0, 0, -6.7));
    g.add(mesh(new THREE.SphereGeometry(0.7, 10, 8).scale(0.9, 0.7, 2), M.canopy, 0, 0.7, -2.4));
    for (const s of [-1, 1]) {
      const w = [[1, -0.5], [9.6, 1.0], [9.6, 2.6], [1, 3.6]].map(([x, z]) => [s * x, z]);
      g.add(mesh(plate(s < 0 ? w.reverse() : w, 0.28), M.hull, 0, -0.1, 0));
      g.add(mesh(new THREE.BoxGeometry(0.7, 0.06, 1.4), M.trim, s * 7.6, 0.05, 1.8));
      cannon(g, M.dark, s * 10, -0.1, -0.6, 6.5);
      cannon(g, M.dark, s * 4.5, -0.45, -1.4, 4.5, 0.12);
      engine(g, glows, s * 2.1, 0.25, 4.4, 0.75, 3.8, M.dark, M.glow);
    }
    g.add(fin(M.hull, 2.2, 5.6, 4.8, 6.0, 2.4).translateY(0.6));
  },
  vencejo(g, M, glows) {
    g.add(mesh(plate([[0, -7.5], [7, 3.6], [0, 2.4], [-7, 3.6]], 0.9), M.hull, 0, 0, 0));
    g.add(mesh(plate([[0, -6.5], [2.2, -1], [-2.2, -1]], 0.95), M.trim, 0, 0.02, 0));
    g.add(mesh(new THREE.SphereGeometry(0.8, 10, 8).scale(1, 0.7, 1.8), M.canopy, 0, 0.6, -1.2));
    for (const s of [-1, 1]) {
      cannon(g, M.dark, s * 7, 0, 1.0, 4.4, 0.13);
      g.add(fin(M.hull, 1.6, 3.6, 2.8, 3.8, 1.3).translateX(s * 6.2));
    }
    engine(g, glows, 0, 0.1, 3.2, 1.1, 2.2, M.dark, M.glow);
  },
  albatros(g, M, glows) {
    g.add(mesh(tube(0.55, 1.0, 15), M.hull, 0, 0, -0.5));
    g.add(mesh(new THREE.ConeGeometry(0.55, 2.2, 8).rotateX(-Math.PI / 2), M.hull, 0, 0, -9.1));
    g.add(mesh(new THREE.SphereGeometry(0.75, 10, 8).scale(0.9, 0.7, 1.8), M.canopy, 0, 0.6, -5.6));
    for (const s of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(4.4, 0.3, 2.2), M.hull, s * 2.6, 0, 2));
      engine(g, glows, s * 5, 0, 1.2, 1.15, 9, M.dark, M.glow);
      g.add(mesh(new THREE.BoxGeometry(0.4, 0.4, 4), M.trim, s * 5, 1.2, -1));
      cannon(g, M.dark, s * 1.5, -0.4, -8.6, 3.4, 0.12);
    }
    // dorsal turret
    g.add(mesh(new THREE.SphereGeometry(0.9, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.dark, 0, 0.8, 1.5));
    for (const s of [-1, 1]) cannon(g, M.dark, s * 0.3, 1.3, 2.6, 2.4, 0.09);
  },
  martillo(g, M, glows) {
    g.add(mesh(new THREE.BoxGeometry(3, 2.2, 12), M.hull, 0, 0, 0));
    g.add(mesh(new THREE.ConeGeometry(1.6, 3, 4).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4), M.hull, 0, 0, -7.5));
    g.add(mesh(new THREE.SphereGeometry(0.8, 10, 8).scale(1, 0.7, 1.7), M.canopy, 0, 1.2, -3.2));
    for (const s of [-1, 1]) {
      const wing = new THREE.Group();
      const w = [[0, -1.5], [10.5, 0.4], [10.5, 3.2], [0, 4.5]].map(([x, z]) => [s * x, z]);
      wing.add(mesh(plate(s < 0 ? w.reverse() : w, 0.4), M.hull));
      wing.add(mesh(new THREE.BoxGeometry(1.4, 0.08, 2.2), M.trim, s * 7.5, 0.22, 1.6));
      cannon(wing, M.dark, s * 11.4, 0, -0.6, 5.5, 0.18);
      wing.position.set(s * 1.4, -0.2, 0);
      wing.rotation.z = s * 0.16; // drooping wings
      g.add(wing);
      engine(g, glows, s * 1.0, 0.2, 6.6, 0.85, 2.6, M.dark, M.glow);
    }
    cannon(g, M.dark, 0, -1.3, -6.5, 4.5, 0.18);
  },
  espina(g, M, glows) {
    g.add(mesh(new THREE.BoxGeometry(2.4, 1.6, 7), M.hull, 0, 0, 0.5));
    g.add(mesh(new THREE.ConeGeometry(1.25, 3.2, 4).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4), M.hull, 0, 0, -4.6));
    g.add(mesh(new THREE.SphereGeometry(0.65, 10, 8).scale(1, 0.7, 1.6), M.canopy, 0, 0.8, -2.2));
    for (const s of [-1, 1]) {
      const w = [[1.1, 1.6], [7.6, -1.6], [7.6, 0], [1.1, 4]].map(([x, z]) => [s * x, z]);
      g.add(mesh(plate(s < 0 ? w.reverse() : w, 0.25), M.hull, 0, 0, 0));
      g.add(mesh(new THREE.BoxGeometry(0.5, 0.06, 1.2), M.trim, s * 6.4, 0.15, -0.6));
      g.add(mesh(plate([[s * 1.1, -3.6], [s * 3, -3.2], [s * 3, -2.6], [s * 1.1, -2.4]].sort(() => 0), 0.15), M.dark, 0, 0.2, 0));
      cannon(g, M.dark, s * 1.5, -0.5, -4.6, 3, 0.12);
    }
    engine(g, glows, 0, 0, 4.4, 0.9, 1.4, M.dark, M.glow);
  },
  aguijon(g, M, glows) {
    g.add(mesh(tube(0.45, 1.0, 10), M.hull, 0, 0, 0));
    g.add(mesh(new THREE.ConeGeometry(0.45, 3, 6).rotateX(-Math.PI / 2), M.hull, 0, 0, -6.5));
    g.add(mesh(new THREE.SphereGeometry(0.6, 10, 8).scale(1, 0.7, 1.7), M.canopy, 0, 0.65, -2.6));
    for (const s of [-1, 1]) {
      const w = [[0.9, 2.4], [7.4, -0.8], [7.4, 0.5], [0.9, 4.2]].map(([x, z]) => [s * x, z]);
      g.add(mesh(plate(s < 0 ? w.reverse() : w, 0.22), M.hull, 0, 0, 0));
      cannon(g, M.dark, s * 7.5, 0, -2.2, 4.6, 0.12);
      cannon(g, M.dark, s * 1.5, -0.4, -5.4, 3.2, 0.1);
      g.add(mesh(new THREE.BoxGeometry(0.4, 0.06, 2.6), M.trim, s * 4.2, 0.13, 1.6));
    }
    g.add(fin(M.trim, 3, 5, 4.6, 5.4, 1.8).translateY(0.5));
    engine(g, glows, 0, 0, 5.6, 0.8, 1.6, M.dark, M.glow);
  },
  mazo(g, M, glows) {
    g.add(mesh(plate([[0, -7.5], [12, 4.8], [9, 5.4], [0, 3], [-9, 5.4], [-12, 4.8]], 1.0), M.hull, 0, 0, 0));
    g.add(mesh(new THREE.BoxGeometry(3.2, 1.6, 8), M.dark, 0, -0.9, 0.5)); // bomb bay
    g.add(mesh(new THREE.SphereGeometry(0.8, 10, 8).scale(1, 0.6, 1.6), M.canopy, 0, 0.7, -3));
    for (const s of [-1, 1]) {
      g.add(mesh(plate([[s * 4, -0.4], [s * 10.6, 4.2], [s * 9.6, 4.4], [s * 3.6, 0.8]].sort(() => 0), 1.05), M.trim, 0, 0.01, 0));
      engine(g, glows, s * 2.2, 0, 3.4, 0.8, 1.8, M.dark, M.glow);
      cannon(g, M.dark, s * 2, -0.3, -5, 3.4, 0.13);
    }
  },
  cuchilla(g, M, glows) {
    g.add(mesh(tube(0.4, 1.1, 10), M.hull, 0, 0, 0.5));
    g.add(mesh(new THREE.ConeGeometry(0.4, 3.4, 6).rotateX(-Math.PI / 2), M.hull, 0, 0, -6.2));
    g.add(mesh(new THREE.SphereGeometry(0.65, 10, 8).scale(1, 0.7, 1.8), M.canopy, 0, 0.7, -2.6));
    for (const s of [-1, 1]) {
      const w = [[1, 2], [8.4, -1.2], [8.4, 0.4], [1, 4.6]].map(([x, z]) => [s * x, z]);
      g.add(mesh(plate(s < 0 ? w.reverse() : w, 0.25), M.hull, 0, 0, 0));
      const c = [[0.6, -4.2], [2.8, -3.4], [2.8, -2.9], [0.6, -2.8]].map(([x, z]) => [s * x, z]);
      g.add(mesh(plate(s < 0 ? c.reverse() : c, 0.15), M.trim, 0, 0.1, 0));
      g.add(fin(M.hull, 3, 5.4, 4.6, 5.8, 2.2).translateX(s * 1.1).rotateZ(-s * 0.3));
      cannon(g, M.dark, s * 2, -0.5, -4.4, 3.4, 0.12);
      engine(g, glows, s * 0.9, 0, 5.8, 0.62, 1.6, M.dark, M.glow);
    }
  },
  drone(g, M) {
    g.add(mesh(new THREE.OctahedronGeometry(3.6, 0), mat([150, 150, 156])));
    g.add(mesh(new THREE.TorusGeometry(4.8, 0.4, 6, 20).rotateX(Math.PI / 2), mat([255, 160, 50])));
    g.add(mesh(new THREE.SphereGeometry(0.7, 8, 6), glowMat([255, 150, 50]), 0, 3.8, 0));
  },
};

/** A fighter model for a ship id, in its faction's colours. */
export function buildCraft(id) {
  const t = id === 'drone' ? null : FAC[{ lanza: 'lib', vencejo: 'lib', albatros: 'lib', martillo: 'lib' }[id] || 'dom'];
  const F = t || FAC.lib;
  const M = {
    hull: mat(F.hull), trim: mat(F.trim), dark: mat(F.dark),
    canopy: mat(F.canopy, { emissive: F.canopy.map((v) => v * 0.4) }), glow: F.glow,
  };
  const g = new THREE.Group(), glows = [];
  (BUILD[id] || BUILD.lanza)(g, M, glows);
  return { group: g, glows };
}

// --- capital ships ---

const CAP_COL = {
  dom: { hull: [120, 126, 138], deck: [150, 156, 168], dark: [70, 74, 86] },
  lib: { hull: [196, 190, 176], deck: [220, 214, 200], dark: [120, 114, 104] },
};

/** A capital ship: its outline extruded from the deck (y 0) down to its keel, with towers, shield
 * generator domes and turrets. `c` is the simulation entity. */
export function buildCapital(c, height) {
  const col = CAP_COL[c.fac] || CAP_COL.lib;
  const g = new THREE.Group();
  // local frame: x forward (the sim's lx), z to the right (the sim's ly), y up
  const shape = new THREE.Shape(c.c.poly.map(([lx, ly]) => new THREE.Vector2(lx, ly)));
  const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }).rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(hullGeo, mat(col.hull)));
  const deck = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
  g.add(mesh(deck, mat(col.deck, { side: THREE.DoubleSide }), 0, 0.2, 0));
  // superstructure: a tower toward the stern, and a spine
  const R = c.R;
  if (c.id === 'cruiser') {
    g.add(mesh(new THREE.BoxGeometry(140, 26, 90), mat(col.hull), -250, 13, 0));
    g.add(mesh(new THREE.BoxGeometry(60, 20, 140), mat(col.dark), -260, 34, 0));
  } else if (c.id === 'frigate') {
    g.add(mesh(new THREE.BoxGeometry(160, 14, 30), mat(col.dark), -40, 7, 0));
    g.add(mesh(new THREE.BoxGeometry(50, 22, 40), mat(col.hull), 150, 11, 0));
  } else if (c.id === 'corvette') {
    g.add(mesh(new THREE.BoxGeometry(110, 10, 24), mat(col.dark), -20, 5, 0));
  } else if (c.id === 'station') {
    g.add(mesh(new THREE.CylinderGeometry(70, 90, 40, 16), mat(col.hull), 0, 20, 0));
    g.add(mesh(new THREE.SphereGeometry(55, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(col.deck), 0, 40, 0));
  } else if (c.id === 'trans') {
    g.add(mesh(new THREE.BoxGeometry(70, 12, 30), mat(col.dark), -10, 6, 0));
  }
  // engines astern
  const stern = Math.min(...c.c.poly.map((p) => p[0]));
  if (c.id !== 'station') {
    for (const s of c.id === 'trans' ? [0] : [-1, 1]) {
      const e = mesh(new THREE.CircleGeometry(Math.max(6, height * 0.25), 16), glowMat(c.fac === 'dom' ? [110, 170, 255] : [255, 150, 90], true));
      e.rotation.y = -Math.PI / 2;
      e.position.set(stern - 0.5, -height * 0.45, s * R * 0.12);
      g.add(e);
    }
  }
  // shield generators and turrets: meshes the view hides once destroyed
  const gens = c.gens.map((gn) => {
    const top = c.id === 'cruiser' ? 44 : c.id === 'frigate' ? 14 : 0;
    const d = mesh(new THREE.SphereGeometry(15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat([210, 220, 232], { emissive: [40, 80, 120] }), gn[0], top, gn[1]);
    g.add(d);
    return d;
  });
  const turrets = c.turrets.map((tu) => {
    const t = new THREE.Group();
    t.add(mesh(new THREE.CylinderGeometry(4, 5, 4, 8), mat(col.dark), 0, 2, 0));
    const barrel = mesh(tube(0.8, 0.8, 9, 6).rotateY(Math.PI / 2).translate(4.5, 0, 0), mat([60, 62, 70]), 0, 4, 0);
    t.add(barrel);
    t.position.set(tu[0], 0, tu[1]);
    g.add(t);
    return t;
  });
  return { group: g, gens, turrets };
}

/** One deformed rock shape, shared by every asteroid (scaled and turned per instance). */
export function rockGeometry() {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
    const n = 0.78 + 0.34 * Math.abs((Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5453) % 1);
    pos.setXYZ(k, x * n, y * n * 0.85, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

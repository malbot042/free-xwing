// 3D models of the fighters, training drones, capital ships and asteroids, built from primitives.
// Fighters face three.js -Z (forward), +X is right and +Y up; 1 unit = 1 m.
// The Rebel Alliance: light hulls with orange trim and warm engines. The Empire: dark hulls,
// red trim, wing panels and blue engines. Shapes follow the originals from xwing.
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
/** A flat plate from [z back, y up] points, `t` thick, facing sideways (±X). */
function vplate(points, t = 0.3) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(-t / 2, 0, 0);
}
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
  // X-Wing: long fuselage, four S-foils opened in X, four wingtip cannons.
  lanza(g, M, glows) {
    g.add(mesh(new THREE.BoxGeometry(1.5, 1.2, 8.4), M.hull, 0, 0, 0.6));
    g.add(mesh(new THREE.ConeGeometry(0.82, 3.6, 6).rotateX(-Math.PI / 2), M.hull, 0, 0, -5.7));
    g.add(mesh(new THREE.BoxGeometry(1.9, 0.42, 2.8), M.hull, 0, -0.55, -3.2));
    g.add(mesh(new THREE.SphereGeometry(0.78, 10, 8).scale(0.9, 0.72, 1.8), M.canopy, 0, 0.75, -1.7));
    g.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.3, 10), M.trim, 0, 0.82, 1.7));
    g.add(mesh(new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.dark, 0, 1.45, 1.7));
    for (const s of [-1, 1]) for (const up of [-1, 1]) {
      const wing = new THREE.Group();
      const w = [[1.2, -0.7], [9.8, 0.7], [9.8, 2.4], [1.2, 3.5]].map(([x, z]) => [s * x, z]);
      wing.add(mesh(plate(s < 0 ? w.reverse() : w, 0.22), M.hull));
      wing.add(mesh(new THREE.BoxGeometry(0.55, 0.08, 1.5), M.trim, s * 7.7, 0.05, 1.9));
      cannon(wing, M.dark, s * 10.1, 0, -2.4, 9.6, 0.14);
      wing.position.set(0, up * 0.95, 0);
      wing.rotation.z = s * up * 0.2; // S-foils: upper and lower wings on each side
      g.add(wing);
    }
    for (const s of [-1, 1]) for (const up of [-1, 1]) engine(g, glows, s * 2.25, up * 1.25, 4.3, 0.7, 3.4, M.dark, M.glow);
  },
  // A-Wing: flat arrowhead, two big engines, tall fins and wingtip cannons.
  vencejo(g, M, glows) {
    g.add(mesh(plate([[0, -11], [4.4, -3.5], [5.4, 5], [-5.4, 5], [-4.4, -3.5]], 1.0), M.hull));
    g.add(mesh(new THREE.BoxGeometry(2.6, 0.7, 7.6), M.hull, 0, 0.6, 0.2));
    g.add(mesh(new THREE.SphereGeometry(0.72, 10, 8).scale(1, 0.72, 1.7), M.canopy, 0, 1.05, -3.4));
    g.add(mesh(new THREE.BoxGeometry(1.1, 0.25, 1.6), M.trim, 0, 1.0, 2.3));
    for (const s of [-1, 1]) {
      g.add(mesh(tube(0.9, 1.15, 5.2, 10), M.hull, s * 4.3, 0, 3.0));
      engine(g, glows, s * 4.3, 0, 5.4, 0.85, 1.8, M.dark, M.glow);
      g.add(fin(M.hull, 1.4, 4.2, 2.8, 4.6, 2.8).translateX(s * 4.9));
      cannon(g, M.dark, s * 5.4, 0.1, -3.0, 5.2, 0.15);
    }
  },
  // Y-Wing: the cockpit fuselage ahead, the crossbar behind it and the two long engine nacelles
  // trailing back from the crossbar; twin cannons on the nose and the ion turret on top.
  albatros(g, M, glows) {
    g.add(mesh(tube(0.55, 0.95, 9.5), M.hull, 0, 0, -3.5));
    g.add(mesh(new THREE.ConeGeometry(0.55, 2.2, 8).rotateX(-Math.PI / 2), M.hull, 0, 0, -9.35));
    g.add(mesh(new THREE.SphereGeometry(0.8, 10, 8).scale(0.95, 0.7, 1.8), M.canopy, 0, 0.6, -5.4));
    g.add(mesh(new THREE.BoxGeometry(0.8, 0.5, 3.0), M.trim, 0, 0.6, -7.6));
    g.add(mesh(new THREE.BoxGeometry(1.6, 1.0, 1.4), M.dark, 0, 0.1, 1.8));
    g.add(mesh(new THREE.BoxGeometry(15.4, 0.55, 1.2), M.hull, 0, 0, 0.6));
    for (const s of [-1, 1]) {
      g.add(mesh(tube(0.72, 0.95, 12), M.hull, s * 7.4, 0, 3.2));
      g.add(mesh(new THREE.ConeGeometry(0.72, 2.0, 8).rotateX(-Math.PI / 2), M.hull, s * 7.4, 0, -3.8));
      g.add(mesh(new THREE.BoxGeometry(0.55, 0.4, 1.0), M.trim, s * 7.4, 0.9, 3.5));
      g.add(mesh(new THREE.BoxGeometry(2.2, 0.3, 0.3), M.dark, s * 7.4, 0, 6.5));
      engine(g, glows, s * 7.4, 0, 9.9, 0.8, 1.4, M.dark, M.glow);
      cannon(g, M.dark, s * 0.45, -0.3, -10.0, 3.2, 0.11);
    }
    // dorsal ion cannon turret, behind the cockpit
    g.add(mesh(new THREE.SphereGeometry(0.9, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.dark, 0, 0.75, -2.6));
    g.add(mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.7, 8), M.hull, 0, 1.15, -2.6));
    for (const s of [-1, 1]) cannon(g, M.dark, s * 0.3, 1.45, -3.8, 2.6, 0.09);
  },
  // B-Wing: one long blade wing laid across (as the panel schematic and the cannons in data.js),
  // the cockpit pod on its gyro ring at the left tip, the weapons pod at the right tip, the
  // S-foils open in a cross at the centre and the four-nozzle engine block behind them.
  martillo(g, M, glows) {
    // main blade wing, with a raised spine, leading-edge armour and orange trim plates
    g.add(mesh(plate([[-13.2, -2.2], [-11.5, -3.0], [11.5, -3.0], [13.2, -2.4], [13.6, 2.6], [10, 3.8], [-10, 3.8], [-13.2, 2.4]], 0.6), M.hull));
    g.add(mesh(plate([[-10.5, -1.6], [10.5, -1.6], [10.5, 2.4], [-10.5, 2.4]], 0.9), M.dark));
    g.add(mesh(new THREE.BoxGeometry(23, 0.75, 0.7), M.hull, 0, 0, -2.8));
    for (const s of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(6, 0.16, 1.4), M.trim, s * 6, 0.5, 2.6));
      g.add(mesh(new THREE.BoxGeometry(1.1, 0.2, 4.8), M.hull, s * 9.3, 0.5, 0.2));
    }
    // centre: armoured nose with the heavy cannon, engine block and four nozzles
    g.add(mesh(tube(0.55, 1.1, 4.4, 8), M.hull, 0, -0.5, -2.6));
    g.add(mesh(new THREE.BoxGeometry(3.0, 2.6, 5.0), M.hull, 0, 0, 1.6));
    g.add(mesh(new THREE.BoxGeometry(3.2, 0.5, 3.4), M.trim, 0, 1.3, 1.8));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) engine(g, glows, sx * 0.75, sy * 0.68, 4.4, 0.6, 0.8, M.dark, M.glow);
    cannon(g, M.dark, 0, -0.9, -5.6, 5.4, 0.22);
    // S-foils open in a cross, an ion cannon on each tip
    for (const s of [-1, 1]) {
      g.add(mesh(vplate([[-1.6, s * 1.2], [3.2, s * 1.2], [2.6, s * 8.6], [0.4, s * 8.6]], 0.42), M.hull));
      g.add(mesh(new THREE.BoxGeometry(0.5, 1.8, 1.6), M.trim, 0, s * 6.6, 1.6));
      cannon(g, M.dark, 0, s * 8.8, -0.6, 4.2, 0.12);
    }
    // cockpit pod on its gyro ring (left tip), a cannon under its nose
    const pod = new THREE.Group();
    pod.add(mesh(tube(0.9, 1.35, 7.0, 10), M.hull, 0, 0, -1.4));
    pod.add(mesh(new THREE.ConeGeometry(0.9, 2.2, 10).rotateX(-Math.PI / 2), M.hull, 0, 0, -6.0));
    pod.add(mesh(new THREE.SphereGeometry(0.95, 10, 8).scale(0.9, 0.75, 1.6), M.canopy, 0, 0.75, -3.8));
    pod.add(mesh(new THREE.BoxGeometry(1.4, 1.4, 0.6), M.dark, 0, 0, 2.3));
    pod.position.set(-14.6, 0, 0);
    g.add(pod);
    g.add(mesh(new THREE.TorusGeometry(1.15, 0.3, 6, 16).rotateY(Math.PI / 2), M.trim, -13.4, 0, -0.4));
    cannon(g, M.dark, -13.0, -1.1, -5.5, 6.0, 0.15);
    // weapons pod (right tip): two laser cannons
    g.add(mesh(tube(0.7, 0.95, 6.0, 8), M.hull, 14.2, 0, -0.6));
    g.add(mesh(new THREE.ConeGeometry(0.7, 1.6, 8).rotateX(-Math.PI / 2), M.hull, 14.2, 0, -4.4));
    cannon(g, M.dark, 13.0, 0.4, -5.5, 6.0, 0.16);
    cannon(g, M.dark, 13.0, -0.4, -5.2, 5.4, 0.12);
  },
  // TIE/LN: ball cockpit and two hexagonal wing panels.
  espina(g, M, glows) {
    g.add(mesh(new THREE.SphereGeometry(2.5, 14, 10), M.hull, 0, 0, 0));
    const win = mesh(new THREE.CircleGeometry(1.25, 12), M.canopy, 0, 0.1, -2.38);
    win.rotation.y = Math.PI;
    g.add(win);
    const hex = [[-5.3, -6.2], [2.2, -6.2], [5.2, 0], [2.2, 6.2], [-5.3, 6.2], [-7.1, 0]];
    for (const s of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(4.6, 0.55, 0.55), M.dark, s * 3.0, 0, 0));
      g.add(mesh(vplate(hex, 0.42), M.dark, s * 6.2, 0, 0));
      g.add(mesh(vplate(hex.map(([z, y]) => [z * 0.78, y * 0.78]), 0.5), M.trim, s * 6.2, 0, 0));
      cannon(g, M.dark, s * 0.8, -1.5, -2.4, 1.8, 0.12);   // chin cannons
    }
    engine(g, glows, 0, 0, 2.2, 1.6, 1.2, M.dark, M.glow);
  },
  // TIE Interceptor: dagger wing panels pointing forward and four cannons.
  aguijon(g, M, glows) {
    g.add(mesh(new THREE.SphereGeometry(2.3, 14, 10), M.hull, 0, 0, 0));
    const win = mesh(new THREE.CircleGeometry(1.1, 12), M.canopy, 0, 0.1, -2.18);
    win.rotation.y = Math.PI;
    g.add(win);
    const dagger = [[4.6, 7.2], [-2.4, 6.6], [-6.8, 4.6], [-4.6, 0], [-6.8, -4.6], [-2.4, -6.6], [4.6, -7.2], [4.0, 0]];
    for (const s of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(4.2, 0.5, 0.5), M.dark, s * 2.9, 0, 0));
      g.add(mesh(vplate(dagger, 0.4), M.dark, s * 6.0, 0, 0));
      g.add(mesh(vplate(dagger.map(([z, y]) => [z * 0.8, y * 0.8]), 0.48), M.trim, s * 6.0, 0, 0));
      cannon(g, M.dark, s * 6.0, 4.4, -6.2, 3.6, 0.11);
      cannon(g, M.dark, s * 6.0, -4.4, -6.2, 3.6, 0.11);
    }
    engine(g, glows, 0, 0, 2.0, 1.5, 1.2, M.dark, M.glow);
  },
  // TIE Bomber: the ball cockpit (left) and the long bomb pod (right) side by side between two
  // heavy wing panels; chin cannons under the cockpit window.
  mazo(g, M, glows) {
    g.add(mesh(new THREE.SphereGeometry(2.2, 14, 10), M.hull, -2.3, 0, -0.6));
    const win = mesh(new THREE.CircleGeometry(1.0, 12), M.canopy, -2.3, 0.1, -2.72);
    win.rotation.y = Math.PI;
    g.add(win);
    g.add(mesh(tube(1.6, 1.8, 7.0, 12), M.hull, 2.3, 0, 0.6));
    g.add(mesh(new THREE.ConeGeometry(1.6, 1.8, 12).rotateX(-Math.PI / 2), M.hull, 2.3, 0, -3.8));
    g.add(mesh(new THREE.BoxGeometry(1.2, 0.5, 4.0), M.trim, 2.3, 1.7, 0.8));
    g.add(mesh(new THREE.BoxGeometry(2.0, 1.2, 1.6), M.dark, 0, 0, 0));
    const wing = [[-4.8, -7.5], [3.6, -7.8], [5.8, -4], [5.8, 4], [3.6, 7.8], [-4.8, 7.5], [-6.5, 0]];
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -4.4 : 4.0, x1 = s * 7.4;
      g.add(mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), 0.6, 0.7), M.dark, (x0 + x1) / 2, 0, 0));
      g.add(mesh(vplate(wing, 0.5), M.dark, x1, 0, 0));
      g.add(mesh(vplate(wing.map(([z, y]) => [z * 0.8, y * 0.8]), 0.55), M.trim, x1, 0, 0));
    }
    for (const x of [-3.0, -1.6]) cannon(g, M.dark, x, -1.3, -2.6, 2.6, 0.11);
    engine(g, glows, -2.3, 0, 1.9, 1.0, 0.8, M.dark, M.glow);
    engine(g, glows, 2.3, 0, 4.5, 1.3, 0.8, M.dark, M.glow);
  },
  // TIE Advanced: ball cockpit, twin cannons and bent wing panels.
  cuchilla(g, M, glows) {
    g.add(mesh(new THREE.SphereGeometry(2.4, 14, 10), M.hull, 0, 0, 0));
    const win = mesh(new THREE.CircleGeometry(1.2, 12), M.canopy, 0, 0.1, -2.28);
    win.rotation.y = Math.PI;
    g.add(win);
    g.add(mesh(new THREE.BoxGeometry(2.6, 1.3, 2.6), M.dark, 0, 0, 1.9));
    // each wing bends at its pylon: the upper and lower halves lean outward
    const half = [[4.2, 0], [5.2, 7.4], [0.5, 7.6], [-5.2, 5.6], [-7.0, 1.5], [-5.0, 0]];
    for (const s of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(4.2, 0.52, 0.52), M.dark, s * 2.9, 0, 0));
      for (const up of [1, -1]) {
        const w = new THREE.Group(), pts = half.map(([z, y]) => [z, y * up]);
        w.add(mesh(vplate(pts, 0.42), M.dark));
        w.add(mesh(vplate(pts.map(([z, y]) => [z * 0.78, y * 0.78]), 0.5), M.trim));
        w.position.set(s * 6.1, 0, 0); w.rotation.z = -s * up * 0.35;
        g.add(w);
      }
      cannon(g, M.dark, s * 1.3, -0.2, -4.6, 3.8, 0.12);
    }
    engine(g, glows, 0, 0, 2.6, 1.3, 1.2, M.dark, M.glow);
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

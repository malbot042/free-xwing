// Terrain and scenery meshes, built in square chunks around the camera and thrown away when
// left behind. Each chunk is one flat-shaded mesh (two triangles per tile, coloured per tile)
// plus one instanced mesh per scenery part (trunks, crowns, rocks, asteroids...).
import * as THREE from "three";
import { gridKey } from "./world.js";
import { TAU, linearInto, shade } from "./util.js";

const CHUNK = 32; // tiles per chunk side
const BUILD_BUDGET_MS = 6; // per frame, once the first view is ready
const DETAIL_FAR = 2600; // m: small scenery (trees, rocks, buildings) is only drawn this close
const FAR_TYPES = new Set(["cloud", "asteroid"]); // seen from any distance

// --- Scenery parts: a unit geometry, a material, and how a Scenery maps onto it ---

function rockGeometry(seed, detail = 0) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
    const n = 0.75 + 0.5 * Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + seed) * 43758.5453 % 1);
    pos.setXYZ(k, x * n, y * n, z * n);
  }
  return geo;
}

function lambert(opts = {}) {
  return new THREE.MeshLambertMaterial({ flatShading: true, ...opts });
}

function basic(opts = {}) {
  return new THREE.MeshBasicMaterial(opts);
}

const fixed = (r, g, b) => {
  const c = new THREE.Color();
  c.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  return c;
};

/** part name → {geometry, material, color: null (per instance) or fixed, place(o, m) → [x, y, z, sx, sy, sz, rotY]} */
function makeParts() {
  const trunk = new THREE.CylinderGeometry(0.6, 1, 1, 5).translate(0, 0.5, 0);
  return {
    trunk: { geo: trunk, mat: lambert(), color: fixed(95, 70, 45),
      place: (o) => [o.x, o.y, o.z, o.r * 0.14, o.h * (o.type === "pine" ? 0.3 : 0.6), o.r * 0.14, 0] },
    crown: { geo: new THREE.IcosahedronGeometry(1, 0), mat: lambert(),
      place: (o) => [o.x, o.y + o.h * 0.68, o.z, o.r, o.r * 1.1, o.r, o.x] },
    cone: { geo: new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), mat: lambert(),
      place: (o) => [o.x, o.y + o.h * 0.22, o.z, o.r, o.h * 0.78, o.r, o.x] },
    rock: { geo: rockGeometry(1), mat: lambert(),
      place: (o) => [o.x, o.y + o.h * 0.25, o.z, o.r, o.h * 0.6, o.r * 0.8, o.rot] },
    crystal: { geo: new THREE.OctahedronGeometry(1, 0), mat: basic(),
      place: (o) => [o.x, o.y + o.h * 0.45, o.z, o.r, o.h * 0.5, o.r, o.rot] },
    hut: { geo: new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0), mat: lambert(),
      place: (o) => [o.x, o.y, o.z, o.r, o.h, o.d, o.rot] },
    roof: { geo: new THREE.ConeGeometry(1.42, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), mat: lambert(),
      color: fixed(150, 64, 50), place: (o) => [o.x, o.y + o.h, o.z, o.r * 1.1, o.h * 0.6, o.d * 1.1, o.rot] },
    cloud: { geo: new THREE.IcosahedronGeometry(1, 1), mat: lambert({ transparent: true, opacity: 0.92 }), color: fixed(248, 250, 255),
      place: (o, k) => [o.x + Math.cos(o.rot + k * 2.1) * o.r * 0.6 * (k > 0), o.y + (k % 2) * o.h * 0.3,
        o.z + Math.sin(o.rot + k * 2.1) * o.r * 0.6 * (k > 0), o.r * (k ? 0.6 : 1), o.h * (k ? 0.8 : 1), o.r * 0.7, o.rot] },
    mast: { geo: new THREE.CylinderGeometry(0.3, 1, 1, 6).translate(0, 0.5, 0), mat: lambert(),
      place: (o) => [o.x, o.y, o.z, o.r, o.h, o.r, 0] },
    beacon: { geo: new THREE.SphereGeometry(1, 6, 4), mat: basic(), color: fixed(255, 70, 60),
      place: (o) => [o.x, o.y + o.h, o.z, 0.8, 0.8, 0.8, 0] },
    dome: { geo: new THREE.SphereGeometry(1, 12, 5, 0, TAU, 0, Math.PI / 2), mat: lambert(),
      place: (o) => [o.x, o.y, o.z, o.r, o.h, o.r, 0] },
    block: { geo: new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0), mat: lambert(),
      place: (o) => [o.x, o.y, o.z, o.r, o.h, o.d, o.rot] },
    light: { geo: new THREE.SphereGeometry(1, 6, 4), mat: basic(),
      place: (o) => [o.x, o.y, o.z, o.r, o.r, o.r, 0] },
    asteroid: { geo: rockGeometry(7, 1), mat: lambert(),
      place: (o) => [o.x, o.y, o.z, o.r, o.r * 0.85, o.r * 0.95, o.rot] },
  };
}

// Which parts make up each scenery type (and how many copies, for clouds)
const TYPE_PARTS = {
  tree: [["trunk", 1], ["crown", 1]],
  pine: [["trunk", 1], ["cone", 1]],
  rock: [["rock", 1]],
  crystal: [["crystal", 1]],
  hut: [["hut", 1], ["roof", 1]],
  cloud: [["cloud", 4]],
  mast: [["mast", 1], ["beacon", 1]],
  dome: [["dome", 1]],
  block: [["block", 1]],
  light: [["light", 1]],
  asteroid: [["asteroid", 1]],
};

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _e = new THREE.Euler(), _c = new THREE.Color();

export class TerrainRenderer {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.chunks = new Map();
    this.parts = makeParts();
    this.groundMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.ready = false;
  }

  dispose() {
    for (const chunk of this.chunks.values()) this.drop(chunk);
    this.chunks.clear();
    this.groundMat.dispose();
    for (const p of Object.values(this.parts)) {
      p.geo.dispose();
      p.mat.dispose();
    }
  }

  drop(chunk) {
    for (const obj of chunk.objects) {
      this.scene.remove(obj);
      if (obj.isInstancedMesh) obj.dispose();
      else obj.geometry.dispose();
    }
  }

  /** Build the chunks around (x, z) that are missing and drop the ones out of range. */
  update(x, z, far, all = false) {
    const span = CHUNK * this.world.size;
    const ci = Math.floor(x / span), cj = Math.floor(z / span);
    const reach = Math.ceil(far / span) + 1;
    const needed = [];
    for (let a = -reach; a <= reach; a++) {
      for (let b = -reach; b <= reach; b++) {
        const cx = (ci + a + 0.5) * span, cz = (cj + b + 0.5) * span;
        const d = Math.hypot(cx - x, cz - z) - span * 0.71;
        if (d < far) needed.push([d, ci + a, cj + b]);
      }
    }
    const keep = new Set(needed.map(([, i, j]) => gridKey(i, j)));
    for (const [key, chunk] of this.chunks) {
      if (!keep.has(key)) {
        this.drop(chunk);
        this.chunks.delete(key);
      }
    }
    // Small scenery only near the camera: far away the ground colour is enough
    for (const [key, chunk] of this.chunks) {
      const near = Math.hypot(chunk.cx - x, chunk.cz - z) - span * 0.71 < DETAIL_FAR;
      if (near !== chunk.detailShown) {
        chunk.detailShown = near;
        for (const m of chunk.detail) m.visible = near;
      }
    }
    needed.sort((p, q) => p[0] - q[0]);
    const start = performance.now();
    for (const [, i, j] of needed) {
      const key = gridKey(i, j);
      if (this.chunks.has(key)) continue;
      this.chunks.set(key, this.build(i, j));
      if (!all && performance.now() - start > BUILD_BUDGET_MS) return;
    }
    this.ready = true;
  }

  build(ci, cj) {
    const world = this.world, size = world.size;
    const objects = [];
    const i0 = ci * CHUNK, j0 = cj * CHUNK;
    const scenery = [];
    if (!world.sc.space) {
      const n = CHUNK * CHUNK * 6;
      const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
      let v = 0;
      const put = (x, y, z, color) => {
        pos[v * 3] = x;
        pos[v * 3 + 1] = y;
        pos[v * 3 + 2] = -z;
        linearInto(col, v * 3, color);
        v++;
      };
      const normal = (start) => {
        const o = start * 3;
        const ax = pos[o + 3] - pos[o], ay = pos[o + 4] - pos[o + 1], az = pos[o + 5] - pos[o + 2];
        const bx = pos[o + 6] - pos[o], by = pos[o + 7] - pos[o + 1], bz = pos[o + 8] - pos[o + 2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        for (let k = 0; k < 3; k++) {
          nrm[o + k * 3] = nx;
          nrm[o + k * 3 + 1] = ny;
          nrm[o + k * 3 + 2] = nz;
        }
      };
      for (let i = i0; i < i0 + CHUNK; i++) {
        for (let j = j0; j < j0 + CHUNK; j++) {
          const tile = world.tile(i, j);
          for (const o of tile.objects) scenery.push(o);
          const [hA, hB, hC, hD] = tile.heights;
          const x0 = i * size, x1 = x0 + size, z0 = j * size, z1 = z0 + size;
          const c2 = shade(tile.color, 0.97);
          let s = v;
          put(x0, hA, z0, tile.color); put(x1, hB, z0, tile.color); put(x1, hC, z1, tile.color);
          normal(s);
          s = v;
          put(x0, hA, z0, c2); put(x1, hC, z1, c2); put(x0, hD, z1, c2);
          normal(s);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, this.groundMat);
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      objects.push(mesh);
    } else {
      for (let i = i0; i < i0 + CHUNK; i++) {
        for (let j = j0; j < j0 + CHUNK; j++) for (const o of world.tile(i, j).objects) scenery.push(o);
      }
    }
    const detail = this.instances(scenery.filter((o) => !FAR_TYPES.has(o.type)));
    const far = this.instances(scenery.filter((o) => FAR_TYPES.has(o.type)));
    objects.push(...detail, ...far);
    const span = CHUNK * size;
    return { objects, detail, detailShown: true, cx: (ci + 0.5) * span, cz: (cj + 0.5) * span };
  }

  /** One instanced mesh per scenery part used in this chunk. */
  instances(scenery) {
    const byPart = new Map();
    for (const o of scenery) {
      for (const [part, copies] of TYPE_PARTS[o.type] || []) {
        if (!byPart.has(part)) byPart.set(part, []);
        for (let k = 0; k < copies; k++) byPart.get(part).push([o, k]);
      }
    }
    const out = [];
    for (const [name, list] of byPart) {
      const part = this.parts[name];
      const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      list.forEach(([o, k], n) => {
        const [x, y, z, sx, sy, sz, ry] = part.place(o, k);
        _p.set(x, y, -z);
        _q.setFromEuler(_e.set(0, ry, 0));
        _s.set(sx, sy, sz);
        im.setMatrixAt(n, _m.compose(_p, _q, _s));
        if (part.color) im.setColorAt(n, part.color);
        else im.setColorAt(n, _c.setRGB(o.color[0] / 255, o.color[1] / 255, o.color[2] / 255, THREE.SRGBColorSpace));
      });
      im.computeBoundingSphere();
      im.matrixAutoUpdate = false;
      this.scene.add(im);
      out.push(im);
    }
    return out;
  }
}

// Draws what the weapons and effects modules simulate: smoke, fire, debris and flares as soft
// points, and laser bolts, flak tracers, missiles, rockets and bombs as instanced boxes.
import * as THREE from "three";
import { linearInto } from "./util.js";
import { vlen } from "./weapons.js";

const MAX_POINTS = 6000;
const MAX_BOLTS = 600;

const pointVertex = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute float size;
  attribute vec4 rgba;
  uniform float focal;
  uniform float fogNear;
  uniform float fogFar;
  varying vec4 vColor;
  varying float vFog;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(size * focal / max(-mv.z, 0.5), 1024.0);
    vColor = rgba;
    vFog = smoothstep(fogNear, fogFar, -mv.z);
    #include <logdepthbuf_vertex>
  }`;

const pointFragment = `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 fogColor;
  uniform float additive;
  varying vec4 vColor;
  varying float vFog;
  void main() {
    #include <logdepthbuf_fragment>
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = vColor.a * (1.0 - d * d);
    if (additive > 0.5) {
      gl_FragColor = vec4(vColor.rgb * a * (1.0 - vFog), 1.0);
    } else {
      gl_FragColor = vec4(mix(vColor.rgb, fogColor, vFog), a);
    }
  }`;

class PointLayer {
  constructor(scene, additive) {
    this.pos = new Float32Array(MAX_POINTS * 3);
    this.rgba = new Float32Array(MAX_POINTS * 4);
    this.size = new Float32Array(MAX_POINTS);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("rgba", new THREE.BufferAttribute(this.rgba, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("size", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        focal: { value: 800 }, fogNear: { value: 1000 }, fogFar: { value: 8000 },
        fogColor: { value: new THREE.Color() }, additive: { value: additive ? 1 : 0 },
      },
      vertexShader: pointVertex, fragmentShader: pointFragment,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points);
    this.n = 0;
  }

  begin() {
    this.n = 0;
  }

  /** Add a point: game position, size in metres (diameter), sRGB colour, alpha. */
  add(x, y, z, size, color, alpha = 1) {
    if (this.n >= MAX_POINTS) return;
    const k = this.n++;
    this.pos[k * 3] = x;
    this.pos[k * 3 + 1] = y;
    this.pos[k * 3 + 2] = -z;
    linearInto(this.rgba, k * 4, color);
    this.rgba[k * 4 + 3] = alpha;
    this.size[k] = size;
  }

  end() {
    this.geo.setDrawRange(0, this.n);
    for (const name of ["position", "rgba", "size"]) {
      const attr = this.geo.attributes[name];
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.n * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _d = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _c = new THREE.Color();

/** Elongated boxes oriented along a velocity: bolts, tracers, missiles, bombs. */
class BoxLayer {
  constructor(scene, material) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, MAX_BOLTS);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
  }

  begin() {
    this.mesh.count = 0;
  }

  /** A box centred `back` metres behind (x, y, z) along -velocity, `length` long and `width` thick. */
  add(x, y, z, vel, length, width, color = null) {
    if (this.mesh.count >= MAX_BOLTS) return;
    const speed = vlen(vel) || 1;
    _d.set(vel[0] / speed, vel[1] / speed, -vel[2] / speed);
    _q.setFromUnitVectors(_z, _d);
    _p.set(x, y, -z).addScaledVector(_d, -length / 2);
    _s.set(width, width, length);
    const k = this.mesh.count++;
    this.mesh.setMatrixAt(k, _m.compose(_p, _q, _s));
    if (color) this.mesh.setColorAt(k, _c.setRGB(color[0] / 255, color[1] / 255, color[2] / 255, THREE.SRGBColorSpace));
  }

  end() {
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class FxRenderer {
  constructor(scene) {
    this.smoke = new PointLayer(scene, false);
    this.glow = new PointLayer(scene, true);
    const boltMat = new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    this.bolts = new BoxLayer(scene, boltMat);
    this.bolts.mesh.renderOrder = 4;
    this.bodies = new BoxLayer(scene, new THREE.MeshLambertMaterial({ flatShading: true }));
  }

  update(game, focal) {
    const { effects, gun, launcher, bombs, rockets, defenses, world } = game;
    const look = world.look;
    for (const layer of [this.smoke, this.glow]) {
      layer.material.uniforms.focal.value = focal;
      layer.material.uniforms.fogNear.value = look.fogStart;
      layer.material.uniforms.fogFar.value = look.far;
      layer.material.uniforms.fogColor.value.setRGB(look.haze[0] / 255, look.haze[1] / 255, look.haze[2] / 255, THREE.SRGBColorSpace);
    }
    const smoke = this.smoke, glow = this.glow;
    smoke.begin();
    glow.begin();
    for (const s of effects.smoke) {
      const t = s[4] / s[5];
      smoke.add(s[0], s[1], s[2], s[6] * 2 * (0.5 + t), s[7], 0.85 * (1 - t) * Math.min(1, s[4] * 8 + 0.3));
    }
    for (const d of effects.debris) {
      const hot = d[6] < 0.4;
      (hot ? glow : smoke).add(d[0], d[1], d[2], d[8] * 2, hot ? [255, 170, 60] : [40, 38, 36], 1);
    }
    for (const f of effects.fire) {
      const t = f[3] / f[4];
      const r = f[5] * (0.4 + 0.8 * t) * 2;
      glow.add(f[0], f[1], f[2], r, [255, 150 - 90 * t, 40], 1 - t * 0.6);
      glow.add(f[0], f[1], f[2], r * 0.55, [255, 245 - 60 * t, 170 - 100 * t], 1 - t * 0.5);
    }
    for (const f of defenses.flares) {
      const r = 1.1 - (0.5 * f.age) / 4;
      glow.add(f.pos[0], f.pos[1], f.pos[2], 7 * r, [255, 200, 90], 1);
      glow.add(f.pos[0], f.pos[1], f.pos[2], 3 * r, [255, 255, 230], 1);
    }
    // Burning wrecks and the refinery flame
    for (const t of world.targets) {
      if (!t.alive && t.burn > 0) {
        const strength = Math.min(1, t.burn / 8);
        const size = Math.max(2.5, t.radius) * strength * 2;
        for (let k = 0; k < 3; k++) {
          const wobble = 1 + 0.25 * Math.sin(game.time * (11 + k * 5) + t.x + k);
          glow.add(t.x, t.y + Math.max(2, t.height * 0.25) + size * 0.3 * k, t.z, size * (1 - k * 0.28) * wobble,
            [[230, 70, 30], [255, 150, 40], [255, 230, 120]][k], 0.9);
        }
      } else if (t.alive && t.kind === "flare") {
        const flicker = 1 + 0.25 * Math.sin(game.time * 17 + t.x) + 0.15 * Math.sin(game.time * 29 + t.z);
        glow.add(t.x, t.y + t.height + 3, t.z, 7 * flicker, [255, 140, 40], 1);
        glow.add(t.x, t.y + t.height + 2, t.z, 3.5 * flicker, [255, 230, 120], 1);
      }
    }

    const bolts = this.bolts, bodies = this.bodies;
    bolts.begin();
    bodies.begin();
    for (const b of gun.bullets) bolts.add(b[0], b[1], b[2], [b[3], b[4], b[5]], 16, 0.35, [255, 70, 60]);
    for (const s of defenses.shells) bolts.add(s[0], s[1], s[2], [s[3], s[4], s[5]], 9, 0.3, [255, 150, 60]);
    for (const m of launcher.missiles) {
      bodies.add(m.pos[0], m.pos[1], m.pos[2], m.vel, 2.6, 0.3, [226, 228, 224]);
      const sp = vlen(m.vel) || 1;
      glow.add(m.pos[0] - (m.vel[0] / sp) * 2.8, m.pos[1] - (m.vel[1] / sp) * 2.8, m.pos[2] - (m.vel[2] / sp) * 2.8,
        2.2, [255, 190, 80], 1);
    }
    for (const r of rockets.rockets) {
      bodies.add(r.pos[0], r.pos[1], r.pos[2], r.vel, 1.6, 0.18, [150, 154, 140]);
      bolts.add(r.pos[0], r.pos[1], r.pos[2], r.vel, 5, 0.25, [255, 200, 110]);
    }
    for (const b of bombs.bombs) bodies.add(b.pos[0], b.pos[1], b.pos[2], b.vel, 2.2, 0.5, [96, 102, 84]);
    for (const m of defenses.missiles) {
      bodies.add(m.pos[0], m.pos[1], m.pos[2], m.vel, 4, 0.45, [235, 235, 230]);
      const sp = vlen(m.vel) || 1;
      glow.add(m.pos[0] - (m.vel[0] / sp) * 4.2, m.pos[1] - (m.vel[1] / sp) * 4.2, m.pos[2] - (m.vel[2] / sp) * 4.2,
        4, [255, 170, 60], 1);
    }
    // Navigation lights glow in the dark
    if (look.lightsOn && game.state !== "crashed") {
      const p = game.plane;
      for (const [side, color] of [[-1, [255, 60, 50]], [1, [60, 255, 110]]]) {
        const tip = p.local(side * 6.1, -0.2, -1);
        glow.add(...tip, 1.1, color, 0.7);
      }
    }
    smoke.end();
    glow.end();
    bolts.end();
    bodies.end();
  }
}

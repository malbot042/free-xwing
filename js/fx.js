// Effect layers: soft points (smoke, fire, sparks, glows) and instanced boxes oriented along a
// velocity (laser bolts, torpedoes). Positions are game coordinates: x, up, -y.
import * as THREE from "three";
import { linearInto } from "./util.js";

const vlen = (v) => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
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

export class PointLayer {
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
export class BoxLayer {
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

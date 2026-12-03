// Sky, sun, planets, stars, fog and lights for the current Look. Everything in the sky follows
// the camera, so it stays infinitely far away.
import * as THREE from "three";
import { TAU, rad } from "./util.js";

const SKY_RADIUS = 40000;
const PLANET_DISTANCE = 22000;

const srgb = (c, target = new THREE.Color()) => target.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);

/** Unit vector (three.js axes) for an azimuth (degrees clockwise from north) and elevation. */
function direction(az, el) {
  const a = rad(az), e = rad(el);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

function glowTexture(inner = 0.25) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(inner, "rgba(255,255,255,0.9)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.25)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Horizontal bands for gas giants. */
function bandTexture(color) {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const g = c.getContext("2d");
  for (let y = 0; y < 128; y++) {
    const f = 0.82 + 0.18 * Math.sin(y * 0.45) * Math.sin(y * 0.13 + 1) + 0.06 * Math.sin(y * 1.7);
    g.fillStyle = `rgb(${Math.min(255, color[0] * f) | 0},${Math.min(255, color[1] * f) | 0},${Math.min(255, color[2] * f) | 0})`;
    g.fillRect(0, y, 4, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group(); // follows the camera
    scene.add(this.group);

    this.domeMat = new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color() }, haze: { value: new THREE.Color() } },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position.z = gl_Position.w; // always at the far plane
        }`,
      fragmentShader: `
        uniform vec3 top;
        uniform vec3 haze;
        varying vec3 vDir;
        void main() {
          float e = max(vDir.y, 0.0);
          gl_FragColor = vec4(mix(haze, top, pow(e, 0.5)), 1.0);
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 32, 16), this.domeMat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);

    // Stars: random directions, drawn behind everything
    const n = 2500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const u = Math.random() * 2 - 1, a = Math.random() * TAU, r = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * r * SKY_RADIUS * 0.9, u * SKY_RADIUS * 0.9, Math.sin(a) * r * SKY_RADIUS * 0.9], k * 3);
      const b = 0.25 + Math.random() ** 3 * 0.75, tint = Math.random();
      col.set([b * (tint < 0.2 ? 0.8 : 1), b, b * (tint > 0.8 ? 0.75 : 1)], k * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    starGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      size: 2, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false,
    }));
    this.stars.renderOrder = -9;
    this.stars.frustumCulled = false;
    this.group.add(this.stars);

    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(0.12), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true,
    }));
    this.sunSprite.renderOrder = -8;
    this.group.add(this.sunSprite);
    this.planets = new THREE.Group();
    this.group.add(this.planets);

    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    scene.add(this.sun, this.sun.target, this.hemi);
  }

  apply(look) {
    const sc = look.sc;
    srgb(look.skyTop, this.domeMat.uniforms.top.value);
    srgb(look.haze, this.domeMat.uniforms.haze.value);
    const fogColor = srgb(look.haze);
    this.scene.fog = new THREE.Fog(fogColor, look.fogStart, look.far);

    const dir = direction(look.sunAz, look.sunEl);
    this.sun.position.copy(dir);
    this.sun.target.position.set(0, 0, 0);
    srgb(look.sunColor, this.sun.color);
    this.sun.intensity = look.sunIntensity;
    srgb(look.hemiSky, this.hemi.color);
    srgb(look.hemiGround, this.hemi.groundColor);
    this.hemi.intensity = look.hemiIntensity;

    this.stars.visible = look.stars;
    this.sunSprite.position.copy(dir).multiplyScalar(SKY_RADIUS * 0.8);
    const night = look.night;
    this.sunSprite.scale.setScalar(night ? 900 : look.timeOfDay === "atardecer" ? 6000 : 4500);
    srgb(night ? [200, 210, 240] : look.sunColor, this.sunSprite.material.color);
    this.sunSprite.visible = look.planetsVisible || look.weather === "tormenta";
    this.sunSprite.material.opacity = look.planetsVisible ? 1 : 0.35;

    for (const child of [...this.planets.children]) {
      this.planets.remove(child);
      child.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (o.material.map) o.material.map.dispose();
          o.material.dispose();
        }
      });
    }
    if (!look.planetsVisible) return;
    for (const p of sc.planets) {
      const d = direction(p.az, p.el);
      const radius = PLANET_DISTANCE * Math.tan(rad(p.size));
      const material = new THREE.MeshLambertMaterial({ fog: false });
      if (p.map) material.map = p.map;
      else if (p.bands) material.map = bandTexture(p.color);
      else srgb(p.color, material.color);
      const planet = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), material);
      planet.scale.setScalar(radius);
      planet.position.copy(d).multiplyScalar(PLANET_DISTANCE);
      planet.rotation.z = 0.35;
      planet.rotation.y = p.spin || 0;
      planet.renderOrder = -7;
      this.planets.add(planet);
      if (p.ring) {
        const ringMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.55, fog: false, depthWrite: false });
        srgb(p.ring, ringMat.color);
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.35, 2.2, 64), ringMat);
        ring.scale.setScalar(radius);
        ring.position.copy(planet.position);
        ring.rotation.set(-Math.PI / 2 + 0.35, 0, 0.35);
        this.planets.add(ring);
      }
    }
  }

  /** Keep the sky centred on the camera. */
  follow(cam3) {
    this.group.position.copy(cam3.position);
  }
}

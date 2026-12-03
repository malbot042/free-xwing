// Shared materials for the low-poly models (cached by colour).
import * as THREE from "three";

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

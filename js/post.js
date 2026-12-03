// Final picture: the 3D scene rendered into an antialiased buffer, then copied to the screen,
// with a soft glow when the old-monitor look is on. The HUD is a separate 2D canvas on top, and
// the scanlines, phosphor stripes and dark corners are a CSS overlay (see index.html): both cost
// almost nothing, unlike uploading the HUD to the GPU every frame.
import * as THREE from "three";

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const fragmentShader = `
  uniform sampler2D tScene;
  uniform float crt;
  varying vec2 vUv;

  vec3 toSRGB(vec3 c) {
    c = max(c, 0.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }

  void main() {
    vec3 col = texture2D(tScene, vUv).rgb;
    col = toSRGB(col);
    if (crt > 0.5) col += toSRGB(textureLod(tScene, vUv, 4.0).rgb) * 0.27;
    gl_FragColor = vec4(col, 1.0);
  }`;

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, samples: 4, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true,
    });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.target.texture }, crt: { value: 1 },
      },
      vertexShader, fragmentShader, depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  resize(width, height, dpr) {
    this.target.setSize(Math.round(width * dpr), Math.round(height * dpr));
  }

  /** `extra` draws a second scene into a corner: {scene, camera, rect: [x, y from bottom, w, h] in pixels}. */
  render(scene, camera, crt, extra = null) {
    const r = this.renderer;
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    if (extra) {
      const t = this.target, [x, y, w, h] = extra.rect.map(Math.round);
      t.viewport.set(x, y, w, h);
      t.scissor.set(x, y, w, h);
      t.scissorTest = true;
      r.setRenderTarget(t);
      r.autoClear = false;
      const clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
      r.setClearColor(0x03060f, 1);
      r.clear(true, true, false);
      r.render(extra.scene, extra.camera);
      r.setClearColor(clear, alpha);
      r.autoClear = true;
      t.viewport.set(0, 0, t.width, t.height);
      t.scissor.set(0, 0, t.width, t.height);
      t.scissorTest = false;
    }
    r.setRenderTarget(null);
    this.material.uniforms.crt.value = crt ? 1 : 0;
    r.render(this.scene, this.camera);
  }
}

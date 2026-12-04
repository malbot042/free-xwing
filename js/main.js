// Main loop and state machine: menu → hangar → combat → pause / result, as in xwing.
// The simulation runs in sim.js, three.js draws it (view.js), and the HUD and menus are 2D on top.
import * as THREE from 'three';
import { Camera } from './camera.js';
import { C } from './config.js';
import { Post } from './post.js';
import { SETTINGS } from './storage.js';
import { AU, LEVELS, MUSIC, SFX, applyVolume, auInit, engineOff, toggleMute } from './xw/audio.js';
import { HUDOPTS, drawCockpitHUD } from './xw/cockpit.js';
import { SCENES } from './xw/data.js';
import { Menus } from './xw/menus.js';
import { buildCraft } from './xw/models.js';
import { G, INPUT, myShipId, savePrefs, scene, setChase, setPressed, sim, startGame, step, updateParts } from './xw/sim.js';
import { CAM, CK, View, applyCamera, updateChase } from './xw/view.js';
import { clamp } from './xw/util.js';

const MENU_STATES = ['menu', 'hangar'];
// keys the browser must not act on while you play
const GAME_KEYS = new Set([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab', 'enter', 'shift', 'escape']);

class Game {
  constructor() {
    const canvas = document.getElementById('game');
    this.hudCanvas = document.getElementById('hud');
    this.crtOverlay = document.getElementById('crt');
    this.ctx = this.hudCanvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.cam3 = new THREE.PerspectiveCamera(60, 1, 1, 60000);
    this.post = new Post(this.renderer);
    this.view = new View(this.scene);
    this.camera = new Camera();
    this.menus = new Menus(this);
    this.keys = {};
    this.pressed = {};
    // hangar card: the chosen fighter turning in its own little scene
    this.preview = new THREE.Scene();
    this.preview.fog = new THREE.Fog(0x000000, 1e6, 2e6);
    const sun = new THREE.DirectionalLight(0xffffff, 2.6);
    sun.position.set(0.5, 1, 0.6);
    this.preview.add(sun, new THREE.HemisphereLight(0xb8c8e8, 0x303040, 1.1));
    this.previewCam = new THREE.PerspectiveCamera(30, 1, 1, 400);
    this.previewCam.position.set(0, 14, 46);
    this.previewCam.lookAt(0, 0, 0);
    this.previewId = null;
    MUSIC.G = G;
    setChase(updateChase);
    this.mousePx = { x: 0, y: 0 };
    for (const name of ['volume', 'invertPitch', 'instruments', 'crt']) this.applySettings(name);
    this.resize();
    this.backdrop();
  }

  applySettings(name) {
    const s = SETTINGS;
    LEVELS.vol = s.volume;
    LEVELS.mus = s.music;
    LEVELS.engine = s.engine;
    applyVolume();
    INPUT.invertPitch = s.invertPitch;
    INPUT.mouse.on = s.mouse;
    INPUT.mouse.invert = s.mouseInvert;
    INPUT.mouse.stick = s.mouseStick;
    INPUT.mouse.sens = 2 ** ((s.mouseSens - 50) / 25);
    INPUT.keySens = 2 ** ((s.keySens - 50) / 58);   // 0.62x at 10, 1.82x at 100
    INPUT.autoLevel = s.autoLevel;
    HUDOPTS.mini = s.instruments;
    if (name === 'fullscreen') {
      const full = Boolean(document.fullscreenElement);
      if (s.fullscreen !== full) {
        try {
          const r = s.fullscreen ? document.documentElement.requestFullscreen() : document.exitFullscreen();
          if (r && r.catch) r.catch(() => {});
        } catch (e) { /* no fullscreen: keep playing in the window */ }
      }
    }
  }

  /** Take off with the hangar's choices. */
  start() {
    this.view.reset();
    engineOff();
    startGame();
    CAM.ok = false;
  }

  /** Back to the menus: the scene stays as a backdrop with fighters flying by. */
  backdrop() {
    this.view.reset();
    engineOff();
    G.camMode = 'chase';
    CAM.ok = true;
    CAM.x = 0; CAM.y = 0; CAM.z = scene().floor != null ? scene().floor + 260 : 0;
    CAM.p = 0; CAM.r = 0; CAM.vp = 0.04;
  }

  resize() {
    C.WIDTH = Math.max(1, window.innerWidth);
    C.HEIGHT = Math.max(1, window.innerHeight);
    this.renderer.setSize(C.WIDTH, C.HEIGHT, false);
    this.post.resize(C.WIDTH, C.HEIGHT, this.dpr);
    this.hudCanvas.width = Math.round(C.WIDTH * this.dpr);
    this.hudCanvas.height = Math.round(C.HEIGHT * this.dpr);
    this.camera.resize(C.WIDTH, C.HEIGHT);
  }

  onKey(k) {
    const m = this.menus;
    switch (G.state) {
      case 'menu': m.keyMenu(k); break;
      case 'hangar': m.keyHangar(k); break;
      case 'pause': m.keyPause(k); break;
      case 'options': m.keyOptions(k); break;
      case 'result': m.keyResult(k); break;
      case 'play':
        if (k === 'escape' || k === 'p') { G.state = 'pause'; G.pauseSel = 0; engineOff(); }
        else if (k === 'c' || k === 'v') {
          const order = ['chase', 'target', 'front'];
          G.camMode = order[(order.indexOf(G.camMode) + 1) % order.length];
          CAM.ok = false;
          this.toast(G.camMode === 'target' ? 'VISTA OBJETIVO' : G.camMode === 'front' ? 'VISTA FRONTAL' : 'VISTA DE PERSEGUICIÓN');
        }
        else if (k === 'z') { SETTINGS.fovI = (SETTINGS.fovI + 1) % CK.fovs.length; SETTINGS.save(); this.toast('CAMPO DE VISIÓN ' + Math.round(CK.fovs[SETTINGS.fovI] * 57.3) + ' GRADOS'); }
        else if (k === 'n') { toggleMute(); this.toast(AU.on ? 'SONIDO ACTIVADO' : 'SONIDO DESACTIVADO'); }
        else if (k === 'h') {
          const modes = ['off', 'green', 'red', 'yellow', 'white'];
          const names = { off: 'APAGADO', green: 'VERDE', red: 'ROJO', yellow: 'AMARILLO', white: 'BLANCO' };
          SETTINGS.helmetHud = modes[(modes.indexOf(SETTINGS.helmetHud) + 1) % modes.length];
          SETTINGS.save();
          this.toast('HUD CASCO: ' + names[SETTINGS.helmetHud]);
        }
        break;
    }
  }

  toast(t) { G.toast = { t, life: 1.6 }; }

  update(dt) {
    G.t += dt; G.frame = (G.frame || 0) + 1;
    G.shake = Math.max(0, G.shake - dt * 20); G.hitMark = Math.max(0, (G.hitMark || 0) - dt); G.hurt = Math.max(0, G.hurt - dt * 0.8);
    if (G.state === 'play') step(dt, this.keys, this.pressed);
    else {
      setPressed(this.keys, {});
      if (MENU_STATES.includes(G.state) || (G.state === 'options' && G.optFrom !== 'pause')) {
        // backdrop: the camera turns slowly while fighters cross the view
        CAM.a += dt * 0.04;
        this.view.updateDeco(dt);
        updateParts(dt);
      }
    }
    this.pressed = {};
  }

  draw() {
    // steering with the mouse: hide the pointer over the view and show it in the HUD
    const steer = INPUT.mouse.on && G.state === 'play';
    document.body.style.cursor = steer ? 'none' : 'default';
    HUDOPTS.mouse = steer ? this.mousePx : null;
    // out of flight (pause, menus) the pointer is free again
    if (!steer && document.pointerLockElement) document.exitPointerLock();
    const inFlight = !(MENU_STATES.includes(G.state) || (G.state === 'options' && G.optFrom !== 'pause'));
    const sc = inFlight ? scene() : SCENES[G.sceneI] || SCENES[0];
    this.view.setScene(sc, inFlight ? G.skyA || 0 : 0);
    if (!inFlight && sc.floor != null) CAM.z = sc.floor + 260;
    applyCamera(this.camera, C.WIDTH, SETTINGS.fovI, inFlight ? G.shake * 0.3 : 0);
    this.camera.syncThree(this.cam3, C.WIDTH, C.HEIGHT);
    this.view.sky.follow(this.cam3);
    this.view.sync(this.camera.focal * this.dpr, inFlight);

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    let extra = null;
    if (inFlight) {
      drawCockpitHUD(ctx, this.camera, C.WIDTH, C.HEIGHT);
      if (G.state !== 'play') {
        this.menus.begin(ctx);
        if (G.state === 'pause') this.menus.drawPause();
        else if (G.state === 'options') this.menus.drawOptions();
        else if (G.state === 'result') this.menus.drawResult();
        this.menus.end();
      }
    } else {
      this.menus.begin(ctx);
      if (G.state === 'menu') this.menus.drawMenu();
      else if (G.state === 'hangar') this.menus.drawHangar();
      else this.menus.drawOptions();
      this.menus.end();
      if (G.state === 'hangar') extra = this.previewPass();
    }
    this.post.render(this.scene, this.cam3, SETTINGS.crt, extra);
    this.crtOverlay.style.display = SETTINGS.crt ? 'block' : 'none';
  }

  /** The chosen fighter, turning on the hangar card. */
  previewPass() {
    const id = myShipId();
    if (id !== this.previewId) {
      if (this.previewModel) this.preview.remove(this.previewModel.group);
      this.previewModel = buildCraft(id);
      const box = new THREE.Box3().setFromObject(this.previewModel.group);
      const size = box.getSize(new THREE.Vector3());
      const fit = 18 / Math.max(size.x, size.y, size.z, 1);
      this.previewModel.group.scale.setScalar(fit);
      this.preview.add(this.previewModel.group);
      this.previewId = id;
    }
    const g = this.previewModel.group;
    g.rotation.set(0.25, G.t * 0.7, Math.sin(G.t * 0.9) * 0.25, 'YXZ');
    for (const gl of this.previewModel.glows) gl.scale.set(1, 1, 1.4 + Math.sin(G.t * 3) * 0.3);
    const [x, y, w, h] = this.menus.previewRect(), d = this.dpr;
    this.previewCam.aspect = w / h;
    this.previewCam.updateProjectionMatrix();
    return { scene: this.preview, camera: this.previewCam, rect: [x * d, (C.HEIGHT - y - h) * d, w * d, h * d] };
  }
}

function run() {
  const game = new Game();
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (GAME_KEYS.has(k)) e.preventDefault();
    auInit();
    if (!game.keys[k]) game.pressed[k] = true;
    game.keys[k] = true;
    if (!e.repeat) game.onKey(k);
  });
  window.addEventListener('keyup', (e) => { game.keys[e.key.toLowerCase()] = false; });
  // optional mouse: its offset from the centre of the view (above the panel) steers; left button
  // fires the lasers, right button a torpedo
  const M = INPUT.mouse;
  window.addEventListener('mousemove', (e) => {
    game.mousePx.x = e.clientX; game.mousePx.y = e.clientY;
    // mouse aim works on movement, so it keeps going with the pointer captured
    if (M.on && G.state === 'play') { M.dx += e.movementX || 0; M.dy += e.movementY || 0; }
    const cy = C.HEIGHT * (1 - 70 / 360) / 2;
    M.x = (e.clientX - C.WIDTH / 2) / (C.WIDTH * 0.22);
    M.y = (e.clientY - cy) / (C.HEIGHT * 0.28);
  });
  window.addEventListener('mousedown', (e) => {
    auInit();
    if (!M.on) return;
    // capture the pointer in flight, so the mouse never runs into the edge of the screen
    if (G.state === 'play' && !document.pointerLockElement && document.body.requestPointerLock) document.body.requestPointerLock();
    if (e.button === 0) M.down = true;
    else if (e.button === 2) game.pressed.rmb = true;
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) M.down = false; });
  // the pointer leaving the window centres the stick, so the fighter does not keep turning
  document.documentElement.addEventListener('mouseleave', () => { M.x = M.y = 0; M.down = false; });
  window.addEventListener('contextmenu', (e) => { if (M.on) e.preventDefault(); });
  window.addEventListener('blur', () => { for (const k in game.keys) game.keys[k] = false; M.down = false; });
  window.addEventListener('resize', () => game.resize());
  document.addEventListener('fullscreenchange', () => { SETTINGS.fullscreen = Boolean(document.fullscreenElement); });
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05); // rAF can report a time just before the first `last`
    last = now;
    try {
      game.update(dt);
      game.draw();
    } catch (err) {
      console.error(err);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  window.game = game;
  window.XW = { G, sim, SFX, savePrefs };
}

run();

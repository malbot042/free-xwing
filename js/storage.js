// Player settings and best results, kept between sessions in the browser's localStorage.
import { DIFFICULTIES } from "./config.js";
import { clamp } from "./util.js";

export const VIEW_DISTANCES = { corta: 0.7, media: 1.0, larga: 1.4 }; // multiplier on each scenario's view distance
export const TIMES_OF_DAY = ["día", "atardecer", "noche"];
export const WEATHERS = ["despejado", "niebla", "tormenta"];

function readJSON(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return data && typeof data === "object" ? data : {};
  } catch (e) {
    return {};
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    // not being able to save shouldn't stop the game
  }
}

export class Settings {
  constructor() {
    this.volume = 80; // 0..100
    this.invertPitch = true; // Up arrow dives and Down climbs, like a joystick
    this.view = "media";
    this.fullscreen = false;
    this.timeOfDay = "día";
    this.weather = "despejado";
    this.instruments = true;
    this.crt = true; // old-monitor effect
    this.difficulty = "normal";
    this.engine = 40; // 0..100: engine loudness, on top of the volume
    this.music = 60; // 0..100
    this.fovI = 3; // field of view fixed to widest (aircraft always visible)
    this.mouse = true; // steer with the mouse too
    this.mouseInvert = false; // mouse up dives
    this.keySens = 50; // 10..100: arrow keys sensitivity (50 = normal, 100 turns like the mouse in xwing)
    this.autoLevel = true; // releasing the keys levels the ship automatically
    this.mouseSens = 50; // 10..100: mouse sensitivity (50 = normal; every 25 doubles or halves it)
    this.mouseStick = false; // false: the mouse moves a sight the fighter follows; true: it is a stick that stays where you push it
    this.helmetHud = 'off'; // H: helmet visor HUD: off, green, red, yellow, white
    // Hangar choices
    this.mode = 1; // index into MODES
    this.faction = "lib";
    this.ship = 0;
    this.mission = 0;
    this.scenario = 0;
  }

  /** Saved settings, or defaults for anything missing or unreadable. */
  static load() {
    const s = new Settings();
    const data = readJSON(Settings.KEY);
    for (const name of Object.keys(s)) {
      if (typeof data[name] === typeof s[name]) s[name] = data[name];
    }
    s.volume = clamp(s.volume, 0, 100);
    if (!(s.view in VIEW_DISTANCES)) s.view = "media";
    if (!TIMES_OF_DAY.includes(s.timeOfDay)) s.timeOfDay = "día";
    if (!WEATHERS.includes(s.weather)) s.weather = "despejado";
    if (!(s.difficulty in DIFFICULTIES)) s.difficulty = "normal";
    s.engine = clamp(s.engine, 0, 100);
    s.music = clamp(s.music, 0, 100);
    s.keySens = clamp(Math.round(s.keySens / 10) * 10, 10, 100);
    s.mouseSens = clamp(Math.round(s.mouseSens / 10) * 10, 10, 100);
    if (typeof data.helmetHud === 'boolean') s.helmetHud = data.helmetHud ? 'green' : 'off';
    const HUD_COLORS = ['off', 'green', 'red', 'yellow', 'white'];
    if (!HUD_COLORS.includes(s.helmetHud)) s.helmetHud = 'off';
    s.fovI = clamp(Math.trunc(s.fovI), 0, 3);
    if (s.faction !== "lib" && s.faction !== "dom") s.faction = "lib";
    s.mode = clamp(Math.trunc(s.mode), 0, 2);
    s.ship = clamp(Math.trunc(s.ship), 0, 2);
    s.mission = clamp(Math.trunc(s.mission), 0, 4);
    s.scenario = clamp(Math.trunc(s.scenario), 0, 4);
    s.fullscreen = false; // a page can only go fullscreen after a key press
    return s;
  }

  save() {
    writeJSON(Settings.KEY, { ...this });
  }

  get level() {
    return DIFFICULTIES[this.difficulty];
  }

  get climbKey() {
    return this.invertPitch ? "flecha abajo" : "flecha arriba";
  }

  get diveKey() {
    return this.invertPitch ? "flecha arriba" : "flecha abajo";
  }
}
Settings.KEY = "free-xwing/settings";

export const SETTINGS = Settings.load();

/** Best results per scenario and difficulty. */
export const Records = {
  KEY: "free-xwing/records",

  key(scenarioKey, difficulty) {
    return `${scenarioKey}/${difficulty}`;
  },

  get(key) {
    const entry = readJSON(this.KEY)[key] || {};
    return {
      score: Number(entry.score) || 0,
      mission: Number(entry.mission) || 0,
      bestTime: typeof entry.bestTime === "number" ? entry.bestTime : null,
    };
  },

  /** Keep the better of the stored and new results. Returns true if the score is a new record. */
  update(key, score = 0, mission = 0, missionTime = null) {
    const data = readJSON(this.KEY);
    const old = this.get(key);
    const newRecord = score > old.score;
    let bestTime = old.bestTime;
    if (missionTime !== null && (bestTime === null || missionTime < bestTime)) {
      bestTime = Math.round(missionTime * 10) / 10;
    }
    data[key] = { score: Math.max(score, old.score), mission: Math.max(mission, old.mission), bestTime };
    writeJSON(this.KEY, data);
    return newRecord;
  },
};

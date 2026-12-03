// How the scene looks right now: time of day and weather on top of a scenario's own colours.
import { mix } from "./util.js";

export class Look {
  constructor(sc, timeOfDay = "día", weather = "despejado", viewScale = 1) {
    this.sc = sc;
    if (sc.fixedLight) {
      timeOfDay = "espacio";
      weather = "despejado";
    }
    this.timeOfDay = timeOfDay;
    this.weather = weather;
    let sky = sc.skyTop, haze = sc.haze;
    let sunColor = sc.sun.color, sunI = 2.6, sunEl = sc.sun.el;
    let hemiI = 1.1;
    let hemiSky = mix(sc.skyTop, [255, 255, 255], 0.45), hemiGround = mix(sc.haze, [60, 50, 40], 0.5);
    const night = timeOfDay === "noche";
    if (timeOfDay === "atardecer") {
      sky = mix(sc.skyTop, [70, 62, 125], 0.55);
      haze = mix(sc.haze, [246, 168, 118], 0.6);
      sunColor = [255, 168, 108];
      sunI = 1.9;
      sunEl = 7;
      hemiI = 0.75;
      hemiSky = mix(sky, [255, 190, 150], 0.4);
    } else if (night) {
      sky = [6, 10, 26];
      haze = [20, 26, 46];
      sunColor = [150, 170, 225];
      sunI = 0.45;
      sunEl = 35;
      hemiI = 0.35;
      hemiSky = [70, 90, 140];
      hemiGround = [20, 22, 30];
    } else if (timeOfDay === "espacio") {
      sunI = 3.2;
      hemiI = 0.45;
      hemiSky = [90, 100, 130];
      hemiGround = [30, 30, 40];
    }
    let fogScale = 1, farScale = 1;
    this.precip = null; // rain, snow or sand falling past the camera
    if (weather === "niebla") {
      haze = mix(haze, night ? [40, 44, 54] : [182, 186, 192], 0.7);
      sky = mix(sky, haze, 0.65);
      fogScale = 0.3;
      farScale = 0.5;
      sunI *= 0.6;
    } else if (weather === "tormenta") {
      const storm = sc.weatherKind === "sand" ? [196, 140, 96] : sc.weatherKind === "snow" ? [200, 206, 216] : [118, 126, 138];
      haze = mix(haze, night ? mix(storm, [0, 0, 0], 0.8) : storm, 0.6);
      sky = mix(sky, night ? [30, 34, 44] : mix(storm, [60, 60, 70], 0.3), 0.7);
      sunI *= 0.5;
      hemiI *= 0.8;
      fogScale = 0.55;
      farScale = 0.7;
      this.precip = sc.weatherKind;
    }
    this.skyTop = sky;
    this.haze = haze;
    this.sunColor = sunColor;
    this.sunIntensity = sunI;
    this.sunAz = sc.sun.az;
    this.sunEl = sunEl;
    this.hemiSky = hemiSky;
    this.hemiGround = hemiGround;
    this.hemiIntensity = hemiI;
    this.night = night;
    this.stars = sc.stars || (night && weather === "despejado");
    this.far = sc.viewDistance * viewScale * farScale;
    this.fogStart = Math.min(sc.fogStart * fogScale * viewScale, this.far * 0.6);
    this.planetsVisible = weather !== "niebla" && weather !== "tormenta";
    // Night or space: lights on the runway and the fighter stand out
    this.lightsOn = night || weather !== "despejado" || sc.fixedLight;
  }
}

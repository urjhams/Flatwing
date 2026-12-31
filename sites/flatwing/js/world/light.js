// Light and haze: sky, sun or moon, night to day. The numbers are in sky.js, the way they are used is prototype/world.js (draw).
import * as T from "three";
import { fogAt, sunAngle } from "./sky.js";

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, k) => a + (b - a) * k;

export function createLight(scene) {
  const above = new T.HemisphereLight("#fff", "#999", 1), sun = new T.DirectionalLight("#fff", 1), orange = new T.Color("#ffb070");
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.25; sun.shadow.radius = 3;
  scene.fog = new T.Fog("#fff", 300, 900);
  scene.add(above, sun, sun.target);
  let span = 0;

  return {
    /** sunAt: the sun of a chosen hour, as solar() gives it. Returns how far the shadows reach. */
    update(s, spot, now, sunAt) {
      const haze = fogAt(s.day, s.dist, s.haze), h = clamp(s.haze);
      // The far end comes in late (k * k * k): a house then goes about as the haze says, and not already at 0.3 of it,
      // which by night hid it for 0.6 s of a change of house (D-120: 0.4 s at most).
      const far = mix(fogAt(s.day, s.dist).far, fogAt(s.day, s.dist, 1).far, (h * h * (3 - 2 * h)) ** 3);
      scene.fog.color.setRGB(...now.fog); scene.fog.near = haze.near; scene.fog.far = far;
      above.color.setRGB(...now.hemi); above.groundColor.setRGB(...now.ground); above.intensity = now.hemiI;
      sun.color.setRGB(...now.sun); sun.intensity = now.sunI;
      let [around, up] = sunAngle(s.day);
      if (sunAt) {
        around = Math.PI - sunAt[0]; up = sunAt[1]; // solar() counts from the north
        const low = 1 - clamp(up / 0.5);
        sun.color.lerp(orange, low * 0.75); sun.intensity *= mix(1.15, 0.7, low) * clamp(up / 0.06);
      }
      sun.target.position.copy(spot);
      sun.position.set(Math.sin(around) * Math.cos(up), Math.sin(up), Math.cos(around) * Math.cos(up)).multiplyScalar(420).add(spot);
      // Already 95 on the way into or out of the flat: the reach then changes once inside a flight (at 0.6), not twice.
      const wide = s.flat > 0.6 ? 12 : ((s.reach ?? s.dist) < 170 || s.flat > 0) && !sunAt ? 95 : 260;
      if (wide !== span) {
        span = wide;
        const c = sun.shadow.camera;
        c.left = c.bottom = -span; c.right = c.top = span; c.near = 10; c.far = 1100; c.updateProjectionMatrix();
        sun.shadow.normalBias = span < 20 ? 0.03 : 0.25;
      }
      return span;
    },
    dispose() { scene.remove(above, sun, sun.target); sun.dispose(); above.dispose(); },
  };
}

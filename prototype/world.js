import * as T from "three";
import { HM } from "./homes.js";
const n36 = (t, i, l = 2) => parseInt(t.slice(i, i + l), 36), V = (x, y, z) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, smooth = (k) => k * k * (3 - 2 * k);
const rnd = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
// where each flat sits: middle of the flat, its floor, how the house is turned, and the view that shows it best
export const HOMES = {
  kreuzberg: { hm: "kreuz", at: [2.05, -2.67], z: 8.6, street: [-0.4158, -0.9095], yaw: -0.45, top: 21 },
  karlshorst: { hm: "karl", at: [2.4, 3.6], z: 7.4, street: [-0.61, -0.79], yaw: -0.8, top: 20, any: 12.2, n: 3 },
  marzahn: { hm: "marz", at: [-1.2, -1.4], z: 36.4, street: [0.113, -0.994], yaw: 0.5, top: 66 },
};
// sky, haze, light: night, first light, day
const SKY = [
  { top: "#050a1f", low: "#24376f", fog: "#182551", base: "#25366b", ground: "#141f45", hemi: "#7f97ea", hemiI: 1.25, sun: "#9fb6ff", sunI: 1.5, el: 0.62 },
  { top: "#6d86c4", low: "#ffd3b0", fog: "#e6c6bd", base: "#eadde2", ground: "#c6b7c2", hemi: "#e3d6f2", hemiI: 1.45, sun: "#ffbe8a", sunI: 2.1, el: 0.3 },
  { top: "#b4d0ec", low: "#eaf0f4", fog: "#dfe6ec", base: "#f8f8f7", ground: "#cfd4d8", hemi: "#e3edff", hemiI: 1.3, sun: "#fff6e8", sunI: 2.7, el: 0.66 },
];
const col = (k, key) => { const a = k < 0.5 ? SKY[0] : SKY[1], b = k < 0.5 ? SKY[1] : SKY[2], t = k < 0.5 ? k * 2 : k * 2 - 1; return typeof a[key] === "number" ? mix(a[key], b[key], t) : new T.Color(a[key]).lerp(new T.Color(b[key]), t); };

const polysOf = (hm) => HM[hm].M.slice(2).split(",").map((p) => [...Array(p.length / 6)].map((_, i) => [n36(p, i * 6) / 4 - 90, n36(p, i * 6 + 2) / 4 - 90]));
export function world(canvas, skyEl) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = T.NoToneMapping; r.setClearColor(0, 0);
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 1, 2600); sc.fog = new T.Fog("#fff", 300, 900);
  const hemi = new T.HemisphereLight("#fff", "#999", 1), sun = new T.DirectionalLight("#fff", 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.25; sun.shadow.radius = 3; sc.add(hemi, sun, sun.target);
  const U = { uDay: { value: 0 }, uWave: { value: 0 }, uClear: { value: 0 }, uFlat: { value: 0 } };
  // Every house grows out of the ground in a ring that runs outward from the flat, and sinks again when you go inside.
  const GROW = `float gk = clamp((uWave - aD) / 70., 0., 1.); gk = 1. - pow(1. - gk, 3.); gk *= 1. - aB * uClear * .97; gk *= 1. - uFlat * (1. - smoothstep(60., 420., aD) * .0);`;
  const patch = (m, body, frag) => { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = `attribute float aD; attribute float aB; attribute float aH; attribute float aY; uniform float uWave, uClear, uFlat; varying float vUp;\n` + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${GROW}\n${body}`); if (frag) s.fragmentShader = `uniform float uDay; varying float vUp;\n` + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${frag}`); }; m.customProgramCacheKey = () => body + (frag || ""); return m; };
  const wallM = patch(new T.MeshStandardMaterial({ roughness: 0.96 }), "vUp = transformed.y * aH; transformed.y *= gk;", "float low = exp(-vUp / 5.); diffuseColor.rgb *= mix(1., 1. - .16 * low, uDay); diffuseColor.rgb += vec3(.62, .34, .12) * .34 * low * (1. - smoothstep(0., .55, uDay));");
  const depthM = patch(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), "vUp = 0.; transformed.y *= gk;");
  const winM = patch(new T.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), "vUp = 0.; transformed.y = (transformed.y + aY) * gk; transformed.xy *= mix(1., step(.02, gk), 1.);", "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .815, .82), smoothstep(.35, .95, uDay));");
  const ground = new T.Mesh(new T.CircleGeometry(14000, 64), new T.MeshStandardMaterial({ roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
  const dummy = new T.Object3D(), inst = (geo, mat, list, shadow) => { const m = new T.InstancedMesh(geo, mat, list.length), g = m.geometry; const at = (k) => g.setAttribute(k, new T.InstancedBufferAttribute(Float32Array.from(list, (q) => q[k] ?? 0), 1)); ["aD", "aB", "aH", "aY"].forEach(at); list.forEach((q, i) => { dummy.position.set(...q.p); dummy.rotation.set(0, q.a, 0); dummy.scale.set(...(q.s || [1, 1, 1])); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (q.c) m.setColorAt(i, new T.Color(q.c)); }); m.castShadow = m.receiveShadow = !!shadow; m.frustumCulled = false; if (shadow) m.customDepthMaterial = depthM; return m; };

  const built = {}, WARM = ["#ffcf7d", "#ffbe62", "#ffdfa3", "#ffc878", "#ffe9c4"];
  function home(id) {
    if (built[id]) return built[id];
    const H = HOMES[id], D = HM[H.hm], g = new T.Group(), dir = [Math.sin(H.yaw), -Math.cos(H.yaw)], boxes = [], wins = [];
    for (let i = 0; i < D.B.length / 8; i++) {
      const o = i * 8, b = { x: n36(D.B, o) - 400, y: n36(D.B, o + 2) - 400, w: n36(D.B, o + 4, 1) * 2.5, d: n36(D.B, o + 5, 1) * 2.5, a: (n36(D.B, o + 6, 1) * Math.PI) / 18, h: n36(D.B, o + 7, 1) * 2 }; if (!b.w || !b.d || !b.h || Math.hypot(b.x - H.at[0], b.y - H.at[1]) < 13) continue;
      const cx = b.x - H.at[0], cy = b.y - H.at[1], dist = Math.hypot(cx, cy), ahead = cx * dir[0] + cy * dir[1], off = Math.abs(cx * dir[1] - cy * dir[0]), aB = (ahead > 5 && ahead < 95 && off < 30 && b.h > 6) || dist < 13 ? 1 : 0, tone = 0.94 + rnd(i, 3) * 0.06;
      boxes.push({ p: [b.x, 0, -b.y], a: b.a, s: [b.w, b.h, b.d], aD: dist, aB, aH: b.h, c: new T.Color(tone, tone, tone * (0.985 + rnd(i, 4) * 0.015)) });
      const seen = dist < 210; for (let f = 0; f < 4; f++) { const len = f % 2 ? b.d : b.w, dep = f % 2 ? b.w : b.d, cols = Math.floor((len - 1.2) / 2.9), rows = Math.floor((b.h - 1.6) / 3.2), an = b.a + (f * Math.PI) / 2; if (cols < 1) continue; for (let c = 0; c < cols; c++) for (let q = 0; q < rows; q++) { const u = rnd(i * 7 + f * 31 + c * 3.1, q * 5.7 + f), lit = u > 0.76; if (!seen && !lit) continue; const lx = (c - (cols - 1) / 2) * 2.9, lz = dep / 2 + 0.05; wins.push({ p: [b.x + Math.cos(an) * lx + Math.sin(an) * lz, 0, -b.y - Math.sin(an) * lx + Math.cos(an) * lz], a: an, aD: dist, aB, aY: 1.9 + q * 3.2, c: lit ? WARM[Math.floor(rnd(i + c, q) * 5)] : "#1b2752" }); } }
    }
    const unit = new T.BoxGeometry(1, 1, 1); unit.translate(0, 0.5, 0); g.add(inst(unit, wallM, boxes, true), inst(new T.PlaneGeometry(1.15, 1.5), winM, wins, false));
    // the house of the flat
    const polys = D.M.slice(2).split(",").map((p) => [...Array(p.length / 6)].map((_, i) => [n36(p, i * 6) / 4 - 90, n36(p, i * 6 + 2) / 4 - 90, n36(p, i * 6 + 4) / 4 - 5])), P = (p) => V(p[0], p[2], -p[1]), tri = [], line = [], edges = new Map();
    polys.forEach((q) => q.forEach((a, i) => { const b = q[(i + 1) % q.length], k = [a.slice(0, 2), b.slice(0, 2)].map(String).sort().join("|"); edges.set(k, edges.has(k) ? null : [a, b]); }));
    for (const e of edges.values()) if (e) { const [a, b] = e, a0 = [a[0], a[1], 0], b0 = [b[0], b[1], 0]; tri.push(P(a0), P(b0), P(b), P(a0), P(b), P(a)); line.push(P(a), P(b), P(a), P(a0)); for (let e = Math.min(a[2], b[2]), n = HOMES[id].n, d = n ? e / n : 3.2, z = n ? d : 3.6; z < e - 1.5; z += d) line.push(P([a[0], a[1], z]), P([b[0], b[1], z])); }
    polys.forEach((q) => T.ShapeUtils.triangulateShape(q.map((p) => new T.Vector2(p[0], p[1])), []).forEach((t) => tri.push(...t.map((i) => P(q[i])))));
    const hg = new T.BufferGeometry().setFromPoints(tri); hg.computeVertexNormals();
    const solid = new T.Mesh(hg, new T.MeshStandardMaterial({ color: "#ffb52e", roughness: 0.7, side: T.DoubleSide, transparent: true })); solid.castShadow = true;
    const glass = new T.Mesh(hg, new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.25, transparent: true, side: T.DoubleSide, depthWrite: false })); glass.renderOrder = 3;
    const lines = new T.LineSegments(new T.BufferGeometry().setFromPoints(line), new T.LineBasicMaterial({ transparent: true })); lines.renderOrder = 4;
    // the whole storey glows as long as nobody knows where in it the flat is
    const band = new T.Group(); for (const q of polys) { const s = new T.Shape(q.map((p) => new T.Vector2(p[0], p[1]))), m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: H.any ?? 2.7, bevelEnabled: false }), new T.MeshBasicMaterial({ color: "#ffb52e", transparent: true, depthWrite: !H.any })); m.rotation.x = -Math.PI / 2; m.position.y = H.any ? 0.1 : H.z; band.add(m); }
    const spot = new T.Group(); spot.position.set(H.at[0], H.z, -H.at[1]); spot.rotation.y = Math.atan2(H.street[0], -H.street[1]);
    const gx = document.createElement("canvas"); gx.width = gx.height = 128; const q = gx.getContext("2d"), rg = q.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, "rgba(255,205,120,.8)"); rg.addColorStop(0.3, "rgba(255,176,80,.32)"); rg.addColorStop(1, "rgba(255,150,60,0)"); q.fillStyle = rg; q.fillRect(0, 0, 128, 128);
    const glow = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(gx), transparent: true, depthTest: false, blending: T.AdditiveBlending, fog: false })); glow.scale.set(80, 80, 1); glow.renderOrder = 6; spot.add(glow);
    const lamp = new T.PointLight("#ffb45e", 0, 90, 1.5); lamp.position.y = 6; spot.add(lamp);
    g.add(solid, glass, lines, band, spot); sc.add(g); g.visible = false;
    return (built[id] = { g, solid, glass, lines, band, spot, glow, lamp, H, flat: null, n: [boxes.length, wins.length] });
  }

  /** Puts a flat, as toFlat() returns it, into the house. `street` is the edge of the drawing that faces the street. */
  function setFlat(id, F, street, things = []) {
    const h = home(id); if (h.flat) h.spot.remove(h.flat.g);
    const g = new T.Group(), wall = new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 }), out = { g, F, floors: [], walls: new T.Group(), furn: new T.Group(), things };
    const box = (to, x0, z0, x1, z1, y0, y1, m, sh = true) => { const q = new T.Mesh(new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m); q.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); q.castShadow = sh; q.receiveShadow = true; to.add(q); return q; };
    const CUT = 1.5, pane = new T.MeshStandardMaterial({ color: "#a9d3f2", roughness: 0.1, transparent: true, opacity: 0.55 });
    for (const [a, b, c, d] of F.walls) if (c - a > 0.03 && d - b > 0.03) box(out.walls, a, b, c, d, 0, CUT, wall);
    const opp = { left: "right", right: "left", top: "bottom", bottom: "top" };
    for (const q of F.rooms) { const sides = q.sides, st = sides.includes(street), yd = sides.includes(opp[street]), m = new T.MeshStandardMaterial({ color: "#efe6d3", roughness: 0.95 }); m.userData = { tint: st ? "#ffc79c" : yd ? "#b5dfcb" : "#eae7e0" }; q.floor.forEach(([a, b, c, d]) => box(g, a, b, c, d, -0.16, 0, m, false)); out.floors.push(m); }
    const bare = new T.MeshStandardMaterial({ color: "#efe6d3", roughness: 0.95 });
    for (const o of F.open) { const [a, b, c, d] = o.r; box(g, a, b, c, d, -0.16, 0.002, bare, false); if (o.kind === "window") { box(out.walls, a, b, c, d, 0, 0.72, wall); const t = 0.05, mx = (a + c) / 2, mz = (b + d) / 2; o.axis ? box(out.walls, mx - t, b, mx + t, d, 0.72, CUT - 0.06, pane, false) : box(out.walls, a, mz - t, c, mz + t, 0.72, CUT - 0.06, pane, false); } }
    const soft = new T.MeshStandardMaterial({ color: "#d8c9ab", roughness: 0.9 }), wood = new T.MeshStandardMaterial({ color: "#b99b72", roughness: 0.8 }), linen = new T.MeshStandardMaterial({ color: "#fbfaf6", roughness: 1 });
    for (const [kind, x, z, w, d, hh = 0.5] of things) if (kind !== "p") box(out.furn, x, z, x + w, z + d, 0, hh, kind === "w" ? wood : kind === "l" ? linen : soft);
    for (const [kind, x, z, w, d, hh = 0.5, y = 0] of things) if (kind === "p") box(out.furn, x, z, x + w, z + d, y, y + hh, linen);
    g.add(out.walls, out.furn); h.spot.add(g); h.flat = out; h.street = street; turn(id, street); return out;
  }

  const padM = new T.MeshStandardMaterial({ roughness: 1, transparent: true }), pad = new T.Mesh(new T.CircleGeometry(900, 48), padM); pad.rotation.x = -Math.PI / 2; pad.receiveShadow = true; pad.visible = false; sc.add(pad);
  const EDGE = { bottom: 0, right: Math.PI / 2, top: Math.PI, left: -Math.PI / 2 }, OPP = { left: "right", right: "left", top: "bottom", bottom: "top" };
  /** The street is at this edge of the drawing: turn the flat inside its house and colour the rooms again. */
  function turn(id, street) { const h = home(id), H = h.H; h.street = street; h.spot.rotation.y = Math.atan2(H.street[0], -H.street[1]) - EDGE[street]; if (h.flat) h.flat.F.rooms.forEach((q, i) => (h.flat.floors[i].userData.tint = q.sides.includes(street) ? "#ffc79c" : q.sides.includes(OPP[street]) ? "#b5dfcb" : "#eae7e0")); S.key = null; }
  const S = { id: null, day: 0, yaw: 0, pitch: 0.4, dist: 300, off: [0, 0], haze: 0, lx: 0, lz: 0, sunAt: null, lift: 1, tint: 1, glass: 0, wide: 1, w: 1, h: 1, span: 0 };
  const api = {
    S, U, cam, r, sc, home, setFlat, turn, HOMES,
    show(id) { S.id = id; for (const k in built) built[k].g.visible = k === id; home(id).g.visible = true; r.shadowMap.needsUpdate = true; },
    size(w, h, dpr) { S.w = w; S.h = h; r.setPixelRatio(dpr); r.setSize(w, h, false); cam.aspect = w / h; },
    /** flat 0..1 goes from the street view into the flat */
    draw(flat) {
      const h = built[S.id], k = S.day; if (!h) return; U.uDay.value = k; U.uFlat.value = flat;
      const top = col(k, "top"), low = col(k, "low"), fog = col(k, "fog"), css = (c) => `#${c.getHexString()}`; skyEl.style.background = `linear-gradient(${css(top)}, ${css(low)} 46%, ${css(fog)} 62%)`;
      sc.fog.color.copy(fog); sc.fog.near = S.dist * mix(0.95, 1.05, k) + 60; sc.fog.far = sc.fog.near + mix(420, 620, k); if (S.haze > 0) { const z = smooth(S.haze); sc.fog.near = mix(sc.fog.near, S.dist * 0.05, z); sc.fog.far = mix(sc.fog.far, S.dist * 0.42, z); } wallM.color.copy(col(k, "base")); ground.material.color.copy(col(k, "ground")); hemi.color.copy(col(k, "hemi")); hemi.groundColor.copy(col(k, "ground")); hemi.intensity = col(k, "hemiI"); sun.color.copy(col(k, "sun")); sun.intensity = col(k, "sunI");
      const el = col(k, "el"), az = mix(-2.2, -0.95, k) + S.az0; const fix = S.sunAt, dirS = fix ? V(Math.sin(fix[0]) * Math.cos(fix[1]), Math.sin(fix[1]), -Math.cos(fix[0]) * Math.cos(fix[1])) : V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); if (fix) { const lowS = 1 - clamp(fix[1] / 0.5); sun.color.lerp(new T.Color("#ffb070"), lowS * 0.75); sun.intensity *= mix(1.15, 0.7, lowS) * clamp(fix[1] / 0.06); } sun.target.position.copy(h.spot.position); sun.position.copy(h.spot.position).add(dirS.multiplyScalar(420));
      const span = flat > 0.6 ? 12 : S.dist < 170 && !S.sunAt ? 95 : 260; if (span !== S.span) { S.span = span; const c = sun.shadow.camera; c.left = c.bottom = -span; c.right = c.top = span; c.near = 10; c.far = 1100; c.updateProjectionMatrix(); sun.shadow.normalBias = span < 20 ? 0.03 : 0.25; }
      const nightK = 1 - smooth(clamp(k * 1.6)), near = Math.max(S.glass, nightK); // the house turns to glass
      h.solid.material.opacity = (1 - near) * (1 - flat); h.solid.visible = h.solid.material.opacity > 0.02 && !S.stack; h.solid.material.color.set("#ffb52e"); h.solid.material.emissive.set("#ff9d1e"); h.solid.material.emissiveIntensity = 0.75 * nightK;
      h.glass.visible = near > 0.02 && flat < 0.98 && !S.stack; h.glass.material.color.set(k > 0.6 ? "#d5e3f0" : "#ffd9a0"); h.glass.material.opacity = mix(0.4, 0.2, nightK) * near * (1 - flat); h.lines.visible = near > 0.02 && flat < 0.98 && !S.stack; h.lines.material.color.set(k > 0.6 ? "#6f7f92" : "#ffdca8"); h.lines.material.opacity = 0.75 * near * (1 - flat);
      h.band.visible = !h.flat && near > 0.02 && !S.stack; if (h.layer) h.layer.tick?.(performance.now() / 1000); h.band.children.forEach((m) => (m.material.opacity = (h.H.any ? 0.5 : 0.9) * near)); const far = clamp((S.dist - 90) / 240); h.glow.material.opacity = nightK * (1 - flat) * (1 - S.haze) * mix(0.4, 0.62, far); h.glow.scale.setScalar(mix(44, 92, far)); h.lamp.intensity = nightK * (1 - flat) * (1 - S.haze) * mix(260, 620, far);
      if (h.flat) { const f = h.flat; f.g.visible = near > 0.01 && !S.stack; f.walls.scale.y = Math.max(0.001, S.lift); f.furn.scale.y = Math.max(0.001, smooth(clamp(S.lift * 1.6 - 0.6))); f.furn.visible = S.lift > 0.4; f.floors.forEach((m) => { m.color.set("#eae7e0").lerp(new T.Color(m.userData.tint), S.tint); m.emissive.set("#ff9a2e"); m.emissiveIntensity = 0.38 * nightK; }); }
      pad.visible = flat > 0.02; pad.position.set(h.spot.position.x, h.spot.position.y - 0.17, h.spot.position.z); padM.opacity = flat * flat; padM.color.copy(ground.material.color).lerp(new T.Color("#f3f6f9"), 0.75 * k);
      const at = h.spot.position.clone().add(V(0, mix(mix(0, h.H.top * 0.1, S.glass > 0.5 ? 0 : 1), 0.4, flat), 0)); at.x += S.lx; at.z += S.lz;
      cam.position.set(at.x + Math.sin(S.yaw) * Math.cos(S.pitch) * S.dist, Math.max(3, at.y + Math.sin(S.pitch) * S.dist), at.z + Math.cos(S.yaw) * Math.cos(S.pitch) * S.dist); cam.lookAt(at); cam.near = Math.max(0.5, S.dist * 0.02); cam.far = S.dist + 13000;
      cam.setViewOffset(S.w, S.h, S.off[0], S.off[1], S.w, S.h); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const key = [S.sunAt?.join(), S.id, U.uWave.value, U.uClear.value, flat, k, S.lift, S.span, S.glass, h.flat?.g.id].join(); if (key !== S.key) { S.key = key; r.shadowMap.needsUpdate = true; } r.render(sc, cam);
    },
    /** A point around the house, metres east and north of it and above the ground, on the screen. */
    spotAt(x, y, z) { const v = V(x, z, -y).project(cam); return [((v.x + 1) / 2) * S.w, ((1 - v.y) / 2) * S.h, v.z < 1]; },
    /** What a property looks like in the city. `what` is made by the page; null clears it. */
    layer(id, what) {
      const h = home(id); if (h.layer) { h.g.remove(h.layer.g); h.layer.g.traverse((o) => o.geometry?.dispose()); h.layer = null; } S.stack = false; if (!what) return; const g = new T.Group(), L = (h.layer = { g }), over = (c, o = 1) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, fog: false });
      if (what.noise) { const D = HM[h.H.hm], n = D.F.length / 6, m = new T.InstancedMesh(new T.CylinderGeometry(0.62, 0.62, 1, 12).translate(0, 0.5, 0), new T.MeshStandardMaterial({ roughness: 0.5 }), n), P = []; for (let i = 0; i < n; i++) { const x = n36(D.F, i * 6) / 4 - 90, y = n36(D.F, i * 6 + 2) / 4 - 90, db = n36(D.F, i * 6 + 4) / 10; P.push([x, y, db]); const c = new T.Color(db < 45 ? "#2fae78" : db < 53 ? "#ffb52e" : "#ee5a2a"); m.setColorAt(i, c); } m.castShadow = true; m.frustumCulled = false; const t0 = performance.now() / 1000; L.tick = (t) => { const k = clamp((t - t0) / 0.8), loud = what.noise(); P.forEach(([x, y, db], i) => { const on = !loud || (loud === "street" ? db >= 53 : db < 45), beat = on && loud ? 1 + Math.sin(t * (3 + (i % 5)) + i) * 0.09 : 1; dummy.position.set(x, 0, -y); dummy.rotation.set(0, 0, 0); dummy.scale.set(on ? 1 : 0.55, Math.max(0.01, (db - 26) * 0.5 * (1 - (1 - k) ** 3) * beat * (on ? 1 : 0.75)), on ? 1 : 0.55); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); }); m.instanceMatrix.needsUpdate = true; S.key = null; }; L.live = true; g.add(m); }
      for (const [x, y, c, size = 1, tall = 34] of what.pins || []) { const s = new T.Mesh(new T.SphereGeometry(4.6 * size, 20, 14), new T.MeshStandardMaterial({ color: c, roughness: 0.45, emissive: c, emissiveIntensity: 0.25 })), p = new T.Mesh(new T.CylinderGeometry(0.55, 0.55, tall, 8), s.material); s.position.set(x, tall, -y); p.position.set(x, tall / 2, -y); s.castShadow = true; g.add(s, p); }
      for (const [x, y, c] of what.paths || []) { const len = Math.hypot(x, y), n = Math.floor(len / 9), m = new T.InstancedMesh(new T.SphereGeometry(1.9, 10, 8), over(c, 0.95), n); for (let i = 0; i < n; i++) { const k = (i + 1) / (n + 0.4); dummy.position.set(x * k, 2, -y * k); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); } m.renderOrder = 7; m.frustumCulled = false; g.add(m); }
      for (const [pts, c, w = 9] of what.lines || []) for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), m = new T.Mesh(new T.BoxGeometry(len + w, 1, w), over(c, 0.95)); m.position.set((a[0] + b[0]) / 2, 2, -(a[1] + b[1]) / 2); m.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]); m.renderOrder = 6; g.add(m); }
      for (const [x, y, c, r = 11] of what.dots || []) { const m = new T.Mesh(new T.CylinderGeometry(r, r, 2, 24), over("#ffffff")), q = new T.Mesh(new T.CylinderGeometry(r * 0.6, r * 0.6, 2, 24), over(c)); m.position.set(x, 3, -y); q.position.set(x, 4, -y); m.renderOrder = 8; q.renderOrder = 9; g.add(m, q); }
      if (what.area) { const s = new T.Shape(what.area.map((p) => new T.Vector2(p[0], p[1]))), m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshBasicMaterial({ color: "#ffd257", transparent: true, opacity: 0.5, fog: false, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.6; g.add(m); }
      if (what.sun) { const R = h.H.top > 40 ? 105 : 62, m = new T.InstancedMesh(new T.SphereGeometry(1.5, 8, 6), new T.MeshBasicMaterial({ color: "#ffb52e", fog: false }), what.sun.length); what.sun.forEach(([az, el], i) => { dummy.position.set(h.H.at[0] + Math.sin(az) * Math.cos(el) * R, Math.sin(el) * R, -h.H.at[1] - Math.cos(az) * Math.cos(el) * R); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); }); m.frustumCulled = false; const ball = new T.Mesh(new T.SphereGeometry(R * 0.085, 24, 18), new T.MeshBasicMaterial({ color: "#ffc64d", fog: false })); L.tick = () => { const [az, el] = S.sunAt || what.sun[0]; ball.position.set(h.H.at[0] + Math.sin(az) * Math.cos(el) * R, Math.sin(el) * R, -h.H.at[1] - Math.cos(az) * Math.cos(el) * R); }; g.add(m, ball); }
      if (what.ghost) { const [z0, z1] = what.ghost; for (const q of polysOf(h.H.hm)) { const s = new T.Shape(q.map((p) => new T.Vector2(p[0], p[1]))), e = new T.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false }), m = new T.Mesh(e, new T.MeshBasicMaterial({ color: "#e2562b", transparent: true, opacity: 0.34, depthWrite: false, fog: false })), l = new T.LineSegments(new T.EdgesGeometry(e, 30), new T.LineBasicMaterial({ color: "#b8371a", fog: false })); for (const o of [m, l]) { o.rotation.x = -Math.PI / 2; o.position.y = z0; o.renderOrder = 5; g.add(o); } } }
      if (what.stack) { S.stack = true; let z = 0; const full = h.H.top - 3; for (const [share, c] of what.stack) { const hh = full * share; for (const q of polysOf(h.H.hm)) { const s = new T.Shape(q.map((p) => new T.Vector2(p[0], p[1]))), m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: Math.max(0.2, hh - 0.35), bevelEnabled: false }), new T.MeshStandardMaterial({ color: c, roughness: 0.8 })); m.rotation.x = -Math.PI / 2; m.position.y = z; m.castShadow = m.receiveShadow = true; g.add(m); } z += hh; } }
      h.g.add(g); S.key = null;
    },
    /** a point of the flat, in metres of the drawing, on the screen */
    pin(x, y, z) { const h = built[S.id], v = h.spot.localToWorld(V(x, y, z)).project(cam); return [((v.x + 1) / 2) * S.w, ((1 - v.y) / 2) * S.h, v.z < 1]; },
    roof() { const h = built[S.id], v = V(h.spot.position.x, h.H.top + 3, h.spot.position.z).project(cam); return [((v.x + 1) / 2) * S.w, ((1 - v.y) / 2) * S.h]; },
  };
  S.az0 = 0; return api;
}

// Procedural valley generation: fbm terrain with island falloff, a carved
// lake, south-east highlands, grove-clustered forests with clearings, then
// fifteen hand-placed named landmarks stitched by winding dirt roads that
// stay clear of trees. One seed, same valley every visit — a place you can
// learn, not a random map.
import { TILE, MW, MH, VILLAGE, RUINS, LAKE } from "./config.js";
import { rng, hash2, fbm } from "./random.js";

// Tile ids: 0 deep water · 1 water · 2 sand · 3 grass · 4 meadow · 5 forest floor
//           6 rock · 7 snow · 8 dirt road · 9 village plaza · 10 ruin floor
export const tiles = new Uint8Array(MW * MH);
export const deco = new Float32Array(MW * MH);        // per-tile variation hash
export const houses = [], trees = [], rocks = [], pillars = [], torches = [], herbSpots = [];
export const props = [];   // decorative set dressing: bushes, lamps, fences, barrels…
export const landmarks = []; // twelve named places (v5): windmill, bridge, …
const solid = new Set();
const key = (x, y) => x + "," + y;

export function tileAt(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return 0;
  return tiles[ty * MW + tx];
}
export const isWater = (tx, ty) => { const t = tileAt(tx, ty); return t === 0 || t === 1; };
export function blockedPx(x, y) {
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  return isWater(tx, ty) || solid.has(key(tx, ty));
}
export function zoneName(x, y) {
  const tx = x / TILE, ty = y / TILE;
  if (Math.hypot(tx - VILLAGE.x, ty - VILLAGE.y) < 11) return "Village of Lumen 卢门村";
  if (Math.hypot(tx - RUINS.x, ty - RUINS.y) < 10) return "Sunken Ruins 沉没遗迹";
  if (Math.hypot(tx - LAKE.x, ty - LAKE.y) < 20) return "Mirror Lake 镜湖";
  for (const lm of landmarks)
    if (Math.hypot(tx - lm.tx, ty - lm.ty) < 6) return lm.name;
  const t = tileAt(Math.floor(tx), Math.floor(ty));
  if (t === 5) return "Pinewood 松林";
  if (t === 6 || t === 7) return "Grey Highlands 灰色高地";
  if (t === 2) return "Lakeshore 湖岸";
  return "Aethervale Meadows 以太草原";
}

function genWorld() {
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const nx = x / MW - .5, ny = y / MH - .5, edge = Math.hypot(nx, ny) * 2;
    let h = .23 + fbm(x * .045, y * .045) * .80 - edge * edge * .46;        // island falloff
    h -= Math.max(0, 1 - Math.hypot(x - LAKE.x, y - LAKE.y) / 26) * .50;    // carve the lake
    h += Math.max(0, 1 - Math.hypot(x - 118, y - 108) / 30) * .44;          // SE highlands
    const m = fbm(x * .06 + 40, y * .06 + 40);                              // moisture
    let t;
    if (h < .30) t = 0; else if (h < .36) t = 1; else if (h < .40) t = 2;
    else if (h > .84) t = 7; else if (h > .73) t = 6;
    else if (m > .60) t = 5; else if (m > .46) t = 4; else t = 3;
    tiles[y * MW + x] = t; deco[y * MW + x] = hash2(x * 3, y * 3);
  }
  const clear = (cx, cy, r, t) => {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1) continue;
      if (Math.hypot(x - cx, y - cy) <= r) tiles[y * MW + x] = t;
    }
  };
  clear(VILLAGE.x, VILLAGE.y, 12, 3); clear(VILLAGE.x, VILLAGE.y, 3, 9); clear(RUINS.x, RUINS.y, 7, 10);
  // Winding roads: a drunkard's walk toward the target, never through water.
  const road = (x0, y0, x1, y1) => {
    let x = x0, y = y0, guard = 0;
    while ((x !== x1 || y !== y1) && guard++ < 900) {
      tiles[y * MW + x] = 8;   // roads become causeways over shallows
      if (Math.abs(x1 - x) > Math.abs(y1 - y) || rng() < .3) x += Math.sign(x1 - x);
      else y += Math.sign(y1 - y);
      if (isWater(x, y)) x += Math.sign(x1 - x) || 1;
      x = Math.max(1, Math.min(MW - 2, x)); y = Math.max(1, Math.min(MH - 2, y));
    }
  };
  road(VILLAGE.x, VILLAGE.y, LAKE.x + 14, LAKE.y + 8);
  road(VILLAGE.x, VILLAGE.y, RUINS.x - 6, RUINS.y + 5);
  road(VILLAGE.x, VILLAGE.y, 102, 86);          // south-east to the falls
  road(VILLAGE.x, VILLAGE.y, 90, 84);           // south to the stone circle
  // Houses around the plaza.
  const spots = [[-6,-5],[5,-6],[-7,3],[6,4],[-2,-8],[2,8],[-8,-2],[8,-1]];
  const roofs = ["#c9553e","#3e7cb1","#7a5ba6","#c98a3e","#4e9a6b","#b14e6e","#5b8a72","#a65b3e"];
  spots.forEach((s, i) => {
    const hx = VILLAGE.x + s[0], hy = VILLAGE.y + s[1];
    houses.push({ tx: hx, ty: hy, w: 3, h: 2, roof: roofs[i % roofs.length] });
    for (let y = hy; y < hy + 2; y++) for (let x = hx; x < hx + 3; x++) { tiles[y * MW + x] = 9; solid.add(key(x, y)); }
  });
  // Ruin pillars in a broken ring (two fallen = the entrance).
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    const px = Math.round(RUINS.x + Math.cos(a) * 5), py = Math.round(RUINS.y + Math.sin(a) * 5);
    if (i === 3 || i === 7) continue;
    pillars.push({ tx: px, ty: py, broken: i % 3 === 0 }); solid.add(key(px, py));
  }
  torches.push(
    { x: VILLAGE.x * TILE, y: (VILLAGE.y - 3) * TILE }, { x: (VILLAGE.x - 3) * TILE, y: (VILLAGE.y + 3) * TILE },
    { x: (VILLAGE.x + 4) * TILE, y: (VILLAGE.y + 3) * TILE }, { x: RUINS.x * TILE, y: (RUINS.y + 6) * TILE },
    { x: (RUINS.x - 6) * TILE, y: RUINS.y * TILE });
  // ---- Twelve named landmarks: the valley's destinations beyond the
  // quest triangle. Each is a real place on the map (solid footprint,
  // bilingual nameplate at panorama zoom, minimap dot, zone name) drawn
  // from a painted sprite (assets/lm-*.png) with a procedural fallback.
  // v6 layout: every landmark sits inside the panorama frame (lake west,
  // village centre, ruins north-east, falls/mine pulled in from the far
  // south-east) so one zoomed-out shot shows all twelve bodies, not just
  // their nameplates. Sprite heights are generous; render.js exaggerates
  // them further at panorama zoom like map icons.
  const LM = [
    // kind, bilingual name, tile x/y, sprite height px, solid half-extent tiles
    ["windmill",    "Old Windmill 老风车",        63, 68, 215, 1.4],
    ["farm",        "Sunfield Farm 阳光农场",     63, 90, 300, 0],
    ["bridge",      "Stone Bridge 石桥",          53, 61, 200, 0],
    ["watermill",   "Watermill 水磨坊",           56, 67, 175, 1.2],
    ["dock",        "Mirror Dock 镜湖码头",       51, 53, 200, 0],
    ["lighthouse",  "Lake Lighthouse 湖畔灯塔",   48, 42, 218, 1.1],
    ["camp",        "Pinewood Camp 松林营地",     58, 42, 188, 0],
    ["treehouse",   "Great Treehouse 巨树树屋",   50, 84, 288, 1.3],
    ["watchtower",  "Hill Watchtower 山丘瞭望塔", 94, 57, 230, 1.1],
    ["stonecircle", "Stone Circle 石圈",          90, 84, 225, 0],
    ["waterfall",   "Highland Falls 高地瀑布",   102, 86, 272, 1.2],
    ["mine",        "Grey Mine 灰岩矿洞",        108, 72, 225, 1.4],
  ];
  for (const [kind, name, tx, ty, h, solidR] of LM) {
    landmarks.push({ kind, name, tx, ty, x: tx * TILE + 20, y: (ty + 1) * TILE, h });
    if (solidR) for (let y = Math.floor(ty - solidR); y <= ty + solidR; y++)
      for (let x = Math.floor(tx - solidR); x <= tx + solidR; x++)
        if (!isWater(x, y)) solid.add(key(x, y));
  }
  // Sunfield Farm: clear the forest into tilled rows south of the village.
  for (let y = 87; y <= 93; y++) for (let x = 58; x <= 68; x++)
    if (tileAt(x, y) === 5 || tileAt(x, y) === 3) tiles[y * MW + x] = 4;
  // Landmark clearings: dry landmarks never sit in lake/forest tiles.
  for (const lm of landmarks) {
    if (["dock", "bridge", "waterfall", "farm"].includes(lm.kind)) continue;
    clear(lm.tx, lm.ty, 3, 3);
  }
  clear(102, 86, 3, 6);   // falls pour off a rock face
  clear(108, 72, 3, 6);   // mine mouth in grey rock
  // Night lights for the far places: camp, watchtower, lighthouse, mine.
  torches.push(
    { x: 58 * TILE, y: 42 * TILE }, { x: 94 * TILE, y: 56 * TILE },
    { x: 48 * TILE, y: 41 * TILE }, { x: 108 * TILE, y: 72 * TILE },
    { x: 50 * TILE, y: 83 * TILE });
  // Trees and rocks grow where the terrain says so.
  // Forest grows in groves, not confetti: a second, slower noise field
  // decides where woods thicken and where clearings open up, so the
  // panorama reads as woodland masses with meadow between them. Roads
  // and landmark clearings stay tree-free.
  const nearRoad = (x, y) => tileAt(x, y) === 8 || tileAt(x + 1, y) === 8 ||
    tileAt(x - 1, y) === 8 || tileAt(x, y + 1) === 8 || tileAt(x, y - 1) === 8;
  const nearLandmark = (x, y) => landmarks.some(lm =>
    Math.hypot(x - lm.tx, y - lm.ty) < (lm.kind === "farm" ? 7
      : (lm.kind === "treehouse" || lm.kind === "waterfall") ? 5.4 : 3.4));
  for (let y = 2; y < MH - 2; y++) for (let x = 2; x < MW - 2; x++) {
    const t = tileAt(x, y), r = hash2(x * 7, y * 7);
    if (nearRoad(x, y) || nearLandmark(x, y)) continue;
    const grove = fbm(x * .055 + 80, y * .055 + 80);       // 0 clearing … 1 deep wood
    if (t === 5 && r < .18 + grove * .72) { trees.push({ x: x * TILE + 8 + r * 24, y: y * TILE + 10 + hash2(y, x) * 20, s: .8 + r * .55, pine: r < .4 }); if (r < .3) solid.add(key(x, y)); }
    else if (t === 4 && grove > .62 && r < .16) trees.push({ x: x * TILE + 20, y: y * TILE + 20, s: .9 + r * .4, pine: false });
    else if (t === 3 && grove > .74 && r < .10) trees.push({ x: x * TILE + 20, y: y * TILE + 20, s: .85 + r * .4, pine: r < .3 });
    else if ((t === 6 || t === 7) && r < .30) { rocks.push({ x: x * TILE + 10 + r * 20, y: y * TILE + 14 + hash2(x, y) * 14, s: .6 + r }); if (r < .15) solid.add(key(x, y)); }
  }
  trees.sort((a, b) => a.y - b.y); rocks.sort((a, b) => a.y - b.y);
  // ---- Set dressing: the details that make a valley feel lived-in ----
  // Village life: fences + flower beds in front of houses, barrels & crates,
  // lamp posts around the plaza, a signpost where the roads part.
  houses.forEach((h, i) => {
    const fx = h.tx * TILE, fy = (h.ty + 2) * TILE + 16;
    for (let s = 0; s < 3; s++) if (s !== 1)                       // gap at the door path
      props.push({ kind: "fence", x: fx + 6 + s * 44, y: fy, s: 1, v: i });
    props.push({ kind: "flowerbed", x: fx + 26, y: fy + 26, s: 1, v: i });
    props.push({ kind: "flowerbed", x: fx + 96, y: fy + 26, s: 1, v: i + 3 });
    if (i % 2 === 0) props.push({ kind: "barrel", x: fx + 128, y: fy - 6, s: 1, v: i });
    else props.push({ kind: "crate", x: fx - 14, y: fy - 4, s: 1, v: i });
    props.push({ kind: "bush", x: fx - 10, y: fy - 34, s: .9, v: i + 1 });
  });
  for (const [dx, dy] of [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]])
    props.push({ kind: "lamp", x: (VILLAGE.x + dx) * TILE, y: (VILLAGE.y + dy) * TILE, s: 1, v: 0 });
  props.push({ kind: "signpost", x: (VILLAGE.x + 1.6) * TILE, y: (VILLAGE.y + 1.2) * TILE, s: 1, v: 0 });
  props.push({ kind: "well", x: (VILLAGE.x - 1.8) * TILE, y: (VILLAGE.y - .6) * TILE, s: 1, v: 0 });
  props.push({ kind: "campfire", x: (VILLAGE.x + 2.6) * TILE, y: (VILLAGE.y + 2.8) * TILE, s: 1.15, v: 0 });
  props.push({ kind: "campfire", x: (RUINS.x - 3.4) * TILE, y: (RUINS.y + 4.6) * TILE, s: 1, v: 0 });
  props.push({ kind: "campfire", x: (LAKE.x + 15.5) * TILE, y: (LAKE.y + 9.5) * TILE, s: 1, v: 0 });
  // Wild dressing scattered by terrain: bushes, mushrooms, reeds, stumps.
  for (let y = 2; y < MH - 2; y++) for (let x = 2; x < MW - 2; x++) {
    const t = tileAt(x, y), r = hash2(x * 13 + 5, y * 13 + 9);
    if (t === 8) continue;   // roads stay clear for walking
    const px = x * TILE + 8 + r * 24, py = y * TILE + 12 + hash2(y * 3, x * 3) * 20;
    if ((t === 3 || t === 4) && r < .055) props.push({ kind: "bush", x: px, y: py, s: .8 + r * 6, v: Math.floor(r * 90) });
    else if (t === 5 && r < .09) props.push({ kind: "mushroom", x: px, y: py, s: .8 + r * 3, v: Math.floor(r * 90) });
    else if (t === 5 && r > .965) props.push({ kind: "stump", x: px, y: py, s: 1, v: 0 });
    else if (t === 2 && r < .16) props.push({ kind: "reeds", x: px, y: py, s: .9 + r * 2, v: Math.floor(r * 90) });
    else if (t === 4 && r > .94) props.push({ kind: "flowerpatch", x: px, y: py, s: 1, v: Math.floor(r * 90) });
  }
  props.sort((a, b) => a.y - b.y);
  // Moon-herbs: glowing gatherables near water and meadows.
  let tries = 0;
  while (herbSpots.length < 46 && tries++ < 6000) {
    const x = 3 + Math.floor(rng() * (MW - 6)), y = 3 + Math.floor(rng() * (MH - 6)), t = tileAt(x, y);
    if ((t === 2 || t === 4 || t === 3) && !solid.has(key(x, y)))
      herbSpots.push({ x: x * TILE + 20, y: y * TILE + 20, taken: false, respawn: 0, ph: rng() * 6.28 });
  }
}
genWorld();

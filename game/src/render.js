// Canvas 2D renderer. What to look for: a painterly valley that reads at
// two scales — wheel-zoom out and fifteen bilingual landmark nameplates
// fade in over lake/village/ruins/farm/windmill/lighthouse/…; zoom in and
// it is long sun shadows, smoking chimneys, lit windows, torch glow,
// rain splash rings, fireflies and a golden quest route. Painted sprites
// (assets.js) sit over noise-blended procedural terrain under one colour
// grade; every sprite has a code-drawn fallback of the same silhouette.
import { TILE, MW, MH, VILLAGE, RUINS, LAKE } from "./config.js";
import { S } from "./state.js";
import { tileAt, deco, houses, trees, rocks, pillars, torches, herbSpots, props, landmarks } from "./world.js";
import { clamp, lerp, hash2, noise } from "./random.js";
import { questTarget } from "./entities.js";
import { sprite, drawSprite } from "./assets.js";

// [dark, light] base tones per tile id; the actual fill blends between them
// by smooth noise so the ground reads as meadow, not checkerboard.
const TILE_COLORS = [
  ["#16406e", "#1f5a94"], ["#22679f", "#3583bc"], ["#e3c88f", "#f0dcab"],
  ["#529e4b", "#63ae56"], ["#60af53", "#7cc464"], ["#528a52", "#6da363"],
  ["#7d828c", "#9aa0a9"], ["#dde8f0", "#f6fafc"], ["#b28a58", "#cda671"],
  ["#a99a7d", "#c4b593"], ["#8d8574", "#a79d88"],
];
// Camera zoom: 1.04 = normal play framing. The mouse wheel zooms out to a
// 0.38 valley panorama (landmark labels appear) or in to 1.45 for detail;
// screenshot scenes stage their own zoom so the four shots read at four
// different scales. `view` is the visible world rect in world pixels.
export let ZOOM = 1.04;
let view = { w: 1280, h: 720 };
let raw = { w: 1280, h: 720 };                 // canvas size in CSS pixels
export function setView(w, h) { view = { w, h }; raw = { w: w * ZOOM, h: h * ZOOM }; }
export function setZoom(z) {
  ZOOM = clamp(z, .24, 1.45);
  view = { w: raw.w / ZOOM, h: raw.h / ZOOM };
  // Panorama framing shrinks the HUD panels (CSS) so the valley, not the
  // interface, owns the frame when zoomed all the way out.
  document.body.classList.toggle("panorama", ZOOM < .5);
  return ZOOM;
}
/** Map-icon exaggeration: landmarks (and houses) grow as you zoom out,
 *  like symbols on a paper map, so every named place stays recognisable
 *  in the panorama instead of shrinking to a smudge. 1x at play zoom. */
export const lmScale = () => clamp(.52 / ZOOM, 1, 1.9);

/** 0 = deep night, 1 = full day; drives the colour grade. */
export function daylight() {
  const h = S.time / 60;
  if (h < 5 || h > 20) return 0;
  if (h < 7.5) return (h - 5) / 2.5;
  if (h > 17.5) return 1 - (h - 17.5) / 2.5;
  return 1;
}
/** Sun shadow offset: long at dawn/dusk, short at noon, gone at night. */
function sunShadow() {
  const h = S.time / 60, dl = daylight();
  if (dl <= .02) return { dx: 6, dy: 3, a: .16 };
  const lean = clamp((12.5 - h) / 6, -1, 1);          // morning: shadows fall west
  return { dx: lean * 26, dy: 7 + Math.abs(lean) * 5, a: .20 + dl * .13 };
}
function shadow(ctx, x, y, rx, tall = 0) {
  const s = sunShadow();
  ctx.fillStyle = `rgba(18,34,22,${s.a})`;
  ctx.beginPath();
  ctx.ellipse(x + s.dx * (0.4 + tall), y + s.dy * (0.4 + tall), rx, rx * .34, 0, 0, 6.29);
  ctx.fill();
}
const rgb = hex => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}
const FLOWERS = ["#ffd166", "#ff8fab", "#ffffff", "#c9a2ff", "#ff9e6d"];

function drawTiles(ctx, camX, camY) {
  const t = S.tGlobal;
  const x0 = Math.max(0, Math.floor(camX / TILE)), x1 = Math.min(MW - 1, Math.ceil((camX + view.w) / TILE));
  const y0 = Math.max(0, Math.floor(camY / TILE)), y1 = Math.min(MH - 1, Math.ceil((camY + view.h) / TILE));
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const id = tileAt(tx, ty), d = deco[ty * MW + tx];
    const sx = tx * TILE - camX, sy = ty * TILE - camY;
    const n = noise(tx * .16, ty * .16) * .75 + d * .25;   // smooth patchiness
    // Road tiles paint as grass here; drawRoads() strokes the actual dirt
    // as smooth curves over the top, so no tile staircase ever shows.
    const baseId = id === 8 ? 3 : id;
    ctx.fillStyle = mix(TILE_COLORS[baseId][0], TILE_COLORS[baseId][1], n);
    ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
    if (id <= 1) {                                            // water: waves + sparkle
      ctx.strokeStyle = "rgba(210,240,255,.30)"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
      for (let i = 0; i < 2; i++) {
        const wx = sx + ((d * 89 + i * 19 + t * (7 + i * 4)) % 34), wy = sy + 9 + ((d * 53 + i * 17) % 24);
        ctx.beginPath(); ctx.arc(wx, wy, 5.5, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      }
      if (hash2(tx * 3, ty * 7) > .86) {                      // sun glints
        const tw = .35 + .65 * Math.abs(Math.sin(t * 2.2 + d * 40));
        ctx.fillStyle = `rgba(255,246,200,${.55 * tw})`;
        const gx = sx + 8 + d * 24, gy = sy + 8 + hash2(ty, tx) * 24;
        ctx.beginPath(); ctx.moveTo(gx, gy - 4); ctx.lineTo(gx + 1.6, gy); ctx.lineTo(gx, gy + 4);
        ctx.lineTo(gx - 1.6, gy); ctx.closePath(); ctx.fill();
      }
      if (id === 1 && d > .93) {                              // lily pads near shore
        ctx.fillStyle = "#3e8e5a";
        ctx.beginPath(); ctx.ellipse(sx + 20, sy + 20, 8, 6, d * 3, .4, 5.9); ctx.fill();
        ctx.fillStyle = "#ffb7d5"; ctx.beginPath(); ctx.arc(sx + 23, sy + 16, 2.6, 0, 6.29); ctx.fill();
      }
    } else if (id === 2) {                                    // sand: speckles + shells
      ctx.fillStyle = "rgba(170,135,80,.5)";
      for (let i = 0; i < 4; i++) ctx.fillRect(sx + hash2(tx + i, ty) * 36, sy + hash2(tx, ty + i) * 36, 2, 2);
      if (d > .9) { ctx.fillStyle = "#fff2e0"; ctx.beginPath();
        ctx.arc(sx + 12 + d * 16, sy + 14 + d * 12, 3, Math.PI, 6.29); ctx.fill(); }
    } else if (id === 3 || id === 4 || id === 5) {            // grassland detail
      // soft meadow patches that break the tile grid
      if (d > .45) {
        ctx.fillStyle = id === 5 ? "rgba(30,60,34,.20)" : "rgba(255,240,170,.10)";
        ctx.beginPath(); ctx.ellipse(sx + d * 30, sy + (1 - d) * 30, 17, 10, d * 3, 0, 6.29); ctx.fill();
      }
      const blades = id === 5 ? 2 : 5;
      ctx.lineWidth = 1.5; ctx.lineCap = "round";
      for (let i = 0; i < blades; i++) {
        const gx = sx + 4 + hash2(tx * 9 + i, ty * 3) * 32, gy = sy + 12 + hash2(tx * 3, ty * 9 + i) * 26;
        const sway = Math.sin(t * 1.7 + gx * .08 + gy * .05) * 2.2;
        ctx.strokeStyle = i % 2 ? "rgba(34,92,40,.55)" : "rgba(120,190,90,.6)";
        ctx.beginPath(); ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + sway * .4, gy - 4, gx + sway, gy - 8); ctx.stroke();
      }
      if (id === 4 && d > .6) {                               // flower clusters
        const cx = sx + 8 + d * 24, cy = sy + 10 + hash2(ty * 5, tx) * 20;
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = FLOWERS[Math.floor(d * 37 + i) % FLOWERS.length];
          ctx.beginPath(); ctx.arc(cx + hash2(i, tx) * 14 - 7, cy + hash2(ty, i) * 10 - 5, 2.4, 0, 6.29); ctx.fill();
          ctx.fillStyle = "#fff7cc"; ctx.beginPath();
          ctx.arc(cx + hash2(i, tx) * 14 - 7, cy + hash2(ty, i) * 10 - 5, 1, 0, 6.29); ctx.fill();
        }
      }
      if (id === 5) {                                         // leaf litter + ferns
        ctx.fillStyle = "rgba(140,100,50,.4)";
        for (let i = 0; i < 3; i++) { ctx.beginPath();
          ctx.ellipse(sx + hash2(tx + i * 7, ty) * 34, sy + hash2(tx, ty + i * 7) * 34, 3.4, 2, d * 6, 0, 6.29); ctx.fill(); }
      }
    } else if (id === 6 || id === 7) {                        // rock facets / snow sparkle
      ctx.fillStyle = "rgba(255,255,255,.20)";
      ctx.beginPath(); ctx.moveTo(sx + 4, sy + TILE); ctx.lineTo(sx + 16 + d * 10, sy + 8);
      ctx.lineTo(sx + TILE, sy + TILE); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(60,66,78,.4)"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(sx + 8, sy + 30); ctx.lineTo(sx + 20, sy + 18); ctx.lineTo(sx + 31, sy + 26); ctx.stroke();
      if (id === 7 && d > .7) { ctx.fillStyle = "rgba(255,255,255,.9)";
        ctx.fillRect(sx + d * 30, sy + (1 - d) * 30, 2.4, 2.4); }
    } else if (id === 8) {
      // (dirt itself is stroked by drawRoads — see below)
    } else if (id === 9 || id === 10) {                       // cobbles / ruin slabs
      // Jittered, uneven slabs — no two tiles share a grid, so the ruin
      // floor never reads as repeating wallpaper.
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const v = hash2(tx * 4 + i, ty * 4 + j), v2 = hash2(tx + i * 9, ty + j * 9);
        if (v2 > .9) continue;                                // missing slab
        ctx.fillStyle = `rgba(${id === 9 ? "255,244,214" : "210,200,180"},${.06 + v * .15})`;
        rr(ctx, sx + i * 13.5 + v * 4, sy + j * 13.5 + v2 * 4, 10 + v2 * 4, 10 + v * 4, 3.5); ctx.fill();
      }
      if (id === 10) {
        // per-tile tonal wash + moss + hairline cracks break the repeat
        ctx.fillStyle = `rgba(${d > .5 ? "70,84,66" : "96,88,70"},${.10 + d * .14})`;
        ctx.beginPath(); ctx.ellipse(sx + d * 30, sy + (1 - d) * 30, 19, 13, d * 5, 0, 6.29); ctx.fill();
        if (d > .4) { ctx.fillStyle = "rgba(95,150,90,.5)";   // moss between slabs
          ctx.beginPath(); ctx.ellipse(sx + d * 28, sy + (1 - d) * 28, 7, 4.5, d * 4, 0, 6.29); ctx.fill();
          ctx.beginPath(); ctx.ellipse(sx + (1 - d) * 30, sy + d * 26, 5, 3.4, d * 7, 0, 6.29); ctx.fill(); }
        if (d > .62) {                                        // crack wandering across slabs
          ctx.strokeStyle = "rgba(52,48,40,.5)"; ctx.lineWidth = 1.3; ctx.lineCap = "round";
          ctx.beginPath();
          let px = sx + d * 34, py = sy + 3;
          ctx.moveTo(px, py);
          for (let s2 = 0; s2 < 4; s2++) { px += (hash2(tx + s2, ty) - .5) * 16; py += 9; ctx.lineTo(px, py); }
          ctx.stroke();
        }
        if (d > .93) {                                        // faint rune, glows at night
          const glow = 1 - daylight();
          ctx.strokeStyle = `rgba(150,220,255,${.25 + glow * .65})`; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.arc(sx + 20, sy + 20, 7, 0, 6.29); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(sx + 20, sy + 13); ctx.lineTo(sx + 26, sy + 25); ctx.lineTo(sx + 14, sy + 25);
          ctx.closePath(); ctx.stroke();
        }
      }
    }
  }
  overlayTextures(ctx, camX, camY, x0, x1, y0, y1);
  drawRoads(ctx, camX, camY, x0, x1, y0, y1);
  drawShoreline(ctx, camX, camY, x0, x1, y0, y1, t);
  drawForestShade(ctx, camX, camY, x0, x1, y0, y1);
}

/** Dirt roads as smooth stroked curves, not tiles: every road tile
 *  centre joins its road neighbours with a quadratic curve whose control
 *  point wobbles by noise, stroked round-capped in three passes — soft
 *  dark edge, sand-texture body, twin wheel ruts. The tile grid only
 *  says WHERE the road goes; it never shows in the picture. */
function drawRoads(ctx, camX, camY, x0, x1, y0, y1) {
  const segs = [];
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (tileAt(tx, ty) !== 8) continue;
    const cx = tx * TILE + 20 - camX, cy = ty * TILE + 20 - camY;
    let linked = false;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      if (tileAt(tx + dx, ty + dy) !== 8) continue;
      linked = true;
      const ex = cx + dx * TILE, ey = cy + dy * TILE;
      const wob = (noise(tx * .3 + dx, ty * .3 + dy) - .5) * 17;
      const mx = (cx + ex) / 2 - dy * wob, my = (cy + ey) / 2 + dx * wob;
      segs.push([cx, cy, mx, my, ex, ey]);
    }
    if (!linked) segs.push([cx, cy, cx, cy, cx + .1, cy]);   // lone tile: a dot
  }
  if (!segs.length) return;
  const path = () => {
    ctx.beginPath();
    for (const [ax, ay, mx, my, bx, by] of segs) {
      ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by);
    }
  };
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  path(); ctx.strokeStyle = "rgba(96,72,44,.38)"; ctx.lineWidth = 41; ctx.stroke();
  const img = sprite("tex-dirt.jpg");
  if (img) {
    let pat = patternCache.get("road-dirt");
    if (!pat) { pat = ctx.createPattern(img, "repeat"); patternCache.set("road-dirt", pat); }
    if (pat) {
      pat.setTransform(new DOMMatrix().translate(-camX, -camY).scale(300 / img.naturalWidth));
      path(); ctx.strokeStyle = pat; ctx.globalAlpha = .92; ctx.lineWidth = 34; ctx.stroke();
      ctx.globalAlpha = 1;
    }
  } else {
    path(); ctx.strokeStyle = "#c3a06e"; ctx.lineWidth = 34; ctx.stroke();
  }
  // Wheel ruts: two faint darker threads offset either side of centre.
  for (const off of [-8, 8]) {
    ctx.beginPath();
    for (const [ax, ay, mx, my, bx, by] of segs) {
      const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1;
      const px = -dy / d * off, py = dx / d * off;
      ctx.moveTo(ax + px, ay + py);
      ctx.quadraticCurveTo(mx + px, my + py, bx + px, by + py);
    }
    ctx.strokeStyle = "rgba(110,82,48,.30)"; ctx.lineWidth = 3.4; ctx.stroke();
  }
  // Scattered edge stones + grass tufts soften the verge.
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (tileAt(tx, ty) !== 8) continue;
    const d = deco[ty * MW + tx];
    if (d < .45) continue;
    const sx = tx * TILE - camX, sy = ty * TILE - camY;
    ctx.fillStyle = "rgba(105,88,66,.6)";
    ctx.beginPath(); ctx.arc(sx + 6 + d * 28, sy + 8 + hash2(tx, ty) * 24, 2.3, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "rgba(86,160,76,.65)"; ctx.lineWidth = 1.6;
    const gx = sx + hash2(ty, tx) * 36, gy = sy + (d > .72 ? 5 : 35);
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7);
    ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 6); ctx.stroke();
  }
}

/** Smooth shoreline: the tile grid makes stair-step coasts, so sand is
 *  re-drawn as overlapping soft blobs bleeding into the water, then wet
 *  sand and foam are stroked as round-capped curves that wobble with
 *  noise instead of following tile edges. No right angles survive. */
function drawShoreline(ctx, camX, camY, x0, x1, y0, y1, t) {
  const edges = [];
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (tileAt(tx, ty) !== 2) continue;
    const sx = tx * TILE - camX, sy = ty * TILE - camY, cx = sx + 20, cy = sy + 20;
    for (const [dx, dy] of [[0,-1],[0,1],[-1,0],[1,0]]) {
      if (tileAt(tx + dx, ty + dy) > 1) continue;
      edges.push([cx, cy, dx, dy, tx, ty]);
      // Soft sand tongue reaching into the shallows. Reach, sideways
      // drift and blob size all wobble by tile hash + smooth noise, so
      // a long straight coast breaks into scallops instead of a ruler
      // line of identical ellipses.
      const hsh = hash2(tx * 11 + dx * 3, ty * 11 + dy * 3);
      const reach = 13 + hsh * 15 + noise(tx * .22, ty * .22) * 9;
      const drift = (noise(tx * .3 + 9, ty * .3 + 9) - .5) * 26;
      const gx = cx + dx * reach + (dy ? drift : 0), gy = cy + dy * reach + (dx ? drift : 0);
      const rr2 = 30 + hsh * 17;
      const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, rr2 + 8);
      g.addColorStop(0, "rgba(240,220,172,.96)");
      g.addColorStop(.55, "rgba(236,212,158,.78)");
      g.addColorStop(1, "rgba(232,206,150,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(gx, gy, dx ? rr2 + 8 : rr2 * .82, dy ? rr2 + 8 : rr2 * .82,
        (hsh - .5) * .9, 0, 6.29);
      ctx.fill();
    }
  }
  // Inland edge: grass blobs spill over the sand so the beach meets the
  // meadow in scallops, not a straight tile line. Same trick melts the
  // shallow/deep water boundary.
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const id = tileAt(tx, ty);
    if (id !== 2 && id !== 1) continue;
    const cx = tx * TILE - camX + 20, cy = ty * TILE - camY + 20;
    for (const [dx, dy] of [[0,-1],[0,1],[-1,0],[1,0]]) {
      const nid = tileAt(tx + dx, ty + dy);
      const grassEdge = id === 2 && nid >= 3 && nid <= 5;
      const deepEdge = id === 1 && nid === 0;
      if (!grassEdge && !deepEdge) continue;
      const hsh = hash2(tx * 7 + dx, ty * 7 + dy);
      const drift = (noise(tx * .26 + 4, ty * .26 + 4) - .5) * 30;
      const gx = cx + dx * (6 + hsh * 11) + (dy ? drift : 0),
            gy = cy + dy * (6 + hsh * 11) + (dx ? drift : 0);
      const col = grassEdge ? "104,172,88" : "86,160,205";
      const br = 36 + hsh * 20;
      const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, br + 8);
      g.addColorStop(0, `rgba(${col},${grassEdge ? .92 : .65})`);
      g.addColorStop(.6, `rgba(${col},${grassEdge ? .55 : .35})`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(gx, gy, dx ? br + 8 : br * .8, dy ? br + 8 : br * .8,
        (hsh - .5) * .8, 0, 6.29);
      ctx.fill();
    }
  }
  // Foam as sparse short arcs, never per-tile straight segments: joined
  // tile-length strokes read as graph paper along a straight coast.
  ctx.lineCap = "round";
  for (const [cx, cy, dx, dy, tx, ty] of edges) {
    const h = hash2(tx * 5 + 1, ty * 5 + 3);
    if (h < .42) continue;
    const wob = (noise(tx * .35, ty * .35) - .5) * 14
      + Math.sin(t * 1.5 + tx * .6 + ty * .45) * 1.6;
    const px = cx + dx * 21 + (dy ? wob : 0), py = cy + dy * 21 + (dx ? wob : 0);
    const len = 7 + h * 9;
    ctx.strokeStyle = `rgba(255,255,255,${.22 + h * .3})`; ctx.lineWidth = 2.6;
    ctx.beginPath();
    if (dx) { ctx.moveTo(px, py - len); ctx.quadraticCurveTo(px + dx * 4, py, px, py + len); }
    else { ctx.moveTo(px - len, py); ctx.quadraticCurveTo(px, py + dy * 4, px + len, py); }
    ctx.stroke();
  }
}

/** Forest shade as overlapping radial gradients (one soft blob per
 *  forest tile, stronger where neighbours are also forest) so woodland
 *  darkens like canopy shadow with feathered edges — never a hard
 *  rectangular block where the tile type changes. */
function drawForestShade(ctx, camX, camY, x0, x1, y0, y1) {
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (tileAt(tx, ty) !== 5) continue;
    let n = 0;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]])
      if (tileAt(tx + dx, ty + dy) === 5) n++;
    const cx = tx * TILE - camX + 20, cy = ty * TILE - camY + 20;
    const r = 34 + n * 3.5, a = .05 + n * .022;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, `rgba(16,48,26,${a})`);
    g.addColorStop(.7, `rgba(16,48,26,${a * .55})`);
    g.addColorStop(1, "rgba(16,48,26,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill();
  }

}

/** Painted ground textures (assets/tex-*.jpg), pattern-filled in world
 *  space so they flow across tiles instead of repeating per tile, clipped
 *  to each terrain type and alpha-blended over the procedural base.
 *  A feather pass softens every terrain border (shore, road edge, plaza). */
const TEX_GROUPS = [
  // [asset, tile ids, world px per repeat, alpha, rotation]
  ["tex-grass.jpg", [3, 4, 8], 360, .66, 0], // meadow (roads stroke over it)
  ["tex-grass.jpg", [5], 360, .60, 0],       // forest floor: soft shade pass below
  ["tex-water.jpg", [0], 420, .86, 0],
  ["tex-water.jpg", [1], 420, .86, 0],
  ["tex-dirt.jpg", [2], 300, .42, 0],        // sandy shore
  ["tex-stone.jpg", [9], 280, .52, 0],       // village plaza
  // Ruin slabs: three scaled layers of the same stone texture at low
  // alpha, kept near axis-aligned — strong rotations turned the slab
  // grid into a visible diamond repeat.
  ["tex-stone.jpg", [10], 340, .30, .06],
  ["tex-stone.jpg", [10], 190, .17, -.14],
  ["tex-stone.jpg", [10], 520, .15, .22],
];
const patternCache = new Map();
function overlayTextures(ctx, camX, camY, x0, x1, y0, y1) {
  for (const [name, ids, size, alpha, rot] of TEX_GROUPS) {
    const img = sprite(name); if (!img) continue;
    const pkey = name + "@" + rot;
    let pat = patternCache.get(pkey);
    if (!pat) { pat = ctx.createPattern(img, "repeat"); patternCache.set(pkey, pat); }
    if (!pat) continue;
    ctx.save();
    ctx.beginPath();
    let any = false;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++)
      if (ids.includes(tileAt(tx, ty))) {
        ctx.rect(tx * TILE - camX - .5, ty * TILE - camY - .5, TILE + 1, TILE + 1); any = true;
      }
    if (!any) { ctx.restore(); continue; }
    ctx.clip();
    pat.setTransform(new DOMMatrix().translate(-camX, -camY)
      .rotate((rot || 0) * 180 / Math.PI).scale(size / img.naturalWidth));
    ctx.globalAlpha = alpha; ctx.fillStyle = pat;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.globalAlpha = 1;
    if (ids[0] === 0) { ctx.fillStyle = "rgba(8,38,84,.22)"; ctx.fillRect(0, 0, view.w, view.h); }
    ctx.restore();
  }
  // Feather terrain borders: gradient strips fading the neighbour's
  // colour across each edge where the terrain group changes, so no
  // border is a straight hard line. Shores are handled above.
  const group = id => id <= 1 ? 0 : id === 2 ? 1 : id <= 5 ? 2 : id <= 7 ? 3 : id === 8 ? 4 : 5;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const id = tileAt(tx, ty), g = group(id);
    const sx = tx * TILE - camX, sy = ty * TILE - camY, F = 13;
    const edge = (nx, ny, horiz, flip) => {
      const nid = tileAt(nx, ny);
      if (group(nid) === g || g <= 1 || nid <= 2 || id === 8 || nid === 8) return; // shore/roads handled elsewhere
      const col = mix(TILE_COLORS[nid][0], TILE_COLORS[nid][1], .5);
      const m = col.match(/\d+/g);
      const grad = horiz
        ? ctx.createLinearGradient(0, flip ? sy + TILE : sy, 0, flip ? sy + TILE - F : sy + F)
        : ctx.createLinearGradient(flip ? sx + TILE : sx, 0, flip ? sx + TILE - F : sx + F, 0);
      grad.addColorStop(0, `rgba(${m[0]},${m[1]},${m[2]},.42)`);
      grad.addColorStop(1, `rgba(${m[0]},${m[1]},${m[2]},0)`);
      ctx.fillStyle = grad;
      if (horiz) ctx.fillRect(sx - 2, flip ? sy + TILE - F : sy, TILE + 4, F);
      else ctx.fillRect(flip ? sx + TILE - F : sx, sy - 2, F, TILE + 4);
    };
    edge(tx, ty - 1, true, false);
    edge(tx, ty + 1, true, true);
    edge(tx - 1, ty, false, false);
    edge(tx + 1, ty, false, true);
  }

}

function drawHouse(ctx, h, camX, camY, idx) {
  const x = h.tx * TILE - camX - 10, y = h.ty * TILE - camY - 6;
  const w = h.w * TILE + 20, hh = h.h * TILE + 10;
  if (x > view.w + 60 || y > view.h + 60 || x + w < -60 || y + hh < -80) return;
  shadow(ctx, x + w / 2, y + hh + 6, w * .55, .8);
  const img = sprite("house-" + (idx % 6 + 1)) || sprite("house");
  if (img) {
    drawSprite(ctx, img, x + w / 2, y + hh + 10, (hh + 88) * clamp(.44 / ZOOM, 1, 1.6));
    if (daylight() < .55) {                                  // window-light spill
      const g = ctx.createRadialGradient(x + w / 2, y + hh - 34, 4, x + w / 2, y + hh - 34, 86);
      g.addColorStop(0, "rgba(255,205,110,.34)"); g.addColorStop(1, "rgba(255,205,110,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + w / 2, y + hh - 34, 86, 0, 6.29); ctx.fill();
    }
    return;
  }
  const night = daylight() < .5, t = S.tGlobal;
  // Stone foundation + plaster walls with a warm vertical gradient
  ctx.fillStyle = "#8d8578"; rr(ctx, x + 6, y + hh - 16, w - 12, 16, 3); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.18)";
  for (let i = 0; i < 6; i++) ctx.fillRect(x + 12 + i * (w - 24) / 6, y + hh - 14, 2, 12);
  const wall = ctx.createLinearGradient(0, y + 30, 0, y + hh);
  wall.addColorStop(0, "#fdf3dd"); wall.addColorStop(1, "#ecd9b8");
  ctx.fillStyle = wall; ctx.fillRect(x + 8, y + 32, w - 16, hh - 40);
  // Timber frame
  ctx.fillStyle = "#7a5638";
  ctx.fillRect(x + 8, y + 32, 6, hh - 40); ctx.fillRect(x + w - 14, y + 32, 6, hh - 40);
  ctx.fillRect(x + 8, y + 32, w - 16, 6); ctx.fillRect(x + 8, y + hh - 24, w - 16, 5);
  ctx.save(); ctx.translate(x + 14, y + 38); ctx.rotate(.7); ctx.fillRect(0, 0, 5, 30); ctx.restore();
  ctx.save(); ctx.translate(x + w - 14, y + 38); ctx.rotate(-.7); ctx.fillRect(-5, 0, 5, 30); ctx.restore();
  // Roof: layered shingles, sunlit left slope, shaded right, ridge beam
  const peakY = y - 26, eaveY = y + 40;
  const roofGrad = ctx.createLinearGradient(x, peakY, x, eaveY);
  roofGrad.addColorStop(0, mix(h.roof, "#ffffff", .22)); roofGrad.addColorStop(1, h.roof);
  ctx.fillStyle = roofGrad;
  ctx.beginPath(); ctx.moveTo(x - 4, eaveY); ctx.lineTo(x + w / 2, peakY); ctx.lineTo(x + w + 4, eaveY);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.20)";                          // shaded slope
  ctx.beginPath(); ctx.moveTo(x + w / 2, peakY); ctx.lineTo(x + w + 4, eaveY); ctx.lineTo(x + w / 2, eaveY);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,.16)"; ctx.lineWidth = 2;     // shingle rows
  for (let i = 1; i <= 3; i++) {
    const yy = peakY + (eaveY - peakY) * i / 4, inset = (w / 2 + 4) * (1 - i / 4);
    ctx.beginPath(); ctx.moveTo(x + w / 2 - inset, yy); ctx.lineTo(x + w / 2 + inset, yy); ctx.stroke();
  }
  ctx.strokeStyle = mix(h.roof, "#000000", .35); ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x + w / 2 - 16, peakY + 2); ctx.lineTo(x + w / 2 + 16, peakY + 2); ctx.stroke();
  ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.fillRect(x - 4, eaveY, w + 8, 5);   // eave shadow
  // Chimney with drifting smoke puffs
  const chX = x + w - 42, chY = peakY + 16;
  ctx.fillStyle = "#9a6a58"; ctx.fillRect(chX, chY - 20, 15, 26);
  ctx.fillStyle = "#7d5346"; ctx.fillRect(chX - 2, chY - 24, 19, 6);
  for (let i = 0; i < 4; i++) {
    const ph = (t * .16 + i * .25 + idx * .13) % 1;
    ctx.fillStyle = `rgba(245,248,252,${.5 * (1 - ph)})`;
    ctx.beginPath(); ctx.arc(chX + 7 + ph * 26 + Math.sin(t + i) * 3, chY - 30 - ph * 44, 5 + ph * 10, 0, 6.29); ctx.fill();
  }
  // Windows: frames, cross bars, curtains, flower boxes, night glow + spill
  for (const wx of [x + 24, x + w - 46]) {
    if (night) {
      const g = ctx.createRadialGradient(wx + 11, y + 62, 3, wx + 11, y + 62, 52);
      g.addColorStop(0, "rgba(255,205,110,.5)"); g.addColorStop(1, "rgba(255,205,110,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(wx + 11, y + 62, 52, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = "#6e4c30"; rr(ctx, wx - 3, y + 48, 28, 30, 3); ctx.fill();
    ctx.fillStyle = night ? "#ffd98a" : "#a8d8ea"; ctx.fillRect(wx, y + 51, 22, 24);
    if (!night) { ctx.fillStyle = "rgba(255,255,255,.55)";
      ctx.beginPath(); ctx.moveTo(wx + 3, y + 75); ctx.lineTo(wx + 13, y + 51); ctx.lineTo(wx + 19, y + 51);
      ctx.lineTo(wx + 9, y + 75); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = "rgba(190,90,90,.85)";                    // curtains
    ctx.fillRect(wx, y + 51, 5, 24); ctx.fillRect(wx + 17, y + 51, 5, 24);
    ctx.strokeStyle = "#6e4c30"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(wx + 11, y + 51); ctx.lineTo(wx + 11, y + 75);
    ctx.moveTo(wx, y + 63); ctx.lineTo(wx + 22, y + 63); ctx.stroke();
    ctx.fillStyle = "#7a5638"; ctx.fillRect(wx - 4, y + 78, 30, 7);   // flower box
    for (let i = 0; i < 4; i++) { ctx.fillStyle = FLOWERS[(idx + i) % FLOWERS.length];
      ctx.beginPath(); ctx.arc(wx + 2 + i * 7, y + 77, 3, 0, 6.29); ctx.fill(); }
  }
  // Arched door, stone step, hanging lantern
  const doorX = x + w / 2;
  ctx.fillStyle = "#6e4526";
  ctx.beginPath(); ctx.moveTo(doorX - 13, y + hh - 8); ctx.lineTo(doorX - 13, y + hh - 36);
  ctx.arc(doorX, y + hh - 36, 13, Math.PI, 0); ctx.lineTo(doorX + 13, y + hh - 8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,.3)"; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(doorX, y + hh - 48); ctx.lineTo(doorX, y + hh - 8); ctx.stroke();
  ctx.fillStyle = "#ffd166"; ctx.beginPath(); ctx.arc(doorX + 7, y + hh - 24, 2.8, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#a79d88"; rr(ctx, doorX - 18, y + hh - 8, 36, 7, 3); ctx.fill();
  const lx = doorX + 24, ly = y + hh - 52 + Math.sin(t * 2.2 + idx) * 1.6;
  ctx.strokeStyle = "#4a3a28"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(lx, y + hh - 62); ctx.lineTo(lx, ly - 7); ctx.stroke();
  ctx.fillStyle = night ? "#ffdf9e" : "#cbb98f"; rr(ctx, lx - 5, ly - 7, 10, 13, 3); ctx.fill();
  ctx.strokeStyle = "#4a3a28"; ctx.strokeRect(lx - 5, ly - 7, 10, 13);
  if (idx % 3 === 0) {                                        // striped market awning
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? "#f6ead2" : h.roof;
      ctx.beginPath(); ctx.moveTo(x + 16 + i * 13, y + 44); ctx.lineTo(x + 29 + i * 13, y + 44);
      ctx.lineTo(x + 26 + i * 13, y + 56); ctx.lineTo(x + 13 + i * 13, y + 56); ctx.closePath(); ctx.fill();
    }
  }
}
function drawTree(ctx, tr, camX, camY) {
  const x = tr.x - camX, y = tr.y - camY, s = tr.s * 1.22 * (ZOOM < .55 ? .8 : 1);
  if (x < -90 || y < -150 || x > view.w + 90 || y > view.h + 50) return;
  const sway = Math.sin(S.tGlobal * 1.25 + tr.x * .02 + tr.y * .013) * 2;
  shadow(ctx, x, y + 5, 26 * s, .7);
  const cherry = !tr.pine && hash2(tr.x, tr.y) > .90;
  const img = sprite(tr.pine ? "tree-pine" : cherry ? "tree-cherry" : "tree-oak");
  if (img) { drawSprite(ctx, img, x + sway * .5, y + 8, 126 * s); return; }
  // Trunk with roots and a branch or two
  ctx.fillStyle = "#5d3f27";
  ctx.beginPath(); ctx.moveTo(x - 5 * s, y + 6); ctx.quadraticCurveTo(x - 3 * s, y - 14 * s, x - 2 * s, y - 26 * s);
  ctx.lineTo(x + 2 * s, y - 26 * s); ctx.quadraticCurveTo(x + 3 * s, y - 14 * s, x + 5 * s, y + 6);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#5d3f27"; ctx.lineWidth = 3.4 * s; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x, y - 20 * s); ctx.quadraticCurveTo(x - 12 * s, y - 28 * s, x - 17 * s, y - 38 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - 22 * s); ctx.quadraticCurveTo(x + 11 * s, y - 30 * s, x + 16 * s, y - 40 * s); ctx.stroke();
  if (tr.pine) {
    const tiers = [["#265c3c", 46, -26], ["#2f7049", 38, -46], ["#3a8757", 29, -64], ["#479c66", 19, -80]];
    tiers.forEach(([c, wdt, top], i) => {
      const cx = x + sway * i * .35;
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(cx - wdt * s / 2, y + (top + 26) * s);
      ctx.quadraticCurveTo(cx - wdt * s * .18, y + (top + 12) * s, cx, y + top * s);
      ctx.quadraticCurveTo(cx + wdt * s * .18, y + (top + 12) * s, cx + wdt * s / 2, y + (top + 26) * s);
      ctx.quadraticCurveTo(cx, y + (top + 31) * s, cx - wdt * s / 2, y + (top + 26) * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,235,180,.16)";                // sunlit left edge
      ctx.beginPath(); ctx.moveTo(cx - wdt * s / 2, y + (top + 26) * s);
      ctx.quadraticCurveTo(cx - wdt * s * .18, y + (top + 12) * s, cx, y + top * s);
      ctx.lineTo(cx - wdt * s * .12, y + (top + 26) * s); ctx.closePath(); ctx.fill();
    });
  } else {
    const blossom = hash2(tr.x, tr.y) > .93;
    const blobs = [[0, -52, 27], [-21, -38, 20], [21, -38, 20], [-11, -26, 18], [12, -27, 18], [0, -36, 22]];
    const greens = blossom
      ? ["#e8a7bf", "#f2bccf", "#df92ae", "#f6cdd9", "#eaa9c0", "#f9dce6"]
      : ["#2f7a47", "#3c9457", "#2a6e40", "#47a863", "#358550", "#55ba72"];
    blobs.forEach((b, i) => {
      ctx.fillStyle = greens[i];
      ctx.beginPath(); ctx.arc(x + b[0] * s + sway, y + b[1] * s, b[2] * s, 0, 6.29); ctx.fill();
    });
    // Leaf-cluster texture + rim light on the sun side
    for (let i = 0; i < 14; i++) {
      const a = hash2(tr.x + i, tr.y) * 6.28, rad = hash2(i, tr.x) * 30 * s;
      ctx.fillStyle = i % 3 ? "rgba(255,255,220,.13)" : "rgba(10,50,25,.16)";
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * rad + sway, y - 40 * s + Math.sin(a) * rad * .72, 4.6 * s, 0, 6.29); ctx.fill();
    }
    ctx.strokeStyle = "rgba(255,240,190,.4)"; ctx.lineWidth = 2.6 * s;
    ctx.beginPath(); ctx.arc(x + sway, y - 42 * s, 33 * s, Math.PI * 1.02, Math.PI * 1.52); ctx.stroke();
    if (!blossom) {                                           // fruit
      ctx.fillStyle = "#ff8a5c";
      for (let i = 0; i < 5; i++) { ctx.beginPath();
        ctx.arc(x + (hash2(tr.x, i * 3) - .5) * 46 * s + sway, y - (28 + hash2(i, tr.y) * 34) * s, 2.7, 0, 6.29); ctx.fill(); }
    }
  }
}
function drawPillar(ctx, pl, camX, camY) {
  const x = pl.tx * TILE - camX + 20, y = pl.ty * TILE - camY + 38;
  const hgt = pl.broken ? 46 : 96, hw = 17;        // half-width of the shaft
  shadow(ctx, x, y + 4, 24, .8);
  // Tapered shaft (wider at the foot) with drum joints — a plain
  // rectangle under a wide capital read as a green-topped table.
  const grad = ctx.createLinearGradient(x - hw, 0, x + hw, 0);
  grad.addColorStop(0, "#d3c9b4"); grad.addColorStop(.5, "#b7ae98"); grad.addColorStop(1, "#8d8471");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x - hw, y - 8); ctx.lineTo(x - hw + 3, y - hgt);
  ctx.lineTo(x + hw - 3, y - hgt); ctx.lineTo(x + hw, y - 8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(88,80,64,.55)"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.strokeStyle = "rgba(96,88,70,.4)"; ctx.lineWidth = 1.3;   // fluting
  for (const fx of [-9, -3, 3, 9]) { ctx.beginPath();
    ctx.moveTo(x + fx * .85, y - hgt + 7); ctx.lineTo(x + fx, y - 14); ctx.stroke(); }
  ctx.strokeStyle = "rgba(80,72,56,.45)";                        // drum joints
  for (let jy = y - hgt + 24; jy < y - 16; jy += 23) { ctx.beginPath();
    ctx.moveTo(x - hw + 2, jy); ctx.lineTo(x + hw - 2, jy); ctx.stroke(); }
  // Stepped plinth at the foot.
  ctx.fillStyle = "#a89f88"; ctx.fillRect(x - hw - 4, y - 9, (hw + 4) * 2, 9);
  ctx.fillStyle = "#c2b9a2"; ctx.fillRect(x - hw - 1, y - 15, (hw + 1) * 2, 7);
  if (pl.broken) {                       // snapped shaft: jagged top, no capital
    ctx.fillStyle = "#c9c0aa";
    ctx.beginPath(); ctx.moveTo(x - hw + 3, y - hgt); ctx.lineTo(x - 7, y - hgt - 8);
    ctx.lineTo(x + 1, y - hgt - 2); ctx.lineTo(x + 8, y - hgt - 10);
    ctx.lineTo(x + hw - 3, y - hgt); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(88,80,64,.5)"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.save(); ctx.translate(x + 30, y + 3); ctx.rotate(.45);   // fallen drum
    ctx.fillStyle = "#b3aa96"; rr(ctx, -15, -7, 30, 14, 4); ctx.fill();
    ctx.strokeStyle = "rgba(88,80,64,.5)"; ctx.stroke(); ctx.restore();
  } else {                               // necking + capital + abacus
    ctx.fillStyle = "#c2b9a2"; ctx.fillRect(x - hw - 1, y - hgt - 6, (hw + 1) * 2, 7);
    ctx.fillStyle = "#d8d0bc";
    ctx.beginPath(); ctx.moveTo(x - hw - 1, y - hgt - 6); ctx.lineTo(x - hw - 5, y - hgt - 15);
    ctx.lineTo(x + hw + 5, y - hgt - 15); ctx.lineTo(x + hw + 1, y - hgt - 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e2dac6"; ctx.fillRect(x - hw - 6, y - hgt - 21, (hw + 6) * 2, 7);
  }
  ctx.strokeStyle = "rgba(70,64,54,.5)"; ctx.lineWidth = 1.4;    // hairline crack
  ctx.beginPath(); ctx.moveTo(x - 5, y - hgt + 12); ctx.lineTo(x + 2, y - hgt * .55);
  ctx.lineTo(x - 3, y - 18); ctx.stroke();
  // Moss only where it would grow: foot, plinth edge, capital underside —
  // small dull patches, never big green blobs mid-shaft.
  ctx.fillStyle = "rgba(96,138,84,.55)";
  for (const [mx, my, mr] of [[-hw + 3, -12, 4.6], [hw - 4, -20, 3.6], [-hw - 2, -5, 3.4],
                              [6, -hgt + 4, 3.2]])
    { ctx.beginPath(); ctx.ellipse(x + mx, y + my, mr, mr * .6, .4, 0, 6.29); ctx.fill(); }
  ctx.strokeStyle = "rgba(90,140,80,.55)"; ctx.lineWidth = 1.6;  // ivy vine + leaves
  ctx.beginPath(); ctx.moveTo(x + hw - 2, y - 6);
  ctx.quadraticCurveTo(x + hw - 9, y - hgt * .5, x + hw - 4, y - hgt + 10); ctx.stroke();
  ctx.fillStyle = "rgba(96,150,88,.7)";
  for (let i = 0; i < 4; i++) { const ly = y - 14 - i * (hgt - 26) / 4;
    ctx.beginPath(); ctx.ellipse(x + hw - 5 + (i % 2) * 4, ly, 3.4, 2.2, .7, 0, 6.29); ctx.fill(); }
}
function drawProp(ctx, pr, camX, camY) {
  const x = pr.x - camX, y = pr.y - camY, s = pr.s, t = S.tGlobal;
  if (x < -80 || y < -110 || x > view.w + 80 || y > view.h + 50) return;
  const propSprite = { bush: ["bush-berry", 56], mushroom: ["mushroom", 54],
    signpost: ["signpost", 82], well: ["well", 112], campfire: ["campfire", 62] }[pr.kind];
  if (propSprite) {
    const img = sprite(propSprite[0]);
    if (img) {
      shadow(ctx, x, y + 4, propSprite[1] * .42 * s, .4);
      drawSprite(ctx, img, x, y + 6, propSprite[1] * s);
      if (pr.kind === "campfire") {                          // flickering firelight
        const fl = .8 + Math.sin(t * 9 + pr.x) * .2;
        const g = ctx.createRadialGradient(x, y - 18, 2, x, y - 18, 74 * fl);
        g.addColorStop(0, `rgba(255,180,90,${.30 + (1 - daylight()) * .3})`);
        g.addColorStop(1, "rgba(255,180,90,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 18, 74 * fl, 0, 6.29); ctx.fill();
      }
      if (pr.kind === "mushroom" && daylight() < .6) {        // bioluminescent glow
        const g = ctx.createRadialGradient(x, y - 20, 2, x, y - 20, 52);
        g.addColorStop(0, "rgba(120,220,255,.30)"); g.addColorStop(1, "rgba(120,220,255,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 20, 52, 0, 6.29); ctx.fill();
      }
      return;
    }
  }
  switch (pr.kind) {
    case "bush": {
      shadow(ctx, x, y + 3, 17 * s);
      const greens = ["#35794a", "#43965c", "#52ad6c"];
      [[0, -12, 15], [-12, -7, 11], [12, -7, 11]].forEach((b, i) => {
        ctx.fillStyle = greens[i]; ctx.beginPath(); ctx.arc(x + b[0] * s, y + b[1] * s, b[2] * s, 0, 6.29); ctx.fill(); });
      for (let i = 0; i < 4; i++) { ctx.fillStyle = pr.v % 2 ? "#ff8fab" : "#ffd166";
        ctx.beginPath(); ctx.arc(x + (hash2(pr.x, i) - .5) * 26 * s, y - (8 + hash2(i, pr.y) * 12) * s, 2.3, 0, 6.29); ctx.fill(); }
      break; }
    case "flowerbed": case "flowerpatch": {
      ctx.fillStyle = pr.kind === "flowerbed" ? "rgba(90,62,38,.85)" : "rgba(60,120,60,.35)";
      ctx.beginPath(); ctx.ellipse(x, y, 24 * s, 9 * s, 0, 0, 6.29); ctx.fill();
      for (let i = 0; i < 9; i++) {
        const fx = x + (hash2(pr.x + i, pr.y) - .5) * 42 * s, fy = y + (hash2(pr.y, pr.x + i) - .5) * 13 * s;
        ctx.strokeStyle = "rgba(50,120,60,.8)"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(fx, fy + 4); ctx.lineTo(fx + Math.sin(t * 2 + fx) * 1.4, fy - 3); ctx.stroke();
        ctx.fillStyle = FLOWERS[(pr.v + i) % FLOWERS.length];
        ctx.beginPath(); ctx.arc(fx, fy - 4, 3, 0, 6.29); ctx.fill();
        ctx.fillStyle = "#fff7cc"; ctx.beginPath(); ctx.arc(fx, fy - 4, 1.2, 0, 6.29); ctx.fill();
      }
      break; }
    case "fence": {
      shadow(ctx, x + 20, y + 4, 24);
      ctx.fillStyle = "#8a6a48";
      for (let i = 0; i < 4; i++) { const fx = x + i * 13;
        ctx.fillRect(fx, y - 17, 5, 20);
        ctx.beginPath(); ctx.moveTo(fx, y - 17); ctx.lineTo(fx + 2.5, y - 22); ctx.lineTo(fx + 5, y - 17); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = "#75582f"; ctx.fillRect(x - 2, y - 14, 46, 4); ctx.fillRect(x - 2, y - 6, 46, 4);
      break; }
    case "barrel": {
      shadow(ctx, x, y + 3, 13);
      const g = ctx.createLinearGradient(x - 11, 0, x + 11, 0);
      g.addColorStop(0, "#8a5f3a"); g.addColorStop(.5, "#a97a4c"); g.addColorStop(1, "#7a5230");
      ctx.fillStyle = g; rr(ctx, x - 11, y - 26, 22, 28, 6); ctx.fill();
      ctx.strokeStyle = "#4c4c55"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x - 11, y - 19); ctx.lineTo(x + 11, y - 19);
      ctx.moveTo(x - 11, y - 7); ctx.lineTo(x + 11, y - 7); ctx.stroke();
      ctx.fillStyle = "#c49a68"; ctx.beginPath(); ctx.ellipse(x, y - 26, 10, 3.6, 0, 0, 6.29); ctx.fill();
      break; }
    case "crate": {
      shadow(ctx, x, y + 3, 14);
      ctx.fillStyle = "#a97a4c"; ctx.fillRect(x - 13, y - 24, 26, 26);
      ctx.strokeStyle = "#7a5230"; ctx.lineWidth = 2.4; ctx.strokeRect(x - 13, y - 24, 26, 26);
      ctx.beginPath(); ctx.moveTo(x - 13, y - 24); ctx.lineTo(x + 13, y + 2);
      ctx.moveTo(x + 13, y - 24); ctx.lineTo(x - 13, y + 2); ctx.stroke();
      break; }
    case "lamp": {
      shadow(ctx, x, y + 3, 10, .6);
      ctx.fillStyle = "#3c4450"; ctx.fillRect(x - 2.4, y - 52, 4.8, 54);
      ctx.fillRect(x - 7, y + 1, 14, 4);
      const night = daylight() < .55;
      ctx.fillStyle = night ? "#ffe3a1" : "#d9e6ee"; rr(ctx, x - 7, y - 68, 14, 17, 3); ctx.fill();
      ctx.strokeStyle = "#3c4450"; ctx.lineWidth = 2; ctx.strokeRect(x - 7, y - 68, 14, 17);
      ctx.fillStyle = "#3c4450";
      ctx.beginPath(); ctx.moveTo(x - 10, y - 68); ctx.lineTo(x, y - 78); ctx.lineTo(x + 10, y - 68); ctx.closePath(); ctx.fill();
      break; }
    case "signpost": {
      shadow(ctx, x, y + 3, 10);
      ctx.fillStyle = "#6e4c30"; ctx.fillRect(x - 3, y - 46, 6, 48);
      const board = (by, dir, label) => {
        ctx.fillStyle = "#966f42";
        ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(x + dir * 34, by);
        ctx.lineTo(x + dir * 42, by + 6); ctx.lineTo(x + dir * 34, by + 12); ctx.lineTo(x, by + 12);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#fff3d6"; ctx.font = "700 9px system-ui"; ctx.textAlign = "center";
        ctx.fillText(label, x + dir * 19, by + 9);
      };
      board(y - 46, -1, "LAKE 湖"); board(y - 31, 1, "RUINS 遗迹");
      break; }
    case "well": {
      shadow(ctx, x, y + 8, 30, .5);
      ctx.fillStyle = "#9a9282"; ctx.beginPath(); ctx.ellipse(x, y, 27, 15, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#274b63"; ctx.beginPath(); ctx.ellipse(x, y - 2, 20, 10.5, 0, 0, 6.29); ctx.fill();
      ctx.strokeStyle = "rgba(190,230,255,.6)"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(x - 5, y - 3, 6, Math.PI * 1.1, Math.PI * 1.8); ctx.stroke();
      ctx.fillStyle = "#6e4c30"; ctx.fillRect(x - 26, y - 44, 5, 42); ctx.fillRect(x + 21, y - 44, 5, 42);
      ctx.fillStyle = "#c9553e";
      ctx.beginPath(); ctx.moveTo(x - 32, y - 42); ctx.lineTo(x, y - 62); ctx.lineTo(x + 32, y - 42); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,.18)";
      ctx.beginPath(); ctx.moveTo(x, y - 62); ctx.lineTo(x + 32, y - 42); ctx.lineTo(x, y - 42); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#4a3a28"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y - 44); ctx.lineTo(x, y - 18); ctx.stroke();
      ctx.fillStyle = "#8a6a48"; ctx.fillRect(x - 6, y - 18, 12, 9);
      break; }
    case "mushroom": {
      for (let i = 0; i < 3; i++) {
        const mx = x + (i - 1) * 9 * s, my = y + (i % 2) * 4, ms = s * (1 - i * .22);
        ctx.fillStyle = "#f2e6d0"; ctx.fillRect(mx - 2.4 * ms, my - 8 * ms, 4.8 * ms, 8 * ms);
        ctx.fillStyle = i ? "#d98a4d" : "#c94f4f";
        ctx.beginPath(); ctx.arc(mx, my - 8 * ms, 7.5 * ms, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.85)";
        ctx.beginPath(); ctx.arc(mx - 3 * ms, my - 12 * ms, 1.6, 0, 6.29);
        ctx.arc(mx + 2.6 * ms, my - 10 * ms, 1.3, 0, 6.29); ctx.fill();
      }
      break; }
    case "stump": {
      shadow(ctx, x, y + 3, 13);
      ctx.fillStyle = "#7a5638"; rr(ctx, x - 12, y - 13, 24, 15, 3); ctx.fill();
      ctx.fillStyle = "#cfa878"; ctx.beginPath(); ctx.ellipse(x, y - 13, 12, 4.6, 0, 0, 6.29); ctx.fill();
      ctx.strokeStyle = "#a97a4c"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(x, y - 13, 7, 2.6, 0, 0, 6.29); ctx.stroke();
      break; }
    case "reeds": {
      ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 5; i++) {
        const rx = x + (i - 2) * 5 * s, sway = Math.sin(t * 1.5 + rx * .1) * 3;
        ctx.strokeStyle = i % 2 ? "#4c8a52" : "#5da463";
        ctx.beginPath(); ctx.moveTo(rx, y + 4);
        ctx.quadraticCurveTo(rx + sway * .4, y - 16 * s, rx + sway, y - 30 * s); ctx.stroke();
        if (i % 2 === 0) { ctx.fillStyle = "#7a5230";
          rr(ctx, rx + sway - 2.2, y - 38 * s, 4.4, 11 * s, 2.2); ctx.fill(); }
      }
      break; }
  }
}

function drawCharacter(ctx, x, y, opt) {
  const s = 1.42 * (opt.scale || 1);                          // hero-scale figures
  const bob = opt.moving ? Math.abs(Math.sin(opt.ph)) * 3.4 : Math.sin(S.tGlobal * 2 + opt.ph) * .9;
  const step = opt.moving ? Math.sin(opt.ph) * 6 : 0;
  shadow(ctx, x, y + 15 * s, 15 * s);
  const img = opt.sprite ? sprite(opt.sprite) : null;
  if (img) {
    if (opt.filter) { ctx.save(); ctx.filter = opt.filter;
      drawSprite(ctx, img, x, y + 16 * s - bob, 62 * s); ctx.restore(); }
    else drawSprite(ctx, img, x, y + 16 * s - bob, 62 * s);
    return;
  }
  // Stepping boots
  ctx.fillStyle = "#4a3421";
  rr(ctx, x - 9 * s + step, y + 11 * s - bob, 8 * s, 5.4 * s, 2.4 * s); ctx.fill();
  rr(ctx, x + 2 * s - step, y + 11 * s - bob, 8 * s, 5.4 * s, 2.4 * s); ctx.fill();
  // Cloak with outline, shaded side and a flowing scarf
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x - 12 * s, y + 13 * s - bob);
  ctx.quadraticCurveTo(x - 15 * s, y - 6 * s - bob, x - 6 * s, y - 12 * s - bob);
  ctx.lineTo(x + 6 * s, y - 12 * s - bob);
  ctx.quadraticCurveTo(x + 15 * s, y - 6 * s - bob, x + 12 * s, y + 13 * s - bob);
  ctx.quadraticCurveTo(x, y + 16.5 * s - bob, x - 12 * s, y + 13 * s - bob);
  ctx.closePath();
  ctx.fillStyle = opt.color; ctx.fill();
  ctx.strokeStyle = "rgba(24,28,44,.55)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "rgba(0,0,0,.17)";                          // shaded half
  ctx.beginPath(); ctx.moveTo(x + 2 * s, y - 12 * s - bob);
  ctx.quadraticCurveTo(x + 15 * s, y - 6 * s - bob, x + 12 * s, y + 13 * s - bob);
  ctx.quadraticCurveTo(x + 6 * s, y + 15 * s - bob, x + 2 * s, y + 14 * s - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.16)";                    // chest highlight
  ctx.beginPath(); ctx.ellipse(x - 4 * s, y - 3 * s - bob, 4.4 * s, 7 * s, .2, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#5d4028"; ctx.fillRect(x - 10 * s, y + 4.6 * s - bob, 20 * s, 3.6 * s);  // belt
  ctx.fillStyle = "#ffd166"; ctx.fillRect(x - 2.4 * s, y + 4.4 * s - bob, 4.8 * s, 4 * s);
  const face = opt.face || 1;
  ctx.fillStyle = opt.scarf || "#e4572e";                     // scarf tail in the wind
  const wave = Math.sin(S.tGlobal * 6 + opt.ph) * 2.4;
  ctx.beginPath(); ctx.moveTo(x - face * 4 * s, y - 11 * s - bob);
  ctx.quadraticCurveTo(x - face * 17 * s, y - 8 * s - bob + wave, x - face * 19 * s, y - 1 * s - bob + wave);
  ctx.quadraticCurveTo(x - face * 11 * s, y - 3 * s - bob, x - face * 3 * s, y - 6 * s - bob);
  ctx.closePath(); ctx.fill();
  // Head: skin, blush, eyes with highlights, hood with trim
  ctx.fillStyle = "#ffd9b3";
  ctx.beginPath(); ctx.arc(x, y - 18 * s - bob, 9.6 * s, 0, 6.29); ctx.fill();
  ctx.strokeStyle = "rgba(24,28,44,.4)"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = "rgba(255,140,140,.45)";
  ctx.beginPath(); ctx.arc(x - 6 * s, y - 14.6 * s - bob, 2.4 * s, 0, 6.29);
  ctx.arc(x + 6 * s, y - 14.6 * s - bob, 2.4 * s, 0, 6.29); ctx.fill();
  const ex = face * 2.6 * s;
  ctx.fillStyle = "#26263a";
  ctx.beginPath(); ctx.arc(x - 3.4 * s + ex, y - 17.4 * s - bob, 1.7 * s, 0, 6.29);
  ctx.arc(x + 3.4 * s + ex, y - 17.4 * s - bob, 1.7 * s, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(x - 2.8 * s + ex, y - 18 * s - bob, .65 * s, 0, 6.29);
  ctx.arc(x + 4 * s + ex, y - 18 * s - bob, .65 * s, 0, 6.29); ctx.fill();
  ctx.strokeStyle = "#8a5a44"; ctx.lineWidth = 1.5 * s; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(x + ex * .7, y - 13.6 * s - bob, 2.6 * s, .15 * Math.PI, .85 * Math.PI); ctx.stroke();
  ctx.fillStyle = opt.hat;
  ctx.beginPath(); ctx.arc(x, y - 20 * s - bob, 10.8 * s, Math.PI * .92, Math.PI * 2.08); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 10.8 * s, y - 20 * s - bob);
  ctx.quadraticCurveTo(x - 3 * s, y - 36 * s - bob, x + face * 7 * s, y - 38 * s - bob);
  ctx.quadraticCurveTo(x + 6 * s, y - 29 * s - bob, x + 10.8 * s, y - 20 * s - bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(24,28,44,.45)"; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.strokeStyle = "rgba(255,244,214,.85)"; ctx.lineWidth = 2.2 * s;   // hood trim
  ctx.beginPath(); ctx.arc(x, y - 20 * s - bob, 10.8 * s, Math.PI * 1.04, Math.PI * 1.96); ctx.stroke();
  ctx.fillStyle = "#ffd166";                                  // hood tip bell
  ctx.beginPath(); ctx.arc(x + face * 7 * s, y - 38 * s - bob, 2.2 * s, 0, 6.29); ctx.fill();
}
const NPC_SPRITES = ["npc-elder", "npc-mira", "npc-bram", "npc-pip"];
function drawPlayer(ctx, camX, camY) {
  const p = S.player, x = p.x - camX, y = p.y - camY;
  if (p.hurt > 0 && Math.floor(S.tGlobal * 18) % 2 === 0) ctx.globalAlpha = .45;
  const swingA = p.swing > 0 ? p.aim - 1.5 + (1 - p.swing) * 2.6 : p.aim + .9;
  if (p.swing > 0) {                                          // layered sword arc + sparks
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(140,210,255,.30)"; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.arc(x, y - 8, 64, p.aim - 1.5, swingA); ctx.stroke();
    ctx.strokeStyle = "rgba(220,245,255,.75)"; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(x, y - 8, 64, p.aim - 1.5, swingA); ctx.stroke();
  }
  const dirName = Math.sin(p.aim) > .55 ? "player-front"
    : Math.sin(p.aim) < -.55 ? "player-back"
    : Math.cos(p.aim) < 0 ? "player-left" : "player-right";
  drawCharacter(ctx, x, y, { color: "#3e7cb1", hat: "#2c5f8a", scarf: "#e4572e",
    ph: p.walkPh, moving: p.moving, face: p.face,
    sprite: sprite(dirName) ? dirName : "player" });
  if (!sprite(dirName) && !sprite("player")) {
    const hx = x + Math.cos(swingA) * 20, hy = y - 8 + Math.sin(swingA) * 20;
    const tipX = hx + Math.cos(swingA) * 40, tipY = hy + Math.sin(swingA) * 40;
    ctx.strokeStyle = "#eef6fd"; ctx.lineWidth = 5.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.strokeStyle = "rgba(160,200,235,.9)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.strokeStyle = "#c9a24d"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hx - Math.cos(swingA) * 7, hy - Math.sin(swingA) * 7); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = "#ffd166"; ctx.beginPath(); ctx.arc(hx - Math.cos(swingA) * 9, hy - Math.sin(swingA) * 9, 3.4, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawEnemy(ctx, e, camX, camY) {
  const x = e.x - camX, y = e.y - camY;
  if (x < -110 || y < -120 || x > view.w + 110 || y > view.h + 110) return;
  const flash = e.flash > 0;
  const slimeVar = hash2(Math.round(e.hx), Math.round(e.hy));
  const imgName = e.kind === "wolf" ? "skeleton"
    : e.kind === "slime" ? (slimeVar < .3 ? "slime-small" : slimeVar > .78 ? "slime-large" : "slime")
    : e.kind;
  const img = sprite(imgName) || sprite(e.kind);
  if (img) {
    if (e.kind === "guardian" && e.slam > 0) {                // slam telegraph ring
      ctx.fillStyle = `rgba(255,80,80,${.10 + (0.8 - e.slam) * .18})`;
      ctx.beginPath(); ctx.arc(x, y, 165, 0, 6.29); ctx.fill();
      ctx.strokeStyle = `rgba(255,90,90,${.4 + (0.8 - e.slam)})`; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(x, y, 165 * (1 - e.slam / .8), 0, 6.29); ctx.stroke();
      ctx.strokeStyle = "rgba(255,90,90,.55)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 165, 0, 6.29); ctx.stroke();
    }
    const hop = e.kind === "slime" ? Math.abs(Math.sin(e.ph)) * 7 : 0;
    const hgt = e.kind === "guardian" ? 172 : e.kind === "wolf" ? 88
      : imgName === "slime-small" ? 42 : imgName === "slime-large" ? 68 : 54;
    shadow(ctx, x, y + (e.kind === "guardian" ? 36 : 16), e.kind === "guardian" ? 62 : 24, .9);
    if (flash) ctx.filter = "brightness(1.65) saturate(.55)";
    drawSprite(ctx, img, x, y + (e.kind === "guardian" ? 38 : 17) - hop, hgt,
      e.kind === "wolf" && S.player.x < e.x);
    ctx.filter = "none";
    if (e.kind === "guardian") {                              // glowing core pulse
      const glow = .6 + Math.sin(S.tGlobal * 5) * .4;
      const g = ctx.createRadialGradient(x, y - 62, 2, x, y - 62, 44);
      g.addColorStop(0, `rgba(255,170,80,${.34 * glow})`); g.addColorStop(1, "rgba(255,140,60,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 62, 44, 0, 6.29); ctx.fill();
    }
  } else if (e.kind === "slime") {
    const sq = 1 + Math.sin(e.ph) * .17, hop = Math.abs(Math.sin(e.ph)) * 5;
    shadow(ctx, x, y + 14, 19);
    const g = ctx.createRadialGradient(x - 7, y - 16 - hop, 4, x, y - 6 - hop, 26);
    g.addColorStop(0, flash ? "#ffffff" : "#a5f2c0");
    g.addColorStop(.55, flash ? "#f2f2f2" : "rgba(95,214,138,.94)");
    g.addColorStop(1, flash ? "#ddd" : "rgba(52,160,96,.96)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y - 5 - hop, 20 * sq, 16.5 / sq, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "rgba(20,80,45,.45)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.65)";                  // glossy highlight + inner core
    ctx.beginPath(); ctx.ellipse(x - 7, y - 14 - hop, 7, 4, -.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = "rgba(30,120,70,.5)";
    ctx.beginPath(); ctx.arc(x + 3, y - 4 - hop, 6.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#173d26";
    ctx.beginPath(); ctx.arc(x - 6, y - 7 - hop, 2.6, 0, 6.29); ctx.arc(x + 6, y - 7 - hop, 2.6, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(x - 5, y - 8 - hop, .9, 0, 6.29); ctx.arc(x + 7, y - 8 - hop, .9, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#173d26"; ctx.lineWidth = 1.8; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(x, y - 2 - hop, 4.6, .15 * Math.PI, .85 * Math.PI); ctx.stroke();
    ctx.fillStyle = "rgba(255,150,170,.55)";
    ctx.beginPath(); ctx.arc(x - 12, y - 3 - hop, 3.2, 0, 6.29); ctx.arc(x + 12, y - 3 - hop, 3.2, 0, 6.29); ctx.fill();
  } else if (e.kind === "wolf") {
    const dir = S.player.x >= e.x ? 1 : -1, run = Math.sin(e.ph) * 5;
    shadow(ctx, x, y + 15, 23);
    const fur = flash ? "#ffffff" : "#93a1b8", dark = flash ? "#eee" : "#6e7c96";
    ctx.strokeStyle = dark; ctx.lineWidth = 6; ctx.lineCap = "round";   // tail + legs
    ctx.beginPath(); ctx.moveTo(x - dir * 22, y - 10);
    ctx.quadraticCurveTo(x - dir * 36, y - 20, x - dir * 39, y - 7 + run); ctx.stroke();
    ctx.lineWidth = 5;
    for (const lx of [-14, -6, 9, 16]) { ctx.beginPath();
      ctx.moveTo(x + lx, y + 2); ctx.lineTo(x + lx + run * Math.sign(lx), y + 15); ctx.stroke(); }
    ctx.fillStyle = fur;
    ctx.beginPath(); ctx.ellipse(x, y - 8, 24, 13, 0, 0, 6.29); ctx.fill();          // body
    ctx.strokeStyle = "rgba(40,50,70,.4)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.35)";                                          // pale belly
    ctx.beginPath(); ctx.ellipse(x, y - 2, 17, 7, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = dark;                                                             // back stripe
    ctx.beginPath(); ctx.ellipse(x - dir * 2, y - 17, 17, 6, 0, Math.PI, 6.29); ctx.fill();
    ctx.fillStyle = fur;
    ctx.beginPath(); ctx.arc(x + dir * 23, y - 16, 10.5, 0, 6.29); ctx.fill();        // head
    ctx.beginPath(); ctx.moveTo(x + dir * 15, y - 24); ctx.lineTo(x + dir * 18, y - 35);
    ctx.lineTo(x + dir * 23, y - 24); ctx.closePath(); ctx.fill();                    // ear
    ctx.beginPath(); ctx.moveTo(x + dir * 24, y - 25); ctx.lineTo(x + dir * 28, y - 34);
    ctx.lineTo(x + dir * 31, y - 23); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e8edf4";                                                        // muzzle
    ctx.beginPath(); ctx.ellipse(x + dir * 31, y - 12, 7, 5, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffb703"; ctx.beginPath(); ctx.arc(x + dir * 26, y - 17, 2.4, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#2c3242"; ctx.beginPath(); ctx.arc(x + dir * 37, y - 13, 2.8, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#fff";                                                           // fang
    ctx.beginPath(); ctx.moveTo(x + dir * 32, y - 8); ctx.lineTo(x + dir * 34, y - 3);
    ctx.lineTo(x + dir * 35.5, y - 8); ctx.closePath(); ctx.fill();
  } else { // guardian
    if (e.slam > 0) {
      ctx.fillStyle = `rgba(255,80,80,${.10 + (0.8 - e.slam) * .18})`;
      ctx.beginPath(); ctx.arc(x, y, 165, 0, 6.29); ctx.fill();
      ctx.strokeStyle = `rgba(255,90,90,${.4 + (0.8 - e.slam)})`; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(x, y, 165 * (1 - e.slam / .8), 0, 6.29); ctx.stroke();
      ctx.strokeStyle = "rgba(255,90,90,.85)"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(x, y, 165, 0, 6.29); ctx.stroke();
    }
    shadow(ctx, x, y + 36, 46, .8);
    const body = flash ? "#ffffff" : "#cbbc9c", dark = flash ? "#eee" : "#9a8c6e";
    ctx.fillStyle = dark; ctx.fillRect(x - 36, y + 8, 24, 30); ctx.fillRect(x + 12, y + 8, 24, 30);
    ctx.fillStyle = "#7d7059"; ctx.fillRect(x - 39, y + 32, 30, 8); ctx.fillRect(x + 9, y + 32, 30, 8);
    const torso = ctx.createLinearGradient(x - 40, 0, x + 40, 0);
    torso.addColorStop(0, flash ? "#fff" : "#dccdaa"); torso.addColorStop(1, dark);
    ctx.fillStyle = torso;
    ctx.beginPath(); ctx.moveTo(x - 40, y + 16); ctx.lineTo(x - 33, y - 40); ctx.lineTo(x + 33, y - 40);
    ctx.lineTo(x + 40, y + 16); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(70,62,50,.6)"; ctx.lineWidth = 2.4; ctx.stroke();
    const raise = e.slam > 0 ? -40 : Math.sin(e.ph * .5) * 6;
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.ellipse(x - 50, y - 14 + raise, 15, 28, .3, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 50, y - 14 + raise, 15, 28, -.3, 0, 6.29); ctx.fill();
    ctx.fillStyle = body;                                                              // fists
    ctx.beginPath(); ctx.arc(x - 58, y + 12 + raise, 14, 0, 6.29); ctx.arc(x + 58, y + 12 + raise, 14, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "rgba(70,62,50,.5)"; ctx.lineWidth = 2;
    for (const fx of [-58, 58]) for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(x + fx + i * 7, y + 2 + raise); ctx.lineTo(x + fx + i * 7, y + 16 + raise); ctx.stroke(); }
    ctx.fillStyle = body; ctx.fillRect(x - 20, y - 68, 40, 32);                       // head
    ctx.strokeStyle = "rgba(70,62,50,.6)"; ctx.strokeRect(x - 20, y - 68, 40, 32);
    ctx.fillStyle = "#6e6455"; ctx.fillRect(x - 25, y - 75, 50, 10);                  // brow slab
    ctx.fillStyle = "#8a7c60";                                                        // crown spikes
    for (const cx of [-16, 0, 16]) { ctx.beginPath(); ctx.moveTo(x + cx - 6, y - 75);
      ctx.lineTo(x + cx, y - 90); ctx.lineTo(x + cx + 6, y - 75); ctx.closePath(); ctx.fill(); }
    const glow = .65 + Math.sin(S.tGlobal * 5) * .35;
    const core = ctx.createRadialGradient(x, y - 14, 2, x, y - 14, 30);
    core.addColorStop(0, `rgba(255,190,90,${.85 * glow})`); core.addColorStop(1, "rgba(255,140,60,0)");
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(x, y - 14, 30, 0, 6.29); ctx.fill();
    ctx.fillStyle = `rgba(255,${Math.round(130 + glow * 80)},60,1)`;
    ctx.beginPath(); ctx.arc(x - 9, y - 52, 4, 0, 6.29); ctx.arc(x + 9, y - 52, 4, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 14, 9 + glow * 2.4, 0, 6.29); ctx.fill();
    ctx.strokeStyle = `rgba(255,160,70,${.5 + glow * .4})`; ctx.lineWidth = 2;        // glowing cracks
    ctx.beginPath(); ctx.moveTo(x - 24, y - 36); ctx.lineTo(x - 8, y - 4); ctx.lineTo(x - 17, y + 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 26, y - 30); ctx.lineTo(x + 14, y - 8); ctx.stroke();
    ctx.fillStyle = "rgba(95,150,90,.85)";
    ctx.beginPath(); ctx.arc(x + 27, y - 36, 8, 0, 6.29); ctx.arc(x - 31, y - 52, 6, 0, 6.29);
    ctx.arc(x + 34, y + 4, 6, 0, 6.29); ctx.fill();
  }
  if (e.hp < e.maxHp) {
    const w = e.kind === "guardian" ? 110 : 42, yy = y - (e.kind === "guardian" ? 146 : 42);
    ctx.fillStyle = "rgba(0,0,0,.55)"; rr(ctx, x - w / 2, yy, w, 7, 3.5); ctx.fill();
    ctx.fillStyle = e.kind === "guardian" ? "#ff9e6d" : "#ff5d73";
    rr(ctx, x - w / 2 + 1, yy + 1, (w - 2) * clamp(e.hp / e.maxHp, 0, 1), 5, 2.5); ctx.fill();
    if (e.kind === "guardian") { ctx.fillStyle = "#fff"; ctx.font = "800 13px system-ui"; ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.lineWidth = 3.4;
      ctx.strokeText("STONE GUARDIAN 石像守卫", x, yy - 7);
      ctx.fillText("STONE GUARDIAN 石像守卫", x, yy - 7); }
  }
}
function drawRoute(ctx, camX, camY) {
  const target = questTarget(); if (!target) return;
  const p = S.player, dx = target.x - p.x, dy = target.y - p.y, d = Math.hypot(dx, dy);
  if (d < 70) return;
  const k = 1 / Math.sqrt(ZOOM);              // dots stay readable zoomed out
  const steps = Math.min(72, Math.floor(d / 44));
  for (let i = 1; i <= steps; i++) {
    const t = i / (steps + 2), wob = Math.sin(t * 9 + S.tGlobal * 2) * 7;
    const x = p.x + dx * t - camX + (-dy / d) * wob, y = p.y + dy * t - camY + (dx / d) * wob;
    if (x < -20 || y < -20 || x > view.w + 20 || y > view.h + 20) continue;
    const pulse = .75 + Math.sin(S.tGlobal * 4 - i * .7) * .25;
    ctx.globalAlpha = (.65 + .35 * (1 - t)) * pulse;
    ctx.fillStyle = "rgba(255,190,80,.35)";
    ctx.beginPath(); ctx.arc(x, y, 13 * k, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.arc(x, y, 6.6 * k, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "rgba(122,72,0,.55)"; ctx.lineWidth = 1.8 * k; ctx.stroke();
    ctx.fillStyle = "#fff6d8";
    ctx.beginPath(); ctx.arc(x - 1.2 * k, y - 1.2 * k, 1.7 * k, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tx = target.x - camX, ty = target.y - camY;
  ctx.fillStyle = "#ffd166"; ctx.strokeStyle = "rgba(90,60,0,.85)"; ctx.lineWidth = 1.8;
  if (tx > 30 && tx < view.w - 30 && ty > 46 && ty < view.h - 30) {
    const bobY = ty - 54 + Math.sin(S.tGlobal * 4) * 5;
    const g = ctx.createRadialGradient(tx, bobY, 2, tx, bobY, 30);
    g.addColorStop(0, "rgba(255,209,102,.55)"); g.addColorStop(1, "rgba(255,209,102,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx, bobY, 30, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.moveTo(tx, bobY + 15); ctx.lineTo(tx - 10, bobY); ctx.lineTo(tx, bobY - 15);
    ctx.lineTo(tx + 10, bobY); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff6d8"; ctx.beginPath(); ctx.arc(tx, bobY, 3.4, 0, 6.29); ctx.fill();
  } else {
    const a = Math.atan2(dy, dx);
    const ex = clamp(tx, 46, view.w - 46), ey = clamp(ty, 56, view.h - 46);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11);
    ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.fillStyle = "#fff"; ctx.font = "800 11.5px system-ui"; ctx.textAlign = "center";
    ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineWidth = 3;
    const label = Math.round(d / TILE) + "m";
    ctx.strokeText(label, ex, ey + 28); ctx.fillText(label, ex, ey + 28);
  }
}


/** Twelve named landmarks. Painted sprite when assets/lm-<kind>.png has
 *  loaded; otherwise a procedural drawing of the same silhouette, so the
 *  valley is complete with or without the art pack. Ground landmarks
 *  (farm rows, bridge deck, dock, stone circle) draw flat underfoot;
 *  standing ones join the y-sort so the hero walks behind them. */
const GROUND_LM = new Set(["farm", "bridge", "dock", "stonecircle"]);
function drawLandmark(ctx, lm, camX, camY) {
  const x = lm.x - camX, y = lm.y - camY, t = S.tGlobal;
  const H = lm.h * lmScale();   // map-icon exaggeration at panorama zoom
  if (x < -340 || y < -380 || x > view.w + 340 || y > view.h + 200) return;
  const img = sprite("lm-" + lm.kind);
  if (img && GROUND_LM.has(lm.kind)) {            // painted ground landmark
    if (lm.kind === "dock") {                     // root ramp melts into the shore
      // Irregular wobbled blob, never a true ellipse: a perfect oval
      // sand/water patch reads as a sticker on the lake.
      const blob = (cx, cy, rx, ry, seed) => {
        ctx.beginPath();
        for (let i = 0; i <= 12; i++) {
          const a = i / 12 * 6.283, w = .78 + hash2(seed + i * 3, seed * 7 - i) * .42;
          const px = cx + Math.cos(a) * rx * w, py = cy + Math.sin(a) * ry * w;
          if (i === 0) ctx.moveTo(px, py);
          else { const pa = (i - .5) / 12 * 6.283;
            ctx.quadraticCurveTo(cx + Math.cos(pa) * rx * 1.04, cy + Math.sin(pa) * ry * 1.04, px, py); }
        }
        ctx.closePath();
      };
      const g = ctx.createRadialGradient(x + 78, y + 14, 4, x + 78, y + 14, 104);
      g.addColorStop(0, "rgba(238,216,166,.7)");
      g.addColorStop(.6, "rgba(226,204,152,.34)");
      g.addColorStop(1, "rgba(226,204,152,0)");
      ctx.fillStyle = g;
      blob(x + 78, y + 14, 98, 54, 5); ctx.fill();
      ctx.fillStyle = "rgba(122,90,56,.9)";      // plank ramp up onto the beach
      ctx.save(); ctx.translate(x + 60, y + 10); ctx.rotate(.10);
      rr(ctx, -8, -16, 92, 32, 6); ctx.fill();
      ctx.strokeStyle = "rgba(60,40,20,.55)"; ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) { ctx.beginPath();
        ctx.moveTo(8 + i * 17, -16); ctx.lineTo(8 + i * 17, 16); ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle = "rgba(255,255,255,.34)"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
      for (const [fa, fb, fr] of [[.3, 1.15, 104], [1.5, 2.25, 92], [2.55, 3.1, 112]]) {
        ctx.beginPath(); ctx.ellipse(x - 30, y + 34, fr, fr * .27, 0, fa, fb); ctx.stroke();
      }
      // The sprite's own painted water was faded to near-transparent in
      // the asset; lay the lake's own texture under the dock instead so
      // hull, posts and shore share one continuous water surface.
      const wimg = sprite("tex-water.jpg");
      if (wimg) {
        let wpat = patternCache.get("dock-water");
        if (!wpat) { wpat = ctx.createPattern(wimg, "repeat"); patternCache.set("dock-water", wpat); }
        if (wpat) {
          wpat.setTransform(new DOMMatrix().translate(-camX, -camY).scale(420 / wimg.naturalWidth));
          ctx.save();
          blob(x - 6, y + 26, H * .8, H * .35, 11); ctx.clip();
          ctx.globalAlpha = .42; ctx.fillStyle = wpat;
          ctx.fillRect(x - H, y - H * .2, H * 2, H);
          ctx.globalAlpha = 1; ctx.restore();
        }
      }
    }
    shadow(ctx, x, y + 8, H * .42, .25);
    drawSprite(ctx, img, x, y + (lm.kind === "farm" ? 46 : 22), H);
    return;
  }
  if (lm.kind === "farm") {                       // tilled rows + crop dots
    for (let r = 0; r < 6; r++) {
      ctx.fillStyle = r % 2 ? "rgba(122,84,48,.55)" : "rgba(146,104,58,.55)";
      rr(ctx, x - 190, y - 118 + r * 34, 380, 24, 9); ctx.fill();
      for (let c = 0; c < 13; c++) {
        const cx = x - 172 + c * 29 + (r % 2) * 12, cy = y - 106 + r * 34;
        ctx.fillStyle = (c + r) % 3 ? "#7cc464" : "#ffd166";
        ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, 6.29); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.5)";
        ctx.beginPath(); ctx.arc(cx - 1.6, cy - 1.8, 1.8, 0, 6.29); ctx.fill();
      }
    }
    if (img) drawSprite(ctx, img, x + 128, y - 96, 120);   // barn at field edge
    return;
  }
  if (lm.kind === "bridge") {                     // arched stone deck over the inlet
    shadow(ctx, x, y + 26, 96, .3);
    ctx.fillStyle = "#8d8574"; rr(ctx, x - 104, y - 26, 208, 40, 16); ctx.fill();
    ctx.fillStyle = "#a79d88"; rr(ctx, x - 104, y - 34, 208, 26, 12); ctx.fill();
    ctx.strokeStyle = "rgba(70,62,50,.55)"; ctx.lineWidth = 2;
    for (let i = -4; i <= 4; i++) { ctx.beginPath();
      ctx.moveTo(x + i * 24, y - 34); ctx.lineTo(x + i * 24, y - 9); ctx.stroke(); }
    ctx.fillStyle = "#6e6455";
    for (const px of [-88, -30, 30, 88]) { rr(ctx, x + px - 7, y - 52, 14, 22, 4); ctx.fill(); }
    ctx.strokeStyle = "#5d3f27"; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x - 96, y - 46); ctx.quadraticCurveTo(x, y - 62, x + 96, y - 46); ctx.stroke();
    if (img) drawSprite(ctx, img, x, y + 6, H);
    return;
  }
  if (lm.kind === "dock") {                       // planks + moored rowboat
    ctx.fillStyle = "#7a5a38"; rr(ctx, x - 96, y - 14, 150, 30, 6); ctx.fill();
    ctx.strokeStyle = "rgba(60,40,20,.6)"; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) { ctx.beginPath();
      ctx.moveTo(x - 88 + i * 26, y - 14); ctx.lineTo(x - 88 + i * 26, y + 16); ctx.stroke(); }
    ctx.fillStyle = "#5d3f27";
    for (const px of [-88, -40, 8, 44]) { ctx.beginPath(); ctx.arc(x + px, y + 18, 5, 0, 6.29); ctx.fill(); }
    const bob = Math.sin(t * 1.6) * 3;
    ctx.fillStyle = "#a65b3e";
    ctx.beginPath(); ctx.moveTo(x - 128, y + 34 + bob); ctx.lineTo(x - 58, y + 34 + bob);
    ctx.lineTo(x - 72, y + 52 + bob); ctx.lineTo(x - 114, y + 52 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#c98a3e"; ctx.fillRect(x - 122, y + 30 + bob, 58, 6);
    if (img) drawSprite(ctx, img, x + 26, y + 4, H);
    return;
  }
  if (lm.kind === "stonecircle") {                // standing stones, rune glow
    const glow = .35 + (1 - daylight()) * .65;
    ctx.strokeStyle = `rgba(150,220,255,${.30 * glow})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, y - 26, 92, 40, 0, 0, 6.29); ctx.stroke();
    for (let i = 0; i < 9; i++) {
      if (i === 4) continue;                      // fallen stone = entrance
      const a = i / 9 * 6.29, sx = x + Math.cos(a) * 92, sy = y - 26 + Math.sin(a) * 40;
      const hh = 44 + hash2(i, 7) * 30;
      shadow(ctx, sx, sy + 4, 15, .7);
      const g = ctx.createLinearGradient(sx - 11, 0, sx + 11, 0);
      g.addColorStop(0, "#b8b0a0"); g.addColorStop(1, "#7d7666");
      ctx.fillStyle = g; rr(ctx, sx - 11, sy - hh, 22, hh, 6); ctx.fill();
      ctx.strokeStyle = "rgba(70,62,50,.5)"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = "rgba(95,150,90,.7)";
      ctx.beginPath(); ctx.arc(sx + 6, sy - hh + 10, 5, 0, 6.29); ctx.fill();
    }
    if (img) drawSprite(ctx, img, x, y + 8, H);
    return;
  }
  shadow(ctx, x, y + 6, H * .34, .9);
  if (img) { drawSprite(ctx, img, x, y, H); }
  else {                                          // procedural silhouettes
    const stone = "#9a8f7a", wood = "#7a5a38", roof = "#c9553e";
    if (lm.kind === "windmill") {
      ctx.fillStyle = "#e8dcc3"; ctx.beginPath();
      ctx.moveTo(x - 34, y); ctx.lineTo(x - 20, y - 128); ctx.lineTo(x + 20, y - 128);
      ctx.lineTo(x + 34, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = roof; ctx.beginPath();
      ctx.moveTo(x - 28, y - 124); ctx.lineTo(x, y - 162); ctx.lineTo(x + 28, y - 124);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = wood; rr(ctx, x - 10, y - 42, 20, 42, 8); ctx.fill();
      ctx.save(); ctx.translate(x, y - 140); ctx.rotate(t * .45);
      ctx.fillStyle = "rgba(246,240,222,.92)";
      for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(13, -62); ctx.lineTo(26, -62);
        ctx.lineTo(9, 0); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = "#5d3f27"; ctx.beginPath(); ctx.arc(x, y - 140, 7, 0, 6.29); ctx.fill();
    } else if (lm.kind === "watermill") {
      ctx.fillStyle = "#e8dcc3"; rr(ctx, x - 52, y - 96, 104, 96, 6); ctx.fill();
      ctx.fillStyle = "#3e7cb1"; ctx.beginPath();
      ctx.moveTo(x - 62, y - 92); ctx.lineTo(x, y - 140); ctx.lineTo(x + 62, y - 92);
      ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(x + 58, y - 44); ctx.rotate(t * 1.1);
      ctx.strokeStyle = wood; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(0, 0, 36, 0, 6.29); ctx.stroke();
      for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -36); ctx.stroke(); }
      ctx.restore();
    } else if (lm.kind === "lighthouse") {
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? "#f2ede0" : "#c9553e";
        const w0 = 30 - i * 2.4, w1 = 30 - (i + 1) * 2.4;
        ctx.beginPath(); ctx.moveTo(x - w0, y - i * 34); ctx.lineTo(x - w1, y - (i + 1) * 34);
        ctx.lineTo(x + w1, y - (i + 1) * 34); ctx.lineTo(x + w0, y - i * 34);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = "#3c4450"; rr(ctx, x - 17, y - 196, 34, 28, 5); ctx.fill();
      ctx.fillStyle = "#ffe29a"; ctx.beginPath(); ctx.arc(x, y - 182, 9, 0, 6.29); ctx.fill();
      ctx.fillStyle = roof; ctx.beginPath();
      ctx.moveTo(x - 22, y - 194); ctx.lineTo(x, y - 222); ctx.lineTo(x + 22, y - 194);
      ctx.closePath(); ctx.fill();
    } else if (lm.kind === "watchtower") {
      ctx.strokeStyle = wood; ctx.lineWidth = 9; ctx.lineCap = "round";
      for (const sx of [-30, 30]) { ctx.beginPath();
        ctx.moveTo(x + sx, y); ctx.lineTo(x + sx * .55, y - 118); ctx.stroke(); }
      ctx.fillStyle = wood; rr(ctx, x - 46, y - 132, 92, 16, 4); ctx.fill();
      ctx.fillStyle = "#e8dcc3"; rr(ctx, x - 36, y - 172, 72, 42, 5); ctx.fill();
      ctx.fillStyle = "#4e9a6b"; ctx.beginPath();
      ctx.moveTo(x - 48, y - 168); ctx.lineTo(x, y - 208); ctx.lineTo(x + 48, y - 168);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffd166"; ctx.fillRect(x - 8, y - 158, 16, 18);
    } else if (lm.kind === "treehouse") {
      ctx.fillStyle = "#6b4a2e"; ctx.beginPath();
      ctx.moveTo(x - 22, y); ctx.quadraticCurveTo(x - 12, y - 110, x - 30, y - 150);
      ctx.lineTo(x + 30, y - 150); ctx.quadraticCurveTo(x + 12, y - 110, x + 22, y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = wood; rr(ctx, x - 44, y - 168, 88, 58, 7); ctx.fill();
      ctx.fillStyle = "#7a5ba6"; ctx.beginPath();
      ctx.moveTo(x - 56, y - 164); ctx.lineTo(x, y - 206); ctx.lineTo(x + 56, y - 164);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffe29a"; ctx.fillRect(x - 26, y - 148, 17, 20); ctx.fillRect(x + 10, y - 148, 17, 20);
      for (const [bx, by, br] of [[-58, -196, 44], [58, -200, 48], [0, -238, 56], [-30, -222, 40], [34, -224, 42]]) {
        ctx.fillStyle = "#3f8a52"; ctx.beginPath(); ctx.arc(x + bx, y + by, br, 0, 6.29); ctx.fill();
        ctx.fillStyle = "rgba(140,220,140,.5)"; ctx.beginPath();
        ctx.arc(x + bx - br * .3, y + by - br * .3, br * .55, 0, 6.29); ctx.fill();
      }
      ctx.strokeStyle = "#5d3f27"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + 34, y - 112); ctx.lineTo(x + 34, y - 30); ctx.stroke();
      for (let i = 0; i < 5; i++) { ctx.beginPath();
        ctx.moveTo(x + 26, y - 100 + i * 16); ctx.lineTo(x + 42, y - 100 + i * 16); ctx.stroke(); }
    } else if (lm.kind === "waterfall") {
      ctx.fillStyle = "#7d828c"; ctx.beginPath();
      ctx.moveTo(x - 78, y); ctx.lineTo(x - 52, y - 178); ctx.lineTo(x + 62, y - 178);
      ctx.lineTo(x + 84, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#9aa0a9"; ctx.beginPath();
      ctx.moveTo(x - 52, y - 178); ctx.lineTo(x + 62, y - 178); ctx.lineTo(x + 30, y - 120);
      ctx.lineTo(x - 30, y - 120); ctx.closePath(); ctx.fill();
      const wg = ctx.createLinearGradient(0, y - 176, 0, y);
      wg.addColorStop(0, "rgba(190,235,255,.95)"); wg.addColorStop(1, "rgba(90,170,230,.85)");
      ctx.fillStyle = wg; rr(ctx, x - 24, y - 176, 48, 176, 12); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 3; ctx.lineCap = "round";
      for (let i = 0; i < 5; i++) {
        const fx = x - 16 + i * 8, off = (t * 260 + i * 47) % 150;
        ctx.beginPath(); ctx.moveTo(fx, y - 168 + off); ctx.lineTo(fx, y - 140 + off); ctx.stroke();
      }
      ctx.fillStyle = "rgba(220,245,255,.8)";
      ctx.beginPath(); ctx.ellipse(x, y + 4, 58, 15, 0, 0, 6.29); ctx.fill();
    } else if (lm.kind === "mine") {
      ctx.fillStyle = "#6e727c"; ctx.beginPath();
      ctx.moveTo(x - 86, y); ctx.lineTo(x - 40, y - 128); ctx.lineTo(x + 44, y - 128);
      ctx.lineTo(x + 88, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#14100c"; ctx.beginPath();
      ctx.moveTo(x - 34, y); ctx.lineTo(x - 34, y - 62);
      ctx.quadraticCurveTo(x, y - 96, x + 34, y - 62); ctx.lineTo(x + 34, y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = wood; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(x - 40, y); ctx.lineTo(x - 40, y - 66);
      ctx.lineTo(x + 40, y - 66); ctx.lineTo(x + 40, y); ctx.stroke();
      ctx.fillStyle = "#ffd166"; ctx.beginPath(); ctx.arc(x + 52, y - 34, 6, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#8a8f99"; rr(ctx, x - 78, y - 22, 40, 22, 4); ctx.fill();
      ctx.fillStyle = "#c9a2ff"; ctx.beginPath(); ctx.arc(x - 58, y - 26, 8, 0, 6.29); ctx.fill();
    } else if (lm.kind === "camp") {
      for (const [tx2, s2, col] of [[-58, 1, "#c98a3e"], [52, .85, "#4e9a6b"]]) {
        ctx.fillStyle = col; ctx.beginPath();
        ctx.moveTo(x + tx2 - 44 * s2, y); ctx.lineTo(x + tx2, y - 72 * s2);
        ctx.lineTo(x + tx2 + 44 * s2, y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(20,14,8,.85)"; ctx.beginPath();
        ctx.moveTo(x + tx2 - 15 * s2, y); ctx.lineTo(x + tx2, y - 44 * s2);
        ctx.lineTo(x + tx2 + 15 * s2, y); ctx.closePath(); ctx.fill();
      }
      const fl = Math.sin(t * 9 + x) * 3;
      ctx.fillStyle = "#ff9e4d"; ctx.beginPath();
      ctx.ellipse(x, y - 16, 13, 20 + fl, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#ffe29a"; ctx.beginPath();
      ctx.ellipse(x, y - 12, 7, 12 + fl * .6, 0, 0, 6.29); ctx.fill();
      ctx.strokeStyle = "#5d3f27"; ctx.lineWidth = 6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x - 22, y + 2); ctx.lineTo(x + 22, y - 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 20, y - 5); ctx.lineTo(x + 20, y + 3); ctx.stroke();
    }
  }
  // Lighthouse beam sweeps the lake at night, sprite or not.
  if (lm.kind === "lighthouse" && daylight() < .45) {
    const a = Math.sin(t * .55) * .9 - 2.2;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const g = ctx.createLinearGradient(x, y - H * .86,
      x + Math.cos(a) * 460, y - H * .86 + Math.sin(a) * 460);
    g.addColorStop(0, "rgba(255,240,190,.34)"); g.addColorStop(1, "rgba(255,240,190,0)");
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(x, y - H * .86);
    ctx.lineTo(x + Math.cos(a - .09) * 460, y - H * .86 + Math.sin(a - .09) * 460);
    ctx.lineTo(x + Math.cos(a + .09) * 460, y - H * .86 + Math.sin(a + .09) * 460);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
}

/** Landmark nameplates that fade in when zoomed out to panorama scale —
 *  the valley reads as a named open world, not anonymous terrain. */
function drawLandmarks(ctx, camX, camY) {
  if (ZOOM > .68) return;
  const a = clamp((.68 - ZOOM) / .22, 0, 1);
  ctx.textAlign = "center";
  // Collect plates first (major places first), then place with collision
  // avoidance: a plate that would overlap an already-placed one shifts
  // down in small steps, and one whose landmark is off-frame is dropped
  // instead of floating at the edge pointing at nothing.
  const plates = [];
  const major = [
    ["✦ Mirror Lake 镜湖", LAKE.x + 2, LAKE.y + 12],
    ["✦ Village of Lumen 卢门村", VILLAGE.x, VILLAGE.y - 12],
    ["✦ Sunken Ruins 沉没遗迹", RUINS.x - 17, RUINS.y + 13],
  ];
  for (const [label, tx, ty] of major)
    plates.push({ label, x: tx * TILE - camX, y: ty * TILE - camY, fs: 15 / ZOOM, major: true });
  if (ZOOM < .5) {
    // Per-landmark label offsets (world px). Ground landmarks (dock,
    // bridge) are wide and low — their painted content sits in the
    // sprite's lower half, so their plates drop well below the sprite
    // top to stay attached to the body instead of floating over water.
    // Lighthouse/camp plates split left/right so the two north-shore
    // labels share the top row without touching; stone circle shifts
    // west so its plate clears Highland Falls.
    const OFF = { lighthouse: [-10, 80], camp: [160, 6], watermill: [-100, 30],
                  waterfall: [-40, -16], windmill: [-96, -4], dock: [0, 34],
                  bridge: [-60, 168], farm: [0, 70], stonecircle: [-140, -60],
                  treehouse: [30, -30], watchtower: [0, -22], mine: [0, -22] };
    for (const lm of landmarks) {
      const [ox, oy] = OFF[lm.kind] || [0, 0];
      plates.push({ label: lm.name, x: lm.x - camX + ox,
        y: lm.y - camY - lm.h * lmScale() - 14 / ZOOM + oy, fs: 10.6 / ZOOM, major: false });
    }
  }
  const placed = [];
  for (const pl of plates) {
    ctx.font = `${pl.major ? 800 : 700} ${pl.fs}px system-ui`;
    const w = ctx.measureText(pl.label).width + (pl.major ? 18 : 11) / ZOOM, h = pl.fs * 1.55;
    if (pl.x < -w || pl.x > view.w + w || pl.y < -120 / ZOOM || pl.y > view.h + 40 / ZOOM) continue;
    pl.x = clamp(pl.x, w / 2 + 8 / ZOOM, view.w - w / 2 - 8 / ZOOM);
    // Collision avoidance tries the anchored spot first, then steps
    // down/up alternately — a plate that only ever shifts down ends up
    // covering its own landmark body.
    const hitsAt = y => placed.some(q => Math.abs(q.x - pl.x) < (q.w + w) / 2 + 6 / ZOOM
      && Math.abs(q.y - y) < (q.h + h) / 2 + 4 / ZOOM);
    let y = -1;
    for (const step of [0, 1, -1, 2, -2, 3, -3]) {
      const cy = clamp(pl.y + step * (h + 6 / ZOOM), 34 / ZOOM, view.h - 24 / ZOOM);
      if (!hitsAt(cy)) { y = cy; break; }
    }
    if (y < 0 || y > view.h - 16) continue;
    placed.push({ x: pl.x, y, w, h });
    ctx.globalAlpha = a * (pl.major ? 1 : .94);
    ctx.fillStyle = pl.major ? "rgba(10,16,34,.62)" : "rgba(10,16,34,.5)";
    rr(ctx, pl.x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
    ctx.strokeStyle = pl.major ? "rgba(255,209,102,.75)" : "rgba(255,255,255,.32)";
    ctx.lineWidth = (pl.major ? 1.4 : 1) / ZOOM; ctx.stroke();
    ctx.fillStyle = pl.major ? "#fff3d6" : "#eef4ff";
    ctx.fillText(pl.label, pl.x, y + pl.fs * .36);
  }
  ctx.globalAlpha = 1;
}

function drawAmbientLife(ctx) {
  const t = S.tGlobal, dl = daylight();
  if (dl > .45 && S.weather === "clear") {
    // Birds gliding across the valley, wings beating
    ctx.strokeStyle = "rgba(40,50,70,.65)"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const speed = 26 + i * 5;
      const bx = ((hash2(i, 61) * (view.w + 400) + t * speed) % (view.w + 400)) - 200;
      const by = 60 + hash2(61, i) * view.h * .34 + Math.sin(t * .9 + i * 2) * 16;
      const flap = Math.sin(t * 7 + i * 1.7) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 11, by + flap); ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 4, bx + 11, by + flap); ctx.stroke();
    }
    // Drifting pollen / seeds catching the light
    for (let i = 0; i < 34; i++) {
      const px = (hash2(i, 71) * view.w + t * (9 + i % 5) + Math.sin(t + i) * 18) % view.w;
      const py = (hash2(71, i) * view.h + Math.cos(t * .7 + i * 2.1) * 22 + view.h) % view.h;
      ctx.fillStyle = `rgba(255,246,200,${.25 + .4 * Math.abs(Math.sin(t * 1.6 + i))})`;
      ctx.beginPath(); ctx.arc(px, py, 1.9, 0, 6.29); ctx.fill();
    }
    // Falling leaves near the treetops
    for (let i = 0; i < 12; i++) {
      const lx = (hash2(i, 81) * view.w + Math.sin(t * 1.3 + i * 3) * 34 + view.w) % view.w;
      const ly = (hash2(81, i) * view.h + t * 26) % view.h;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(t * 2 + i);
      ctx.fillStyle = i % 3 ? "rgba(110,190,90,.75)" : "rgba(240,190,90,.8)";
      ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 2.4, 0, 0, 6.29); ctx.fill(); ctx.restore();
    }
  }
}
function drawWeatherAndGrade(ctx, camX, camY) {
  const dl = daylight(), h = S.time / 60, t = S.tGlobal;
  // Directional sun wash: warm light pouring from the east at dawn,
  // from the west at dusk — the single cheapest "golden hour" trick.
  const dawn = clamp(1 - Math.abs(h - 6.8) / 1.9, 0, 1);
  const dusk = clamp(1 - Math.abs(h - 18.4) / 1.9, 0, 1);
  const golden = Math.max(dawn, dusk);
  if (golden > .02) {
    const fromLeft = dawn > dusk;
    const g = ctx.createLinearGradient(fromLeft ? 0 : view.w, 0, fromLeft ? view.w : 0, view.h * .7);
    g.addColorStop(0, `rgba(255,176,92,${.34 * golden})`);
    g.addColorStop(.55, `rgba(255,150,80,${.13 * golden})`);
    g.addColorStop(1, "rgba(255,140,80,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, view.w, view.h);
    // Soft god-ray streaks
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 4; i++) {
      const rx = (fromLeft ? i * view.w * .3 : view.w - i * view.w * .3) + Math.sin(t * .3 + i) * 24;
      const rg = ctx.createLinearGradient(rx, 0, rx + (fromLeft ? 260 : -260), view.h);
      rg.addColorStop(0, `rgba(255,220,160,${.045 * golden})`); rg.addColorStop(1, "rgba(255,220,160,0)");
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.moveTo(rx, 0); ctx.lineTo(rx + 90, 0);
      ctx.lineTo(rx + (fromLeft ? 350 : -170), view.h); ctx.lineTo(rx + (fromLeft ? 260 : -260), view.h);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  if (dl > .75 && S.weather === "clear") {                    // midday clarity lift
    ctx.fillStyle = "rgba(255,252,230,.05)"; ctx.fillRect(0, 0, view.w, view.h);
  }
  // One colour temperature for sprites + terrain: a warm soft-light wash by
  // day (stronger at golden hour), cooling to blue as night falls, so the
  // hand-painted assets and the procedural ground sit in the same light.
  ctx.save(); ctx.globalCompositeOperation = "soft-light";
  ctx.fillStyle = dl > .25
    ? `rgba(255,${Math.round(196 - golden * 34)},${Math.round(128 - golden * 40)},${.34 + golden * .30})`
    : "rgba(96,128,220,.42)";
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.restore();
  const dark = (1 - dl) * .46;
  if (dark > .01) {
    ctx.fillStyle = `rgba(9,14,46,${dark})`; ctx.fillRect(0, 0, view.w, view.h);
    for (let i = 0; i < 90; i++) {                            // stars
      const sx = hash2(i, 7) * view.w, sy = hash2(3, i) * view.h * .72;
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.globalAlpha = dark * (0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i)));
      const r = hash2(i, 13) > .88 ? 2.6 : 1.7;
      ctx.fillRect(sx, sy, r, r);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighter";                 // warm light pools
    const glow = (x, y, r, a) => { const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, `rgba(255,196,100,${a})`); g.addColorStop(1, "rgba(255,196,100,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill(); };
    for (const tc of torches) glow(tc.x - camX, tc.y - camY - 30, 165, .20 * (1 - dl) + .03);
    for (const pr of props) if (pr.kind === "lamp") glow(pr.x - camX, pr.y - camY - 60, 130, .17 * (1 - dl));
    for (const hs of houses) glow(hs.tx * TILE - camX + 70, hs.ty * TILE - camY + 56, 120, .13 * (1 - dl));
    glow(S.player.x - camX, S.player.y - camY, 170, .09 * (1 - dl));
    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < 30; i++) {                            // fireflies
      const fx = (hash2(i, 21) * view.w + Math.sin(t * .7 + i * 2.4) * 48 + view.w) % view.w;
      const fy = (hash2(21, i) * view.h + Math.cos(t * .9 + i * 1.7) * 36 + view.h) % view.h;
      ctx.fillStyle = "rgba(205,255,155,.95)";
      ctx.globalAlpha = dark * Math.abs(Math.sin(t * 2 + i));
      ctx.beginPath(); ctx.arc(fx, fy, 2.1, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (S.weather === "rain") {
    ctx.fillStyle = "rgba(62,82,122,.18)"; ctx.fillRect(0, 0, view.w, view.h);
    ctx.strokeStyle = "rgba(195,225,255,.55)"; ctx.lineWidth = 1.4; ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < 150; i++) {
      const rx = (hash2(i, 31) * (view.w + 220) + t * 270) % (view.w + 220) - 110;
      const ry = (hash2(31, i) * view.h + t * 640) % view.h;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 16);
    }
    ctx.stroke();
    ctx.strokeStyle = "rgba(220,240,255,.4)"; ctx.lineWidth = 1.2;   // splash rings
    for (let i = 0; i < 26; i++) {
      const ph = (t * 1.4 + hash2(i, 37)) % 1;
      const rx = hash2(i, 37) * view.w, ry = hash2(37, i) * view.h;
      ctx.globalAlpha = (1 - ph) * .7;
      ctx.beginPath(); ctx.ellipse(rx, ry, 3 + ph * 9, (3 + ph * 9) * .4, 0, 0, 6.29); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (S.weather === "fog") {
    for (let i = 0; i < 10; i++) {
      const fx = ((hash2(i, 41) * (view.w + 560) + t * (13 + i * 3)) % (view.w + 560)) - 280;
      const fy = hash2(41, i) * view.h;
      const g = ctx.createRadialGradient(fx, fy, 10, fx, fy, 260);
      g.addColorStop(0, "rgba(228,238,248,.30)"); g.addColorStop(1, "rgba(228,238,248,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, 260, 0, 6.29); ctx.fill();
    }
  }
  if (dl > .6 && S.weather === "clear") {                     // drifting cloud shadows
    for (let i = 0; i < 4; i++) {
      const cx = ((hash2(i, 51) * (view.w + 760) + t * 23) % (view.w + 760)) - 380;
      const cy = hash2(51, i) * view.h;
      const g = ctx.createRadialGradient(cx, cy, 20, cx, cy, 280);
      g.addColorStop(0, "rgba(28,48,38,.13)"); g.addColorStop(1, "rgba(28,48,38,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 280, 0, 6.29); ctx.fill();
    }
  }
  drawAmbientLife(ctx);
  // Cinematic vignette, stronger at night
  const vg = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * .42,
    view.w / 2, view.h / 2, Math.max(view.w, view.h) * .78);
  vg.addColorStop(0, "rgba(4,6,16,0)");
  vg.addColorStop(1, `rgba(4,6,16,${.30 + dark * .35})`);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, view.w, view.h);
}
export function render(ctx) {
  ctx.save(); ctx.scale(ZOOM, ZOOM);
  const shakeX = S.shake ? (Math.random() - .5) * S.shake : 0;
  const shakeY = S.shake ? (Math.random() - .5) * S.shake : 0;
  const camX = clamp(S.cam.x - view.w / 2, 0, Math.max(0, MW * TILE - view.w)) + shakeX;
  const camY = clamp(S.cam.y - view.h / 2, 0, Math.max(0, MH * TILE - view.h)) + shakeY;
  ctx.fillStyle = "#16406e"; ctx.fillRect(0, 0, view.w, view.h);
  drawTiles(ctx, camX, camY);
  for (const lm of landmarks) if (GROUND_LM.has(lm.kind)) drawLandmark(ctx, lm, camX, camY);
  drawRoute(ctx, camX, camY);
  for (const hb of herbSpots) {                               // glowing moon-herbs
    if (hb.taken || ZOOM < .45) continue;
    const x = hb.x - camX, y = hb.y - camY;
    if (x < -44 || y < -44 || x > view.w + 44 || y > view.h + 44) continue;
    const pulse = .6 + Math.sin(S.tGlobal * 3.4 + hb.ph) * .4;
    const g = ctx.createRadialGradient(x, y, 2, x, y, 34);
    g.addColorStop(0, `rgba(155,231,255,${.55 * pulse})`); g.addColorStop(1, "rgba(155,231,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 34, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#7fd8c9"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x, y + 8);
      ctx.quadraticCurveTo(x + i * 8, y - 2, x + i * 10, y - 13 - pulse * 3); ctx.stroke(); }
    ctx.fillStyle = "#e8fbff"; ctx.beginPath(); ctx.arc(x, y - 14 - pulse * 3, 3.6, 0, 6.29); ctx.fill();
    ctx.fillStyle = "rgba(180,240,255,.9)";
    for (let i = 0; i < 3; i++) { const a = S.tGlobal * 2 + hb.ph + i * 2.1;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 13, y - 8 + Math.sin(a) * 6, 1.7, 0, 6.29); ctx.fill(); }
  }
  // Y-sorted world layer: houses and pillars join the sort so characters
  // walk behind roofs and in front of walls correctly.
  const drawables = [];
  houses.forEach((hs, i) => drawables.push({ y: (hs.ty + hs.h) * TILE, fn: () => drawHouse(ctx, hs, camX, camY, i) }));
  // At panorama zoom landmarks are map icons: they draw after the
  // y-sorted layer (below) so tree canopies never swallow a named
  // place's body. At play zoom they join the sort so you can walk
  // behind a tower.
  if (ZOOM >= .55) for (const lm of landmarks) if (!GROUND_LM.has(lm.kind))
    drawables.push({ y: lm.y, fn: () => drawLandmark(ctx, lm, camX, camY) });
  for (const pl of pillars) drawables.push({ y: (pl.ty + 1) * TILE, fn: () => drawPillar(ctx, pl, camX, camY) });
  for (const pr of props) if (pr.y > camY - 90 && pr.y < camY + view.h + 90 && !(ZOOM < .45 && (pr.kind === "mushroom" || pr.kind === "flowerbed" || pr.kind === "fence")))
    drawables.push({ y: pr.y, fn: () => drawProp(ctx, pr, camX, camY) });
  for (const r of rocks) if (r.y > camY - 70 && r.y < camY + view.h + 70)
    drawables.push({ y: r.y, fn: () => { const x = r.x - camX, y = r.y - camY, s = r.s * 1.25;
      shadow(ctx, x, y + 5, 18 * s, .5);
      const rockImg = sprite("rock");
      if (rockImg) { drawSprite(ctx, rockImg, x, y + 8, 54 * s); return; }
      const g = ctx.createLinearGradient(x - 16 * s, y - 20 * s, x + 16 * s, y + 6);
      g.addColorStop(0, "#b4bac4"); g.addColorStop(1, "#7e8592");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x - 17 * s, y + 5); ctx.lineTo(x - 10 * s, y - 13 * s);
      ctx.lineTo(x + 2 * s, y - 21 * s); ctx.lineTo(x + 13 * s, y - 9 * s); ctx.lineTo(x + 17 * s, y + 5);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(60,66,78,.45)"; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.4)";
      ctx.beginPath(); ctx.moveTo(x - 10 * s, y - 13 * s); ctx.lineTo(x + 2 * s, y - 21 * s);
      ctx.lineTo(x + 4 * s, y - 5); ctx.lineTo(x - 4 * s, y - 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(95,150,90,.65)";
      ctx.beginPath(); ctx.arc(x + 10 * s, y - 2, 4.4 * s, 0, 6.29); ctx.fill(); } });
  for (const tr of trees) {
    if (tr.y <= camY - 60 || tr.y >= camY + view.h + 80) continue;
    if (ZOOM < .55 && hash2(tr.x * 3, tr.y * 3) < .45) continue;  // panorama LOD
    drawables.push({ y: tr.y, fn: () => drawTree(ctx, tr, camX, camY) });
  }
  const plates = [];
  S.npcs.forEach((n, i) => drawables.push({ y: n.y, fn: () => {
    // Pip has no dedicated sprite: he borrows the hero's front sprite at
    // child scale with a teal shift, so he matches the painted cast instead
    // of standing out as the one procedural figure.
    const pip = i === 3 && sprite("player-front");
    drawCharacter(ctx, n.x - camX, n.y - camY, { color: n.color, hat: n.hat, ph: n.ph,
      moving: false, face: S.player.x >= n.x ? 1 : -1, scale: i === 3 ? .60 : 1,
      filter: pip ? "hue-rotate(-32deg) saturate(1.18) brightness(1.07)" : null,
      sprite: pip ? "player-front"
        : i < 3 ? (sprite(NPC_SPRITES[i]) ? NPC_SPRITES[i] : "npc") : null });
    if (ZOOM < .68) return;                    // panorama: landmark labels carry it
    plates.push(() => {
    const lift = i === 3 ? 72 : 104;           // Pip is child-scale now
    ctx.font = "700 11.5px system-ui"; ctx.textAlign = "center";
    const w = ctx.measureText(n.name).width + 14;
    ctx.fillStyle = "rgba(8,12,26,.55)"; rr(ctx, n.x - camX - w / 2, n.y - camY - lift, w, 18, 9); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.fillText(n.name, n.x - camX, n.y - camY - lift + 13);
    if (Math.hypot(n.x - S.player.x, n.y - S.player.y) < 74) {
      ctx.fillStyle = "#ffd166"; ctx.font = "800 14px system-ui";
      ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineWidth = 3;
      const ey = n.y - camY - lift - 10 + Math.sin(S.tGlobal * 5) * 2.5;
      ctx.strokeText("E", n.x - camX, ey); ctx.fillText("E", n.x - camX, ey);
    } }); } }));
  if (ZOOM >= .45) for (const e of S.enemies) if (!e.dead) drawables.push({ y: e.y, fn: () => drawEnemy(ctx, e, camX, camY) });
  drawables.push({ y: S.player.y, fn: () => drawPlayer(ctx, camX, camY) });
  drawables.sort((a, b) => a.y - b.y).forEach(d => d.fn());
  if (ZOOM < .55) for (const lm of landmarks) if (!GROUND_LM.has(lm.kind))
    drawLandmark(ctx, lm, camX, camY);   // map-icon layer, above trees
  for (const tc of torches) {                                 // torches with flicker halo
    const x = tc.x - camX, y = tc.y - camY;
    if (x < -60 || y < -80 || x > view.w + 60 || y > view.h + 60) continue;
    shadow(ctx, x, y + 3, 10);
    ctx.fillStyle = "#5d3f27"; ctx.fillRect(x - 3, y - 30, 6, 32);
    ctx.fillStyle = "#3c4450"; rr(ctx, x - 7, y - 40, 14, 12, 3); ctx.fill();
    const fl = Math.sin(S.tGlobal * 11 + tc.x) * 2.2;
    const halo = ctx.createRadialGradient(x, y - 42, 2, x, y - 42, 44);
    halo.addColorStop(0, "rgba(255,190,90,.4)"); halo.addColorStop(1, "rgba(255,190,90,0)");
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y - 42, 44, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ff9e4d";
    ctx.beginPath(); ctx.ellipse(x + fl * .4, y - 44, 7, 12 + fl, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffe29a";
    ctx.beginPath(); ctx.ellipse(x + fl * .4, y - 42, 3.6, 6.5, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#fff8e0";
    ctx.beginPath(); ctx.ellipse(x + fl * .4, y - 40, 1.8, 3.4, 0, 0, 6.29); ctx.fill();
  }
  plates.forEach(fn => fn());
  drawLandmarks(ctx, camX, camY);   // above trees: labels never occluded
  for (const pt of S.particles) {
    ctx.globalAlpha = 1 - pt.t / pt.life; ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x - camX, pt.y - camY, pt.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = "800 16px system-ui"; ctx.textAlign = "center";
  for (const f of S.floaters) {
    ctx.globalAlpha = 1 - f.t / 1.05;
    ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.lineWidth = 3.4;
    ctx.strokeText(f.text, f.x - camX, f.y - camY);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x - camX, f.y - camY);
  }
  ctx.globalAlpha = 1;
  drawWeatherAndGrade(ctx, camX, camY);
  if (S.player.hurt > .25) { ctx.fillStyle = "rgba(255,40,60,.13)"; ctx.fillRect(0, 0, view.w, view.h); }
  if (S.paused) { ctx.fillStyle = "rgba(5,8,18,.45)"; ctx.fillRect(0, 0, view.w, view.h);
    ctx.fillStyle = "#fff"; ctx.font = "800 34px system-ui"; ctx.textAlign = "center";
    ctx.fillText("PAUSED 暂停", view.w / 2, view.h / 2); }
  ctx.restore();
}
/** Minimap: parchment valley, landmarks, quest route and the player arrow. */
export function renderMinimap(mctx, size = 168) {
  const sc = size / MW;
  for (let y = 0; y < MH; y += 2) for (let x = 0; x < MW; x += 2) {
    mctx.fillStyle = mix(TILE_COLORS[tileAt(x, y)][0], TILE_COLORS[tileAt(x, y)][1], .45);
    mctx.fillRect(x * sc, y * sc, sc * 2 + .5, sc * 2 + .5);
  }
  mctx.strokeStyle = "rgba(70,50,25,.55)"; mctx.lineWidth = 3;
  mctx.strokeRect(1.5, 1.5, size - 3, size - 3);
  const dot = (tx, ty, color, r = 3.4) => { mctx.fillStyle = color;
    mctx.beginPath(); mctx.arc(tx * sc, ty * sc, r, 0, 6.29); mctx.fill();
    mctx.strokeStyle = "rgba(0,0,0,.55)"; mctx.lineWidth = 1.1; mctx.stroke(); };
  for (const lm of landmarks) dot(lm.tx, lm.ty, "rgba(255,255,255,.85)", 2.1);
  dot(LAKE.x, LAKE.y, "#7fd4ff", 2.8);
  dot(VILLAGE.x, VILLAGE.y, "#ffd166", 4.2);
  dot(RUINS.x, RUINS.y, "#c9a2ff", 4.2);
  const target = questTarget();
  if (target) {
    mctx.strokeStyle = "rgba(255,209,102,.95)"; mctx.lineWidth = 1.9; mctx.setLineDash([4, 4]);
    mctx.beginPath(); mctx.moveTo(S.player.x / TILE * sc, S.player.y / TILE * sc);
    mctx.lineTo(target.x / TILE * sc, target.y / TILE * sc); mctx.stroke(); mctx.setLineDash([]);
    dot(target.x / TILE, target.y / TILE, "#ff5d73", 3.8 + Math.sin(S.tGlobal * 5) * .8);
  }
  const px = S.player.x / TILE * sc, py = S.player.y / TILE * sc;
  mctx.save(); mctx.translate(px, py); mctx.rotate(S.player.aim);
  mctx.fillStyle = "#ffffff"; mctx.strokeStyle = "#2c5f8a"; mctx.lineWidth = 1.5;
  mctx.beginPath(); mctx.moveTo(7.5, 0); mctx.lineTo(-5.5, -5); mctx.lineTo(-2.6, 0); mctx.lineTo(-5.5, 5);
  mctx.closePath(); mctx.fill(); mctx.stroke(); mctx.restore();
  mctx.font = "800 9.5px system-ui"; mctx.textAlign = "left";
  const label = (text, tx, ty) => {
    mctx.strokeStyle = "rgba(0,0,0,.65)"; mctx.lineWidth = 2.6;
    mctx.strokeText(text, tx * sc + 6, ty * sc + 3);
    mctx.fillStyle = "rgba(255,255,255,.95)"; mctx.fillText(text, tx * sc + 6, ty * sc + 3);
  };
  label("Lumen", VILLAGE.x, VILLAGE.y);
  label("Ruins", RUINS.x, RUINS.y);
  label("Lake", LAKE.x, LAKE.y);
  mctx.textAlign = "center"; mctx.fillStyle="rgba(255,255,255,.95)"; mctx.fillText("N ↑", size - 16, 14);
}

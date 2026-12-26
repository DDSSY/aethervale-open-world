// Living things and moment-to-moment rules: player movement & swordplay,
// NPC wandering and dialog, enemy AI (slime hop, wolf chase, guardian slam),
// gathering, potions, weather and the day/night clock.
import { TILE, VILLAGE, RUINS, WORLD_W, WORLD_H, NPC_DEFS, ENEMY_TYPES, DAY_MINUTES } from "./config.js";
import { S, save } from "./state.js";
import { blockedPx, herbSpots, tileAt } from "./world.js";
import { rng, clamp, dist2 } from "./random.js";
import { axis, mouse } from "./input.js";
import { toast, updateHUD, advanceQuest, gainXP, showDialog, hideDialog, dialogOpen, pickChoice } from "./ui.js";
import { sfx } from "./audio.js";

export function burst(x, y, n, color, sp = 120) {
  for (let i = 0; i < n; i++) {
    const a = rng() * 6.28, v = (.3 + rng() * .7) * sp;
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: .5 + rng() * .6, t: 0, color, r: 2 + rng() * 3 });
  }
}
export const floater = (x, y, text, color = "#fff") => S.floaters.push({ x, y, text, color, t: 0 });

export function makeEnemy(kind, x, y) {
  const b = ENEMY_TYPES[kind];
  return { kind, x, y, vx: 0, vy: 0, hp: b.hp, maxHp: b.hp, sp: b.sp, dmg: b.dmg, xp: b.xp,
           coins: b.coins, r: b.r, color: b.color, aggro: b.aggro,
           ph: rng() * 6.28, atkCd: 0, flash: 0, slam: 0, slamCd: 2.5, dead: false, respawn: 0, hx: x, hy: y };
}
/** Enemies keep off the shoreline: sand and the tiles touching water
 *  are out of bounds for spawns and wandering, so nothing stands
 *  floating on the waterline. */
export function shorePx(x, y) {
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  if (tileAt(tx, ty) <= 2) return true;
  return tileAt(tx + 1, ty) <= 1 || tileAt(tx - 1, ty) <= 1
      || tileAt(tx, ty + 1) <= 1 || tileAt(tx, ty - 1) <= 1;
}
export function spawnWorld() {
  S.npcs = NPC_DEFS.map(d => ({ ...d, x: (VILLAGE.x + d.dx) * TILE, y: (VILLAGE.y + d.dy) * TILE,
    hx: (VILLAGE.x + d.dx) * TILE, hy: (VILLAGE.y + d.dy) * TILE, tx: 0, ty: 0, wait: rng() * 3, ph: rng() * 6.28, line: 0 }));
  S.enemies = [];
  for (let i = 0; i < 26; i++) {
    const a = rng() * 6.28, d = 620 + rng() * 1250;   // never inside the village
    const x = clamp(VILLAGE.x * TILE + Math.cos(a) * d, 80, WORLD_W - 80);
    const y = clamp(VILLAGE.y * TILE + Math.sin(a) * d, 80, WORLD_H - 80);
    if (!blockedPx(x, y) && !shorePx(x, y)) S.enemies.push(makeEnemy("slime", x, y));
  }
  for (let i = 0; i < 12; i++) {
    const x = 200 + rng() * (WORLD_W - 400), y = 200 + rng() * (WORLD_H - 400);
    if (!blockedPx(x, y) && !shorePx(x, y) && dist2(x, y, VILLAGE.x * TILE, VILLAGE.y * TILE) > 700 * 700)
      S.enemies.push(makeEnemy("wolf", x, y));
  }
}
export function spawnGuardian() {
  const g = makeEnemy("guardian", RUINS.x * TILE, (RUINS.y - 1) * TILE);
  S.enemies.push(g); burst(g.x, g.y, 60, "#cbbf9f", 240); S.shake = 14; sfx.slam();
  toast("✦ The Stone Guardian wakes! 石像守卫苏醒了！", 3600);
  return g;
}

/** Where the dotted route and minimap marker should point right now. */
export function questTarget() {
  const p = S.player;
  const nearest = list => { let best = null, bd = 1e18;
    for (const e of list) { const d = dist2(e.x, e.y, p.x, p.y); if (d < bd) { bd = d; best = e; } } return best; };
  if (S.quest === 0) return nearest(herbSpots.filter(h => !h.taken));
  if (S.quest === 1) return nearest(S.enemies.filter(e => !e.dead && e.kind === "slime"));
  if (S.quest === 2) return { x: RUINS.x * TILE, y: RUINS.y * TILE };
  if (S.quest === 3) return S.enemies.find(e => e.kind === "guardian" && !e.dead) || { x: RUINS.x * TILE, y: RUINS.y * TILE };
  if (S.quest === 4) return S.npcs[0];
  return null;
}

/* ---------------- Player actions ---------------- */
export function attack() {
  const p = S.player;
  if (p.swingCd > 0 || S.paused) return;
  p.swing = 1; p.swingCd = .34; sfx.swing();
  const dmg = 13 + p.lv * 4 + (p.atkBonus || 0), reach = 78;   // Bram's sharpening adds up
  for (const e of S.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > reach + e.r) continue;
    let da = Math.atan2(e.y - p.y, e.x - p.x) - p.aim;
    while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) > 1.25 && d > 34) continue;              // sword arc, forgiving up close
    const crit = rng() < .15, hit = Math.round(dmg * (crit ? 1.8 : 1) * (.85 + rng() * .3));
    e.hp -= hit; e.flash = .12;
    e.vx += Math.cos(p.aim) * (e.kind === "guardian" ? 30 : 260);
    e.vy += Math.sin(p.aim) * (e.kind === "guardian" ? 30 : 260);
    floater(e.x, e.y - e.r - 8, (crit ? "CRIT " : "") + hit, crit ? "#ffd166" : "#ffffff");
    burst(e.x, e.y, crit ? 16 : 8, e.color, 150); sfx.hit(); S.hitstop = crit ? .05 : .02;
    if (e.hp <= 0) killEnemy(e);
  }
}
function killEnemy(e) {
  e.dead = true; e.respawn = e.kind === "guardian" ? 0 : 45;
  const p = S.player; p.kills++; p.coins += e.coins;
  floater(e.x, e.y - 26, "+" + e.coins + " 🪙", "#ffd166"); sfx.coin();
  burst(e.x, e.y, e.kind === "guardian" ? 90 : 22, e.color, 220);
  gainXP(e.xp, burst);
  if (e.kind === "slime" && S.quest === 1) advanceQuest();
  if (e.kind === "guardian" && S.quest === 3) { S.shake = 16; advanceQuest(); }
  updateHUD(); save();
}
export function drinkPotion() {
  const p = S.player;
  if (p.potions <= 0) { toast("No potions left! Gather herbs for Mira. 没有药水了"); return; }
  if (p.hp >= p.maxHp) { toast("HP already full 生命已满"); return; }
  p.potions--; p.hp = Math.min(p.maxHp, p.hp + 55);
  floater(p.x, p.y - 30, "+55 HP", "#8ef0c1"); burst(p.x, p.y, 18, "#8ef0c1", 110); sfx.pick(); updateHUD();
}
let dialogNpc = null;
export function chooseDialog(i) { pickChoice(i); }   // keys 1/2, wired in input.js
/** Dialog choices do real things: Mira brews (3 herbs -> potion), Bram
 *  sharpens (+4 damage for 30 coins), Pip gives up his hidden coins once,
 *  Elder Rowan points at the landmarks. Replies stay bilingual. */
function applyChoice(n, choice) {
  const p = S.player;
  if (choice.id === "brew") {
    if (p.herbs < 3) { showDialog(n, ["Bring me 3 moon-herbs first, hero. 先带三株月光草来，英雄。", ""]); return; }
    p.herbs -= 3; p.potions++; sfx.pick(); floater(p.x, p.y - 30, "Potion +1 药水", "#8ef0c1");
  } else if (choice.id === "sharpen") {
    if (p.coins < 30) { showDialog(n, ["30 coins for the whetstone, friend. 磨刀石要 30 金币，朋友。", ""]); return; }
    p.coins -= 30; p.atkBonus = (p.atkBonus || 0) + 4; sfx.coin();
    floater(p.x, p.y - 30, "Damage +4 伤害", "#ffd166");
  } else if (choice.id === "treasure") {
    if (!p.pipTreasure) { p.pipTreasure = true; p.coins += 12; sfx.coin();
      floater(p.x, p.y - 30, "+12 coins 金币", "#ffd166"); }
  }
  showDialog(n, choice.reply);
  updateHUD(); save();
}
export function interact() {
  const p = S.player;
  if (dialogOpen()) { hideDialog(); dialogNpc = null; return; }
  for (const n of S.npcs) {
    if (dist2(n.x, n.y, p.x, p.y) < 74 * 74) {
      dialogNpc = n; sfx.talk();
      if (n.elder && S.quest === 4) {
        showDialog(n, ["You did it. The guardian sleeps, the slimes scatter, and Lumen can breathe again. Hero of Aethervale — that is your name now.",
                       "你做到了。守卫沉睡，史莱姆散去，卢门村又能喘气了。以太谷的英雄——这就是你现在的名字。"]);
        advanceQuest(); return;
      }
      const line = n.lines[n.line % n.lines.length]; n.line++;
      showDialog(n, line, n.choices || [], i => applyChoice(n, n.choices[i]));
      return;
    }
  }
  for (const h of herbSpots) {
    if (!h.taken && dist2(h.x, h.y, p.x, p.y) < 58 * 58) {
      h.taken = true; h.respawn = 120; p.herbs++;
      floater(h.x, h.y - 22, "Moon-herb +1", "#b8f2ff"); burst(h.x, h.y, 14, "#9be7ff", 100); sfx.pick();
      if (S.quest === 0) advanceQuest(); else { updateHUD(); }
      save(); return;
    }
  }
}
function hurtPlayer(dmg, fromX, fromY) {
  const p = S.player;
  if (p.hurt > 0) return;
  p.hp -= dmg; p.hurt = .55; S.shake = Math.max(S.shake, 6); sfx.hurt();
  const a = Math.atan2(p.y - fromY, p.x - fromX);
  p.vx += Math.cos(a) * 240; p.vy += Math.sin(a) * 240;
  floater(p.x, p.y - 30, "-" + dmg, "#ff8fa3"); burst(p.x, p.y, 10, "#ff5d73", 130);
  if (p.hp <= 0) {
    const lost = Math.floor(p.coins * .1); p.coins -= lost;
    p.hp = p.maxHp; p.x = VILLAGE.x * TILE; p.y = (VILLAGE.y + 2) * TILE; p.vx = p.vy = 0;
    toast(`You wake in Lumen. (-${lost} coins) 你在卢门村醒来`, 3800); save();
  }
  updateHUD();
}

/* ---------------- Per-frame update ---------------- */
function moveWithCollision(ent, dt) {
  const nx = ent.x + ent.vx * dt, ny = ent.y + ent.vy * dt;
  if (!blockedPx(nx, ent.y)) ent.x = nx; else ent.vx = 0;
  if (!blockedPx(ent.x, ny)) ent.y = ny; else ent.vy = 0;
  ent.x = clamp(ent.x, 30, WORLD_W - 30); ent.y = clamp(ent.y, 30, WORLD_H - 30);
}
export function update(dt, view) {
  const p = S.player;
  // Clock + weather
  S.time += dt * (24 * 60 / DAY_MINUTES);
  if (S.time >= 24 * 60) { S.time -= 24 * 60; S.day++; toast("Day " + S.day + " begins 第" + S.day + "天"); }
  S.weatherT -= dt;
  if (S.weatherT <= 0) {
    S.weatherT = 55 + rng() * 70;
    const r = rng(); S.weather = r < .55 ? "clear" : r < .82 ? "rain" : "fog";
    if (S.weather === "rain") toast("Rain sweeps the valley 下雨了 — skeletons grow bold");
    if (S.weather === "fog") toast("Fog rolls in 起雾了");
  }
  // Player movement: acceleration + friction, sprint drains stamina
  const a = axis(), len = Math.hypot(a.x, a.y) || 1;
  const sprinting = a.sprint && p.st > 1 && (a.x || a.y);
  const speed = sprinting ? 335 : 205;
  if (a.x || a.y) {
    p.vx += (a.x / len * speed - p.vx) * Math.min(1, dt * 10);
    p.vy += (a.y / len * speed - p.vy) * Math.min(1, dt * 10);
    p.face = a.x ? Math.sign(a.x) : p.face; p.walkPh += dt * (sprinting ? 13 : 9); p.moving = true;
    if (sprinting) p.st = Math.max(0, p.st - dt * 26);
  } else { p.vx *= Math.pow(.0001, dt); p.vy *= Math.pow(.0001, dt); p.moving = false; }
  if (!sprinting) p.st = Math.min(100, p.st + dt * 17);
  moveWithCollision(p, dt);
  p.aim = Math.atan2(mouse.y - view.h / 2, mouse.x - view.w / 2);
  p.swing = Math.max(0, p.swing - dt * 4.2); p.swingCd -= dt; p.hurt -= dt;
  if (mouse.down) attack();
  // Entering the pillar ring wakes the guardian (quest 2 -> 3)
  if (S.quest === 2 && dist2(p.x, p.y, RUINS.x * TILE, RUINS.y * TILE) < 150 * 150) {
    advanceQuest(); spawnGuardian();
  }
  // NPCs amble around home, pause to chat
  for (const n of S.npcs) {
    n.ph += dt * 6;
    if (dialogNpc === n) continue;
    n.wait -= dt;
    if (n.wait <= 0) { n.tx = n.hx + (rng() - .5) * 260; n.ty = n.hy + (rng() - .5) * 200; n.wait = 2.5 + rng() * 3.5; }
    const d = Math.hypot(n.tx - n.x, n.ty - n.y);
    if (d > 8) { const sp = 42; const ox = n.x, oy = n.y;
      n.x += (n.tx - n.x) / d * sp * dt; n.y += (n.ty - n.y) / d * sp * dt;
      if (blockedPx(n.x, n.y)) { n.x = ox; n.y = oy; n.wait = 0; } }
  }
  // Enemies
  const night = S.time < 5.5 * 60 || S.time > 19 * 60;
  for (const e of S.enemies) {
    if (e.dead) { if (e.respawn > 0) { e.respawn -= dt;
      if (e.respawn <= 0) Object.assign(e, makeEnemy(e.kind, e.hx, e.hy)); } continue; }
    e.ph += dt * (e.kind === "slime" ? 7 : 9); e.flash -= dt; e.atkCd -= dt;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    const aggro = e.aggro * (night && e.kind === "wolf" ? 1.45 : 1) * (S.weather === "rain" && e.kind === "wolf" ? 1.25 : 1);
    let mx = 0, my = 0;
    if (d < aggro && d > e.r + 12) { mx = (p.x - e.x) / d; my = (p.y - e.y) / d; }
    else if (e.kind !== "guardian") { mx = Math.sin(e.ph * .37) * .35; my = Math.cos(e.ph * .29) * .35; }
    const hop = e.kind === "slime" ? Math.max(0, Math.sin(e.ph)) : 1;   // slimes move in hops
    e.vx += (mx * e.sp * hop - e.vx) * Math.min(1, dt * 4);
    e.vy += (my * e.sp * hop - e.vy) * Math.min(1, dt * 4);
    const ox = e.x, oy = e.y;
    moveWithCollision(e, dt);
    if (e.kind !== "guardian" && shorePx(e.x, e.y) && d > 90) {
      e.x = ox; e.y = oy; e.vx *= -.4; e.vy *= -.4;   // turn back from the waterline
    }
    if (d < e.r + p.r + 4 && e.atkCd <= 0) { e.atkCd = .85; hurtPlayer(e.dmg, e.x, e.y); }
    if (e.kind === "guardian") {                                        // telegraphed slam
      e.slamCd -= dt;
      if (e.slamCd <= 0 && d < 240) { e.slam = .8; e.slamCd = 3.4; }
      if (e.slam > 0) { e.slam -= dt;
        if (e.slam <= 0) { S.shake = 13; sfx.slam(); burst(e.x, e.y, 36, "#cbbf9f", 260);
          if (Math.hypot(p.x - e.x, p.y - e.y) < 165) hurtPlayer(24, e.x, e.y); } }
    }
  }
  // Herbs regrow, particles & floaters fade
  for (const h of herbSpots) if (h.taken && h.respawn > 0) { h.respawn -= dt; if (h.respawn <= 0) h.taken = false; }
  S.particles = S.particles.filter(pt => (pt.t += dt) < pt.life);
  for (const pt of S.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 190 * dt; }
  S.floaters = S.floaters.filter(f => (f.t += dt) < 1.05);
  for (const f of S.floaters) f.y -= dt * 42;
  // Camera: smooth follow with a little mouse lookahead
  const tx = p.x + (mouse.x - view.w / 2) * .14, ty = p.y + (mouse.y - view.h / 2) * .14;
  S.cam.x += (tx - S.cam.x) * Math.min(1, dt * 5);
  S.cam.y += (ty - S.cam.y) * Math.min(1, dt * 5);
  S.shake = Math.max(0, S.shake - dt * 34);
}

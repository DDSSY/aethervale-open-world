// Shared mutable game state + save/load. Every other module reads/writes here,
// which keeps the import graph acyclic: config/random/world -> state -> rest.
import { TILE, VILLAGE, SAVE_KEY } from "./config.js";
import { herbSpots } from "./world.js";

export const S = {
  started: false, paused: false, shot: null,
  time: 8 * 60, day: 1,                 // minutes into the day
  weather: "clear", weatherT: 70,       // clear | rain | fog, seconds until it may change
  quest: 0, questCount: 0, shake: 0, hitstop: 0, sound: true, tGlobal: 0,
  cam: { x: 0, y: 0 },
  player: null, npcs: [], enemies: [], particles: [], floaters: [], rainDrops: [],
};

export function freshPlayer() {
  return {
    x: VILLAGE.x * TILE, y: (VILLAGE.y + 2) * TILE, vx: 0, vy: 0, r: 15,
    hp: 100, maxHp: 100, st: 100, lv: 1, xp: 0, xpNext: 40,
    coins: 0, herbs: 0, potions: 1, kills: 0, atkBonus: 0, pipTreasure: false,
    face: 1, aim: 0, swing: 0, swingCd: 0, hurt: 0, walkPh: 0, moving: false,
  };
}
S.player = freshPlayer();
S.cam.x = S.player.x; S.cam.y = S.player.y;

export function save() {
  if (!S.started || S.shot) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      p: S.player, quest: S.quest, questCount: S.questCount, time: S.time, day: S.day,
      herbs: herbSpots.map(h => h.taken ? 1 : 0),
    }));
  } catch (e) { /* private mode etc. — the game still plays */ }
}
export function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!s) return false;
    Object.assign(S.player, s.p);
    S.quest = s.quest; S.questCount = s.questCount; S.time = s.time; S.day = s.day;
    if (s.herbs) herbSpots.forEach((h, i) => h.taken = !!s.herbs[i]);
    return true;
  } catch (e) { return false; }
}
export const hasSave = () => { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } };

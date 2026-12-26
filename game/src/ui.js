// DOM HUD: bars, quest panel, toasts and the NPC dialog box.
import { QUESTS } from "./config.js";
import { S, save } from "./state.js";
import { zoneName } from "./world.js";
import { clamp } from "./random.js";
import { sfx } from "./audio.js";
import { sprite } from "./assets.js";

export const $ = id => document.getElementById(id);
let toastTimer = 0;
export function toast(msg, ms = 2600) {
  const t = $("toast"); t.textContent = msg; t.style.opacity = 1;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.style.opacity = 0, ms);
}
export function updateHUD() {
  wireIcons();
  const p = S.player;
  $("hpFill").style.width = clamp(p.hp / p.maxHp * 100, 0, 100) + "%";
  $("stFill").style.width = clamp(p.st, 0, 100) + "%";
  $("xpFill").style.width = clamp(p.xp / p.xpNext * 100, 0, 100) + "%";
  $("hpText").textContent = Math.ceil(p.hp) + " / " + p.maxHp;
  $("xpText").textContent = p.xp + " / " + p.xpNext;
  $("lv").textContent = p.lv; $("coins").textContent = p.coins;
  $("herbs").textContent = p.herbs; $("potions").textContent = p.potions; $("kills").textContent = p.kills;
  $("zone").textContent = zoneName(p.x, p.y);
  const hh = Math.floor(S.time / 60), mm = Math.floor(S.time % 60);
  const icon = S.weather === "rain" ? "☂" : S.weather === "fog" ? "≋" : (hh >= 6 && hh < 18 ? "☀" : "☾");
  $("clock").textContent = `${icon} Day ${S.day} · ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`
    + (S.weather !== "clear" ? " · " + S.weather : "");
}
export function updateQuestUI() {
  const q = QUESTS[S.quest];
  $("questTitle").textContent = q.title;
  $("questDesc").textContent = q.desc;
  $("questProg").textContent = q.goal
    ? "Progress 进度: " + Math.min(S.questCount, q.goal) + " / " + q.goal
    : "✦ Explore freely 自由探索";
}
// Dialog: painted portrait (assets/portrait-*.png, emoji fallback), bilingual
// line, and up to two clickable choices with real effects (see entities.js).
// Keys 1/2 pick a choice; E or a click on the frame closes.
let choiceCb = null;
export function showDialog(npc, line, choices = [], onChoice = null) {
  $("dialogName").textContent = npc.name;
  $("dialogRole").textContent = npc.role || "";
  $("dialogText").textContent = line[0];
  $("dialogCn").textContent = line[1] || "";
  const img = sprite(npc.portrait), el = $("dialogImg");
  if (img) { el.src = img.src; el.style.display = "block"; $("dialogFace").style.display = "none"; }
  else { el.style.display = "none"; $("dialogFace").style.display = "block";
         $("dialogFace").textContent = npc.elder ? "🧙" : "✦"; }
  const box = $("dialogChoices"); box.innerHTML = ""; choiceCb = onChoice;
  choices.forEach((c, i) => {
    const b = document.createElement("button");
    b.className = "choiceBtn"; b.innerHTML = `<b>${i + 1}</b>${c.label}`;
    b.addEventListener("click", ev => { ev.stopPropagation(); pickChoice(i); });
    box.appendChild(b);
  });
  $("dialog").style.display = "block";
}
export function pickChoice(i) { if (choiceCb) { const cb = choiceCb; choiceCb = null; cb(i); } }
export function hideDialog() { $("dialog").style.display = "none"; choiceCb = null; }
/** HUD icons appear only when their PNG asset actually loaded (no 404s). */
let iconsWired = false;
export function wireIcons() {
  if (iconsWired) return;
  let all = true;
  document.querySelectorAll("img[data-icon]").forEach(el => {
    const img = sprite(el.dataset.icon);
    if (img) { el.src = img.src; el.style.display = "inline-block"; } else all = false;
  });
  iconsWired = all;
}
export const dialogOpen = () => $("dialog").style.display === "block";

/** Advance the main quest; on completion, chain rewards and announce the next step. */
export function advanceQuest(n = 1) {
  const q = QUESTS[S.quest];
  if (!q.goal) return;
  S.questCount += n;
  if (S.questCount >= q.goal) {
    S.quest++; S.questCount = 0;
    sfx.quest();
    if (S.quest === 1) { S.player.potions++; toast("Mira brewed you a potion! Press Q. 米拉给了你一瓶药水", 3600); }
    else if (S.quest === 5) { S.player.coins += 100; toast("✦ +100 coins — Hero of Aethervale! 以太谷的英雄", 4200); }
    else toast("✦ Quest complete! New: " + QUESTS[S.quest].title, 3600);
    save();
  }
  updateQuestUI(); updateHUD();
}
export function gainXP(n, burst) {
  const p = S.player; p.xp += n;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext; p.lv++; p.xpNext = Math.round(p.xpNext * 1.55);
    p.maxHp += 14; p.hp = p.maxHp;
    toast("⬆ LEVEL UP! Lv " + p.lv + " 升级！生命回满", 3200); sfx.level();
    if (burst) burst(p.x, p.y, 30, "#ffd166", 170);
  }
  updateHUD();
}

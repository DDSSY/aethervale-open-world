// Screenshot scenes (?shot=cover|village|lake|ruins|battle). Each stages the
// REAL game state — same world gen, same renderer, same HUD — at a
// photogenic moment and a deliberately different camera scale:
// cover = dawn panorama of the whole valley (lake, village, ruins, roads
// and the golden quest route in one frame), village = close morning in
// Lumen with the cast, lake = rainy dusk gathering, ruins = night guardian
// fight up close.
import { TILE, VILLAGE, RUINS, LAKE } from "./config.js";
import { S } from "./state.js";
import { spawnGuardian, burst } from "./entities.js";
import { updateHUD, updateQuestUI, toast, showDialog } from "./ui.js";
import { herbSpots } from "./world.js";
import { setZoom } from "./render.js";

export function stageShot(name) {
  S.shot = name; S.started = true;
  const p = S.player;
  const place = (tx, ty) => { p.x = tx * TILE; p.y = ty * TILE; S.cam.x = p.x; S.cam.y = p.y; };
  if (name === "lake") {
    setZoom(.80);                            // wider: lake + shore + forest
    S.time = 18.15 * 60; S.weather = "rain"; S.quest = 0; S.questCount = 3;
    p.lv = 2; p.coins = 34; p.herbs = 3; p.potions = 2; p.aim = -.42; p.face = 1;
    p.moving = true; p.walkPh = 1.4;
    place(55.6, 49.5);
    S.cam.x = p.x + 150; S.cam.y = p.y - 60;   // lake fills the left, shore + reeds in frame
    toast("Moon-herb +1 · 3 / 5", 60000);
  } else if (name === "ruins") {
    setZoom(1.05);                           // close: guardian fills the frame
    S.time = 20.7 * 60; S.weather = "clear"; S.quest = 3; S.questCount = 0;
    p.lv = 5; p.hp = 72; p.maxHp = 156; p.coins = 148; p.herbs = 9; p.potions = 2; p.kills = 17;
    p.aim = -1.2; p.face = 1; p.swing = .55;
    place(RUINS.x - 1, RUINS.y + 5.6);
    S.cam.y = p.y - 104;  // guardian + nameplate fully in frame
    const g = spawnGuardian(); g.y += 122; g.hp = 218; g.slam = .45; g.slamCd = 9;
    burst(g.x - 60, g.y + 30, 26, "#ffd166", 200);
    toast("✦ The Stone Guardian wakes! 石像守卫苏醒了！", 60000);
  } else if (name === "battle") {
    setZoom(1.15);
    S.time = 16.35 * 60; S.weather = "clear"; S.quest = 1; S.questCount = 4;
    p.lv = 3; p.hp = 96; p.maxHp = 128; p.coins = 67; p.herbs = 5; p.potions = 2; p.kills = 9;
    p.aim = -.35; p.face = 1; p.swing = .6; p.moving = true; p.walkPh = 2.2;
    place(VILLAGE.x + 17, VILLAGE.y - 12);
    S.cam.x = p.x + 130; S.cam.y = p.y - 40;   // meadow fills frame, village out
    // Pull a slime pack into frame, mid-fight
    let i = 0;
    for (const e of S.enemies) {
      if (e.kind !== "slime" || i >= 5) continue;
      e.x = p.x + [95, 150, 60, 185, -120][i]; e.y = p.y + [-40, 30, 85, -95, 40][i];
      e.hp = [14, 26, 8, 26, 20][i]; e.flash = i === 0 ? .1 : 0; i++;
    }
    burst(p.x + 80, p.y - 30, 22, "#5fd68a", 180);
    toast("Slimes defeated 4 / 5 · 史莱姆 4/5", 60000);
  } else if (name === "village") {           // close morning in Lumen
    setZoom(1.04);
    S.time = 7.05 * 60; S.weather = "clear"; S.quest = 0; S.questCount = 2;
    p.lv = 2; p.coins = 41; p.herbs = 2; p.potions = 2; p.aim = -2.2; p.face = -1;
    p.moving = true; p.walkPh = 2.6;
    place(VILLAGE.x + 2.2, VILLAGE.y + 4.4);
    S.cam.x = p.x - 196; S.cam.y = p.y - 172;   // pull back: village + roads + forest edge
    // Stage one glowing herb south-west of the plaza so the golden route
    // visibly threads through the village toward it in the frame.
    for (const h of herbSpots) h.taken = true;
    const staged = herbSpots[0];
    staged.x = (VILLAGE.x - 8.5) * TILE; staged.y = (VILLAGE.y + 6.5) * TILE; staged.taken = false;
    toast("✦ Follow the golden route to the moon-herbs 跟着金色路线走", 60000);
  } else if (name === "dialog") {           // village morning, talking to Mira:
    // portrait dialog with bilingual line + real choices over the living
    // village — proves cast, dialog system and quest UI in one frame.
    setZoom(1.04);
    S.time = 8.4 * 60; S.weather = "clear"; S.quest = 0; S.questCount = 3;
    p.lv = 2; p.coins = 41; p.herbs = 3; p.potions = 1; p.aim = -2.6; p.face = -1;
    const mira = S.npcs[1];
    mira.x = (VILLAGE.x - 1.4) * TILE; mira.y = (VILLAGE.y + 2.6) * TILE;
    S.npcs[0].x = (VILLAGE.x + 2.4) * TILE; S.npcs[0].y = (VILLAGE.y + .4) * TILE;
    S.npcs[2].x = (VILLAGE.x + 4.6) * TILE; S.npcs[2].y = (VILLAGE.y + 3.4) * TILE;
    // Pip stands on the open path south-west of the player — clear of
    // the house at village(-7,+3), whose roof used to swallow him
    // whole (nameplate floating on tiles, child invisible).
    S.npcs[3].x = (VILLAGE.x - 2.6) * TILE; S.npcs[3].y = (VILLAGE.y + 5.8) * TILE;
    place(VILLAGE.x - .2, VILLAGE.y + 3.6);
    S.cam.x = p.x - 60; S.cam.y = p.y + 96;   // cast fully above the dialog box
    for (const e of S.enemies) { e.x += 2600; e.y -= 1800; }  // no slime photobomb
    showDialog(mira, mira.lines[0], mira.choices, () => {});
  } else if (name === "pip") {              // Pip's dialog (child portrait check)
    setZoom(1.04);
    S.time = 8.4 * 60; S.weather = "clear"; S.quest = 0; S.questCount = 3;
    p.lv = 2; p.coins = 41; p.herbs = 3; p.potions = 1; p.face = -1;
    const pip = S.npcs[3];
    pip.x = (VILLAGE.x - 1.4) * TILE; pip.y = (VILLAGE.y + 2.6) * TILE;
    place(VILLAGE.x - .2, VILLAGE.y + 3.6);
    S.cam.x = p.x - 60; S.cam.y = p.y + 96;
    for (const e of S.enemies) { e.x += 2600; e.y -= 1800; }
    showDialog(pip, pip.lines[0], pip.choices, () => {});
  } else { // cover: dawn panorama — Mirror Lake west, Lumen village centre,
    // Sunken Ruins north-east, dirt roads stitching them together and the
    // golden quest route running village -> ruins across the whole frame.
    setZoom(.28);
    S.time = 7.3 * 60; S.weather = "clear"; S.quest = 2; S.questCount = 0;
    p.lv = 3; p.coins = 67; p.herbs = 5; p.potions = 2; p.kills = 9;
    p.aim = -.7; p.face = 1; p.moving = true; p.walkPh = 2.6;
    place(VILLAGE.x + 1, VILLAGE.y + 3);
    // All twelve landmarks now live inside this frame: lighthouse/camp
    // north-west, dock/bridge/watermill/windmill down the lake road,
    // village centre, watchtower + ruins north-east, treehouse/farm/
    // stone circle/falls/mine across the south and east. Panorama
    // map-icon scaling (render.js lmScale) keeps every body readable.
    S.cam.x = 75 * TILE; S.cam.y = 62.6 * TILE;   // headroom for the top-row nameplates
  }
  document.getElementById("start").style.display = "none";
  updateQuestUI(); updateHUD();
}

// AETHERVALE boot + main loop. Fixed-timestep simulation, render every frame.
import { S, freshPlayer, save, loadSave, hasSave } from "./state.js";
import { spawnWorld, update, attack, interact, drinkPotion, chooseDialog } from "./entities.js";
import { render, renderMinimap, setView, ZOOM } from "./render.js";
import { bindInput } from "./input.js";
import { $, updateHUD, updateQuestUI, toast, hideDialog } from "./ui.js";
import { stageShot } from "./shots.js";
import { herbSpots } from "./world.js";
import { sprite, assetsReady } from "./assets.js";

const canvas = $("game"), ctx = canvas.getContext("2d");
const mini = $("minimap"), mctx = mini.getContext("2d");
let W = 0, H = 0;
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  setView(W / ZOOM, H / ZOOM);
}
addEventListener("resize", resize); resize();

function newGame(continueSave) {
  S.player = freshPlayer();
  S.quest = 0; S.questCount = 0; S.time = 8 * 60; S.day = 1; S.weather = "clear";
  S.particles = []; S.floaters = [];
  herbSpots.forEach(h => { h.taken = false; h.respawn = 0; });
  spawnWorld();
  if (continueSave) loadSave();
  S.cam.x = S.player.x; S.cam.y = S.player.y;
  S.started = true; S.paused = false;
  $("start").style.display = "none"; hideDialog();
  updateQuestUI(); updateHUD();
  toast(continueSave ? "↩ Welcome back to Aethervale 欢迎回来"
                     : "✦ Talk to Mira, then follow the golden route 先和米拉聊聊", 4200);
}
$("btnNew").addEventListener("click", () => newGame(false));
$("btnContinue").addEventListener("click", () => newGame(true));
if (hasSave()) $("btnContinue").style.display = "inline-block";
bindInput(canvas, { attack, interact, potion: drinkPotion, choose: chooseDialog });
setInterval(save, 4000);
addEventListener("beforeunload", save);

// Attract mode behind the title screen: the living valley, slowly panning.
spawnWorld(); updateQuestUI(); updateHUD();
const shot = new URLSearchParams(location.search).get("shot");
if (shot) assetsReady.then(() => stageShot(shot));

// Optional title art (game/assets/title.jpg) behind the start card.
const titleTimer = setInterval(() => {
  const img = sprite("title.jpg");
  if (img) { $("start").style.background =
    `linear-gradient(180deg,rgba(5,8,18,.06) 40%,rgba(5,8,18,.34) 72%,rgba(5,8,18,.72)), url(${img.src}) center 38%/cover`;
    clearInterval(titleTimer); }
}, 400);
setTimeout(() => clearInterval(titleTimer), 6000);

let last = performance.now(), acc = 0, hudT = 0;
const STEP = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(.1, (now - last) / 1000); last = now;
  S.tGlobal += dt;
  if (S.hitstop > 0) { S.hitstop -= dt; dt *= .12; }        // impact freeze-frame
  if (!S.started) {                                          // title-screen pan
    S.cam.x += Math.sin(S.tGlobal * .11) * 26 * dt;
    S.cam.y += Math.cos(S.tGlobal * .09) * 18 * dt;
    S.time = 9.2 * 60 + Math.sin(S.tGlobal * .05) * 40;
  } else if (!S.paused) {
    acc += dt;
    while (acc >= STEP) { if (!S.shot) update(STEP, { w: W / ZOOM, h: H / ZOOM }); acc -= STEP; }
  }
  render(ctx);
  renderMinimap(mctx, 168);
  hudT -= dt;
  if (hudT <= 0) { hudT = .25; if (S.started) updateHUD(); }
}
requestAnimationFrame(frame);

// Keyboard + mouse. Actions are injected by main.js to avoid import cycles.
import { S } from "./state.js";
import { toast } from "./ui.js";
import { ZOOM, setZoom } from "./render.js";

export const keys = {};
export const mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false };

export function bindInput(canvas, actions) {
  addEventListener("keydown", e => {
    keys[e.code] = true;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    if (!S.started) return;
    if (e.code === "Space") actions.attack();
    if (e.code === "KeyE") actions.interact();
    if (e.code === "Digit1") actions.choose(0);
    if (e.code === "Digit2") actions.choose(1);
    if (e.code === "KeyQ") actions.potion();
    if (e.code === "KeyM") { S.sound = !S.sound; toast(S.sound ? "Sound on" : "Sound off"); }
    if (e.code === "Escape") { S.paused = !S.paused; toast(S.paused ? "Paused — Esc to resume 暂停" : "▶ Resumed"); }
  });
  addEventListener("keyup", e => keys[e.code] = false);
  canvas.addEventListener("mousemove", e => { mouse.x = e.clientX; mouse.y = e.clientY; });
  // Wheel: pull back to a labelled valley panorama, or push in for detail.
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    if (S.started && !S.shot) setZoom(ZOOM * (e.deltaY > 0 ? .9 : 1.11));
  }, { passive: false });
  canvas.addEventListener("mousedown", () => { mouse.down = true; if (S.started && !S.paused) actions.attack(); });
  addEventListener("mouseup", () => mouse.down = false);
  document.getElementById("dialog").addEventListener("click", () => actions.interact());
}
export const axis = () => ({
  x: (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0),
  y: (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0),
  sprint: !!(keys.ShiftLeft || keys.ShiftRight),
});

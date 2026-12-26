// Tiny WebAudio synth: no audio files, just shaped blips for hits, pickups and fanfares.
import { S } from "./state.js";
let AC = null;
export function beep(freq, dur = .09, type = "sine", vol = .05, slideTo = null) {
  if (!S.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === "suspended") AC.resume();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, AC.currentTime + dur);
    g.gain.setValueAtTime(vol, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + dur);
    o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
  } catch (e) { /* audio is decoration, never fatal */ }
}
export const sfx = {
  swing: () => beep(620, .08, "sawtooth", .018, 220),
  hit:   () => beep(180, .1, "square", .04, 90),
  hurt:  () => beep(140, .16, "square", .05, 70),
  pick:  () => { beep(920, .09, "triangle", .05); setTimeout(() => beep(1380, .12, "triangle", .05), 70); },
  coin:  () => beep(1560, .07, "triangle", .035),
  level: () => { beep(660, .14, "triangle", .06); setTimeout(() => beep(990, .22, "triangle", .06), 120); },
  quest: () => { beep(880, .16, "triangle", .06); setTimeout(() => beep(1320, .22, "triangle", .06), 130); },
  talk:  () => beep(520, .06, "sine", .03),
  slam:  () => beep(70, .3, "sine", .09, 40),
};

// Optional hand-made / AI-generated sprite assets (game/assets/*.png).
// The game is fully playable with zero assets: every sprite drawn from an
// image has a procedural fallback in render.js, used until (and unless)
// the matching PNG loads. Drop a file in, refresh, it appears — no code
// changes. See game/assets/README.md for names, sizes and anchors.
const NAMES = [
  "player", "player-front", "player-back", "player-left", "player-right",
  "npc", "npc-elder", "npc-mira", "npc-bram",
  "house", "house-1", "house-2", "house-3", "house-4", "house-5", "house-6",
  "tree-oak", "tree-pine", "tree-cherry", "rock", "bush-berry", "mushroom",
  "signpost", "well", "campfire",
  "slime", "slime-small", "slime-large", "skeleton", "guardian",
  "tex-grass.jpg", "tex-dirt.jpg", "tex-water.jpg", "tex-stone.jpg", "title.jpg",
  // v5 landmarks (world.js places them; render.js draws sprite or fallback)
  "lm-windmill", "lm-bridge", "lm-waterfall", "lm-watchtower", "lm-farm",
  "lm-dock", "lm-mine", "lm-camp", "lm-watermill", "lm-treehouse",
  "lm-lighthouse", "lm-stonecircle",
  // v5 dialog portraits + HUD icons
  "portrait-elder", "portrait-mira", "portrait-bram", "portrait-pip",
  "icon-sword", "icon-shield", "icon-potion", "icon-coin", "icon-herb",
  "icon-map", "icon-compass", "icon-heart", "icon-bolt", "icon-star",
  "icon-key", "icon-rod", "icon-pick", "icon-bow",
];
const images = new Map();

let settled = 0;
for (const name of NAMES) {
  const img = new Image();
  img.onload = () => { images.set(name, img);
    // Decode now, not at first paint: otherwise DOM portraits/icons can
    // still be blank in a screenshot taken right after staging.
    img.decode().catch(() => {}).finally(() => settled++); };
  img.onerror = () => settled++;   // missing asset: procedural fallback stays
  img.src = `assets/${name.includes(".") ? name : name + ".png"}`;
}

/** Loaded sprite image for `name`, or null when absent/still loading. */
export function sprite(name) {
  const img = images.get(name);
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

/** Draw a sprite anchored bottom-center at (x, y) with the given height.
 *  flip mirrors horizontally (side-facing sprites walking the other way). */
export function drawSprite(ctx, img, x, y, height, flip = false) {
  const w = height * (img.naturalWidth / img.naturalHeight);
  if (flip) {
    ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1);
    ctx.drawImage(img, -w / 2, y - height, w, height); ctx.restore();
  } else ctx.drawImage(img, x - w / 2, y - height, w, height);
  return w;
}

/** Resolves when every sprite has loaded or failed (for screenshot staging). */
export const assetsReady = new Promise(res => {
  const t0 = Date.now();
  const tick = () => (settled >= NAMES.length || Date.now() - t0 > 9000)
    ? res() : setTimeout(tick, 60);
  tick();
});

# Sprite assets

Hand-painted PNG sprites sliced from one AI-generated asset sheet (Gemini),
white background removed and edges de-fringed in code. The game uses them
automatically; any missing file falls back to the built-in procedural
drawing, so the game is complete with this folder empty. Sprites are
anchored **bottom-center** (feet / trunk base / house base at the bottom
edge, horizontally centered).

| File | Used for |
|---|---|
| `player-front/back/left/right.png` | hero, four directions (by aim) |
| `player.png` | hero fallback (= front) |
| `npc-elder.png` / `npc-mira.png` / `npc-bram.png` | named villagers |
| `npc.png` | villager fallback (= Mira) |
| `house-1.png` … `house-6.png` | village houses, one roof colour each |
| `house.png` | house fallback (= house-1) |
| `tree-pine.png` / `tree-oak.png` / `tree-cherry.png` | trees |
| `rock.png` / `bush-berry.png` / `mushroom.png` | highland rocks, berry bushes, glowing mushrooms |
| `signpost.png` / `well.png` / `campfire.png` | village props |
| `slime-small.png` / `slime.png` / `slime-large.png` | slime size variants |
| `skeleton.png` | skeleton warrior (the night hunter) |
| `guardian.png` | Stone Guardian boss |
| `tex-grass.jpg` / `tex-dirt.jpg` / `tex-water.jpg` / `tex-stone.jpg` | seamless ground textures, pattern-filled in world space |
| `title.jpg` | title-screen backdrop |

Rules note: screenshots submitted with the game must be real renders of the
game itself — asset images are fine as in-game sprites that the game draws,
never as stand-ins for screenshots.

## v5 additions

Landmarks (bottom-center anchor, heights in world.js): `lm-windmill.png`,
`lm-bridge.png`, `lm-waterfall.png`, `lm-watchtower.png`, `lm-farm.png`
(barn at the field edge; crop rows are code-drawn), `lm-dock.png`,
`lm-mine.png`, `lm-camp.png`, `lm-watermill.png`, `lm-treehouse.png`,
`lm-lighthouse.png`, `lm-stonecircle.png`. Each has a procedural fallback
drawing of the same silhouette in `render.js`.

Dialog portraits (square, face fills frame): `portrait-elder.png`,
`portrait-mira.png`, `portrait-bram.png`, `portrait-pip.png`.
HUD icons (small, transparent): `icon-sword/shield/potion/coin/herb/map/
compass/heart/bolt/star/key/rod/pick/bow.png` — coin, herb, potion and
sword wire into the HUD automatically when present.

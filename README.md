![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)
![rank](https://make.fun/badge/best-open-world-game-20261224-0000/DDSSY/aethervale-open-world/rank.svg)
![reward](https://make.fun/badge/best-open-world-game-20261224-0000/DDSSY/aethervale-open-world/reward.svg)

[make.fun bounty](https://make.fun/bounty/best-open-world-game-20261224-0000)

# AETHERVALE — a tiny open world

A complete, original open-world action RPG that runs from static files in
desktop Chrome — no build step, no network, no downloads.

**The idea in one line:** one seed grows a whole named valley — Mirror
Lake, the village of Lumen, the Sunken Ruins and twelve smaller landmarks
stitched together by dirt roads — and a five-step quest chain teaches you
to gather, fight, explore and face the boss before the valley opens into
free roam. Scroll the mouse wheel and the camera pulls back to a labelled
panorama of the entire world; push in and you are back at sword level.

Entry for the make.fun bounty **"Make the best open world game"**
(`best-open-world-game-20261224-0000`).

## Play

```bash
node serve.ts            # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static HTTP server. Keyboard + mouse.

| Input | Action |
|---|---|
| WASD / arrows | Move |
| Shift | Sprint (drains stamina) |
| Mouse aim + click, or Space | Sword swing (arc, knockback, crits, hit-stop) |
| E | Talk to NPCs / gather moon-herbs |
| 1 / 2 | Pick a dialog choice |
| Q | Drink a potion |
| M | Toggle sound |
| Mouse wheel | Zoom: labelled valley panorama ↔ close-up |
| Esc | Pause |

## The world

One seed (`20261227`) generates a 150×150-tile valley (6000×6000 px) from
fbm-noise terrain with an island falloff: Mirror Lake carved into the west,
pinewood grown in groves (a second noise field decides where woods thicken
and clearings open), meadows, grey highlands in the south-east, the village
of Lumen, and the Sunken Ruins with their broken pillar ring. Winding dirt
roads connect everything; a dotted golden route and a live minimap (landmark
dots, labels, quest marker) always point to the current objective.

**Fifteen named places** — every one a real destination with a bilingual
nameplate at panorama zoom and a zone name when you arrive:

- **Village of Lumen 卢门村** — 8 houses, plaza, well, lamps, signpost,
  and the four villagers below
- **Mirror Lake 镜湖** — reed shores, lily pads, breathing foam
- **Sunken Ruins 沉没遗迹** — pillar ring, glowing runes, the Guardian
- **Old Windmill 老风车** · **Sunfield Farm 阳光农场** (tilled crop rows) ·
  **Stone Bridge 石桥** over the lake inlet · **Watermill 水磨坊** ·
  **Mirror Dock 镜湖码头** with a moored rowboat · **Lake Lighthouse
  湖畔灯塔** (its beam sweeps the water at night) · **Pinewood Camp
  松林营地** · **Great Treehouse 巨树树屋** · **Hill Watchtower
  山丘瞭望塔** · **Stone Circle 石圈** · **Highland Falls 高地瀑布** ·
  **Grey Mine 灰岩矿洞**

## The cast

Four named villagers wander Lumen, each with a painted portrait, bilingual
dialog (English + Chinese) and two choices that do real things:

- **Elder Rowan 罗文长老** — lore of the valley, and the quest's beginning
  and end
- **Mira the Herbalist 草药师米拉** — brews a potion for 3 moon-herbs
- **Bram the Smith 铁匠布拉姆** — sharpens your sword (+4 damage, 30 coins)
- **Pip 小皮普** — future explorer; talk him out of his hidden 12 coins

## Systems

- **Main quest chain:** gather 5 moon-herbs for Mira → defeat 5 meadow
  slimes → follow the road north-east to the ruins → wake and defeat the
  Stone Guardian (telegraphed slam rings) → return to Elder Rowan → free
  roam
- **Combat:** mouse-aimed sword arc with knockback, 15% crits, hit-stop,
  damage numbers; hopping slimes, skeleton warriors that hunt harder at
  night and in rain, a boss slam you must dodge
- **Progression:** HP / stamina / XP and levels, coins, herbs, potions,
  kills, permanent sword upgrades; enemies and herbs respawn; death wakes
  you in Lumen
- **Living valley:** 6-minute day/night cycle with dawn/dusk golden-hour
  washes, long sun shadows, stars, fireflies, torch/lantern/window glow,
  drifting cloud shadows, birds, pollen, falling leaves; rotating weather
  — clear, rain (splash rings, bolder skeletons) and fog
- **Save:** autosave to `localStorage` with a Continue button; sound is a
  tiny WebAudio synth, there are no audio files

## Art

Hand-painted sprite sheets (hero in four directions, villagers, six houses,
trees, enemies, twelve landmarks, dialog portraits, HUD icons) were
AI-generated for this entry (Gemini), then sliced, de-whitened and retouched
in code; painted ground textures (meadow, dirt road, lake water, stone
slabs) are pattern-filled in world space over the procedural terrain, and a
painted valley panorama backs the title screen. Lighting, weather, effects
and every fallback drawing are code. **The game is fully playable with zero
assets** — each sprite has a procedural counterpart that draws until (and
unless) its PNG loads. Names, text, terrain and systems are original.

## Source layout

```
main.ts                  hands the entry in: copies game/ + screenshots/ to
                         /output (or $MAKEFUN_OUTPUT_DIR), writes dossier.json
vendor/makefun-game.ts   kit library, unmodified
serve.ts                 local static server for game/
shots.json               screenshot scenes (?shot=cover|dialog|lake|ruins)
screenshots/             4 real renders of the game (1280×720 JPEG)
game/index.html          page, HUD, quest panel, portrait dialog, title screen
game/src/config.js       tuning, quest script, bilingual cast + dialog choices
game/src/random.js       seeded RNG + value-noise fbm
game/src/world.js        procedural terrain, grove forests, roads, 15 landmarks
game/src/state.js        shared game state + localStorage save/load
game/src/entities.js     player/NPC/enemy updates, combat, dialog effects
game/src/render.js       Canvas 2D renderer, landmarks, day/night grade, minimap
game/src/input.js        keyboard + mouse (wheel zoom, dialog keys)
game/src/ui.js           HUD with icons, quest panel, portrait dialog, toasts
game/src/audio.js        WebAudio blip synth
game/src/shots.js        deterministic screenshot staging of real game state
game/src/main.js         boot, title attract mode, fixed-timestep loop
game/src/assets.js       optional PNG sprites (game/assets/), procedural fallback
game/assets/             sprite PNGs + ground textures + title art (JPG)
```

## Verify the hand-in

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # Node 22+, stdlib only
ls out            # game/  screenshots/  dossier.json
```

Running it twice produces a byte-identical `dossier.json`.

## License

MIT — see `LICENSE`.

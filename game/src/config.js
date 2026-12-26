// AETHERVALE — tuning, quest script and cast, in one place.
// Design intent, for anyone reading the outline: one seeded valley that
// reads as a named open world — lake, village, ruins and twelve smaller
// landmarks stitched by roads — with a five-step quest chain teaching
// gather -> fight -> explore -> boss -> return, then free roam.
export const SEED = 20261227;
export const TILE = 40, MW = 150, MH = 150;            // 150x150 tiles = a 6000x6000 px valley
export const WORLD_W = MW * TILE, WORLD_H = MH * TILE;
export const VILLAGE = { x: 74, y: 78 };               // tile coords of the landmarks
export const RUINS   = { x: 108, y: 40 };
export const LAKE    = { x: 38, y: 46 };
export const SAVE_KEY = "aethervale-save-v1";
export const DAY_MINUTES = 360;                        // one full day/night cycle = 6 real minutes

export const QUESTS = [
  { title: "Moon-Herbs for Mira 为米拉采月光草", goal: 5,
    desc: "Gather 5 glowing moon-herbs (E). They grow near water and meadows — follow the dotted route." },
  { title: "Slimes in the Meadow 草原史莱姆", goal: 5,
    desc: "Defeat 5 slimes troubling the valley. Aim with the mouse, click or press Space to swing." },
  { title: "The Sunken Ruins 沉没遗迹", goal: 1,
    desc: "Follow the old road north-east to the ruins and step into the pillar ring." },
  { title: "Wake the Guardian 唤醒守卫", goal: 1,
    desc: "The Stone Guardian has risen! Dodge its slam rings, drink a potion (Q) when hurt." },
  { title: "Hero of Aethervale 以太谷的英雄", goal: 1,
    desc: "Return to Elder Rowan in the village of Lumen and tell him the valley is safe." },
  { title: "Free Roam 自由探索", goal: 0,
    desc: "The valley is yours. Level up, hunt skeletons under the moon, gather every herb. 谢谢游玩！" },
];

// The cast. Every line is bilingual (English first, Chinese second) and each
// villager offers two real dialog choices — brewing, sharpening, lore, a
// child's treasure — so talking is a system, not a text box. Portraits are
// optional assets (assets/portrait-*.png) with a painted fallback frame.
export const NPC_DEFS = [
  { name: "Elder Rowan 罗文长老", role: "Village elder 村长", portrait: "portrait-elder",
    color: "#e8dcc3", hat: "#7a5ba6", dx: 0, dy: -1, elder: true,
    lines: [
      ["Ah, a traveler with bright eyes. Our valley needs a hero — Mira can tell you more.",
       "啊，一位眼神明亮的旅人。山谷需要一位英雄——米拉会告诉你更多。"],
      ["The ruins to the north-east... something old sleeps there. Tread softly.",
       "东北方的遗迹……有什么古老的东西在那里沉睡。轻些走。"],
      ["You remind me of myself, sixty years ago. Ha!",
       "你让我想起六十年前的自己。哈！"]],
    choices: [
      { id: "lore", label: "Ask about the valley 打听山谷", reply:
        ["Windmill west, farm south, the stone circle beyond. Follow the golden route and the valley will teach you the rest.",
         "西边风车，南边农田，再远是石圈。跟着金色路线走，剩下的山谷会教你。"] },
      { id: "leave", label: "Farewell 告辞", reply:
        ["Walk well, traveler. 一路平安，旅人。", ""] }] },
  { name: "Mira the Herbalist 草药师米拉", role: "Herbalist & brewer 草药师", portrait: "portrait-mira",
    color: "#b8e6c8", hat: "#4e9a6b", dx: -3, dy: 2,
    lines: [
      ["Moon-herbs glow silver-blue. Five of them and I'll brew you a potion!",
       "月光草泛着银蓝色的光。采五株，我就给你酿一瓶药水！"],
      ["Skeleton warriors come out at night and in the rain. Sprint with Shift — and use potions, don't be proud.",
       "骷髅战士在夜里和雨天出没。按 Shift 冲刺——药水该喝就喝，别逞强。"],
      ["Press E near glowing herbs to gather them. Easy!",
       "靠近发光的草药按 E 就能采集。很简单！"]],
    choices: [
      { id: "brew", label: "Brew a potion · 3 herbs 酿药水", reply:
        ["One moon-herb potion, still warm. Press Q when the slimes get rude.",
         "一瓶月光草药水，还温着。史莱姆不客气时按 Q。"] },
      { id: "leave", label: "Just passing 路过看看", reply:
        ["Mind the lake path, it's slippery after rain. 湖边小路雨后滑，小心些。", ""] }] },
  { name: "Bram the Smith 铁匠布拉姆", role: "Blacksmith 铁匠", portrait: "portrait-bram",
    color: "#f2c49b", hat: "#c9553e", dx: 4, dy: 2,
    lines: [
      ["That sword? I forged it. Swing with the mouse — aim matters!",
       "那把剑？我打的。用鼠标挥砍——瞄准很重要！"],
      ["Level up and your blade bites harder. Slimes first, glory later.",
       "升级后剑更锋利。先打史莱姆，再谈荣耀。"],
      ["If a big stone thing wakes up... hit it until it stops. Smith's advice.",
       "要是那个大石头醒了……打到它停下为止。铁匠的建议。"]],
    choices: [
      { id: "sharpen", label: "Sharpen sword · 30 coins 磨剑", reply:
        ["There. Edge like a winter morning. +4 damage, permanently.",
         "好了。刃口像冬日清晨。伤害永久 +4。"] },
      { id: "leave", label: "Later 改天再说", reply:
        ["Forge is always hot. 炉子一直热着。", ""] }] },
  { name: "Pip 小皮普", role: "Future explorer 未来的探险家", portrait: "portrait-pip",
    color: "#ffe29a", hat: "#3e7cb1", dx: 2, dy: -4,
    lines: [
      ["I saw a slime eat a whole picnic! A WHOLE picnic!",
       "我看见一只史莱姆吃掉了一整份野餐！一整份！"],
      ["The lake is west. I can swim faster than you. Probably.",
       "湖在西边。我游得比你快。大概吧。"],
      ["When I grow up I'll explore the ruins. Don't tell Elder Rowan.",
       "等我长大就去探索遗迹。别告诉罗文长老。"]],
    choices: [
      { id: "treasure", label: "Ask his secret 问他的秘密", reply:
        ["Fine... I hid 12 coins by the stone circle. You can have them. Don't tell!",
         "好吧……我在石圈边藏了 12 枚金币。给你了。别说出去！"] },
      { id: "leave", label: "See you 回见", reply:
        ["Race you to the windmill! 跟你赛跑到风车！", ""] }] },
];

export const ENEMY_TYPES = {
  slime:    { hp: 26,  sp: 54,  dmg: 7,  xp: 14,  coins: 3,   r: 16, color: "#5fd68a", aggro: 230 },
  wolf:     { hp: 46,  sp: 122, dmg: 11, xp: 26,  coins: 6,   r: 16, color: "#8d99ae", aggro: 330 },
  guardian: { hp: 360, sp: 48,  dmg: 20, xp: 220, coins: 120, r: 36, color: "#9a8f7a", aggro: 9999 },
};

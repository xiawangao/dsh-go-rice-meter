// dsh-go-rice-meter — browser half (overlay island, shell.overlay).
//
// Loaded through the host module loader (`window.__ModuleLoader__.load`): no
// build step, no npm dependency, no JSX — React comes from the host module
// table. The overlay cell is clipped to the chat content area by DSH Go; in the
// Harness Web UI it floats over the page.
//
// 大白饭 v1.2.1 (compact card, all CSS / inline SVG, no assets):
//   - four selectable skins sharing one DOM: "theme-steel" (default brushed
//     stainless-steel card + tiny wide-mouth steel pot/pan badge with side
//     ears and white rice), "theme-blue" (cream
//     porcelain card + cobalt double rim + blue-and-white bowl with a tiny
//     whale emblem and stars) and "theme-cooker" (warm cream + jujube red /
//     brass card + tiny rice-cooker badge) and "theme-terminal" (deep ink /
//     midnight blue, neon mint-cyan mono terminal skin with a pixel-rice
//     terminal badge); all keep the 144px compact size. Double-tap the little
//     badge to cycle steel → blue → cooker → terminal.
//   - rows: balance, in-card rolling/odometer "-¥累计" (21px, each digit a
//     0–9 strip sliding with CSS transform), "tok/s · 峰/谷 ¥x/M · 距峰/谷 HH:MM:SS"
//     (countdown from market.nextChangeAt, updated every second)
//   - balance-linked rice: the corner bowl fills with rice up to the
//     "满碗基准" amount (default ¥50, 0 turns it off); every charge drops/eats
//     1–3 tiny grains beside the bowl, all clipped inside the card
//   - "这一口" row: latest tick / settled bite amount + tokens, with combo
//     titles (×3 干饭中 / ×5 添饭 / ×10 我可不是便宜货 / ×15 得加钱 /
//     ×20 干饭第一名 / ×30 白饭加特林)
//   - one soft crit cue (threshold default ¥0.02, editable): gold digits plus
//     a thin gold pulse ring / faint border glow for ≤400 ms, clipped inside
//     the card; no stamps, splash, shake, tiers or vibration
//   - 30 s speed micro-bars (20 × 1.5 s samples) and a thin budget bar at the
//     bottom of the card when a daily budget is set
//   - v1.2 style presets (classic / lively / minimal) that sync digit motion
//     (roll / bounce / pulse), WebAudio sound pack (off / electronic / knock /
//     ding + volume), density (compact / standard / relaxed) and fx strength;
//     grouped ledger + settings panel; transform-free instant drag anchoring
//   - no flying damage numbers: each spend pulses the counter and briefly
//     tints it by dominant spend bucket (output orange-red, cache hit cyan,
//     miss input indigo, crit gold); combo is a small inline pill in the card
//   - idle hide: after no streaming / hits / interaction for a configurable
//     delay, the HUD fades out and leaves a 20px rice-bowl button (tap wakes
//     the HUD for 10 s, long press opens settings); a 30 s mount grace keeps
//     the HUD visible right after the engine restarts. Feed polls at 280 ms
//     while streaming, 1.5 s when idle; hidden pages pause tweens/clock/spark/
//     ticks/fetches, check back every 3 s and refetch immediately on show.
//   - tap the card opens the two-tab panel ("记账" default / "设置"); long
//     press or ⚙ opens settings. Ledger tab: today's spend, daily budget
//     progress, calls, hit/miss/out tokens, cache hit rate, cache savings,
//     balance, peak/valley countdown, last 10 flows, copy-bill + demo.
//     Settings tab keeps every v0.8 control plus low-balance warning and
//     daily budget number inputs.
//   - low-balance / over-budget alerts fire once per Beijing day (and per
//     crossing) with a soft chime when an audio pack is active; over-budget chips show
//     "今日超预算" in the HUD rate row.
//   - drag it anywhere (position kept in localStorage)
window.__ModuleLoader__.load({
  id: "dsh-go-rice-meter",
  factory: (require) => {
    const React = require("react");
    const { createElement: h, useEffect, useLayoutEffect, useRef, useState } = React;

    const NAME = "dsh-go-rice-meter";
    const FEED_URL = "/dsh-go-rice-meter/feed";
    const POLL_MS = 280;
    const IDLE_POLL_MS = 1500;
    const HIDDEN_POLL_MS = 3000;
    const START_GRACE_MS = 30000;
    const TONE_MS = 850;
    const BITE_MS = 850;
    const SPARK_MS = 1500;
    const SPARK_BARS = 20;
    const CRIT_FX_MS = 400;
    const GRAIN_FX_MS = 760;
    const DOUBLE_TAP_MS = 380;
    const STORE = {
      on: "dsh-rice-meter:on",
      sound: "dsh-rice-meter:sound",
      combo: "dsh-rice-meter:combo",
      bowlAnim: "dsh-rice-meter:bowlAnim",
      scale: "dsh-rice-meter:scale",
      opacity: "dsh-rice-meter:opacity",
      fx: "dsh-rice-meter:fx",
      freq: "dsh-rice-meter:freq",
      showBalance: "dsh-rice-meter:showBalance",
      showRate: "dsh-rice-meter:showRate",
      showChip: "dsh-rice-meter:showChip",
      theme: "dsh-rice-meter:theme",
      countdown: "dsh-rice-meter:countdown",
      idleHide: "dsh-rice-meter:idleHide",
      idleDelay: "dsh-rice-meter:idleDelay",
      warnBelow: "dsh-rice-meter:warnBelow",
      budget: "dsh-rice-meter:budget",
      fullBase: "dsh-rice-meter:fullBase",
      showBite: "dsh-rice-meter:showBite",
      showSpark: "dsh-rice-meter:showSpark",
      showBudgetBar: "dsh-rice-meter:showBudgetBar",
      critThreshold: "dsh-rice-meter:critThreshold",
      stylePreset: "dsh-rice-meter:stylePreset",
      digitStyle: "dsh-rice-meter:digitStyle",
      audioPack: "dsh-rice-meter:audioPack",
      volume: "dsh-rice-meter:volume",
      density: "dsh-rice-meter:density",
      pos: "dsh-rice-meter:pos",
    };
    const THEMES = ["steel", "blue", "cooker", "terminal"];
    const DIGIT_STYLES = ["roll", "bounce", "pulse"];
    const AUDIO_PACKS = ["off", "electronic", "knock", "ding"];
    const DENSITIES = ["compact", "standard", "relaxed"];
    const PRESETS = ["classic", "lively", "minimal"];
    const DEFAULTS = {
      stylePreset: "classic",
      digitStyle: "roll",
      audioPack: "electronic",
      volume: 30,
      density: "standard",
      fx: 60,
    };
    const PRESET_SETTINGS = {
      classic: { digitStyle: "roll", audioPack: "electronic", volume: 30, density: "standard", fx: 60 },
      lively: { digitStyle: "bounce", audioPack: "knock", volume: 35, density: "relaxed", fx: 70 },
      minimal: { digitStyle: "pulse", audioPack: "off", volume: 30, density: "compact", fx: 40 },
    };

    const CSS = `
.dwd-root { position: fixed; left: 10px; right: 10px;
  top: calc(var(--dsh-go-island-top, 0px) + 10px);
  bottom: calc(var(--dsh-go-island-bottom, 0px) + 10px);
  pointer-events: none; z-index: 6;
  --rice: #fffdf7; --rice-shade: #efe5d0; --cream: #fffaf0;
  --navy: #24467f; --navy-2: #2f5799; --blue: #3766b8; --blue-soft: #8eb4ef;
  --ink: #1f2d42; --ink-mut: #55657b; --steel: #cfd6dd; --line: #4a5a70;
  --dmg: #b93a1b; --dmg-stream: #a3440a; --gold: #f2a51c;
  --hot: #8a3a08; --hot-bg: #ffe6c2; --cool: #0b5e57; --cool-bg: #d9f0ec;
  --low: #a85d00; --range-on: #3766b8; --spark: #4d7ac9;
  font-family: ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "PingFang SC", "Noto Sans SC", sans-serif; }
.dwd-root.theme-blue {
  --ink: #22375f; --ink-mut: #5d6d89; --line: #2d529a;
  --navy: #24478a; --navy-2: #2f57a3; --blue: #2f57a3; --blue-soft: #9db9ea;
  --range-on: #2f57a3; --spark: #3f6fc4; }
.dwd-root.theme-cooker {
  --rice: #fffdf7; --rice-shade: #f0e3c8; --cream: #fff8ea;
  --ink: #4a2a1d; --ink-mut: #7b5a48; --line: #8c3a25;
  --navy: #8c3a25; --navy-2: #a2452c; --blue: #b07a2a; --blue-soft: #e7c98a;
  --dmg: #a8381b; --dmg-stream: #9c3518; --gold: #d99a1e;
  --hot: #8a2e1b; --hot-bg: #ffe3c9; --cool: #5b6340; --cool-bg: #eef0d9;
  --low: #a34a00; --range-on: #a2452c; --spark: #c08a34; }
.dwd-root.theme-terminal {
  --rice: #d7fff2; --rice-shade: #1b4a44; --cream: #071118;
  --ink: #d7fff2; --ink-mut: #6f928e; --line: #2d6b63;
  --navy: #5ff2c1; --navy-2: #7df9ff; --blue: #5ff2c1; --blue-soft: #2b8a78;
  --dmg: #5ff2c1; --dmg-stream: #7df9ff; --gold: #ffd166;
  --hot: #ffc857; --hot-bg: rgba(255, 200, 87, 0.13);
  --cool: #7df9ff; --cool-bg: rgba(125, 249, 255, 0.11);
  --low: #ffb454; --range-on: #5ff2c1; --spark: #5ff2c1;
  --term-green: #5ff2c1; --term-cyan: #7df9ff; --term-amber: #ffc857;
  --term-coral: #ff6b6b; --term-bg: #05090e; --term-bg2: #0b161c;
  --term-mute: #6f928e; --term-text: #d7fff2;
  font-family: ui-monospace, "JetBrains Mono", "SFMono-Regular", SFMono-Regular,
    Menlo, Consolas, monospace; }
.dwd-anchor { position: absolute; pointer-events: none;
  -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
.dwd-scaled { position: absolute; left: 0; top: 0; transform-origin: 0 0;
  pointer-events: none; transition: opacity 160ms ease; }

/* ---- stainless steel info card ---- */
.dwd-hud { position: relative; box-sizing: border-box; width: 144px;
  padding: 6px 9px 7px; border-radius: 12px;
  background:
    linear-gradient(115deg, rgba(255, 222, 170, 0) 52%, rgba(255, 214, 160, 0.28) 100%),
    linear-gradient(165deg, #f7f9fb 0%, #e7edf2 24%, #cfd6dd 54%, #dfe5eb 72%, #aeb7c1 100%);
  border: 1.5px solid var(--line);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.95),
    inset 0 -1px 0 rgba(97, 112, 132, 0.45),
    inset 1px 0 0 rgba(255, 255, 255, 0.45),
    0 3px 9px rgba(25, 40, 66, 0.22);
  display: flex; flex-direction: column; align-items: stretch;
  color: var(--ink); cursor: grab; touch-action: none; pointer-events: auto;
  -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
.dwd-hud::before { content: ""; position: absolute; left: 0; top: 0; right: 0; bottom: 0;
  border-radius: 10.5px; pointer-events: none; opacity: 0.5;
  background: repeating-linear-gradient(90deg,
    rgba(255, 255, 255, 0.26) 0px, rgba(255, 255, 255, 0.26) 1px,
    rgba(255, 255, 255, 0) 1px, rgba(255, 255, 255, 0) 3px); }
.dwd-hud > * { position: relative; z-index: 1; }
.dwd-hud.streaming { border-color: #6a5a45;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.95),
    inset 0 0 0 1px rgba(255, 206, 140, 0.34),
    inset 0 -1px 0 rgba(97, 112, 132, 0.45),
    0 3px 9px rgba(25, 40, 66, 0.24); }
.dwd-anchor.dragging .dwd-hud { cursor: grabbing; }
.dwd-anchor.dwd-idle .dwd-hud, .dwd-anchor.dwd-idle .dwd-menu { pointer-events: none; }
.dwd-anchor.dwd-idle .dwd-mini { pointer-events: none; }

/* steel pot/pan rim highlight + slightly cleaner brushed texture */
.dwd-root.theme-steel .dwd-hud::before { opacity: 0.4; }
.dwd-root.theme-steel .dwd-hud::after {
  content: ""; position: absolute; left: 6px; right: 6px; top: 2.5px; height: 2px;
  border-radius: 999px; pointer-events: none; opacity: 0.62;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.9) 14%,
    rgba(150, 168, 185, 0.5) 50%, rgba(255, 255, 255, 0.82) 86%, transparent); }

/* ---- blue-and-white porcelain skin (same DOM, toggled by root class) ---- */
.dwd-root.theme-blue .dwd-hud {
  border: 2px solid #2d529a; border-radius: 13px;
  background:
    linear-gradient(115deg, rgba(255, 255, 255, 0) 58%, rgba(255, 255, 255, 0.55) 100%),
    linear-gradient(165deg, #fffefb 0%, #fbf7ef 45%, #f1eadc 78%, #e6dcc8 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.95),
    inset 0 -1.5px 0 rgba(45, 82, 154, 0.25),
    0 3px 9px rgba(25, 40, 66, 0.22); }
.dwd-root.theme-blue .dwd-hud::before {
  left: 6px; right: 6px; top: 2.5px; bottom: auto; height: 4px; padding: 0;
  border-radius: 999px; opacity: 0.9;
  background: linear-gradient(180deg, #2f57a3 0 1.2px, transparent 1.2px 2.6px,
    rgba(47, 87, 163, 0.8) 2.6px 3.8px); }
.dwd-root.theme-blue .dwd-hud::after {
  content: ""; position: absolute; left: 8px; right: 8px; bottom: 3px; height: 2px;
  border-radius: 999px; pointer-events: none;
  background: linear-gradient(90deg, transparent, rgba(47, 87, 163, 0.55) 12%,
    rgba(47, 87, 163, 0.55) 88%, transparent); }
.dwd-root.theme-blue .dwd-hud.streaming {
  border-color: #3f6fc4;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.95),
    inset 0 0 0 1px rgba(110, 158, 232, 0.35),
    0 3px 10px rgba(35, 70, 140, 0.28),
    0 0 10px rgba(90, 140, 225, 0.25); }

/* ---- warm cream rice-cooker skin (same DOM, toggled by root class) ---- */
.dwd-root.theme-cooker .dwd-hud {
  border: 1.6px solid #8c3a25; border-radius: 13px;
  background:
    linear-gradient(115deg, rgba(255, 226, 172, 0) 56%, rgba(255, 214, 158, 0.32) 100%),
    linear-gradient(165deg, #fffdf6 0%, #fff6e4 42%, #f7e9cc 76%, #eddaae 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.96),
    inset 0 -1.5px 0 rgba(140, 58, 37, 0.24),
    0 3px 9px rgba(74, 40, 22, 0.22); }
.dwd-root.theme-cooker .dwd-hud::before {
  left: 7px; right: 7px; top: 2.5px; bottom: auto; height: 3px; padding: 0;
  border-radius: 999px; opacity: 0.85;
  background: linear-gradient(90deg, transparent 0%, #c9973e 14%,
    #c9973e 86%, transparent 100%); }
.dwd-root.theme-cooker .dwd-hud.streaming {
  border-color: #a2452c;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.96),
    inset 0 0 0 1px rgba(214, 162, 74, 0.34),
    inset 0 -1.5px 0 rgba(140, 58, 37, 0.24),
    0 3px 10px rgba(74, 40, 22, 0.26),
    0 0 9px rgba(201, 151, 62, 0.24); }

/* ---- midnight terminal skin: deep ink + neon mint/cyan mono ---- */
.dwd-root.theme-terminal .dwd-hud {
  border: 1px solid rgba(95, 242, 193, 0.48); border-radius: 9px;
  background:
    radial-gradient(circle at 86% 12%, rgba(125, 249, 255, 0.06), transparent 46%),
    linear-gradient(165deg, #05090e 0%, #07111a 48%, #0b161c 100%);
  box-shadow:
    inset 0 1px 0 rgba(95, 242, 193, 0.10),
    inset 0 -1px 0 rgba(125, 249, 255, 0.06),
    0 4px 12px rgba(0, 0, 0, 0.48); }
.dwd-root.theme-terminal .dwd-hud::before {
  left: 0; top: 0; right: 0; bottom: 0; border-radius: inherit; opacity: 1;
  background-image:
    linear-gradient(rgba(95, 242, 193, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(95, 242, 193, 0.035) 1px, transparent 1px),
    repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.018) 0px,
      rgba(255, 255, 255, 0.018) 1px, transparent 1px, transparent 3px);
  background-size: 12px 12px, 12px 12px, 100% 3px;
  background-position: 0 0, 0 0, 0 1px; }
.dwd-root.theme-terminal .dwd-hud.streaming {
  border-color: rgba(125, 249, 255, 0.72);
  box-shadow:
    inset 0 1px 0 rgba(125, 249, 255, 0.12),
    inset 0 0 0 1px rgba(125, 249, 255, 0.08),
    0 4px 12px rgba(0, 0, 0, 0.5),
    0 0 10px rgba(95, 242, 193, 0.16); }
.dwd-term-deco { display: none; position: absolute; left: 0; top: 0; right: 0; bottom: 0;
  pointer-events: none; z-index: 2; }
.dwd-root.theme-terminal .dwd-term-deco { display: block; }
.dwd-term-deco i { position: absolute; width: 5px; height: 5px; border: 0 solid rgba(95, 242, 193, 0.82); }
.dwd-term-deco i.tl { left: 3px; top: 3px; border-left-width: 1.5px; border-top-width: 1.5px; }
.dwd-term-deco i.tr { right: 3px; top: 3px; border-right-width: 1.5px; border-top-width: 1.5px; }
.dwd-term-deco i.bl { left: 3px; bottom: 3px; border-left-width: 1.5px; border-bottom-width: 1.5px; }
.dwd-term-deco i.br { right: 3px; bottom: 3px; border-right-width: 1.5px; border-bottom-width: 1.5px; }

/* ---- tiny steel pot/pan + rice corner badge ---- */
.dwd-mini { position: absolute; right: -3px; bottom: -3px; width: 28px; height: 28px;
  pointer-events: auto; cursor: pointer; z-index: 3; transform-origin: 50% 90%;
  will-change: transform; -webkit-tap-highlight-color: transparent;
  touch-action: manipulation; }
.dwd-mini-art { display: block; width: 28px; height: 28px;
  pointer-events: none; transform-origin: 50% 88%; will-change: transform; }
.dwd-mini-svg { display: block; width: 28px; height: 28px; overflow: visible; pointer-events: none; }
.dwd-mini-svg.dwd-mini-steel, .dwd-mini-svg.dwd-mini-blue,
.dwd-mini-svg.dwd-mini-cooker, .dwd-mini-svg.dwd-mini-terminal { display: none; }
.dwd-root.theme-steel .dwd-mini-svg.dwd-mini-steel { display: block; }
.dwd-root.theme-blue .dwd-mini-svg.dwd-mini-blue { display: block; }
.dwd-root.theme-cooker .dwd-mini-svg.dwd-mini-cooker { display: block; }
.dwd-root.theme-terminal .dwd-mini-svg.dwd-mini-terminal { display: block; }
.dwd-steam { position: absolute; left: 50%; top: -3px; width: 18px; height: 14px;
  transform: translateX(-50%); pointer-events: none; opacity: 0;
  transition: opacity 180ms ease; }
.dwd-steam i { position: absolute; bottom: 0; width: 3px; height: 10px; border-radius: 50%;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0) 0%,
    rgba(255, 248, 232, 0.95) 45%, rgba(255, 255, 255, 0) 100%);
  opacity: 0; pointer-events: none; }
.dwd-steam i:nth-child(1) { left: 4px; --sx: -2px; animation-delay: 0s; }
.dwd-steam i:nth-child(2) { left: 11px; height: 12px; --sx: 2px; animation-delay: 0.7s; }
.dwd-hud.streaming .dwd-steam { opacity: 1; }
.dwd-hud.streaming .dwd-steam i { animation: dwd-steam 1.8s ease-in-out infinite; }
.dwd-root.theme-blue .dwd-steam i {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0) 0%,
    rgba(168, 196, 236, 0.92) 45%, rgba(255, 255, 255, 0) 100%); }
.dwd-root.theme-cooker .dwd-steam i {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0) 0%,
    rgba(255, 244, 219, 0.96) 45%, rgba(255, 255, 255, 0) 100%); }
.dwd-root.theme-terminal .dwd-steam i {
  width: 2px;
  background: linear-gradient(180deg, rgba(125, 249, 255, 0) 0%,
    rgba(125, 249, 255, 0.72) 45%, rgba(95, 242, 193, 0) 100%); }
.dwd-hud.streaming.eating .dwd-mini { animation: dwd-nibble 1.05s ease-in-out infinite alternate; }
.dwd-svg-rice-shake { transform-box: fill-box; transform-origin: 50% 100%; will-change: transform; }

/* ---- card typography ---- */
.dwd-balance { display: flex; align-items: baseline; justify-content: space-between; gap: 4px;
  font-size: 10.5px; line-height: 1.2; font-weight: 700; color: var(--ink-mut);
  font-variant-numeric: tabular-nums; white-space: nowrap; }
.dwd-balance-label { font-size: 10.5px; font-weight: 700; color: var(--ink-mut); }
.dwd-balance-value { font-size: 11.5px; font-weight: 800; color: var(--ink); letter-spacing: -0.01em; }
.dwd-hud.low .dwd-balance-label, .dwd-hud.low .dwd-balance-value { color: var(--low); }
.dwd-hud.empty .dwd-balance-value { font-size: 10.5px; font-weight: 700; color: var(--ink-mut); }
.dwd-money { display: flex; align-items: flex-end; justify-content: flex-start; gap: 0;
  height: 1.08em; font-weight: 800; font-size: 21px; line-height: 1.05; letter-spacing: 0;
  font-variant-numeric: tabular-nums; white-space: nowrap;
  color: var(--dmg);
  text-shadow: 0 1px 0 rgba(255, 252, 244, 0.75), 0 1px 1px rgba(50, 20, 8, 0.18);
  -webkit-text-stroke: 0.5px rgba(55, 25, 12, 0.35); paint-order: stroke fill;
  transform-origin: 0% 60%; will-change: transform; }
.dwd-hud.streaming .dwd-money { color: var(--dmg-stream); }
.dwd-hud .dwd-money.tone-out { color: #e04a16;
  text-shadow: 0 1px 0 rgba(255, 252, 244, 0.8), 0 0 8px rgba(255, 120, 50, 0.42); }
.dwd-hud .dwd-money.tone-hit { color: #1f97dc;
  text-shadow: 0 1px 0 rgba(255, 252, 244, 0.8), 0 0 8px rgba(60, 170, 240, 0.5); }
.dwd-hud .dwd-money.tone-miss { color: #7a5fe6;
  text-shadow: 0 1px 0 rgba(255, 252, 244, 0.8), 0 0 8px rgba(140, 110, 250, 0.5); }
.dwd-hud .dwd-money.tone-crit { color: #f2a51c;
  text-shadow: 0 1px 0 rgba(255, 252, 244, 0.8), 0 0 10px rgba(255, 190, 60, 0.65); }
.dwd-currency { font-size: 0.74em; font-weight: 800; opacity: 0.85; margin-right: 1px;
  align-self: flex-end; padding-bottom: 0.04em; }
.dwd-roll { display: inline-flex; align-items: flex-end; height: 1.05em; overflow: hidden; }
.dwd-roll.dwd-static { font-variant-numeric: tabular-nums; letter-spacing: 0; }
.dwd-roll.dwd-digit-anim { will-change: transform, opacity; }
.dwd-roll.dwd-digit-anim.bounce { animation: dwd-digit-bounce 210ms cubic-bezier(0.22, 1, 0.36, 1); }
.dwd-roll.dwd-digit-anim.pulse { animation: dwd-digit-pulse 180ms ease-out; }
.dwd-roll.dwd-digit-anim.roll { animation: none; }
.dwd-digit { display: inline-block; position: relative; width: 0.58em; height: 1.05em;
  overflow: hidden; text-align: center; }
.dwd-digit-strip { position: absolute; left: 0; top: 0; width: 100%;
  display: flex; flex-direction: column; will-change: transform;
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1); }
.dwd-digit-strip span { display: block; height: 1.05em; line-height: 1.05em; text-align: center; }
.dwd-dot-sep { display: inline-block; width: 0.28em; height: 1.05em; line-height: 1.05em; text-align: center; }
.dwd-rate { display: flex; align-items: center; justify-content: flex-start; flex-wrap: wrap;
  column-gap: 2px; row-gap: 1px;
  min-height: 12px; padding-right: 22px; font-size: 9.5px; line-height: 1.25; font-weight: 700;
  color: var(--ink-mut); font-variant-numeric: tabular-nums; white-space: nowrap; }
.dwd-chip { display: inline-block; padding: 0 3px; border-radius: 999px; line-height: 1.55; font-size: 9.5px; }
.dwd-chip.hot { color: var(--hot); background: var(--hot-bg); }
.dwd-chip.cool { color: var(--cool); background: var(--cool-bg); }
.dwd-chip.over { color: #9a3a0a; background: #ffe0c7; }
.dwd-count { font-size: 9px; font-weight: 700; color: var(--ink-mut); letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums; white-space: nowrap; }
.dwd-sep { opacity: 0.65; }

/* ---- menu + settings drawer ---- */
.dwd-menu { position: absolute; top: -7px; right: -7px; width: 20px; height: 20px; padding: 0;
  box-sizing: border-box; border-radius: 50%; border: 1.5px solid var(--line);
  background: linear-gradient(160deg, #fbfcfd, #d0d8e0); color: var(--navy);
  font-family: inherit; font-weight: 800; font-size: 10px; line-height: 16px; text-align: center;
  pointer-events: auto; cursor: pointer; -webkit-tap-highlight-color: transparent; z-index: 45;
  box-shadow: 0 1px 3px rgba(25, 40, 66, 0.3); transition: opacity 180ms ease; }
.dwd-root.theme-blue .dwd-menu { border-color: #2d529a; color: #24478a;
  background: linear-gradient(160deg, #ffffff, #e6eefb); }
.dwd-anchor.dwd-idle .dwd-menu { opacity: 0; }
.dwd-pill { position: absolute; right: 0; bottom: 0; width: 20px; height: 20px; padding: 0;
  box-sizing: border-box; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  border: 1px solid rgba(74, 90, 112, 0.55); background: rgba(255, 252, 244, 0.88);
  color: #4a5a70; font-family: inherit; line-height: 1; cursor: pointer; pointer-events: auto;
  z-index: 46; opacity: 0.62; -webkit-tap-highlight-color: transparent;
  box-shadow: 0 1px 2px rgba(25, 40, 66, 0.18); animation: dwd-pill-in 160ms ease-out; }
.dwd-pill:active { opacity: 0.85; }
.dwd-root.theme-blue .dwd-pill { border-color: rgba(45, 82, 154, 0.6);
  background: rgba(255, 253, 248, 0.92); color: #2d529a; }
.dwd-pill-svg { display: block; width: 14px; height: 13px; pointer-events: none; }
.dwd-panel { position: absolute; width: 232px; max-height: 348px; overflow-y: auto;
  -webkit-overflow-scrolling: touch; overscroll-behavior: contain; box-sizing: border-box;
  padding: 10px 12px 12px; border-radius: 14px; border: 1.5px solid var(--line);
  background: linear-gradient(180deg, #fffdf8 0%, #f6f1e6 100%); color: var(--ink);
  box-shadow: 0 8px 20px rgba(20, 35, 60, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.9);
  font-family: inherit; font-size: 12px; line-height: 1.45;
  pointer-events: auto; z-index: 50; touch-action: pan-y; }
.dwd-root.theme-blue .dwd-panel { border-color: #2d529a;
  background: linear-gradient(180deg, #fffefb 0%, #f6f1e6 100%); }
.dwd-root.theme-blue .dwd-title { color: #223f7c; }
.dwd-panel::-webkit-scrollbar { width: 4px; }
.dwd-panel::-webkit-scrollbar-thumb { background: rgba(74, 90, 112, 0.38); border-radius: 999px; }
.dwd-title { font-weight: 800; font-size: 12.5px; color: #22385e;
  margin-bottom: 2px; letter-spacing: 0.01em; }
.dwd-tabs { display: flex; gap: 4px; margin: 2px 0 4px; }
.dwd-tabs .dwd-toggle { flex: 1; min-width: 0; padding: 2px 6px; font-size: 10.5px; }
.dwd-ledger { margin-top: 2px; }
.dwd-stat { display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
  margin-top: 4px; font-size: 10.5px; line-height: 1.35; }
.dwd-stat-k { color: #68778b; font-weight: 700; white-space: nowrap; }
.dwd-stat-v { color: var(--ink); font-weight: 800; font-variant-numeric: tabular-nums; text-align: right; }
.dwd-stat-v.warn, .dwd-stat-v.over { color: #a84b0c; }
.dwd-progress-row { margin-top: 5px; }
.dwd-progress-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
  font-size: 10px; font-weight: 700; color: #5d6a7c; font-variant-numeric: tabular-nums; }
.dwd-progress-head span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dwd-progress { height: 6px; margin-top: 2px; border-radius: 999px; overflow: hidden;
  background: #e2e8ef; border: 1px solid rgba(74, 90, 112, 0.28); }
.dwd-progress-fill { display: block; width: 100%; height: 100%; border-radius: 999px;
  transform-origin: 0 50%; background: linear-gradient(90deg, #4d7ac9, #2c56a0);
  transition: transform 260ms ease; }
.dwd-progress.over .dwd-progress-fill { background: linear-gradient(90deg, #e07a2a, #c9471b); }
.dwd-ledger-sec { margin-top: 7px; font-size: 10px; font-weight: 800; color: #4f6079; }
.dwd-ledger-list { margin-top: 2px; }
.dwd-flow { display: flex; align-items: center; gap: 5px; font-size: 10px; line-height: 1.6;
  font-variant-numeric: tabular-nums; white-space: nowrap; }
.dwd-flow-time { color: #6a7788; flex: 0 0 auto; }
.dwd-flow-model { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis;
  color: var(--ink); font-weight: 700; }
.dwd-flow-amt { flex: 0 0 auto; font-weight: 800; color: var(--ink); }
.dwd-flow-amt.out { color: #d8481a; }
.dwd-flow-amt.hit { color: #1687c4; }
.dwd-flow-amt.miss { color: #6b52d8; }
.dwd-flow-amt.crit { color: #b7790c; }
.dwd-list-empty { padding: 4px 0; font-size: 10px; color: #7a8798; }
.dwd-num { display: flex; align-items: center; gap: 4px; }
.dwd-step { width: 22px; height: 22px; padding: 0; border-radius: 7px; box-sizing: border-box;
  border: 1px solid rgba(74, 90, 112, 0.45); background: #eef2f6; color: var(--navy);
  font-family: inherit; font-weight: 800; font-size: 12px; line-height: 1; cursor: pointer;
  pointer-events: auto; -webkit-tap-highlight-color: transparent; }
.dwd-num-input { width: 54px; height: 22px; padding: 0 4px; box-sizing: border-box; text-align: right;
  border: 1px solid rgba(74, 90, 112, 0.45); border-radius: 7px; background: #fffdf8;
  color: var(--ink); font-family: inherit; font-size: 10.5px; font-weight: 800;
  font-variant-numeric: tabular-nums; pointer-events: auto; }
.dwd-slider-row { margin-top: 7px; }
.dwd-slider-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
  font-size: 11px; font-weight: 700; color: var(--ink); }
.dwd-slider-val { font-size: 10.5px; font-weight: 800; color: var(--navy-2);
  font-variant-numeric: tabular-nums; }
.dwd-range { -webkit-appearance: none; appearance: none; display: block; width: 100%;
  height: 20px; margin: 1px 0 0; padding: 0; background: transparent;
  pointer-events: auto; touch-action: pan-y; cursor: pointer; }
.dwd-range::-webkit-slider-runnable-track { height: 5px; border-radius: 999px;
  background: linear-gradient(90deg, var(--range-on, #3766b8) 0%, var(--range-on, #3766b8) var(--fill, 50%),
    #d6dde6 var(--fill, 50%), #d6dde6 100%);
  border: 1px solid #aeb9c7; }
.dwd-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none;
  width: 15px; height: 15px; margin-top: -6px; border-radius: 50%; background: #fffaf0;
  border: 1.5px solid var(--navy); box-shadow: 0 1px 3px rgba(20, 35, 70, 0.28); }
.dwd-range::-moz-range-track { height: 5px; border-radius: 999px; background: #d6dde6;
  border: 1px solid #aeb9c7; }
.dwd-range::-moz-range-progress { height: 5px; border-radius: 999px; background: #3766b8; }
.dwd-range::-moz-range-thumb { width: 13px; height: 13px; border-radius: 50%;
  background: #fffaf0; border: 1.5px solid var(--navy); }
.dwd-row { display: flex; align-items: center; justify-content: space-between; gap: 8px;
  margin-top: 6px; font-size: 11px; }
.dwd-toggle { min-width: 50px; text-align: center; padding: 3px 8px; border-radius: 999px;
  border: 1.5px solid rgba(74, 90, 112, 0.45); background: #eef2f6; color: var(--navy);
  font-family: inherit; font-weight: 700; font-size: 10.5px; line-height: 1.4; cursor: pointer;
  pointer-events: auto; -webkit-tap-highlight-color: transparent; }
.dwd-toggle.on { background: linear-gradient(180deg, #4d7ac9, #2c56a0); color: #fff;
  border-color: var(--navy); }
.dwd-seg { display: flex; gap: 4px; }
.dwd-seg .dwd-toggle { min-width: 42px; padding: 2px 7px; font-size: 10px; }
.dwd-seg.dwd-seg-4 { gap: 2px; }
.dwd-seg.dwd-seg-4 .dwd-toggle { min-width: 0; padding: 2px 2px; font-size: 8.5px;
  letter-spacing: -0.02em; }
.dwd-btn { width: 100%; margin-top: 8px; padding: 6px 0; border-radius: 10px;
  border: 1.5px solid #5b6a7d; background: linear-gradient(180deg, #fff7e2, #ffe8b3);
  color: #5a2b00; font-family: inherit; font-weight: 800; font-size: 11.5px; line-height: 1.4;
  cursor: pointer; pointer-events: auto; -webkit-tap-highlight-color: transparent;
  box-shadow: 0 1px 0 rgba(74, 90, 112, 0.25); }
.dwd-btn.close { background: linear-gradient(180deg, #fafbfc, #e5eaef); color: var(--navy); }
.dwd-note { margin-top: 7px; color: #6a7788; font-size: 9.5px; line-height: 1.45; }
.dwd-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 8px; margin-top: 7px;
  font-size: 9.5px; font-weight: 700; color: #5d6a7c; }
.dwd-legend-item { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
.dwd-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.25); box-sizing: border-box; }
.dwd-dot.out { background: #e04a16; border-color: #4d1707; }
.dwd-dot.hit { background: #25a2e6; border-color: #0a3a63; }
.dwd-dot.miss { background: #8a6df0; border-color: #2a1a70; }
.dwd-dot.crit { background: #ffb422; border-color: #5a2a00; }

.dwd-combo-chip { display: inline-block; max-width: 100%; box-sizing: border-box;
  padding: 0 3.5px; border-radius: 999px; line-height: 1.6; overflow: hidden;
  text-overflow: ellipsis; font-size: 8px; letter-spacing: -0.01em; font-weight: 800;
  color: #7a4a12; background: #fff6e2; border: 1px solid #c9a45a;
  white-space: nowrap; animation: dwd-combo-pop 200ms ease-out; }
.dwd-root.theme-blue .dwd-combo-chip { color: #24478a; background: #eaf1fd; border-color: #8fb0e6; }

/* ---- v1.0: bite row, speed spark, budget thin bar, crit & grain effects ---- */
.dwd-bite { margin-top: 1px; font-size: 8.5px; line-height: 1.45; font-weight: 700;
  letter-spacing: -0.01em; color: var(--ink-mut); font-variant-numeric: tabular-nums;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
.dwd-bite.fresh { animation: dwd-bite-pop 220ms ease-out; }
.dwd-spark { display: flex; align-items: flex-end; gap: 1px; height: 11px; margin-top: 3px;
  padding: 0 1px; pointer-events: none; }
.dwd-spark i { flex: 1 1 0; min-width: 0; height: 100%; border-radius: 1px 1px 0 0;
  background: var(--spark, #4d7ac9); transform-origin: 50% 100%;
  transition: transform 300ms ease, opacity 300ms ease; }
.dwd-budget-bar { position: relative; height: 3px; margin-top: 4px; border-radius: 999px;
  overflow: hidden; background: rgba(74, 90, 112, 0.18); pointer-events: none; }
.dwd-budget-bar i { display: block; width: 100%; height: 100%; border-radius: 999px;
  transform-origin: 0 50%; background: linear-gradient(90deg, var(--spark, #4d7ac9), var(--navy-2, #2c56a0));
  transition: transform 260ms ease; }
.dwd-budget-bar.over i { background: linear-gradient(90deg, #e07a2a, #c9471b); }
.dwd-spark-term { margin-top: 2px; font-size: 8px; line-height: 1.35; letter-spacing: 0.02em;
  white-space: nowrap; overflow: hidden; color: var(--term-green, #5ff2c1);
  font-variant-numeric: tabular-nums; pointer-events: none; }
.dwd-budget-term { margin-top: 3px; font-size: 7.5px; line-height: 1.25; letter-spacing: 0.06em;
  white-space: nowrap; overflow: hidden; color: var(--term-green, #5ff2c1);
  pointer-events: none; }
.dwd-budget-term.over { color: var(--term-coral, #ff6b6b); }
.dwd-fx-clip { position: absolute; left: 0; top: 0; right: 0; bottom: 0;
  border-radius: inherit; overflow: hidden; pointer-events: none; z-index: 5; }
.dwd-grain-clip { position: absolute; right: 0; bottom: 0; width: 42px; height: 34px;
  overflow: hidden; pointer-events: none; z-index: 5; }
.dwd-crit-fx { position: absolute; left: 0; top: 0; right: 0; bottom: 0; pointer-events: none; }
.dwd-crit-ring { position: absolute; left: 0; top: 0; right: 0; bottom: 0;
  border-radius: inherit; border: 1.2px solid rgba(226, 173, 70, 0.85); opacity: 0;
  animation: dwd-crit-ring 380ms ease-out forwards; }
.dwd-grain { position: absolute; right: 9px; bottom: 8px; width: 0; height: 0; }
.dwd-grain i { position: absolute; right: 0; bottom: 0; width: 3.2px; height: 2px;
  border-radius: 50%; background: #fffdf7; border: 0.6px solid #c9bda5;
  box-sizing: border-box; opacity: 0; animation: dwd-grain-eat 620ms ease-in forwards; }
.dwd-grain i:nth-child(1) { --gx: -8px; --gy: -12px; }
.dwd-grain i:nth-child(2) { --gx: 1px; --gy: -15px; animation-delay: 90ms; }
.dwd-grain i:nth-child(3) { --gx: 6px; --gy: -9px; animation-delay: 160ms; }

@keyframes dwd-crit-ring {
  0% { opacity: 0; transform: scale(0.995); }
  28% { opacity: 0.72; }
  100% { opacity: 0; transform: scale(1); }
}
@keyframes dwd-grain-eat {
  0% { opacity: 0; transform: translate(var(--gx, -6px), var(--gy, -10px)) scale(0.95); }
  28% { opacity: 1; }
  100% { opacity: 0; transform: translate(0, 0) scale(0.5); }
}
@keyframes dwd-bite-pop {
  0% { opacity: 0.55; transform: scale(0.96); }
  100% { opacity: 1; transform: scale(1); }
}
@keyframes dwd-digit-bounce {
  0% { opacity: 0.9; transform: scale(1); }
  38% { opacity: 1; transform: scale(1.06); }
  100% { opacity: 1; transform: scale(1); }
}
@keyframes dwd-digit-pulse {
  0% { opacity: 0.7; }
  45% { opacity: 1; }
  100% { opacity: 1; }
}

.dwd-root.theme-cooker .dwd-menu { border-color: #8c3a25; color: #8c3a25;
  background: linear-gradient(160deg, #fffdf6, #f5e2bd); }
.dwd-root.theme-cooker .dwd-pill { border-color: rgba(140, 58, 37, 0.6);
  background: rgba(255, 250, 238, 0.94); color: #8c3a25; }
.dwd-root.theme-cooker .dwd-panel { border-color: #8c3a25;
  background: linear-gradient(180deg, #fffdf7 0%, #f8efdc 100%); }
.dwd-root.theme-cooker .dwd-title { color: #6e2a1a; }
.dwd-root.theme-cooker .dwd-toggle.on {
  background: linear-gradient(180deg, #b3502f, #8c3a25); border-color: #7a2a1e; }
.dwd-root.theme-cooker .dwd-combo-chip { color: #7a2a1e; background: #fff2da; border-color: #d3a45a; }
.dwd-root.theme-cooker .dwd-progress-fill { background: linear-gradient(90deg, #c08a34, #a2452c); }

/* ---- midnight terminal typography, rows and panel ---- */
.dwd-root.theme-terminal .dwd-balance { gap: 3px; }
.dwd-root.theme-terminal .dwd-balance-label { font-size: 10px; color: var(--term-mute); }
.dwd-root.theme-terminal .dwd-balance-label::before {
  content: ">"; color: var(--term-green); margin-right: 2px; opacity: 0.85; }
.dwd-root.theme-terminal .dwd-balance-value { font-size: 11px; color: var(--term-green); }
.dwd-root.theme-terminal .dwd-hud.low .dwd-balance-label,
.dwd-root.theme-terminal .dwd-hud.low .dwd-balance-value { color: var(--term-amber); }
.dwd-root.theme-terminal .dwd-hud.empty .dwd-balance-value { color: var(--term-mute); }
.dwd-root.theme-terminal .dwd-money { font-size: 20px; color: var(--term-green);
  text-shadow: 0 0 7px rgba(95, 242, 193, 0.24);
  -webkit-text-stroke: 0.25px rgba(95, 242, 193, 0.35); }
.dwd-root.theme-terminal .dwd-digit { width: 0.6em; }
.dwd-root.theme-terminal .dwd-hud.streaming .dwd-money { color: var(--term-cyan);
  text-shadow: 0 0 7px rgba(125, 249, 255, 0.24);
  -webkit-text-stroke-color: rgba(125, 249, 255, 0.35); }
.dwd-root.theme-terminal .dwd-hud .dwd-money.tone-out { color: var(--term-green);
  text-shadow: 0 0 7px rgba(95, 242, 193, 0.3); }
.dwd-root.theme-terminal .dwd-hud .dwd-money.tone-hit { color: var(--term-cyan);
  text-shadow: 0 0 7px rgba(125, 249, 255, 0.32); }
.dwd-root.theme-terminal .dwd-hud .dwd-money.tone-miss { color: #b7c9ff;
  text-shadow: 0 0 7px rgba(183, 201, 255, 0.28); }
.dwd-root.theme-terminal .dwd-hud .dwd-money.tone-crit { color: #ffd166;
  text-shadow: 0 0 8px rgba(255, 209, 102, 0.42); }
.dwd-root.theme-terminal .dwd-rate { font-size: 9px; color: var(--term-mute); }
.dwd-root.theme-terminal .dwd-sep { color: var(--term-mute); opacity: 0.7; }
.dwd-root.theme-terminal .dwd-count { font-size: 8.5px; color: #8fb5ae; }
.dwd-root.theme-terminal .dwd-count::before { content: "["; color: var(--term-green); }
.dwd-root.theme-terminal .dwd-count::after { content: "]"; color: var(--term-green); }
.dwd-root.theme-terminal .dwd-chip { font-size: 9px; border-radius: 3px; }
.dwd-root.theme-terminal .dwd-chip.hot { color: var(--term-amber);
  background: rgba(255, 200, 87, 0.12); box-shadow: inset 0 0 0 1px rgba(255, 200, 87, 0.28); }
.dwd-root.theme-terminal .dwd-chip.cool { color: var(--term-cyan);
  background: rgba(125, 249, 255, 0.10); box-shadow: inset 0 0 0 1px rgba(125, 249, 255, 0.24); }
.dwd-root.theme-terminal .dwd-chip.over { color: var(--term-coral);
  background: rgba(255, 107, 107, 0.13); box-shadow: inset 0 0 0 1px rgba(255, 107, 107, 0.34); }
.dwd-root.theme-terminal .dwd-combo-chip { border-radius: 3px; color: var(--term-green);
  background: rgba(95, 242, 193, 0.10); border-color: rgba(95, 242, 193, 0.42); }
.dwd-root.theme-terminal .dwd-bite { font-size: 8px; letter-spacing: 0; color: #9bd8cb; }
.dwd-root.theme-terminal .dwd-grain i { border-radius: 1px; background: #d7fff2; border-color: #2d8f7e; }
.dwd-root.theme-terminal .dwd-crit-ring { border-color: rgba(255, 209, 102, 0.92); }
.dwd-root.theme-terminal .dwd-menu { border-radius: 5px; border: 1px solid rgba(95, 242, 193, 0.5);
  background: #071118; color: var(--term-green); box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45); }
.dwd-root.theme-terminal .dwd-pill { border-radius: 5px; border: 1px solid rgba(95, 242, 193, 0.5);
  background: rgba(7, 17, 24, 0.88); color: var(--term-green); }
.dwd-root.theme-terminal .dwd-panel { border: 1px solid rgba(95, 242, 193, 0.48); border-radius: 10px;
  background: linear-gradient(180deg, #071019 0%, #0b161c 100%); color: var(--term-text);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(95, 242, 193, 0.08); }
.dwd-root.theme-terminal .dwd-panel::-webkit-scrollbar-thumb { background: rgba(95, 242, 193, 0.35); }
.dwd-root.theme-terminal .dwd-title { color: var(--term-green); }
.dwd-root.theme-terminal .dwd-title::before { content: "$ "; color: var(--term-cyan); }
.dwd-root.theme-terminal .dwd-stat-k { color: var(--term-mute); }
.dwd-root.theme-terminal .dwd-stat-v { color: var(--term-text); }
.dwd-root.theme-terminal .dwd-stat-v.warn { color: var(--term-amber); }
.dwd-root.theme-terminal .dwd-stat-v.over { color: var(--term-coral); }
.dwd-root.theme-terminal .dwd-progress-head { color: var(--term-mute); }
.dwd-root.theme-terminal .dwd-progress { border-radius: 2px; border-color: rgba(95, 242, 193, 0.28);
  background: rgba(95, 242, 193, 0.10); }
.dwd-root.theme-terminal .dwd-progress-fill { border-radius: 2px; background: var(--term-green); }
.dwd-root.theme-terminal .dwd-progress.over .dwd-progress-fill { background: var(--term-coral); }
.dwd-root.theme-terminal .dwd-ledger-sec { color: var(--term-green); }
.dwd-root.theme-terminal .dwd-ledger-sec::before { content: "> "; color: var(--term-cyan); }
.dwd-root.theme-terminal .dwd-flow { color: var(--term-text); }
.dwd-root.theme-terminal .dwd-flow-time { color: var(--term-mute); }
.dwd-root.theme-terminal .dwd-flow-model { color: var(--term-text); }
.dwd-root.theme-terminal .dwd-flow-amt.out { color: var(--term-green); }
.dwd-root.theme-terminal .dwd-flow-amt.hit { color: var(--term-cyan); }
.dwd-root.theme-terminal .dwd-flow-amt.miss { color: #b7c9ff; }
.dwd-root.theme-terminal .dwd-flow-amt.crit { color: #ffd166; }
.dwd-root.theme-terminal .dwd-list-empty { color: var(--term-mute); }
.dwd-root.theme-terminal .dwd-dot.out { background: var(--term-green); border-color: rgba(95, 242, 193, 0.5); }
.dwd-root.theme-terminal .dwd-dot.hit { background: var(--term-cyan); border-color: rgba(125, 249, 255, 0.5); }
.dwd-root.theme-terminal .dwd-dot.miss { background: #b7c9ff; border-color: rgba(183, 201, 255, 0.5); }
.dwd-root.theme-terminal .dwd-dot.crit { background: #ffd166; border-color: rgba(255, 209, 102, 0.5); }
.dwd-root.theme-terminal .dwd-note, .dwd-root.theme-terminal .dwd-legend { color: var(--term-mute); }
.dwd-root.theme-terminal .dwd-toggle { border-radius: 4px; border-color: rgba(95, 242, 193, 0.32);
  background: #08141c; color: #8fd8c8; }
.dwd-root.theme-terminal .dwd-toggle.on { background: rgba(95, 242, 193, 0.16);
  color: var(--term-green); border-color: var(--term-green); }
.dwd-root.theme-terminal .dwd-btn { border-radius: 6px; border-color: rgba(95, 242, 193, 0.45);
  background: #0a1a20; color: var(--term-green); box-shadow: none; }
.dwd-root.theme-terminal .dwd-btn.close { background: #08141c; color: #8fb5ae;
  border-color: rgba(111, 146, 142, 0.45); }
.dwd-root.theme-terminal .dwd-step { border-radius: 4px; border-color: rgba(95, 242, 193, 0.35);
  background: #08141c; color: var(--term-green); }
.dwd-root.theme-terminal .dwd-num-input { border-radius: 4px; border-color: rgba(95, 242, 193, 0.35);
  background: #05090e; color: var(--term-text); }
.dwd-root.theme-terminal .dwd-slider-head { color: var(--term-text); }
.dwd-root.theme-terminal .dwd-slider-val { color: var(--term-green); }
.dwd-root.theme-terminal .dwd-range::-webkit-slider-runnable-track {
  background: linear-gradient(90deg, var(--term-green) 0%, var(--term-green) var(--fill, 50%),
    #173039 var(--fill, 50%), #173039 100%);
  border-color: rgba(95, 242, 193, 0.35); }
.dwd-root.theme-terminal .dwd-range::-webkit-slider-thumb { background: #071118;
  border-color: var(--term-green); box-shadow: none; }
.dwd-root.theme-terminal .dwd-range::-moz-range-track { background: #173039;
  border-color: rgba(95, 242, 193, 0.35); }
.dwd-root.theme-terminal .dwd-range::-moz-range-progress { background: var(--term-green); }
.dwd-root.theme-terminal .dwd-range::-moz-range-thumb { background: #071118; border-color: var(--term-green); }

/* ---- v1.2: settings groups, ledger hierarchy, density ---- */
.dwd-group-title { display: flex; align-items: center; gap: 4px; margin: 9px 0 2px;
  padding-top: 6px; border-top: 1px solid rgba(74, 90, 112, 0.18);
  font-size: 9.5px; font-weight: 800; letter-spacing: 0.04em; color: #5d6a7c; }
.dwd-group-title:first-child { margin-top: 3px; padding-top: 0; border-top: 0; }
.dwd-group-title::before { content: "//"; opacity: 0.5; font-size: 8.5px; }
.dwd-block-row { margin-top: 6px; }
.dwd-block-label { margin-bottom: 2px; font-size: 11px; font-weight: 700; color: var(--ink); }
.dwd-seg.dwd-seg-full { width: 100%; }
.dwd-seg.dwd-seg-full .dwd-toggle { flex: 1 1 0; min-width: 0; padding: 2px 2px;
  font-size: 8.5px; letter-spacing: -0.02em; }
.dwd-root.theme-terminal .dwd-group-title { color: var(--term-mute);
  border-top-color: rgba(95, 242, 193, 0.18); }
.dwd-root.theme-terminal .dwd-group-title::before { content: ">"; color: var(--term-green); opacity: 0.8; }
.dwd-root.theme-terminal .dwd-block-label { color: var(--term-text); }

.dwd-ledger-hero { margin-top: 4px; padding: 7px 8px 6px; border-radius: 10px;
  background: rgba(255, 255, 255, 0.5); border: 1px solid rgba(74, 90, 112, 0.18); }
.dwd-ledger-hero-row { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; }
.dwd-ledger-hero-k { font-size: 10px; font-weight: 700; color: #68778b; white-space: nowrap; }
.dwd-ledger-hero-v { font-size: 17px; line-height: 1.15; font-weight: 800; color: var(--ink);
  font-variant-numeric: tabular-nums; letter-spacing: -0.01em; white-space: nowrap; }
.dwd-ledger-hero-v.over { color: #a84b0c; }
.dwd-ledger-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-top: 3px; }
.dwd-ledger-grid.three { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 3px; }
.dwd-ledger-cell { min-width: 0; padding: 4px 6px; border-radius: 8px;
  background: rgba(255, 255, 255, 0.42); border: 1px solid rgba(74, 90, 112, 0.14);
  display: flex; flex-direction: column; gap: 1px; }
.dwd-ledger-cell-k { font-size: 8.5px; font-weight: 700; color: #68778b; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis; }
.dwd-ledger-cell-v { font-size: 11px; font-weight: 800; color: var(--ink);
  font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dwd-ledger-cell-v.warn { color: #a84b0c; }
.dwd-ledger-grid.three .dwd-ledger-cell { padding: 4px 4px; text-align: center; }
.dwd-ledger-grid.three .dwd-ledger-cell-v { font-size: 10px; }
.dwd-root.theme-terminal .dwd-ledger-hero { background: rgba(95, 242, 193, 0.05);
  border-color: rgba(95, 242, 193, 0.22); }
.dwd-root.theme-terminal .dwd-ledger-hero-k { color: var(--term-mute); }
.dwd-root.theme-terminal .dwd-ledger-hero-v { color: var(--term-green); }
.dwd-root.theme-terminal .dwd-ledger-hero-v.over { color: var(--term-coral); }
.dwd-root.theme-terminal .dwd-ledger-cell { background: rgba(95, 242, 193, 0.05);
  border-color: rgba(95, 242, 193, 0.18); }
.dwd-root.theme-terminal .dwd-ledger-cell-k { color: var(--term-mute); }
.dwd-root.theme-terminal .dwd-ledger-cell-v { color: var(--term-text); }
.dwd-root.theme-terminal .dwd-ledger-cell-v.warn { color: var(--term-amber); }

.dwd-root.density-compact .dwd-hud { padding: 4px 8px 5px; }
.dwd-root.density-compact .dwd-money { font-size: 19px; }
.dwd-root.density-compact .dwd-rate { font-size: 8.5px; row-gap: 0; }
.dwd-root.density-compact .dwd-bite { margin-top: 0; font-size: 7.8px; line-height: 1.3; }
.dwd-root.density-compact .dwd-spark { height: 9px; margin-top: 2px; }
.dwd-root.density-compact .dwd-spark-term { margin-top: 1px; font-size: 7.5px; }
.dwd-root.density-compact .dwd-budget-bar,
.dwd-root.density-compact .dwd-budget-term { margin-top: 2px; }
.dwd-root.density-compact .dwd-panel { padding: 8px 10px 10px; }
.dwd-root.density-compact .dwd-row { margin-top: 4px; }
.dwd-root.density-compact .dwd-slider-row { margin-top: 4px; }
.dwd-root.density-relaxed .dwd-hud { padding: 8px 10px 9px; }
.dwd-root.density-relaxed .dwd-money { font-size: 21px; }
.dwd-root.density-relaxed .dwd-rate { row-gap: 2px; line-height: 1.35; }
.dwd-root.density-relaxed .dwd-bite { margin-top: 2px; line-height: 1.55; }
.dwd-root.density-relaxed .dwd-spark { margin-top: 4px; height: 13px; }
.dwd-root.density-relaxed .dwd-spark-term { margin-top: 3px; }
.dwd-root.density-relaxed .dwd-budget-bar,
.dwd-root.density-relaxed .dwd-budget-term { margin-top: 5px; }
.dwd-root.density-relaxed .dwd-panel { padding: 12px 14px 14px; }
.dwd-root.density-relaxed .dwd-row { margin-top: 7px; }
.dwd-root.density-relaxed .dwd-slider-row { margin-top: 9px; }

@keyframes dwd-combo-pop {
  0% { transform: scale(0.85); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes dwd-steam {
  0% { opacity: 0; transform: translate(0, 3px) scale(0.8, 0.5); }
  25% { opacity: 0.85; }
  100% { opacity: 0; transform: translate(var(--sx, 0px), -10px) scale(1, 1.1); }
}
@keyframes dwd-nibble {
  0% { transform: rotate(-2.6deg) translateY(0); }
  100% { transform: rotate(2.6deg) translateY(-0.8px); }
}
@keyframes dwd-pill-in {
  0% { opacity: 0; transform: scale(0.8); }
  100% { opacity: 0.62; transform: scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .dwd-combo-chip { animation: none; }
  .dwd-digit-strip { transition: none; }
  .dwd-roll.dwd-digit-anim { animation: none; }
  .dwd-steam i { animation: none; }
  .dwd-hud.streaming.eating .dwd-mini { animation: none; }
  .dwd-hud.streaming .dwd-steam { opacity: 0.6; }
  .dwd-svg-rice-shake { transition: none; }
  .dwd-pill { animation: none; }
  .dwd-progress-fill { transition: none; }
  .dwd-bite.fresh { animation: none; }
  .dwd-spark i { transition: none; }
  .dwd-budget-bar i { transition: none; }
  .dwd-fx-clip, .dwd-grain-clip { display: none; }
}
`;

    /** "-0.0015¥" — keeps two decimals, more when the amount is tiny. */
    function formatYuan(cost, withSign = true) {
      const n = Number(cost);
      if (!Number.isFinite(n) || n <= 0) return withSign ? "-0¥" : "0¥";
      const a = Math.abs(n);
      let decimals = 2;
      if (a < 0.1) decimals = 3;
      if (a < 0.01) decimals = 4;
      if (a < 0.001) decimals = 5;
      if (a < 0.0001) decimals = 6;
      let s = a.toFixed(decimals);
      if (decimals > 2) s = s.replace(/0+$/, "").replace(/\.$/, "");
      if (Number(s) === 0) s = "0.000001";
      return (withSign ? "-" : "") + s + "¥";
    }

    /** Balance line: "¥33.2147" style. */
    function formatBalance(currency, value) {
      const v = Math.max(0, Number(value) || 0);
      const sym = currency === "CNY" ? "¥" : currency === "USD" ? "$" : String(currency || "") + " ";
      return sym + v.toFixed(4);
    }

    /** The live counter keeps six decimals so the digits visibly roll. */
    function moneyDigits(total) {
      const v = Number(total);
      if (!Number.isFinite(v) || v <= 0) return "0.000000";
      return v < 1 ? v.toFixed(6) : v.toFixed(2);
    }

    /** Critical for pricier calls, cyan for cache-heavy calls, red otherwise. */
    function classify(hit, threshold = 0.02) {
      const cost = Number(hit && hit.cost) || 0;
      const hitTokens = Number(hit && hit.hit) || 0;
      const missTokens = Number(hit && hit.miss) || 0;
      const total = hitTokens + missTokens;
      const ratio = total > 0 ? hitTokens / total : 0;
      const cut = Number.isFinite(Number(threshold)) && Number(threshold) > 0 ? Number(threshold) : 0.02;
      if (cost >= cut) return "crit";
      if (ratio >= 0.6) return "hit";
      return "";
    }

    /**
     * Which spend bucket dominates this call, using the host's per-million
     * weights (hit 0.02, miss 1, out 4): "crit" | "out" | "hit" | "miss" | "".
     * Keeps classify()'s legacy contract intact while rendering uses this.
     */
    function dominantClass(hit, threshold = 0.02) {
      const cost = Number(hit && hit.cost) || 0;
      const cut = Number.isFinite(Number(threshold)) && Number(threshold) > 0 ? Number(threshold) : 0.02;
      if (cost >= cut) return "crit";
      const hTok = Math.max(0, Number(hit && hit.hit) || 0);
      const mTok = Math.max(0, Number(hit && hit.miss) || 0);
      const oTok = Math.max(0, Number(hit && hit.out) || 0);
      const wh = hTok * 0.02;
      const wm = mTok * 1;
      const wo = oTok * 4;
      if (wh <= 0 && wm <= 0 && wo <= 0) return "";
      if (wo >= wh && wo >= wm) return "out";
      if (wm >= wh) return "miss";
      return "hit";
    }

    /** Theme id normalisation and double-tap cycle: steel → blue → cooker → terminal → steel. */
    function normalizeTheme(value) {
      return THEMES.includes(value) ? value : "steel";
    }
    function nextTheme(theme) {
      const i = THEMES.indexOf(normalizeTheme(theme));
      return THEMES[(i + 1) % THEMES.length];
    }

    /** Background-tab awareness: pause high-frequency timers while hidden. */
    function pageIsHidden(doc) {
      try {
        const d = doc === undefined ? (typeof document !== "undefined" ? document : null) : doc;
        return !!(d && d.hidden === true);
      } catch {
        return false;
      }
    }
    function pollDelayFor(hidden, streamActive) {
      return hidden ? HIDDEN_POLL_MS : streamActive ? POLL_MS : IDLE_POLL_MS;
    }

    /** Style preset / digit style / audio pack / density normalisation. */
    function normalizePreset(value) {
      return PRESETS.includes(value) || value === "custom" ? value : DEFAULTS.stylePreset;
    }
    function normalizeDigitStyle(value) {
      return DIGIT_STYLES.includes(value) ? value : DEFAULTS.digitStyle;
    }
    function normalizeAudioPack(value) {
      return AUDIO_PACKS.includes(value) ? value : DEFAULTS.audioPack;
    }
    function normalizeDensity(value) {
      return DENSITIES.includes(value) ? value : DEFAULTS.density;
    }
    function presetSettings(name) {
      const key = PRESETS.includes(name) ? name : DEFAULTS.stylePreset;
      return { ...PRESET_SETTINGS[key] };
    }

    /** Full-bowl base amount: 0 = off; otherwise 5–500 CNY. */
    function normalizeFullBase(value) {
      const n = Number(value);
      if (!Number.isFinite(n) || n <= 0) return 0;
      return Math.min(500, Math.max(5, n));
    }

    function normalizeCritThreshold(value) {
      const n = Number(value);
      if (!Number.isFinite(n)) return 0.02;
      return Math.round(Math.min(0.5, Math.max(0.005, n)) * 1000) / 1000;
    }

    /** Single crit cue threshold: a charge at or above ¥threshold (default ¥0.02). */
    function isCritCharge(cost, threshold = 0.02) {
      const c = Number(cost) || 0;
      return c >= normalizeCritThreshold(threshold);
    }

    /** Balance-linked rice fill: 0 (empty) … 1 (full). Off / unknown → full. */
    function riceRatio(balance, fullBase) {
      const base = Number(fullBase);
      if (!(base > 0)) return 1;
      if (balance === null || balance === undefined) return 1;
      const b = Number(balance);
      if (!Number.isFinite(b)) return 1;
      if (b <= 0) return 0;
      return Math.min(1, b / base);
    }

    function riceStage(ratio) {
      const r = Math.max(0, Math.min(1, Number(ratio) || 0));
      if (r <= 0) return "empty";
      if (r < 0.15) return "low";
      if (r < 0.45) return "half";
      if (r < 0.85) return "high";
      return "full";
    }

    /** Vertical scale for the rice mound (0 for empty/low → grain dots instead). */
    function riceMoundScale(ratio) {
      const r = Math.max(0, Math.min(1, Number(ratio) || 0));
      if (r < 0.15) return 0;
      if (r < 0.45) return 0.5 + ((r - 0.15) / 0.3) * 0.2;
      if (r < 0.85) return 0.7 + ((r - 0.45) / 0.4) * 0.2;
      return 0.9 + ((r - 0.85) / 0.15) * 0.1;
    }

    /** 1–3 grains per charge; bigger bites eat a couple more grains. */
    function grainDropCount(cost, threshold = 0.02) {
      const cut = normalizeCritThreshold(threshold);
      const c = Number(cost) || 0;
      if (c >= cut * 2.5) return 3;
      if (c >= cut) return 2;
      return 1;
    }

    /** Combo rank title shown next to 干饭 ×N. */
    function comboTitle(n) {
      const c = Math.max(0, Math.floor(Number(n) || 0));
      if (c >= 30) return "白饭加特林";
      if (c >= 20) return "干饭第一名";
      if (c >= 15) return "得加钱";
      if (c >= 10) return "我可不是便宜货";
      if (c >= 5) return "添饭";
      if (c >= 3) return "干饭中";
      return "";
    }

    /** "这一口 -¥0.0004 · +12 tok" (terminal: "> 这一口 -¥0.0004 +12 tok"). */
    function formatBite(cost, tokens, terminal) {
      const c = Number(cost) || 0;
      if (!(c > 0)) return terminal ? "> 这一口 还没开吃" : "这一口 还没开吃";
      const t = Math.max(0, Number(tokens) || 0);
      const shown = t >= 10000 ? formatTokens(t) : String(Math.round(t));
      if (terminal) return "> 这一口 -" + formatAmount(c) + " +" + shown + " tok";
      return "这一口 -" + formatAmount(c) + " · +" + shown + " tok";
    }

    /** 20-sample speed window (each sample is one 1.5 s slice; 30 s total). */
    function pushSpark(prev, value, max = SPARK_BARS) {
      const cap = Math.max(1, Math.floor(Number(max) || SPARK_BARS));
      const list = Array.isArray(prev) ? prev.slice(-cap) : [];
      const v = Number(value);
      list.push(Number.isFinite(v) && v > 0 ? v : 0);
      while (list.length > cap) list.shift();
      while (list.length < cap) list.unshift(0);
      return list;
    }

    function sparkHeights(values) {
      const list = Array.isArray(values) ? values.map((v) => Math.max(0, Number(v) || 0)) : [];
      const max = list.reduce((m, v) => Math.max(m, v), 0);
      if (!(max > 0)) return list.map(() => 0);
      return list.map((v) => (v > 0 ? Math.round(Math.max(0.12, Math.min(1, v / max)) * 1000) / 1000 : 0));
    }

    /** Terminal speed spark line: 8-level block glyphs, "·" for zero samples. */
    function sparkGlyphs(values) {
      const levels = "▁▂▃▄▅▆▇█";
      return sparkHeights(values)
        .map((h) => {
          if (!(h > 0)) return "·";
          const idx = Math.max(0, Math.min(7, Math.ceil(h * 8) - 1));
          return levels[idx];
        })
        .join("");
    }

    /** Terminal budget bar: 10 block cells, e.g. ■■■□□□□□□□. */
    function budgetBlocks(pct, cells = 10) {
      const n = Math.max(1, Math.floor(Number(cells) || 10));
      const p = Math.max(0, Math.min(1, Number(pct) || 0));
      let filled = Math.round(p * n);
      if (p > 0) filled = Math.max(1, filled);
      filled = Math.min(n, filled);
      return "■".repeat(filled) + "□".repeat(n - filled);
    }


    /** "HH:MM:SS" countdown; "" for non-finite input. */
    function formatCountdown(ms) {
      const n = Number(ms);
      if (!Number.isFinite(n)) return "";
      const total = Math.max(0, Math.floor(n / 1000));
      const pad = (v) => String(v).padStart(2, "0");
      return pad(Math.floor(total / 3600)) + ":" + pad(Math.floor((total % 3600) / 60)) + ":" + pad(total % 60);
    }

    /** Beijing calendar day ("YYYY-MM-DD") of an epoch-ms instant. */
    function beijingDayOf(ms) {
      const n = Number(ms);
      if (!Number.isFinite(n)) return "";
      try {
        return new Date(n + 8 * 3600 * 1000).toISOString().slice(0, 10);
      } catch {
        return "";
      }
    }

    /** Beijing "HH:MM:SS" of an epoch-ms timestamp. */
    function formatClock(ts) {
      const n = Number(ts);
      if (!Number.isFinite(n)) return "--:--:--";
      try {
        return new Date(n + 8 * 3600 * 1000).toISOString().slice(11, 19);
      } catch {
        return "--:--:--";
      }
    }

    function shortModel(model) {
      const raw = String(model || "");
      const lower = raw.toLowerCase();
      if (lower.includes("pro")) return "pro";
      if (lower.includes("flash")) return "flash";
      return raw ? raw.slice(0, 10) : "ds";
    }

    function costDigits(cost) {
      const n = Number(cost);
      const a = Math.abs(Number.isFinite(n) ? n : 0);
      if (!(a > 0)) return "0";
      let decimals = 2;
      if (a < 0.1) decimals = 3;
      if (a < 0.01) decimals = 4;
      if (a < 0.001) decimals = 5;
      if (a < 0.0001) decimals = 6;
      let s = a.toFixed(decimals);
      if (decimals > 2) s = s.replace(/0+$/, "").replace(/\.$/, "");
      if (Number(s) === 0) s = "0.000001";
      return s;
    }

    /** "¥0.0015" / "¥12.00" style for the ledger and bill copy. */
    function formatAmount(cost) {
      const n = Number(cost);
      if (!Number.isFinite(n) || n <= 0) return "¥0";
      return "¥" + costDigits(n);
    }

    function formatTokens(value) {
      const v = Math.max(0, Number(value) || 0);
      if (v >= 1e6) return (v / 1e6).toFixed(2) + "M";
      if (v >= 1e3) return (v / 1e3).toFixed(1) + "k";
      return String(Math.round(v));
    }

    /** Plain-text bill summary + recent flows for the copy button. */
    function buildBill(input) {
      const d = input || {};
      const today = d.today && typeof d.today === "object" ? d.today : {};
      const spent = Number(today.spent) || 0;
      const calls = Number(today.calls) || 0;
      const hit = Number(today.hit) || 0;
      const miss = Number(today.miss) || 0;
      const out = Number(today.out) || 0;
      const saved = Number(today.saved) || 0;
      const totalIn = hit + miss;
      const rate = totalIn > 0 ? ((hit / totalIn) * 100).toFixed(1) + "%" : "—";
      const budget = Number(d.budget) || 0;
      const critThreshold = d.critThreshold;
      const lines = [];
      lines.push("大白饭账单 · " + (today.day || beijingDayOf(d.nowMs || Date.now())));
      lines.push("今日花费：" + formatAmount(spent));
      if (budget > 0) {
        const pct = Math.min(100, Math.round((spent / budget) * 100));
        lines.push("每日预算：" + formatAmount(budget) + "（已用 " + pct + "%" + (spent >= budget ? "，已超预算" : "") + "）");
      }
      lines.push("今日调用：" + calls + " 笔");
      lines.push(
        "Tokens：命中 " + formatTokens(hit) + " · 未命中 " + formatTokens(miss) + " · 输出 " + formatTokens(out),
      );
      lines.push("缓存命中率：" + rate);
      lines.push("缓存省下：" + formatAmount(saved));
      const bal = d.balance;
      lines.push(
        "当前余额：" +
          (bal && Number.isFinite(Number(bal.value))
            ? formatBalance(bal.currency, Number(bal.value))
            : "还没盛饭"),
      );
      lines.push(
        "当前时段：" +
          (d.marketPeak ? "峰" : "谷") +
          (d.countdown ? " · 距" + (d.marketPeak ? "谷 " : "峰 ") + d.countdown : ""),
      );
      const list = Array.isArray(d.recent) ? d.recent.slice(0, 10) : [];
      if (list.length) {
        lines.push("最近流水：");
        for (const item of list) {
          const bucket = dominantClass(item, critThreshold) || "out";
          const label =
            bucket === "crit" ? "暴击" : bucket === "hit" ? "命中" : bucket === "miss" ? "输入" : "输出";
          lines.push(formatClock(item.ts) + " " + shortModel(item.model) + " -" + formatAmount(item.cost) + " " + label);
        }
      }
      return lines.join("\n");
    }

    /**
     * Advance the hit cursor from one /feed answer. Returns the next cursor and
     * the fresh hits to show. First answer (cursor < 0) only seeds the cursor;
     * a smaller `seq` than the cursor means the engine restarted its buffer.
     */
    function decideCursor(cursor, data) {
      const latest = Number(data && data.seq) || 0;
      if (cursor < 0) return { cursor: latest, hits: [] };
      if (latest < cursor) return { cursor: 0, hits: [] };
      const list = Array.isArray(data && data.hits) ? data.hits : [];
      const fresh = [];
      let next = cursor;
      for (const hit of list) {
        const s = Number(hit && hit.seq) || 0;
        if (s > next) {
          next = s;
          fresh.push(hit);
        }
      }
      return { cursor: next, hits: fresh };
    }

    function readFlag(key, fallback = true) {
      try {
        const raw = window.localStorage.getItem(key);
        if (raw === null) return fallback;
        return raw !== "0" && raw !== "false";
      } catch {
        return fallback;
      }
    }
    function writeFlag(key, value) {
      try {
        window.localStorage.setItem(key, value ? "1" : "0");
      } catch {
        // private mode / quota
      }
    }
    function readNum(key, fallback, min, max) {
      try {
        const raw = window.localStorage.getItem(key);
        if (raw === null) return fallback;
        const n = Number(raw);
        if (!Number.isFinite(n)) return fallback;
        return Math.min(max, Math.max(min, n));
      } catch {
        return fallback;
      }
    }
    function writeNum(key, value) {
      try {
        window.localStorage.setItem(key, String(value));
      } catch {
        // ignore
      }
    }
    function readTheme() {
      try {
        return normalizeTheme(window.localStorage.getItem(STORE.theme));
      } catch {
        return "steel";
      }
    }
    function writeTheme(value) {
      try {
        window.localStorage.setItem(STORE.theme, normalizeTheme(value));
      } catch {
        // ignore
      }
    }
    function writeText(key, value) {
      try {
        window.localStorage.setItem(key, String(value));
      } catch {
        // ignore
      }
    }
    function readPreset() {
      try {
        return normalizePreset(window.localStorage.getItem(STORE.stylePreset));
      } catch {
        return DEFAULTS.stylePreset;
      }
    }
    function readDigitStyle() {
      try {
        return normalizeDigitStyle(window.localStorage.getItem(STORE.digitStyle));
      } catch {
        return DEFAULTS.digitStyle;
      }
    }
    function readDensity() {
      try {
        return normalizeDensity(window.localStorage.getItem(STORE.density));
      } catch {
        return DEFAULTS.density;
      }
    }
    function readAudioPack() {
      try {
        const raw = window.localStorage.getItem(STORE.audioPack);
        if (raw !== null) return normalizeAudioPack(raw);
        // Legacy master mute toggle from v0.7–v1.1.
        const legacy = window.localStorage.getItem(STORE.sound);
        if (legacy === "0" || legacy === "false") return "off";
      } catch {
        // ignore
      }
      return DEFAULTS.audioPack;
    }
    function readVolume() {
      return readNum(STORE.volume, DEFAULTS.volume, 0, 100);
    }
    function readFreq() {
      const n = readNum(STORE.freq, 500, 500, 1000);
      return n >= 750 ? 1000 : 500;
    }
    function readPos() {
      try {
        const raw = window.localStorage.getItem(STORE.pos);
        const p = raw ? JSON.parse(raw) : null;
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) return { x: p.x, y: p.y };
      } catch {
        // ignore
      }
      return null;
    }
    function writePos(pos) {
      try {
        window.localStorage.setItem(STORE.pos, JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) }));
      } catch {
        // ignore
      }
    }
    function copyToClipboard(text) {
      const fallback = () => {
        try {
          if (typeof document === "undefined" || !document.body) return false;
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.top = "-1000px";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          let ok = false;
          try {
            ok = !!(document.execCommand && document.execCommand("copy"));
          } catch {
            ok = false;
          }
          document.body.removeChild(ta);
          return ok;
        } catch {
          return false;
        }
      };
      try {
        if (
          typeof navigator !== "undefined" &&
          navigator.clipboard &&
          typeof navigator.clipboard.writeText === "function"
        ) {
          navigator.clipboard.writeText(text).catch(() => fallback());
          return;
        }
      } catch {
        // fall through
      }
      fallback();
    }

    let audioCtx = null;
    let audioUnlocked = false;
    function prefersReducedMotion() {
      try {
        return (
          typeof window !== "undefined" &&
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
        );
      } catch {
        return false;
      }
    }
    function getAudioCtx() {
      if (audioCtx) return audioCtx;
      try {
        if (typeof window === "undefined") return null;
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        audioCtx = new Ctor();
        return audioCtx;
      } catch {
        return null;
      }
    }
    /** Lazy init after the first user gesture; silently no-ops if blocked. */
    function unlockAudio() {
      audioUnlocked = true;
      try {
        const ctx = getAudioCtx();
        if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") {
          const p = ctx.resume();
          if (p && typeof p.catch === "function") p.catch(() => {});
        }
      } catch {
        // audio is a nicety
      }
    }
    function audioOsc(ctx, type, freq, freqEnd, start, attack, decay, peak) {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, freq), start);
        if (freqEnd && freqEnd !== freq) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + attack + decay);
        }
        const p = Math.max(0.0002, peak);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(p, start + attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + attack + decay + 0.02);
      } catch {
        // ignore single oscillator failures
      }
    }
    function audioTap(ctx, start, dur, peak, freq) {
      try {
        if (typeof ctx.createBuffer !== "function") return;
        const sr = Math.max(8000, Number(ctx.sampleRate) || 44100);
        const len = Math.max(1, Math.floor(sr * dur));
        const buf = ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(Math.max(0.0002, peak), start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        let node = src;
        if (typeof ctx.createBiquadFilter === "function") {
          const filter = ctx.createBiquadFilter();
          filter.type = "bandpass";
          filter.frequency.setValueAtTime(freq, start);
          if (filter.Q && typeof filter.Q.setValueAtTime === "function") {
            filter.Q.setValueAtTime(0.9, start);
          }
          src.connect(filter);
          node = filter;
        }
        node.connect(gain).connect(ctx.destination);
        src.start(start);
        src.stop(start + dur + 0.02);
      } catch {
        // ignore tap failures
      }
    }
    /**
     * WebAudio packs: off / electronic (soft sine) / knock (ceramic+wood spoon)
     * / ding (rice-cooker chime). Short, volume-scaled, silently skipped when
     * the environment has no WebAudio or the user has not interacted yet.
     */
    function playPack(packInput, kind, volumeInput) {
      const pack = normalizeAudioPack(packInput);
      if (pack === "off" || !audioUnlocked) return;
      const vol = Math.max(0, Math.min(100, Number(volumeInput) || 0)) / 100;
      if (vol <= 0) return;
      const ctx = getAudioCtx();
      if (!ctx) return;
      try {
        if (ctx.state === "suspended" && typeof ctx.resume === "function") {
          const p = ctx.resume();
          if (p && typeof p.catch === "function") p.catch(() => {});
        }
        const t = ctx.currentTime + 0.001;
        const crit = kind === "crit";
        const press = kind === "press";
        const warn = kind === "warn";
        if (pack === "knock") {
          if (press) {
            audioTap(ctx, t, 0.035, 0.16 * vol, 900);
            audioOsc(ctx, "sine", 340, 280, t, 0.004, 0.05, 0.07 * vol);
            return;
          }
          if (warn) {
            audioTap(ctx, t, 0.045, 0.14 * vol, 1100);
            audioOsc(ctx, "sine", 520, 460, t, 0.004, 0.07, 0.07 * vol);
            return;
          }
          if (crit) {
            audioTap(ctx, t, 0.045, 0.2 * vol, 1900);
            audioOsc(ctx, "sine", 760, 700, t, 0.004, 0.06, 0.09 * vol);
            audioTap(ctx, t + 0.065, 0.04, 0.17 * vol, 2300);
            audioOsc(ctx, "sine", 940, 860, t + 0.065, 0.004, 0.055, 0.08 * vol);
            return;
          }
          audioTap(ctx, t, 0.04, 0.17 * vol, 1700);
          audioOsc(ctx, "sine", 600, 560, t, 0.004, 0.055, 0.075 * vol);
          return;
        }
        if (pack === "ding") {
          if (press) {
            audioOsc(ctx, "sine", 784, 760, t, 0.004, 0.08, 0.055 * vol);
            return;
          }
          if (warn) {
            audioOsc(ctx, "sine", 880, 840, t, 0.006, 0.16, 0.085 * vol);
            audioOsc(ctx, "sine", 660, 640, t, 0.006, 0.18, 0.05 * vol);
            return;
          }
          if (crit) {
            audioOsc(ctx, "sine", 1318, 1318, t, 0.004, 0.12, 0.085 * vol);
            audioOsc(ctx, "sine", 1976, 1976, t, 0.004, 0.08, 0.03 * vol);
            audioOsc(ctx, "sine", 1568, 1568, t + 0.07, 0.004, 0.13, 0.06 * vol);
            return;
          }
          audioOsc(ctx, "sine", 1046, 1046, t, 0.004, 0.14, 0.075 * vol);
          audioOsc(ctx, "sine", 1568, 1568, t, 0.004, 0.09, 0.025 * vol);
          return;
        }
        // electronic: soft sine blips
        if (press) {
          audioOsc(ctx, "sine", 520, 480, t, 0.006, 0.045, 0.055 * vol);
          return;
        }
        if (warn) {
          audioOsc(ctx, "sine", 760, 560, t, 0.008, 0.15, 0.08 * vol);
          return;
        }
        if (crit) {
          audioOsc(ctx, "sine", 988, 988, t, 0.005, 0.07, 0.085 * vol);
          audioOsc(ctx, "sine", 1318, 1318, t + 0.055, 0.005, 0.08, 0.07 * vol);
          return;
        }
        audioOsc(ctx, "sine", 880, 760, t, 0.006, 0.075, 0.08 * vol);
      } catch {
        // audio is a nicety
      }
    }
    const STAR_PATH = "M0 -8 C1.2 -2.4 2.4 -1.2 8 0 C2.4 1.2 1.2 2.4 0 8 C-1.2 2.4 -2.4 1.2 -8 0 C-2.4 -1.2 -1.2 -2.4 0 -8 Z";

    function Overlay() {
      const root = useRef(null);
      const anchorRef = useRef(null);
      const hudRef = useRef(null);
      const bowlArtRef = useRef(null);
      const riceShakeRef = useRef(null);
      const riceShakeBlueRef = useRef(null);
      const riceShakeCookerRef = useRef(null);
      const riceShakeTermRef = useRef(null);
      const moneyRef = useRef(null);
      const drag = useRef(null);
      const hold = useRef(null);
      const suppressed = useRef(false);
      const boxRef = useRef({ w: 0, h: 0 });
      const baseBoxRef = useRef({ w: 144, h: 64 });
      const scaleRef = useRef(0.8);
      const spawnRef = useRef(null);
      const chompRef = useRef(null);
      const lastChompRef = useRef(0);
      const comboN = useRef(0);
      const lastHitAt = useRef(0);
      const comboTimer = useRef(null);
      const toneTimer = useRef(null);
      const copiedTimer = useRef(null);
      const critTimer = useRef(null);
      const grainTimer = useRef(null);
      const digitFxTimer = useRef(null);
      const lastDigitTextRef = useRef("");
      const lastDigitFxAtRef = useRef(0);
      const digitFxReadyRef = useRef(false);
      const fxSeq = useRef(0);
      const lastBowlTap = useRef(0);
      const tickTokRef = useRef(0);
      const outPriceRef = useRef(8);
      const sparkPrevRef = useRef(0);
      const shownRef = useRef(0);
      const shownBalanceRef = useRef(0);
      const resyncTickRef = useRef(false);
      const feedKickRef = useRef(null);
      const alertRef = useRef({ lowWas: false, lowDay: "", budgetWas: false, budgetDay: "" });
      const targetRef = useRef(0);
      const liveSumRef = useRef(0);
      const liveTokRef = useRef(0);
      const liveTokSumRef = useRef(0);
      const rateRef = useRef(0);
      const lastTickRef = useRef(0);
      const lastActivityRef = useRef(Date.now());
      const firstGraceUntil = useRef(Date.now() + START_GRACE_MS);
      const pillHold = useRef(null);
      const pillLong = useRef(false);

      const [position, setPosition] = useState(() => readPos());
      const [baseBox, setBaseBox] = useState({ w: 144, h: 64 });
      const [dragging, setDragging] = useState(false);
      const [combo, setCombo] = useState(null);
      const [spendTone, setSpendTone] = useState("");
      const [panel, setPanel] = useState(false);
      const [tab, setTab] = useState("ledger");
      const [copied, setCopied] = useState(false);
      const [on, setOn] = useState(() => readFlag(STORE.on, true));
      const [stylePreset, setStylePreset] = useState(() => readPreset());
      const [digitStyle, setDigitStyle] = useState(() => readDigitStyle());
      const [audioPack, setAudioPack] = useState(() => readAudioPack());
      const [volumePct, setVolumePct] = useState(() => readVolume());
      const [density, setDensity] = useState(() => readDensity());
      const [digitFx, setDigitFx] = useState(null);
      const [comboOn, setComboOn] = useState(() => readFlag(STORE.combo, true));
      const [bowlAnim, setBowlAnim] = useState(() => readFlag(STORE.bowlAnim, true));
      const [showBalance, setShowBalance] = useState(() => readFlag(STORE.showBalance, true));
      const [showRate, setShowRate] = useState(() => readFlag(STORE.showRate, true));
      const [showChip, setShowChip] = useState(() => readFlag(STORE.showChip, true));
      const [showBite, setShowBite] = useState(() => readFlag(STORE.showBite, true));
      const [showSpark, setShowSpark] = useState(() => readFlag(STORE.showSpark, true));
      const [showBudgetBar, setShowBudgetBar] = useState(() => readFlag(STORE.showBudgetBar, true));
      const [theme, setTheme] = useState(() => readTheme());
      const [showCountdown, setShowCountdown] = useState(() => readFlag(STORE.countdown, true));
      const [idleHide, setIdleHide] = useState(() => readFlag(STORE.idleHide, true));
      const [idleDelay, setIdleDelay] = useState(() => readNum(STORE.idleDelay, 8, 3, 30));
      const [warnBelow, setWarnBelow] = useState(() => readNum(STORE.warnBelow, 5, 0, 100000));
      const [budget, setBudget] = useState(() => readNum(STORE.budget, 0, 0, 100000));
      const [fullBase, setFullBase] = useState(() =>
        normalizeFullBase(readNum(STORE.fullBase, 50, 0, 500)),
      );
      const [critThreshold, setCritThreshold] = useState(() =>
        normalizeCritThreshold(readNum(STORE.critThreshold, 0.02, 0.005, 0.5)),
      );
      const [nowMs, setNowMs] = useState(() => Date.now());
      const [wakeUntil, setWakeUntil] = useState(0);
      const [scalePct, setScalePct] = useState(() => readNum(STORE.scale, 80, 60, 150));
      const [opacityPct, setOpacityPct] = useState(() => readNum(STORE.opacity, 100, 50, 100));
      const [fxPct, setFxPct] = useState(() => readNum(STORE.fx, 60, 0, 200));
      const [freqMs, setFreqMs] = useState(() => readFreq());
      const [settled, setSettled] = useState(0);
      const [live, setLive] = useState([]);
      const [market, setMarket] = useState({ peak: false, flashOut: 4, proOut: 13.5, nextChangeAt: null });
      const [today, setToday] = useState({ day: "", spent: 0, calls: 0, hit: 0, miss: 0, out: 0, saved: 0 });
      const [recent, setRecent] = useState([]);
      const [balance, setBalance] = useState(null);
      const [shown, setShown] = useState(0);
      const [shownBalance, setShownBalance] = useState(0);
      const [pageVisible, setPageVisible] = useState(() => !pageIsHidden());
      const [bite, setBite] = useState(null);
      const [spark, setSpark] = useState(() => pushSpark([], 0));
      const [critFx, setCritFx] = useState(null);
      const [grainDrops, setGrainDrops] = useState(null);
      const balanceTargetRef = useRef(null);
      const hasBalanceRef = useRef(false);

      const scale = scalePct / 100;
      const opacity = opacityPct / 100;
      const fx = fxPct / 100;
      scaleRef.current = scale;

      const settings = useRef({});
      settings.current = {
        on,
        audioPack,
        volume: volumePct,
        digitStyle,
        combo: comboOn,
        bowlAnim,
        fx,
        scale,
        fullBase,
        critThreshold,
      };

      let liveSum = 0;
      let rate = 0;
      let current = null;
      for (const s of live) {
        liveSum += Number(s.estCost) || 0;
        if (!current || Number(s.tokPerSec) > Number(current.tokPerSec)) current = s;
      }
      if (current) rate = Number(current.tokPerSec) || 0;
      const liveActive = live.length > 0;
      shownRef.current = shown;
      shownBalanceRef.current = shownBalance;
      const tweenTarget = settled + liveSum;
      targetRef.current = tweenTarget;
      const balanceTarget =
        balance && Number.isFinite(Number(balance.value)) ? Number(balance.value) : null;
      balanceTargetRef.current = balanceTarget;

      const clamp = (point) => {
        const b = boxRef.current;
        const el = anchorRef.current;
        const s = scaleRef.current || 1;
        const bb = baseBoxRef.current;
        const w = (el && el.offsetWidth) || Math.round((bb.w || 126) * s);
        const hh = (el && el.offsetHeight) || Math.round((bb.h || 128) * s);
        return {
          x: Math.max(0, Math.min(point.x, Math.max(0, b.w - w))),
          y: Math.max(0, Math.min(point.y, Math.max(0, b.h - hh))),
        };
      };

      const touch = (at) => {
        const t = Number.isFinite(at) ? at : Date.now();
        lastActivityRef.current = t;
        setNowMs(t);
      };

      const playSound = (kind) => {
        const s = settings.current;
        playPack(s.audioPack, kind, s.volume);
      };

      const chomp = () => {
        const now = Date.now();
        if (now - lastChompRef.current < 240) return;
        if (!settings.current.bowlAnim || prefersReducedMotion()) return;
        lastChompRef.current = now;
        const el = bowlArtRef.current;
        if (el && typeof el.animate === "function") {
          try {
            el.animate(
              [
                { transform: "scale(1, 1)" },
                { transform: "scale(1.05, 0.96)", offset: 0.3 },
                { transform: "scale(0.95, 1.06)", offset: 0.62 },
                { transform: "scale(1, 1)" },
              ],
              { duration: 180, easing: "ease-out" },
            );
          } catch {
            // older webviews
          }
        }
        for (const rice of [
          riceShakeRef.current,
          riceShakeBlueRef.current,
          riceShakeCookerRef.current,
          riceShakeTermRef.current,
        ]) {
          if (rice && typeof rice.animate === "function") {
            try {
              rice.animate(
                [
                  { transform: "translateY(0) rotate(0deg) scale(1, 1)" },
                  { transform: "translateY(1px) rotate(-0.9deg) scale(1.02, 0.96)", offset: 0.35 },
                  { transform: "translateY(0) rotate(0.7deg) scale(0.99, 1.02)", offset: 0.7 },
                  { transform: "translateY(0) rotate(0deg) scale(1, 1)" },
                ],
                { duration: 180, easing: "ease-out" },
              );
            } catch {
              // older webviews
            }
          }
        }
      };
      chompRef.current = chomp;

      const pulseMoney = () => {
        const el = moneyRef.current;
        if (!el || typeof el.animate !== "function" || prefersReducedMotion()) return;
        const f = Math.max(0, Math.min(2, Number(settings.current.fx) || 0));
        if (f <= 0) return;
        const k = Math.max(0.6, Math.min(1.25, 0.7 + 0.5 * f));
        const s = 1.05 * k;
        try {
          el.animate(
            [
              { transform: "scale(1)" },
              { transform: "translateY(-1.5px) scale(" + s.toFixed(3) + ")", offset: 0.32 },
              { transform: "translateY(0.5px) scale(0.995)", offset: 0.68 },
              { transform: "scale(1)" },
            ],
            { duration: 190, easing: "ease-out" },
          );
        } catch {
          // older webviews
        }
      };

      useLayoutEffect(() => {
        const sync = () => {
          const node = root.current;
          const next = { w: node ? node.clientWidth : 0, h: node ? node.clientHeight : 0 };
          boxRef.current = next;
          const el = hudRef.current;
          if (el && el.offsetWidth && el.offsetHeight) {
            const measured = { w: el.offsetWidth, h: el.offsetHeight };
            baseBoxRef.current = measured;
            setBaseBox((prev) => (prev.w === measured.w && prev.h === measured.h ? prev : measured));
          }
          setPosition((point) => (point ? clamp(point) : point));
        };
        sync();
        let observer = null;
        try {
          observer = new ResizeObserver(sync);
          if (root.current) observer.observe(root.current);
          if (hudRef.current) observer.observe(hudRef.current);
        } catch {
          // older webviews
        }
        return () => {
          if (observer) observer.disconnect();
          const active = drag.current;
          drag.current = null;
          const node = anchorRef.current;
          if (active && node && node.hasPointerCapture && node.hasPointerCapture(active.id)) {
            node.releasePointerCapture(active.id);
          }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);

      useEffect(() => writeFlag(STORE.on, on), [on]);
      useEffect(() => writeText(STORE.stylePreset, normalizePreset(stylePreset)), [stylePreset]);
      useEffect(() => writeText(STORE.digitStyle, normalizeDigitStyle(digitStyle)), [digitStyle]);
      useEffect(() => writeText(STORE.audioPack, normalizeAudioPack(audioPack)), [audioPack]);
      useEffect(() => writeNum(STORE.volume, Math.round(volumePct)), [volumePct]);
      useEffect(() => writeText(STORE.density, normalizeDensity(density)), [density]);
      useEffect(() => writeFlag(STORE.combo, comboOn), [comboOn]);
      useEffect(() => writeFlag(STORE.bowlAnim, bowlAnim), [bowlAnim]);
      useEffect(() => writeFlag(STORE.showBalance, showBalance), [showBalance]);
      useEffect(() => writeFlag(STORE.showRate, showRate), [showRate]);
      useEffect(() => writeFlag(STORE.showChip, showChip), [showChip]);
      useEffect(() => writeFlag(STORE.showBite, showBite), [showBite]);
      useEffect(() => writeFlag(STORE.showSpark, showSpark), [showSpark]);
      useEffect(() => writeFlag(STORE.showBudgetBar, showBudgetBar), [showBudgetBar]);
      useEffect(() => writeTheme(theme), [theme]);
      useEffect(() => writeFlag(STORE.countdown, showCountdown), [showCountdown]);
      useEffect(() => writeFlag(STORE.idleHide, idleHide), [idleHide]);
      useEffect(() => writeNum(STORE.idleDelay, Math.round(idleDelay)), [idleDelay]);
      useEffect(() => writeNum(STORE.warnBelow, Math.round(warnBelow * 100) / 100), [warnBelow]);
      useEffect(() => writeNum(STORE.budget, Math.round(budget * 100) / 100), [budget]);
      useEffect(() => writeNum(STORE.fullBase, normalizeFullBase(fullBase)), [fullBase]);
      useEffect(() => writeNum(STORE.critThreshold, normalizeCritThreshold(critThreshold)), [critThreshold]);
      // v0.5 stored its bigger defaults; roll them once to the compact 0.6 look.
      useEffect(() => {
        try {
          const key = "dsh-rice-meter:ui-ver";
          if (Number(window.localStorage.getItem(key) || 0) < 6) {
            setScalePct(80);
            setFxPct(60);
            window.localStorage.setItem(key, "6");
          }
        } catch {
          // ignore
        }
      }, []);

      useEffect(() => writeNum(STORE.scale, Math.round(scalePct)), [scalePct]);
      useEffect(() => writeNum(STORE.opacity, Math.round(opacityPct)), [opacityPct]);
      useEffect(() => writeNum(STORE.fx, Math.round(fxPct)), [fxPct]);
      useEffect(() => writeNum(STORE.freq, freqMs), [freqMs]);

      useEffect(() => {
        setPosition((point) => (point ? clamp(point) : point));
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [scalePct, baseBox.w, baseBox.h]);

      useEffect(() => {
        return () => {
          if (hold.current) clearTimeout(hold.current);
          if (comboTimer.current) clearTimeout(comboTimer.current);
          if (toneTimer.current) clearTimeout(toneTimer.current);
          if (critTimer.current) clearTimeout(critTimer.current);
          if (grainTimer.current) clearTimeout(grainTimer.current);
          if (digitFxTimer.current) clearTimeout(digitFxTimer.current);
          if (pillHold.current) clearTimeout(pillHold.current);
          if (copiedTimer.current) clearTimeout(copiedTimer.current);
        };
      }, []);

      // Pause high-frequency timers while the page is hidden; resume + align
      // instantly when it becomes visible again.
      useEffect(() => {
        if (typeof document === "undefined" || typeof document.addEventListener !== "function") {
          return undefined;
        }
        const onVisibility = () => {
          const visible = !pageIsHidden(document);
          setPageVisible(visible);
          if (visible) {
            setNowMs(Date.now());
            resyncTickRef.current = true;
            if (typeof feedKickRef.current === "function") feedKickRef.current();
          }
        };
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
          try {
            document.removeEventListener("visibilitychange", onVisibility);
          } catch {
            // ignore
          }
        };
      }, []);

      // One-second clock for the next peak/valley countdown and idle hiding.
      useEffect(() => {
        if (!pageVisible) return undefined;
        setNowMs(Date.now());
        const timer = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(timer);
      }, [pageVisible]);

      // WebAudio is created lazily on the first user gesture (autoplay-safe).
      useEffect(() => {
        if (typeof window === "undefined" || typeof window.addEventListener !== "function") {
          return undefined;
        }
        const unlock = () => unlockAudio();
        try {
          window.addEventListener("pointerdown", unlock, { passive: true, once: true });
          window.addEventListener("keydown", unlock, { once: true });
          window.addEventListener("click", unlock, { once: true });
        } catch {
          // ignore
        }
        return () => {
          try {
            window.removeEventListener("pointerdown", unlock);
            window.removeEventListener("keydown", unlock);
            window.removeEventListener("click", unlock);
          } catch {
            // ignore
          }
        };
      }, []);

      // Tween the running total toward (settled + live estimate) only while
      // the number is actually changing and the page is visible — no idle
      // 80 ms setState churn.
      useEffect(() => {
        if (!pageVisible) return undefined;
        let timer = null;
        const step = () => {
          const target = targetRef.current;
          const prev = shownRef.current;
          const diff = target - prev;
          if (Math.abs(diff) < 0.0000004) {
            if (prev !== target) {
              shownRef.current = target;
              setShown(target);
            }
            if (timer) {
              clearInterval(timer);
              timer = null;
            }
            return;
          }
          const next = prev + diff * 0.4;
          shownRef.current = next;
          setShown(next);
        };
        if (Math.abs(tweenTarget - shownRef.current) >= 0.0000004) {
          timer = setInterval(step, 80);
        } else if (tweenTarget !== shownRef.current) {
          shownRef.current = tweenTarget;
          setShown(tweenTarget);
        }
        return () => {
          if (timer) clearInterval(timer);
        };
      }, [pageVisible, tweenTarget]);

      // Tween the balance the same way, pausing when hidden or settled.
      useEffect(() => {
        if (!pageVisible || balanceTarget === null) return undefined;
        if (!hasBalanceRef.current) {
          hasBalanceRef.current = true;
          shownBalanceRef.current = balanceTarget;
          setShownBalance(balanceTarget);
          return undefined;
        }
        if (Math.abs(balanceTarget - shownBalanceRef.current) < 0.00005) {
          if (balanceTarget !== shownBalanceRef.current) {
            shownBalanceRef.current = balanceTarget;
            setShownBalance(balanceTarget);
          }
          return undefined;
        }
        let timer = setInterval(() => {
          const target = balanceTargetRef.current;
          if (target === null) {
            clearInterval(timer);
            timer = null;
            return;
          }
          const prev = shownBalanceRef.current;
          const diff = target - prev;
          if (Math.abs(diff) < 0.00005) {
            if (prev !== target) {
              shownBalanceRef.current = target;
              setShownBalance(target);
            }
            clearInterval(timer);
            timer = null;
            return;
          }
          const next = prev + diff * 0.35;
          shownBalanceRef.current = next;
          setShownBalance(next);
        }, 100);
        return () => {
          if (timer) clearInterval(timer);
        };
      }, [pageVisible, balanceTarget]);

      // 30 s speed micro-bars: one sample every 1.5 s, 20 samples in total.
      useEffect(() => {
        if (!pageVisible) return undefined;
        sparkPrevRef.current = targetRef.current;
        const timer = setInterval(() => {
          const total = targetRef.current;
          const delta = Math.max(0, total - sparkPrevRef.current);
          sparkPrevRef.current = total;
          setSpark((prev) => pushSpark(prev, delta, SPARK_BARS));
        }, SPARK_MS);
        return () => clearInterval(timer);
      }, [pageVisible]);

      const spawn = (input, force) => {
        const cost = Number(input && input.cost) || 0;
        if (!(cost > 0)) return false;
        const isTick = !!input.tick;
        const r = Number(input.rate) || 0;
        const threshold = normalizeCritThreshold(settings.current.critThreshold);
        const isCrit = isTick ? r >= 45 || isCritCharge(cost, threshold) : isCritCharge(cost, threshold);
        const tone = isCrit ? "crit" : isTick ? "out" : dominantClass(input, threshold) || "out";
        const now = Date.now();
        lastActivityRef.current = now;
        chomp();
        pulseMoney();
        // Sound only on settled calls / crits — never every 0.5 s tick.
        if (!isTick) playSound(isCrit ? "crit" : "settle");
        if (!force && !settings.current.on) return false;
        // Short-lived colour highlight on the in-card counter, then back to normal.
        setSpendTone(tone);
        if (toneTimer.current) clearTimeout(toneTimer.current);
        toneTimer.current = setTimeout(() => setSpendTone(""), TONE_MS);
        // One soft crit cue: a thin gold pulse ring / faint border glow (≤400 ms).
        const fxNow = Number(settings.current.fx) || 0;
        if (isCrit && fxNow > 0) {
          const key = ++fxSeq.current;
          setCritFx({ key });
          if (critTimer.current) clearTimeout(critTimer.current);
          critTimer.current = setTimeout(() => setCritFx(null), CRIT_FX_MS);
        }
        // Every charge eats 1–3 grains beside the bowl (balance-linked mode only).
        if (settings.current.bowlAnim && fxNow > 0 && Number(settings.current.fullBase) > 0) {
          const drops = grainDropCount(cost, threshold);
          const gkey = ++fxSeq.current;
          setGrainDrops({ n: drops, key: gkey });
          if (grainTimer.current) clearTimeout(grainTimer.current);
          grainTimer.current = setTimeout(() => setGrainDrops(null), GRAIN_FX_MS);
        }
        if (settings.current.combo) {
          if (now - lastHitAt.current < 2200) comboN.current += 1;
          else comboN.current = 1;
          lastHitAt.current = now;
          if (comboN.current >= 2) setCombo({ n: comboN.current, key: now });
          if (comboTimer.current) clearTimeout(comboTimer.current);
          comboTimer.current = setTimeout(() => {
            comboN.current = 0;
            lastHitAt.current = 0;
            setCombo(null);
          }, 2400);
        }
        return true;
      };
      spawnRef.current = spawn;

      // Feed poll: finished-call hits + live streams + market price.
      // Visible streaming 280 ms / idle 1.5 s; hidden skips fetching and only
      // checks back every 3 s; becoming visible kicks an immediate fetch.
      useEffect(() => {
        let stopped = false;
        let timer = 0;
        let cursor = -1;
        let inflight = null;
        let streamActive = false;
        const tick = async () => {
          let killer = 0;
          try {
            if (!pageIsHidden()) {
              const controller = typeof AbortController === "function" ? new AbortController() : null;
              inflight = controller;
              if (controller) killer = setTimeout(() => controller.abort(), 3000);
              const res = await fetch(FEED_URL + "?after=" + Math.max(0, cursor), {
                cache: "no-store",
                headers: { accept: "application/json" },
                ...(controller ? { signal: controller.signal } : {}),
              });
              if (!res.ok) throw new Error("HTTP " + res.status);
              const data = await res.json();
              if (!stopped && data && data.ok) {
                const step = decideCursor(cursor, data);
                cursor = step.cursor;
                if (step.hits.length) {
                  let add = 0;
                  for (const hit of step.hits) {
                    add += Number(hit.cost) || 0;
                    spawnRef.current(hit);
                  }
                  const lastHit = step.hits[step.hits.length - 1];
                  setBite({
                    cost: Number(lastHit.cost) || 0,
                    tokens: Math.max(0, Number(lastHit.out) || 0),
                    key: "hit-" + (lastHit.seq !== undefined ? lastHit.seq : Date.now()),
                  });
                  setSettled((prev) => prev + add);
                }
                const list = Array.isArray(data.live) ? data.live : [];
                setLive(list);
                streamActive = list.length > 0;
                if (step.hits.length || list.length) touch();
                if (data.market) setMarket(data.market);
                if (data.today && typeof data.today === "object") setToday(data.today);
                if (Array.isArray(data.recent)) setRecent(data.recent);
                setBalance(data.balance && Number.isFinite(Number(data.balance.value)) ? data.balance : null);
                let sum = 0;
                let maxRate = 0;
                let tokens = 0;
                for (const s of list) {
                  sum += Number(s.estCost) || 0;
                  maxRate = Math.max(maxRate, Number(s.tokPerSec) || 0);
                  tokens += Number(s.tokens) || 0;
                }
                liveSumRef.current = sum;
                liveTokSumRef.current = tokens;
                rateRef.current = maxRate;
                if (resyncTickRef.current) {
                  resyncTickRef.current = false;
                  lastTickRef.current = sum;
                  tickTokRef.current = tokens;
                }
                if (list.length > 0 && tokens > liveTokRef.current + 0.5) {
                  liveTokRef.current = tokens;
                  if (chompRef.current) chompRef.current();
                } else if (list.length === 0) {
                  liveTokRef.current = 0;
                  tickTokRef.current = 0;
                }
              }
            }
          } catch {
            // offline / route not ready yet / request timed out
          } finally {
            clearTimeout(killer);
            inflight = null;
            if (!stopped) {
              timer = setTimeout(tick, pollDelayFor(pageIsHidden(), streamActive));
            }
          }
        };
        const kick = () => {
          if (stopped || inflight) return;
          clearTimeout(timer);
          tick();
        };
        feedKickRef.current = kick;
        tick();
        return () => {
          stopped = true;
          feedKickRef.current = null;
          clearTimeout(timer);
          try {
            if (inflight) inflight.abort();
          } catch {
            // ignore
          }
        };
      }, []);

      // Every tick window (0.5 s / 1 s, selectable) while tokens flow, pop the
      // damage dealt in that window.
      useEffect(() => {
        if (!pageVisible) return undefined;
        const timer = setInterval(() => {
          const cur = liveSumRef.current;
          const base = lastTickRef.current;
          if (cur > base + 1e-9) {
            const delta = cur - base;
            const curTok = liveTokSumRef.current;
            let dTok = curTok - tickTokRef.current;
            if (!(dTok > 0)) {
              const price = Math.max(0.01, Number(outPriceRef.current) || 4);
              dTok = (delta / price) * 1e6;
            }
            spawnRef.current(
              { seq: "tick-" + Date.now(), cost: delta, tick: true, rate: rateRef.current },
              false,
            );
            setBite({
              cost: delta,
              tokens: Math.max(0, dTok),
              key: "tick-" + Date.now(),
            });
          }
          lastTickRef.current = cur;
          tickTokRef.current = liveTokSumRef.current;
        }, freqMs);
        return () => clearInterval(timer);
      }, [freqMs, pageVisible]);

      const poke = () => {
        setPanel(false);
        spawn({ seq: "demo-" + Date.now(), cost: 0.0015, hit: 0, miss: 0 }, true);
      };

      const openPanel = (which) => {
        touch();
        setTab(which === "settings" ? "settings" : "ledger");
        setPanel(true);
      };

      // Tap the small corner rice-bowl button: show the HUD for 10 seconds.
      const wake = () => {
        const t = Date.now();
        lastActivityRef.current = t;
        setWakeUntil(t + 10000);
        setNowMs(t);
      };

      // Reset every setting to v0.7 defaults; the dragged position is kept.
      const resetDefaults = () => {
        setScalePct(80);
        setOpacityPct(100);
        setFxPct(60);
        setFreqMs(500);
        setOn(true);
        setStylePreset(DEFAULTS.stylePreset);
        setDigitStyle(DEFAULTS.digitStyle);
        setAudioPack(DEFAULTS.audioPack);
        setVolumePct(DEFAULTS.volume);
        setDensity(DEFAULTS.density);
        setComboOn(true);
        setBowlAnim(true);
        setShowBalance(true);
        setShowRate(true);
        setShowChip(true);
        setShowBite(true);
        setShowSpark(true);
        setShowBudgetBar(true);
        setTheme("steel");
        setShowCountdown(true);
        setIdleHide(true);
        setIdleDelay(8);
        setWarnBelow(5);
        setBudget(0);
        setFullBase(50);
        setCritThreshold(0.02);
        touch();
      };

      // Style presets sync the related sub-options; each can still be tuned by hand.
      const applyPreset = (name) => {
        const key = PRESETS.includes(name) ? name : DEFAULTS.stylePreset;
        const preset = presetSettings(key);
        setStylePreset(key);
        setDigitStyle(preset.digitStyle);
        setAudioPack(preset.audioPack);
        setVolumePct(preset.volume);
        setDensity(preset.density);
        setFxPct(preset.fx);
        touch();
      };

      const down = (event) => {
        if (!event.isPrimary || event.button !== 0 || drag.current) return;
        if (
          event.target &&
          typeof event.target.closest === "function" &&
          event.target.closest("button, .dwd-panel, input, .dwd-range")
        ) {
          return;
        }
        touch();
        suppressed.current = false;
        let origin = position;
        if (!origin) {
          const node = root.current;
          const el = anchorRef.current;
          if (node && el) {
            const r = node.getBoundingClientRect();
            const p = el.getBoundingClientRect();
            origin = { x: p.left - r.left, y: p.top - r.top };
            setPosition(origin);
          }
        }
        origin = origin || { x: 0, y: 0 };
        if (event.currentTarget.setPointerCapture) {
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // ignore
          }
        }
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: origin, moved: false };
        setDragging(true);
        if (hold.current) clearTimeout(hold.current);
        hold.current = setTimeout(() => {
          suppressed.current = true;
          playSound("press");
          openPanel("settings");
        }, 560);
      };

      const move = (event) => {
        const active = drag.current;
        if (!active || active.id !== event.pointerId) return;
        const dx = event.clientX - active.x;
        const dy = event.clientY - active.y;
        if (!active.moved && Math.hypot(dx, dy) > 6) active.moved = true;
        if (active.moved && hold.current) {
          clearTimeout(hold.current);
          hold.current = null;
        }
        if (active.moved) setPosition(clamp({ x: active.start.x + dx, y: active.start.y + dy }));
      };

      const finish = (event, cancelled) => {
        const active = drag.current;
        if (!active || active.id !== event.pointerId) return;
        drag.current = null;
        setDragging(false);
        touch();
        if (hold.current) {
          clearTimeout(hold.current);
          hold.current = null;
        }
        if (
          event.currentTarget.releasePointerCapture &&
          event.currentTarget.hasPointerCapture &&
          event.currentTarget.hasPointerCapture(active.id)
        ) {
          try {
            event.currentTarget.releasePointerCapture(active.id);
          } catch {
            // ignore
          }
        }
        if (active.moved) {
          setPosition((point) => {
            const spot = clamp(point || active.start);
            writePos(spot);
            return spot;
          });
        } else if (!cancelled && !suppressed.current) {
          openPanel("ledger");
        }
      };

      const visW = Math.round(baseBox.w * scale);
      const visH = Math.round(baseBox.h * scale);
      const placed = position || {
        x: Math.max(0, boxRef.current.w - visW),
        y: Math.max(0, boxRef.current.h - visH),
      };
      const anchorStyle = {
        ...(position ? { left: placed.x, top: placed.y } : { right: 0, bottom: 0 }),
        width: visW,
        height: visH,
      };

      let panelStyle;
      const below = boxRef.current.h - (placed.y + visH);
      if (below < 280) panelStyle = { bottom: "calc(100% + 10px)" };
      else panelStyle = { top: "calc(100% + 10px)" };
      if (placed.x > Math.max(0, boxRef.current.w - 244)) panelStyle.right = "-4px";
      else if (placed.x < 50) panelStyle.left = "-4px";
      else {
        panelStyle.left = "50%";
        panelStyle.transform = "translateX(-50%)";
      }

      const sliderRow = (label, value, min, max, step, setter, fmt) => {
        const pct = Math.round(((value - min) / (max - min)) * 100);
        return h(
          "div",
          { className: "dwd-slider-row" },
          h(
            "div",
            { className: "dwd-slider-head" },
            h("span", null, label),
            h("span", { className: "dwd-slider-val" }, fmt(value)),
          ),
          h("input", {
            type: "range",
            className: "dwd-range",
            min,
            max,
            step,
            value,
            "aria-label": label,
            style: { "--fill": pct + "%" },
            onChange: (event) => setter(Number(event.target.value)),
            onPointerDown: (event) => event.stopPropagation(),
          }),
        );
      };

      const toggleRow = (label, value, setter) =>
        h(
          "div",
          { className: "dwd-row" },
          h("span", null, label),
          h(
            "button",
            {
              type: "button",
              className: "dwd-toggle" + (value ? " on" : ""),
              "aria-pressed": value,
              onClick: () => setter(!value),
              onPointerDown: (event) => event.stopPropagation(),
            },
            value ? "开" : "关",
          ),
        );

      const optionRow = (label, options, value, setter, block) =>
        h(
          "div",
          { className: block ? "dwd-block-row" : "dwd-row" },
          block ? h("div", { className: "dwd-block-label" }, label) : h("span", null, label),
          h(
            "div",
            {
              className:
                "dwd-seg" +
                (options.length >= 4 ? " dwd-seg-4" : "") +
                (block ? " dwd-seg-full" : ""),
            },
            options.map(([id, text]) =>
              h(
                "button",
                {
                  key: id,
                  type: "button",
                  className: "dwd-toggle" + (value === id ? " on" : ""),
                  "aria-pressed": value === id,
                  onClick: () => setter(id),
                  onPointerDown: (event) => event.stopPropagation(),
                },
                text,
              ),
            ),
          ),
        );

      const numRow = (label, value, min, max, step, setter, suffix) => {
        const clampVal = (v) => Math.max(min, Math.min(max, Number.isFinite(v) ? v : min));
        const factor = step < 0.01 ? 1000 : step < 0.1 ? 100 : 1;
        const nudge = (delta) =>
          setter(Math.round(clampVal(Number(value) + delta) * factor) / factor);
        return h(
          "div",
          { className: "dwd-row" },
          h("span", null, label),
          h(
            "div",
            { className: "dwd-num" },
            h(
              "button",
              {
                type: "button",
                className: "dwd-step",
                "aria-label": label + "减少",
                onPointerDown: (event) => event.stopPropagation(),
                onClick: () => nudge(-step),
              },
              "−",
            ),
            h("input", {
              type: "number",
              className: "dwd-num-input",
              min,
              max,
              step,
              value,
              inputMode: "decimal",
              "aria-label": label,
              onPointerDown: (event) => event.stopPropagation(),
              onFocus: () => touch(),
              onChange: (event) => {
                const v = Number(event.target.value);
                if (Number.isFinite(v)) setter(Math.max(min, Math.min(max, v)));
              },
            }),
            suffix ? h("span", { className: "dwd-stat-k" }, suffix) : null,
            h(
              "button",
              {
                type: "button",
                className: "dwd-step",
                "aria-label": label + "增加",
                onPointerDown: (event) => event.stopPropagation(),
                onClick: () => nudge(step),
              },
              "+",
            ),
          ),
        );
      };

      const pricePeak = current ? !!current.peak : !!market.peak;
      const pricePerM = current ? Number(current.outPrice) || market.flashOut : market.flashOut;
      outPriceRef.current = pricePerM;
      const balValue =
        balance && Number.isFinite(Number(balance.value)) ? Number(balance.value) : null;
      const emptyBalance = balValue === null;
      const riceOn = normalizeFullBase(fullBase) > 0;
      const riceR = riceRatio(emptyBalance ? null : balValue, fullBase);
      const riceVisualStage = riceStage(riceR);
      const riceScale = riceMoundScale(riceR);
      const todayData = today && typeof today === "object" ? today : {};
      const todaySpent = Number(todayData.spent) || 0;
      const todayCalls = Number(todayData.calls) || 0;
      const todayHit = Number(todayData.hit) || 0;
      const todayMiss = Number(todayData.miss) || 0;
      const todayOut = Number(todayData.out) || 0;
      const todaySaved = Number(todayData.saved) || 0;
      const tokenIn = todayHit + todayMiss;
      const cacheRate = tokenIn > 0 ? ((todayHit / tokenIn) * 100).toFixed(1) + "%" : "—";
      const budgetOn = budget > 0;
      const overBudget = budgetOn && todaySpent >= budget;
      const spentPct = budgetOn ? Math.min(1, Math.max(0, todaySpent / budget)) : 0;
      const warnOn = warnBelow > 0;
      const lowBalance = !emptyBalance && warnOn && balValue < warnBelow;
      const balanceLabel = emptyBalance
        ? "白饭余额"
        : balValue <= 0
          ? "碗空了"
          : lowBalance
            ? "余额·快见底"
            : "白饭余额";
      const hudClass =
        "dwd-hud" +
        (liveActive ? " streaming" : "") +
        (liveActive && bowlAnim ? " eating" : "") +
        (pricePeak ? " peak" : " valley") +
        (lowBalance ? " low dwd-low" : "") +
        (emptyBalance ? " empty dwd-empty" : "");

      const marketPeak = !!market.peak;
      const changeAt = market && market.nextChangeAt !== null && market.nextChangeAt !== undefined
        ? Number(market.nextChangeAt)
        : NaN;
      const countdownValue =
        Number.isFinite(changeAt) && changeAt > 0
          ? formatCountdown(Math.max(0, changeAt - nowMs))
          : "";
      const hasCountdown = showCountdown && countdownValue !== "";
      const countdownLabel = hasCountdown
        ? (marketPeak ? "距谷 " : "距峰 ") + countdownValue
        : "";
      const idleLimitMs = Math.max(3, Math.min(30, Number(idleDelay) || 8)) * 1000;
      const hidden =
        idleHide &&
        !panel &&
        !dragging &&
        !liveActive &&
        !(wakeUntil > nowMs) &&
        nowMs - Math.max(lastActivityRef.current, firstGraceUntil.current) >= idleLimitMs;
      const rateItems = [];
      if (combo) {
        const title = comboTitle(combo.n);
        rateItems.push(
          h(
            "span",
            { key: "combo-" + combo.key, className: "dwd-combo-chip" },
            "干饭 ×" + combo.n + (title ? " " + title : ""),
          ),
        );
      }
      if (showRate && liveActive) {
        rateItems.push(h("span", { key: "rate" }, rate.toFixed(1) + " tok/s"));
      }
      if (showChip) {
        rateItems.push(
          h(
            "span",
            { key: "chip", className: "dwd-chip " + (pricePeak ? "hot" : "cool") },
            (pricePeak ? "峰 " : "谷 ") + "¥" + pricePerM + "/M",
          ),
        );
      }
      if (overBudget) {
        rateItems.push(h("span", { key: "over", className: "dwd-chip over" }, "今日超预算"));
      }
      if (hasCountdown) {
        rateItems.push(h("span", { key: "count", className: "dwd-count" }, countdownLabel));
      }
      const rateRow = [];
      for (let i = 0; i < rateItems.length; i++) {
        if (i > 0) rateRow.push(h("span", { key: "sep" + i, className: "dwd-sep" }, "·"));
        rateRow.push(rateItems[i]);
      }
      const showRateRow = rateItems.length > 0;
      const biteText = formatBite(bite && bite.cost, bite && bite.tokens, theme === "terminal");
      const sparkShow = showSpark && spark.some((v) => v > 0);
      const sparkBars = sparkHeights(spark);
      const sparkLine = theme === "terminal" ? "[" + sparkGlyphs(spark) + "]" : "";
      const budgetLine = "[" + budgetBlocks(spentPct) + "]";
      const showBudgetThin = budgetOn && showBudgetBar;
      const digitText = moneyDigits(shown);
      const rollingDigits = [];
      for (let i = 0; i < digitText.length; i++) {
        const ch = digitText[i];
        if (ch === ".") {
          rollingDigits.push(h("span", { key: "d" + i, className: "dwd-dot-sep" }, "."));
        } else {
          const digit = ch >= "0" && ch <= "9" ? Number(ch) : 0;
          rollingDigits.push(
            h(
              "span",
              { key: "n" + i, className: "dwd-digit" },
              h(
                "span",
                {
                  className: "dwd-digit-strip",
                  style: { transform: "translateY(" + (-digit * 1.05).toFixed(2) + "em)" },
                },
                "0123456789".split("").map((d, idx) => h("span", { key: idx }, d)),
              ),
            ),
          );
        }
      }

      const statRow = (label, value, cls) =>
        h(
          "div",
          { className: "dwd-stat" },
          h("span", { className: "dwd-stat-k" }, label),
          h("span", { className: "dwd-stat-v" + (cls ? " " + cls : "") }, value),
        );

      // Warn once per Beijing day / crossing: low balance and daily budget.
      useEffect(() => {
        const a = alertRef.current;
        const day = (today && today.day) || beijingDayOf(nowMs);
        if (a.day !== day) {
          a.day = day;
          a.lowWas = false;
          a.budgetWas = false;
        }
        if (lowBalance) {
          if (!a.lowWas && a.lowDay !== day) {
            a.lowDay = day;
            playSound("warn");
          }
          a.lowWas = true;
        } else {
          a.lowWas = false;
        }
        if (overBudget) {
          if (!a.budgetWas && a.budgetDay !== day) {
            a.budgetDay = day;
            playSound("warn");
          }
          a.budgetWas = true;
        } else {
          a.budgetWas = false;
        }
      }, [lowBalance, overBudget, today, nowMs]);

      // bounce / pulse digit cues fire on displayed-number changes, throttled.
      useEffect(() => {
        if (digitStyle === "roll") {
          lastDigitTextRef.current = digitText;
          digitFxReadyRef.current = true;
          return;
        }
        if (!digitFxReadyRef.current) {
          digitFxReadyRef.current = true;
          lastDigitTextRef.current = digitText;
          return;
        }
        if (digitText === lastDigitTextRef.current) return;
        lastDigitTextRef.current = digitText;
        if (prefersReducedMotion()) return;
        const now = Date.now();
        if (now - lastDigitFxAtRef.current < 160) return;
        lastDigitFxAtRef.current = now;
        setDigitFx({ key: ++fxSeq.current, kind: digitStyle });
        if (digitFxTimer.current) clearTimeout(digitFxTimer.current);
        digitFxTimer.current = setTimeout(() => setDigitFx(null), 280);
      }, [digitText, digitStyle]);

      const copyBill = () => {
        const text = buildBill({
          today: todayData,
          recent,
          balance,
          marketPeak,
          countdown: countdownValue,
          budget,
          critThreshold,
          nowMs,
        });
        copyToClipboard(text);
        setCopied(true);
        if (copiedTimer.current) clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setCopied(false), 1400);
      };

      const recentList = Array.isArray(recent) ? recent.slice(0, 10) : [];
      const ledgerCell = (label, value, cls) =>
        h(
          "div",
          { className: "dwd-ledger-cell" },
          h("span", { className: "dwd-ledger-cell-k" }, label),
          h("span", { className: "dwd-ledger-cell-v" + (cls ? " " + cls : "") }, value),
        );
      const balanceText =
        balance && Number.isFinite(Number(balance.value))
          ? formatBalance(balance.currency, Number(balance.value))
          : "还没盛饭";
      const periodText =
        (marketPeak ? "峰" : "谷") +
        (countdownValue ? " · 距" + (marketPeak ? "谷 " : "峰 ") + countdownValue : "");
      const ledgerNode = h(
        "div",
        { className: "dwd-ledger" },
        h(
          "div",
          { className: "dwd-ledger-hero" },
          h(
            "div",
            { className: "dwd-ledger-hero-row" },
            h("span", { className: "dwd-ledger-hero-k" }, "今日花费"),
            h(
              "span",
              { className: "dwd-ledger-hero-v" + (overBudget ? " over" : "") },
              formatAmount(todaySpent),
            ),
          ),
          budgetOn
            ? h(
                "div",
                { className: "dwd-progress-row" },
                h(
                  "div",
                  { className: "dwd-progress-head" },
                  h("span", null, "预算 " + formatAmount(budget)),
                  h("span", null, formatAmount(todaySpent) + " / " + formatAmount(budget)),
                ),
                h(
                  "div",
                  { className: "dwd-progress" + (overBudget ? " over" : "") },
                  h("span", {
                    className: "dwd-progress-fill",
                    style: { transform: "scaleX(" + spentPct.toFixed(4) + ")" },
                  }),
                ),
              )
            : null,
        ),
        h("div", { className: "dwd-group-title" }, "缓存"),
        h(
          "div",
          { className: "dwd-ledger-grid" },
          ledgerCell("命中率", cacheRate),
          ledgerCell("缓存省下", formatAmount(todaySaved)),
        ),
        h("div", { className: "dwd-group-title" }, "Tokens"),
        h(
          "div",
          { className: "dwd-ledger-grid three" },
          ledgerCell("命中", formatTokens(todayHit)),
          ledgerCell("未命中", formatTokens(todayMiss)),
          ledgerCell("输出", formatTokens(todayOut)),
        ),
        h("div", { className: "dwd-group-title" }, "状态"),
        statRow("今日调用", todayCalls + " 笔"),
        statRow("当前余额", balanceText, lowBalance ? "warn" : ""),
        statRow("当前时段", periodText),
        h("div", { className: "dwd-ledger-sec" }, "最近流水"),
        recentList.length
          ? h(
              "div",
              { className: "dwd-ledger-list" },
              recentList.map((hit, index) => {
                const bucket = dominantClass(hit, critThreshold) || "out";
                return h(
                  "div",
                  {
                    key: hit && hit.seq !== undefined ? "h" + hit.seq : "h" + index,
                    className: "dwd-flow",
                  },
                  h("span", { className: "dwd-flow-time" }, formatClock(hit && hit.ts)),
                  h("span", { className: "dwd-flow-model" }, shortModel(hit && hit.model)),
                  h("span", { className: "dwd-dot " + bucket, "aria-hidden": "true" }),
                  h(
                    "span",
                    { className: "dwd-flow-amt " + bucket },
                    "-" + formatAmount(hit && hit.cost),
                  ),
                );
              }),
            )
          : h("div", { className: "dwd-list-empty" }, "今天还没开饭"),
        h(
          "button",
          {
            type: "button",
            className: "dwd-btn",
            onPointerDown: (event) => event.stopPropagation(),
            onClick: copyBill,
          },
          copied ? "已复制账单" : "复制账单",
        ),
        h(
          "button",
          {
            type: "button",
            className: "dwd-btn close",
            onPointerDown: (event) => event.stopPropagation(),
            onClick: () => {
              setPanel(false);
              poke();
            },
          },
          "试添一勺 -0.0015¥",
        ),
      );

      const grainDots = (xs, cy, stroke, rx, ry) =>
        xs.map((cx, i) =>
          h("ellipse", {
            key: "gd" + i,
            cx,
            cy: cy + (i === 1 ? -0.35 : 0.1),
            rx,
            ry,
            fill: "#fffefb",
            stroke,
            strokeWidth: "0.45",
            transform: "rotate(" + (i === 0 ? -16 : i === 1 ? 8 : 20) + " " + cx + " " + cy + ")",
          }),
        );

      const bowlPointerDown = (event) => {
        event.stopPropagation();
      };
      const bowlClick = (event) => {
        event.stopPropagation();
        const now = Date.now();
        if (now - lastBowlTap.current <= DOUBLE_TAP_MS) {
          lastBowlTap.current = 0;
          touch();
          setTheme((prev) => nextTheme(prev));
        } else {
          lastBowlTap.current = now;
        }
      };

      const settingsNode = h(
        "div",
        { className: "dwd-settings" },
        h("div", { className: "dwd-group-title" }, "外观"),
        optionRow(
          "风格预设",
          [
            ["classic", "经典"],
            ["lively", "灵动"],
            ["minimal", "极简"],
          ],
          stylePreset,
          applyPreset,
        ),
        h(
          "div",
          { className: "dwd-row" },
          h("span", null, "主题"),
          h(
            "div",
            { className: "dwd-seg dwd-seg-4" },
            [
              ["steel", "不锈钢锅"],
              ["blue", "青花瓷碗"],
              ["cooker", "电饭煲"],
              ["terminal", "极夜终端"],
            ].map(([id, label]) =>
              h(
                "button",
                {
                  key: id,
                  type: "button",
                  className: "dwd-toggle" + (theme === id ? " on" : ""),
                  "aria-pressed": theme === id,
                  onClick: () => setTheme(id),
                  onPointerDown: (event) => event.stopPropagation(),
                },
                label,
              ),
            ),
          ),
        ),
        sliderRow("大小", scalePct, 60, 150, 5, setScalePct, (v) => Math.round(v) + "%"),
        sliderRow("透明", opacityPct, 50, 100, 5, setOpacityPct, (v) => Math.round(v) + "%"),
        optionRow(
          "密度",
          [
            ["compact", "紧凑"],
            ["standard", "标准"],
            ["relaxed", "宽松"],
          ],
          density,
          (v) => {
            setDensity(v);
            setStylePreset("custom");
          },
        ),
        h("div", { className: "dwd-group-title" }, "数据"),
        optionRow(
          "数字跳动",
          [
            ["roll", "翻牌"],
            ["bounce", "轻跳"],
            ["pulse", "脉冲"],
          ],
          digitStyle,
          (v) => {
            setDigitStyle(v);
            setStylePreset("custom");
          },
        ),
        h(
          "div",
          { className: "dwd-row" },
          h("span", null, "滚动节奏"),
          h(
            "div",
            { className: "dwd-seg" },
            [500, 1000].map((ms) =>
              h(
                "button",
                {
                  key: ms,
                  type: "button",
                  className: "dwd-toggle" + (freqMs === ms ? " on" : ""),
                  "aria-pressed": freqMs === ms,
                  onClick: () => setFreqMs(ms),
                  onPointerDown: (event) => event.stopPropagation(),
                },
                ms === 500 ? "0.5 秒" : "1 秒",
              ),
            ),
          ),
        ),
        toggleRow("余额行", showBalance, setShowBalance),
        toggleRow("速率行", showRate, setShowRate),
        toggleRow("单价标签", showChip, setShowChip),
        toggleRow("这一口", showBite, setShowBite),
        toggleRow("速度条", showSpark, setShowSpark),
        toggleRow("预算细条", showBudgetBar, setShowBudgetBar),
        toggleRow("倒计时", showCountdown, setShowCountdown),
        h("div", { className: "dwd-group-title" }, "动效"),
        sliderRow(
          "特效强度",
          fxPct,
          0,
          200,
          10,
          (v) => {
            setFxPct(v);
            setStylePreset("custom");
          },
          (v) => Math.round(v) + "%",
        ),
        toggleRow("数字高亮", on, setOn),
        toggleRow("连击", comboOn, setComboOn),
        toggleRow("碗动画", bowlAnim, setBowlAnim),
        toggleRow("空闲隐藏", idleHide, setIdleHide),
        sliderRow("隐藏延时", idleDelay, 3, 30, 1, setIdleDelay, (v) => Math.round(v) + " 秒"),
        h("div", { className: "dwd-group-title" }, "音效"),
        optionRow(
          "音效包",
          [
            ["off", "关闭"],
            ["electronic", "电子轻音"],
            ["knock", "饭勺敲碗"],
            ["ding", "电饭煲提示"],
          ],
          audioPack,
          (v) => {
            setAudioPack(v);
            setStylePreset("custom");
          },
          true,
        ),
        sliderRow(
          "音量",
          volumePct,
          0,
          100,
          5,
          (v) => {
            setVolumePct(v);
            setStylePreset("custom");
          },
          (v) => Math.round(v) + "%",
        ),
        h("div", { className: "dwd-group-title" }, "提醒"),
        numRow("余额预警", warnBelow, 0, 10000, 0.5, setWarnBelow, "元"),
        numRow("每日预算", budget, 0, 10000, 1, setBudget, "元"),
        numRow(
          "满碗基准",
          fullBase,
          0,
          500,
          5,
          (v) => setFullBase(normalizeFullBase(v)),
          "元",
        ),
        numRow(
          "暴击阈值",
          critThreshold,
          0.005,
          0.5,
          0.005,
          (v) => setCritThreshold(normalizeCritThreshold(v)),
          "元",
        ),
        h(
          "div",
          { className: "dwd-legend", "aria-hidden": "true" },
          [
            ["out", "输出"],
            ["hit", "命中"],
            ["miss", "输入"],
            ["crit", "暴击"],
          ].map(([id, label]) =>
            h(
              "span",
              { key: id, className: "dwd-legend-item" },
              h("i", { className: "dwd-dot " + id }),
              label,
            ),
          ),
        ),
        h(
          "button",
          {
            type: "button",
            className: "dwd-btn close",
            onPointerDown: (event) => event.stopPropagation(),
            onClick: resetDefaults,
          },
          "恢复默认",
        ),
        h(
          "button",
          {
            type: "button",
            className: "dwd-btn",
            onPointerDown: (event) => event.stopPropagation(),
            onClick: () => {
              setPanel(false);
              poke();
            },
          },
          "试添一勺 -0.0015¥",
        ),
        h(
          "button",
          {
            type: "button",
            className: "dwd-btn close",
            onPointerDown: (event) => event.stopPropagation(),
            onClick: () => {
              touch();
              setPanel(false);
            },
          },
          "收碗",
        ),
        h(
          "div",
          { className: "dwd-note" },
          "计费：4 字符≈1 tok，乘以当前峰/谷输出价，每 0.5 / 1 秒滚动，结算按真实 usage 校正。余额已结算与实时估算同步扣除。满碗基准填 0 关闭米量联动；双击饭碗切换主题。",
        ),
      );

      return h(
        "div",
        {
          ref: root,
          className: "dwd-root theme-" + theme + " density-" + normalizeDensity(density),
          onPointerDownCapture: () => unlockAudio(),
          onClickCapture: () => unlockAudio(),
        },
        h("style", null, CSS),
        h(
          "div",
          {
            ref: anchorRef,
            className: "dwd-anchor" + (dragging ? " dragging" : "") + (hidden ? " dwd-idle" : ""),
            style: anchorStyle,
            onPointerDown: down,
            onPointerMove: move,
            onPointerUp: (event) => finish(event, false),
            onPointerCancel: (event) => finish(event, true),
            onLostPointerCapture: (event) => finish(event, true),
            onContextMenu: (event) => event.preventDefault(),
          },
          h(
            "div",
            {
              className: "dwd-scaled",
              style: { transform: "scale(" + scalePct / 100 + ")", opacity: hidden ? 0 : opacity },
            },
            h(
              "div",
              { ref: hudRef, className: hudClass },
              theme === "terminal"
                ? h(
                    "span",
                    { className: "dwd-term-deco", "aria-hidden": "true" },
                    h("i", { className: "tl" }),
                    h("i", { className: "tr" }),
                    h("i", { className: "bl" }),
                    h("i", { className: "br" }),
                  )
                : null,
              h(
                "span",
                {
                  className: "dwd-mini",
                  role: "button",
                  "aria-label": "饭碗：双击切换主题",
                  onPointerDown: bowlPointerDown,
                  onClick: bowlClick,
                  onContextMenu: (event) => event.preventDefault(),
                },
                h("span", { className: "dwd-steam" }, h("i", null), h("i", null)),
                h(
                  "span",
                  { ref: bowlArtRef, className: "dwd-mini-art" },
                  h(
                    "svg",
                    {
                      className: "dwd-mini-svg dwd-mini-steel",
                      viewBox: "0 0 36 34",
                      focusable: "false",
                      "aria-hidden": "true",
                    },
                    h(
                      "defs",
                      null,
                      h(
                        "linearGradient",
                        { id: "dwdSteelPan", x1: "0", y1: "0", x2: "0.2", y2: "1" },
                        h("stop", { offset: "0%", stopColor: "#f7f9fb" }),
                        h("stop", { offset: "28%", stopColor: "#dfe6ec" }),
                        h("stop", { offset: "52%", stopColor: "#b9c3cd" }),
                        h("stop", { offset: "74%", stopColor: "#d6dee5" }),
                        h("stop", { offset: "100%", stopColor: "#9aa6b3" }),
                      ),
                      h(
                        "linearGradient",
                        { id: "dwdSteelRim", x1: "0", y1: "0", x2: "1", y2: "0" },
                        h("stop", { offset: "0%", stopColor: "#eef2f5" }),
                        h("stop", { offset: "22%", stopColor: "#c7d0d9" }),
                        h("stop", { offset: "45%", stopColor: "#f8fafc" }),
                        h("stop", { offset: "68%", stopColor: "#aab5c1" }),
                        h("stop", { offset: "86%", stopColor: "#e4e9ee" }),
                        h("stop", { offset: "100%", stopColor: "#b8c2cc" }),
                      ),
                      h(
                        "linearGradient",
                        { id: "dwdSteelInside", x1: "0", y1: "0", x2: "0", y2: "1" },
                        h("stop", { offset: "0%", stopColor: "#aeb9c4" }),
                        h("stop", { offset: "55%", stopColor: "#d8dfe6" }),
                        h("stop", { offset: "100%", stopColor: "#f2f5f7" }),
                      ),
                      h(
                        "linearGradient",
                        { id: "dwdRiceMini", x1: "0", y1: "0", x2: "0", y2: "1" },
                        h("stop", { offset: "0%", stopColor: "#fffefb" }),
                        h("stop", { offset: "100%", stopColor: "#f0e6d2" }),
                      ),
                    ),
                    // wide pot side ears (锅耳), tucked behind the rim
                    h("rect", {
                      x: "0.2",
                      y: "16.4",
                      width: "4.2",
                      height: "3.8",
                      rx: "1.8",
                      fill: "url(#dwdSteelPan)",
                      stroke: "#46586e",
                      strokeWidth: "1.15",
                    }),
                    h("rect", {
                      x: "31.6",
                      y: "16.4",
                      width: "4.2",
                      height: "3.8",
                      rx: "1.8",
                      fill: "url(#dwdSteelPan)",
                      stroke: "#46586e",
                      strokeWidth: "1.15",
                    }),
                    h("circle", { cx: "1.7", cy: "18.3", r: "0.55", fill: "#46586e" }),
                    h("circle", { cx: "34.3", cy: "18.3", r: "0.55", fill: "#46586e" }),
                    // wide, shallow stainless-steel pot/pan body
                    h("path", {
                      d: "M4.2 16.5 C4.9 22.2 7.8 26.8 11.8 28.6 C14.5 29.7 21.5 29.7 24.2 28.6 C28.2 26.8 31.1 22.2 31.8 16.5 Z",
                      fill: "url(#dwdSteelPan)",
                      stroke: "#46586e",
                      strokeWidth: "1.35",
                      strokeLinejoin: "round",
                    }),
                    // fine brushed-steel streaks on the pot wall
                    h("path", {
                      d: "M8.4 20 C9 22.3 10.1 24.3 11.5 25.9 M13.2 19.3 L13.6 27.5 M18 19 L18 28.4 M22.8 19.3 L22.4 27.5 M27.6 20 C27 22.3 25.9 24.3 24.5 25.9",
                      fill: "none",
                      stroke: "rgba(255,255,255,0.3)",
                      strokeWidth: "0.55",
                      strokeLinecap: "round",
                    }),
                    // protruding wide rim (pot mouth)
                    h("ellipse", {
                      cx: "18",
                      cy: "15.9",
                      rx: "15.1",
                      ry: "4.35",
                      fill: "url(#dwdSteelRim)",
                      stroke: "#46586e",
                      strokeWidth: "1.3",
                    }),
                    h("ellipse", {
                      cx: "18",
                      cy: "15.4",
                      rx: "13.5",
                      ry: "3.25",
                      fill: "none",
                      stroke: "rgba(255,255,255,0.6)",
                      strokeWidth: "0.55",
                    }),
                    // inner pot mouth (empty shows brushed steel inside)
                    h("ellipse", {
                      cx: "18",
                      cy: "16.1",
                      rx: "12.8",
                      ry: "3.15",
                      fill: "url(#dwdSteelInside)",
                      stroke: "#5f7185",
                      strokeWidth: "0.7",
                    }),
                    // balance-linked white rice: empty pot / a few grains / mound
                    riceVisualStage === "empty"
                      ? h("ellipse", {
                          cx: "18",
                          cy: "16.5",
                          rx: "10.8",
                          ry: "2.1",
                          fill: "#9eabb7",
                          opacity: "0.55",
                        })
                      : riceVisualStage === "low"
                        ? h("g", null, grainDots([13.8, 18, 22.2], 16.3, "#c8bba2", 1.25, 0.65))
                        : h(
                            "g",
                            {
                              transform:
                                "translate(18 16.2) scale(1 " +
                                Math.max(0.3, riceScale).toFixed(3) +
                                ") translate(-18 -16.2)",
                            },
                            h(
                              "g",
                              { ref: riceShakeRef, className: "dwd-svg-rice-shake" },
                              h("path", {
                                d: "M7.8 16.1 C8.2 12.8 11.2 11 14.6 11.4 C16 8.4 20.2 8.4 21.8 11.4 C25.1 11 27.9 12.8 28.3 16.1 C24.4 18.4 11.8 18.4 7.8 16.1 Z",
                                fill: "url(#dwdRiceMini)",
                                stroke: "#c8bba2",
                                strokeWidth: "0.8",
                                strokeLinejoin: "round",
                              }),
                              h("path", {
                                d: "M12.3 13.9 q1.4 -1 2.8 -0.2 M18.3 12.4 q1.3 -0.9 2.6 -0.1",
                                fill: "none",
                                stroke: "#d8cbb2",
                                strokeWidth: "0.8",
                                strokeLinecap: "round",
                              }),
                              h("ellipse", {
                                cx: "14",
                                cy: "14.4",
                                rx: "3.4",
                                ry: "1.1",
                                fill: "#dfe9fb",
                                opacity: "0.5",
                              }),
                            ),
                          ),
                    // pot highlights (cool left, warm right)
                    h("path", {
                      d: "M6.8 20.2 C7.4 22.8 8.8 24.8 10.6 26.2",
                      fill: "none",
                      stroke: "rgba(255,255,255,0.85)",
                      strokeWidth: "1.15",
                      strokeLinecap: "round",
                    }),
                    h("path", {
                      d: "M29.2 20.2 C28.6 22.8 27.2 24.8 25.4 26.2",
                      fill: "none",
                      stroke: "rgba(255,214,160,0.8)",
                      strokeWidth: "1",
                      strokeLinecap: "round",
                    }),
                    // tiny gold star + whale-blue dot
                    h("path", {
                      d: STAR_PATH,
                      transform: "translate(29.6 5.8) scale(0.33)",
                      fill: "#ffd06a",
                      stroke: "#b47a1e",
                      strokeWidth: "1.4",
                      strokeLinejoin: "round",
                    }),
                    h("circle", { cx: "8.6", cy: "6.8", r: "1.05", fill: "#6fa0e8", opacity: "0.9" }),
                  ),
                  h(
                    "svg",
                    {
                      className: "dwd-mini-svg dwd-mini-blue",
                      viewBox: "0 0 36 34",
                      focusable: "false",
                      "aria-hidden": "true",
                    },
                    h(
                      "defs",
                      null,
                      h(
                        "linearGradient",
                        { id: "dwdPorcelainMini", x1: "0", y1: "0", x2: "0.2", y2: "1" },
                        h("stop", { offset: "0%", stopColor: "#ffffff" }),
                        h("stop", { offset: "55%", stopColor: "#fbf7ee" }),
                        h("stop", { offset: "100%", stopColor: "#e9dfca" }),
                      ),
                      h(
                        "linearGradient",
                        { id: "dwdRiceBlueMini", x1: "0", y1: "0", x2: "0", y2: "1" },
                        h("stop", { offset: "0%", stopColor: "#fffefb" }),
                        h("stop", { offset: "100%", stopColor: "#f1e8d6" }),
                      ),
                    ),
                    // porcelain bowl body with cobalt outline
                    h("path", {
                      d: "M4.8 17 C5.8 24.4 10 29.6 18 30.2 C26 29.6 30.2 24.4 31.2 17 Z",
                      fill: "url(#dwdPorcelainMini)",
                      stroke: "#2b4f98",
                      strokeWidth: "2",
                      strokeLinejoin: "round",
                    }),
                    // double cobalt rim
                    h("ellipse", {
                      cx: "18",
                      cy: "16.8",
                      rx: "13.4",
                      ry: "4.2",
                      fill: "#fffdf7",
                      stroke: "#2b4f98",
                      strokeWidth: "1.8",
                    }),
                    h("ellipse", {
                      cx: "18",
                      cy: "16.9",
                      rx: "11",
                      ry: "2.8",
                      fill: "none",
                      stroke: "#4068b8",
                      strokeWidth: "0.8",
                      opacity: "0.75",
                    }),
                    // balance-linked rice mound on the rim
                    riceVisualStage === "empty"
                      ? h("ellipse", {
                          cx: "18",
                          cy: "16.9",
                          rx: "10.6",
                          ry: "2.7",
                          fill: "#efe3cc",
                          opacity: "0.9",
                        })
                      : riceVisualStage === "low"
                        ? h("g", null, grainDots([14.2, 18, 21.8], 16.5, "#cbbf9f", 1.25, 0.68))
                        : h(
                            "g",
                            {
                              transform:
                                "translate(18 16.8) scale(1 " +
                                Math.max(0.3, riceScale).toFixed(3) +
                                ") translate(-18 -16.8)",
                            },
                            h(
                              "g",
                              { ref: riceShakeBlueRef, className: "dwd-svg-rice-shake" },
                              h("path", {
                                d: "M8 16.2 C8.4 12.8 11.2 11 14.4 11.4 C15.9 8.4 20.1 8.4 21.7 11.4 C24.8 11 27.4 12.8 27.8 16.2 C24.2 18.4 12 18.4 8 16.2 Z",
                                fill: "url(#dwdRiceBlueMini)",
                                stroke: "#cbbf9f",
                                strokeWidth: "0.7",
                                strokeLinejoin: "round",
                              }),
                              h("path", {
                                d: "M12.3 14 q1.4 -1 2.8 -0.2 M18.2 12.4 q1.3 -0.9 2.6 -0.1",
                                fill: "none",
                                stroke: "#d8cbb2",
                                strokeWidth: "0.8",
                                strokeLinecap: "round",
                              }),
                            ),
                          ),
                    // little cobalt whale emblem on the bowl
                    h("path", {
                      d: "M11.6 22.2 C13.1 20.2 16.4 20 18.2 21.5 C19 21.4 20.1 20.9 20.9 20 C21.2 21.3 20.7 22.6 19.8 23.4 C18.1 24.7 14.4 24.9 12.4 24 C11.5 23.6 11.1 23 11.6 22.2 Z",
                      fill: "#2b4f98",
                    }),
                    h("circle", { cx: "14.8", cy: "22.2", r: "0.55", fill: "#fffdf7" }),
                    // porcelain highlights
                    h("path", {
                      d: "M8.6 20.6 C9.4 23.4 11.2 25.8 13.8 27",
                      fill: "none",
                      stroke: "rgba(255,255,255,0.95)",
                      strokeWidth: "1.3",
                      strokeLinecap: "round",
                    }),
                    // little gold star + blue dots
                    h("path", {
                      d: STAR_PATH,
                      transform: "translate(29.2 6.2) scale(0.34)",
                      fill: "#ffd06a",
                      stroke: "#2b4f98",
                      strokeWidth: "1.2",
                      strokeLinejoin: "round",
                    }),
                    h("circle", { cx: "8.8", cy: "8.4", r: "1.05", fill: "#4b74c6", opacity: "0.9" }),
                    h("circle", { cx: "12.6", cy: "5.6", r: "0.8", fill: "#7fa4e6", opacity: "0.9" }),
                  ),
                  h(
                    "svg",
                    {
                      className: "dwd-mini-svg dwd-mini-cooker",
                      viewBox: "0 0 36 34",
                      focusable: "false",
                      "aria-hidden": "true",
                    },
                    h(
                      "defs",
                      null,
                      h(
                        "linearGradient",
                        { id: "dwdCookerBody", x1: "0", y1: "0", x2: "0.3", y2: "1" },
                        h("stop", { offset: "0%", stopColor: "#fffdf6" }),
                        h("stop", { offset: "55%", stopColor: "#fff1d8" }),
                        h("stop", { offset: "100%", stopColor: "#e7cfa2" }),
                      ),
                      h(
                        "linearGradient",
                        { id: "dwdCookerLid", x1: "0", y1: "0", x2: "0.2", y2: "1" },
                        h("stop", { offset: "0%", stopColor: "#b84a30" }),
                        h("stop", { offset: "100%", stopColor: "#7c2a1c" }),
                      ),
                      h(
                        "linearGradient",
                        { id: "dwdCookerRice", x1: "0", y1: "0", x2: "0", y2: "1" },
                        h("stop", { offset: "0%", stopColor: "#fffefb" }),
                        h("stop", { offset: "100%", stopColor: "#f0e5cf" }),
                      ),
                      h(
                        "clipPath",
                        { id: "dwdCookerWindowClip" },
                        h("ellipse", { cx: "18", cy: "22.4", rx: "6.3", ry: "3.95" }),
                      ),
                    ),
                    // side handles
                    h("rect", {
                      x: "4.6",
                      y: "17.8",
                      width: "3.4",
                      height: "4.6",
                      rx: "1.6",
                      fill: "#8c3a25",
                      stroke: "#5e1d14",
                      strokeWidth: "0.9",
                    }),
                    h("rect", {
                      x: "28",
                      y: "17.8",
                      width: "3.4",
                      height: "4.6",
                      rx: "1.6",
                      fill: "#8c3a25",
                      stroke: "#5e1d14",
                      strokeWidth: "0.9",
                    }),
                    // cream body with jujube outline
                    h("path", {
                      d: "M7.6 16.6 C7 21 8 26 11 29 C13.4 30.9 22.6 30.9 25 29 C28 26 29 21 28.4 16.6 Z",
                      fill: "url(#dwdCookerBody)",
                      stroke: "#7c2a1c",
                      strokeWidth: "1.4",
                      strokeLinejoin: "round",
                    }),
                    // jujube-red lid, brass handle + knob
                    h("path", {
                      d: "M7.2 16.3 C8 11.4 11.8 8.8 18 8.8 C24.2 8.8 28 11.4 28.8 16.3 Z",
                      fill: "url(#dwdCookerLid)",
                      stroke: "#5e1d14",
                      strokeWidth: "1.3",
                      strokeLinejoin: "round",
                    }),
                    h("path", {
                      d: "M10.2 12.1 C12.2 10.3 14.8 9.5 17.4 9.5",
                      fill: "none",
                      stroke: "rgba(255,235,205,0.55)",
                      strokeWidth: "0.9",
                      strokeLinecap: "round",
                    }),
                    h("rect", {
                      x: "14.8",
                      y: "6.8",
                      width: "6.4",
                      height: "2.4",
                      rx: "1.2",
                      fill: "#c9973e",
                      stroke: "#7a5a20",
                      strokeWidth: "0.8",
                    }),
                    h("circle", {
                      cx: "18",
                      cy: "6.8",
                      r: "1.35",
                      fill: "#e6b95f",
                      stroke: "#7a5a20",
                      strokeWidth: "0.8",
                    }),
                    // little rice window (balance-linked)
                    h("ellipse", {
                      cx: "18",
                      cy: "22.4",
                      rx: "7.1",
                      ry: "4.6",
                      fill: "#f4e5c8",
                      stroke: "#b98a3c",
                      strokeWidth: "1",
                    }),
                    h("ellipse", {
                      cx: "18",
                      cy: "22.4",
                      rx: "6.3",
                      ry: "3.95",
                      fill: "#fffaf0",
                      stroke: "#d3b06c",
                      strokeWidth: "0.5",
                    }),
                    h(
                      "g",
                      { clipPath: "url(#dwdCookerWindowClip)" },
                      riceVisualStage === "empty"
                        ? h("rect", {
                            x: "11",
                            y: "18",
                            width: "14",
                            height: "9",
                            fill: "#e3d2b1",
                            opacity: "0.55",
                          })
                        : riceVisualStage === "low"
                          ? h(
                              "g",
                              null,
                              grainDots([15.2, 18, 20.8], 22.9, "#c8bba2", 0.95, 0.55),
                            )
                          : h(
                              "g",
                              {
                                transform:
                                  "translate(18 23.9) scale(1 " +
                                  Math.max(0.3, riceScale).toFixed(3) +
                                  ") translate(-18 -23.9)",
                              },
                              h(
                                "g",
                                { ref: riceShakeCookerRef, className: "dwd-svg-rice-shake" },
                                h("path", {
                                  d: "M11.8 23.8 C12.6 20.2 15.2 18.6 18 18.6 C20.8 18.6 23.4 20.2 24.2 23.8 Z",
                                  fill: "url(#dwdCookerRice)",
                                  stroke: "#c8bba2",
                                  strokeWidth: "0.6",
                                  strokeLinejoin: "round",
                                }),
                                h("path", {
                                  d: "M15.2 21.6 q1.2 -0.8 2.4 -0.2 M18.9 20.4 q1.1 -0.7 2.2 -0.1",
                                  fill: "none",
                                  stroke: "#d8cbb2",
                                  strokeWidth: "0.65",
                                  strokeLinecap: "round",
                                }),
                              ),
                            ),
                    ),
                    // brass indicator light + highlights
                    h("circle", {
                      cx: "26.8",
                      cy: "19.4",
                      r: "1.25",
                      fill: "#ffcf6a",
                      stroke: "#8c5c1e",
                      strokeWidth: "0.6",
                    }),
                    h("path", {
                      d: "M9.8 21.4 C10 24.2 11.6 26.4 13.8 27.7",
                      fill: "none",
                      stroke: "rgba(255,255,255,0.8)",
                      strokeWidth: "1.1",
                      strokeLinecap: "round",
                    }),
                    h("path", {
                      d: STAR_PATH,
                      transform: "translate(29.2 6.4) scale(0.34)",
                      fill: "#ffd06a",
                      stroke: "#7c2a1c",
                      strokeWidth: "1.2",
                      strokeLinejoin: "round",
                    }),
                    h("circle", { cx: "8.6", cy: "7.6", r: "0.95", fill: "#c9973e", opacity: "0.9" }),
                  ),
                  h(
                    "svg",
                    {
                      className: "dwd-mini-svg dwd-mini-terminal",
                      viewBox: "0 0 36 34",
                      focusable: "false",
                      "aria-hidden": "true",
                    },
                    // prompt chevron + block cursor
                    h("path", {
                      d: "M4.8 5.6 L7.6 7.5 L4.8 9.4",
                      fill: "none",
                      stroke: "#5ff2c1",
                      strokeWidth: "1.2",
                      strokeLinecap: "round",
                      strokeLinejoin: "round",
                    }),
                    h("rect", { x: "9.2", y: "8", width: "3.4", height: "1.3", fill: "#7df9ff", opacity: "0.85" }),
                    // neon bowl outline + rim
                    h("path", {
                      d: "M5 17 C6 24 10 29.2 18 30 C26 29.2 30 24 31 17 Z",
                      fill: "rgba(95,242,193,0.08)",
                      stroke: "#5ff2c1",
                      strokeWidth: "1.4",
                      strokeLinejoin: "round",
                    }),
                    h("ellipse", {
                      cx: "18",
                      cy: "16.8",
                      rx: "13",
                      ry: "4",
                      fill: "#071118",
                      stroke: "#5ff2c1",
                      strokeWidth: "1.3",
                    }),
                    // balance-linked pixel rice: empty / few grains / block mound
                    riceVisualStage === "empty"
                      ? h("path", {
                          d: "M12 17 h12",
                          fill: "none",
                          stroke: "#2d8f7e",
                          strokeWidth: "1",
                          strokeDasharray: "2 2",
                          strokeLinecap: "round",
                        })
                      : riceVisualStage === "low"
                        ? h(
                            "g",
                            null,
                            h("rect", { x: "14", y: "15.8", width: "2.6", height: "1.6", fill: "#d7fff2" }),
                            h("rect", { x: "17.4", y: "15.2", width: "2.6", height: "1.6", fill: "#7df9ff" }),
                            h("rect", { x: "20.8", y: "15.9", width: "2.6", height: "1.6", fill: "#d7fff2" }),
                          )
                        : h(
                            "g",
                            {
                              transform:
                                "translate(18 16.8) scale(1 " +
                                Math.max(0.3, riceScale).toFixed(3) +
                                ") translate(-18 -16.8)",
                            },
                            h(
                              "g",
                              { ref: riceShakeTermRef, className: "dwd-svg-rice-shake" },
                              [
                                [10.2, 13.7, "#7df9ff", "0.9"],
                                [14.4, 13.7, "#5ff2c1", "0.88"],
                                [18.6, 13.7, "#7df9ff", "0.9"],
                                [22.8, 13.7, "#5ff2c1", "0.88"],
                                [12.3, 11.2, "#5ff2c1", "0.86"],
                                [16.4, 11.2, "#d7fff2", "0.9"],
                                [20.5, 11.2, "#5ff2c1", "0.86"],
                                [14.4, 8.8, "#7df9ff", "0.86"],
                                [18.5, 8.8, "#d7fff2", "0.9"],
                                [16.4, 6.6, "#d7fff2", "0.92"],
                              ].map(([x, y, fill, op], i) =>
                                h("rect", {
                                  key: "tp" + i,
                                  x,
                                  y,
                                  width: "3",
                                  height: "1.9",
                                  fill,
                                  opacity: op,
                                }),
                              ),
                            ),
                          ),
                    // quiet scan ticks + status dot
                    h("path", {
                      d: "M9.6 24.6 h5.4 M21.6 27.1 h4.2",
                      fill: "none",
                      stroke: "#7df9ff",
                      strokeWidth: "0.8",
                      opacity: "0.4",
                      strokeLinecap: "round",
                    }),
                    h("circle", { cx: "29.6", cy: "6.4", r: "1", fill: "#5ff2c1", opacity: "0.85" }),
                  ),
                ),
              ),
              showBalance
                ? h(
                    "div",
                    { className: "dwd-balance" },
                    h("span", { className: "dwd-balance-label" }, balanceLabel),
                    h(
                      "span",
                      { className: "dwd-balance-value" },
                      balance ? formatBalance(balance.currency, shownBalance) : "还没盛饭",
                    ),
                  )
                : null,
              h(
                "div",
                {
                  ref: moneyRef,
                  className: "dwd-money" + (spendTone ? " tone-" + spendTone : ""),
                  "aria-label": "-¥" + digitText,
                },
                h("span", { className: "dwd-currency", "aria-hidden": "true" }, "-¥"),
                h(
                  "span",
                  {
                    key:
                      digitStyle === "roll"
                        ? "roll"
                        : digitStyle + "-" + (digitFx && digitFx.kind === digitStyle ? digitFx.key : "s"),
                    className:
                      "dwd-roll" +
                      (digitStyle === "roll"
                        ? ""
                        : " dwd-static" +
                          (digitFx && digitFx.kind === digitStyle
                            ? " dwd-digit-anim " + digitStyle
                            : "")),
                    "aria-hidden": "true",
                  },
                  digitStyle === "roll" ? rollingDigits : digitText,
                ),
              ),
              showRateRow
                ? h(
                    "div",
                    { className: "dwd-rate" },
                    rateRow,
                  )
                : null,
              showBite
                ? h(
                    "div",
                    {
                      key: bite && bite.key ? String(bite.key) : "bite-empty",
                      className: "dwd-bite" + (bite ? " fresh" : ""),
                    },
                    biteText,
                  )
                : null,
              sparkShow
                ? theme === "terminal"
                  ? h("div", { className: "dwd-spark-term", "aria-hidden": "true" }, sparkLine)
                  : h(
                      "div",
                      { className: "dwd-spark", "aria-hidden": "true" },
                      sparkBars.map((bar, i) =>
                        h("i", {
                          key: i,
                          style: {
                            transform: "scaleY(" + bar + ")",
                            opacity: bar > 0 ? 0.85 : 0.22,
                          },
                        }),
                      ),
                    )
                : null,
              showBudgetThin
                ? theme === "terminal"
                  ? h(
                      "div",
                      {
                        className: "dwd-budget-term" + (overBudget ? " over" : ""),
                        role: "progressbar",
                        "aria-label": "今日预算",
                        "aria-valuemin": 0,
                        "aria-valuemax": 100,
                        "aria-valuenow": Math.round(spentPct * 100),
                      },
                      budgetLine,
                    )
                  : h(
                      "div",
                      {
                        className: "dwd-budget-bar" + (overBudget ? " over" : ""),
                        role: "progressbar",
                        "aria-label": "今日预算",
                        "aria-valuemin": 0,
                        "aria-valuemax": 100,
                        "aria-valuenow": Math.round(spentPct * 100),
                      },
                      h("i", { style: { transform: "scaleX(" + spentPct.toFixed(4) + ")" } }),
                    )
                : null,
              h(
                "span",
                { className: "dwd-fx-clip", "aria-hidden": "true" },
                critFx
                  ? h(
                      "span",
                      { key: "crit-" + critFx.key, className: "dwd-crit-fx" },
                      h("i", { className: "dwd-crit-ring" }),
                    )
                  : null,
              ),
              grainDrops
                ? h(
                    "span",
                    {
                      key: "grain-" + grainDrops.key,
                      className: "dwd-grain-clip",
                      "aria-hidden": "true",
                    },
                    h(
                      "span",
                      { className: "dwd-grain" },
                      Array.from({ length: Math.max(1, Math.min(3, grainDrops.n)) }).map((_, i) =>
                        h("i", { key: i }),
                      ),
                    ),
                  )
                : null,
            ),
          ),
          hidden
            ? h(
                "button",
                {
                  type: "button",
                  className: "dwd-pill",
                  "aria-label": "唤回大白饭，长按打开设置",
                  onPointerDown: (event) => {
                    event.stopPropagation();
                    pillLong.current = false;
                    if (pillHold.current) clearTimeout(pillHold.current);
                    pillHold.current = setTimeout(() => {
                      pillLong.current = true;
                      pillHold.current = null;
                      playSound("press");
                      openPanel("settings");
                    }, 560);
                  },
                  onPointerUp: (event) => {
                    event.stopPropagation();
                    if (pillHold.current) {
                      clearTimeout(pillHold.current);
                      pillHold.current = null;
                    }
                  },
                  onPointerCancel: () => {
                    if (pillHold.current) {
                      clearTimeout(pillHold.current);
                      pillHold.current = null;
                    }
                  },
                  onClick: (event) => {
                    event.stopPropagation();
                    if (pillLong.current) {
                      pillLong.current = false;
                      return;
                    }
                    wake();
                  },
                  onContextMenu: (event) => event.preventDefault(),
                },
                h(
                  "svg",
                  {
                    className: "dwd-pill-svg",
                    viewBox: "0 0 20 18",
                    focusable: "false",
                    "aria-hidden": "true",
                  },
                  h("ellipse", {
                    cx: "10",
                    cy: "6.6",
                    rx: "6.2",
                    ry: "2.4",
                    fill: "#fffdf7",
                    stroke: "currentColor",
                    strokeWidth: "1.2",
                  }),
                  h("path", {
                    d: "M3.8 7.4 C4.4 12 6.8 15 10 15.4 C13.2 15 15.6 12 16.2 7.4 Z",
                    fill: "currentColor",
                    opacity: "0.85",
                  }),
                  h("circle", { cx: "10", cy: "4.8", r: "1.4", fill: "#fffdf7" }),
                ),
              )
            : null,
          panel
            ? h(
                "div",
                {
                  className: "dwd-panel",
                  style: panelStyle,
                  role: "dialog",
                  "aria-label": "大白饭 · 干饭设置",
                  onPointerDown: (event) => event.stopPropagation(),
                },
                h("div", { className: "dwd-title" }, "大白饭 · 干饭账本"),
                h(
                  "div",
                  { className: "dwd-tabs" },
                  [
                    ["ledger", "记账"],
                    ["settings", "设置"],
                  ].map(([id, label]) =>
                    h(
                      "button",
                      {
                        key: id,
                        type: "button",
                        className: "dwd-toggle" + (tab === id ? " on" : ""),
                        "aria-pressed": tab === id,
                        onClick: () => setTab(id),
                        onPointerDown: (event) => event.stopPropagation(),
                      },
                      label,
                    ),
                  ),
                ),
                tab === "ledger" ? ledgerNode : settingsNode,
            )
            : null,
          h(
            "button",
            {
              type: "button",
              className: "dwd-menu",
              "aria-label": "大白饭 · 干饭设置",
              "aria-expanded": panel,
              "aria-haspopup": "dialog",
              onPointerDown: (event) => event.stopPropagation(),
              onClick: () => {
                if (panel) setPanel(false);
                else openPanel("settings");
              },
            },
            "⚙",
          ),
        ),
      );
    }

    return {
      name: NAME,
      inject: ["slots"],
      apply(ctx) {
        ctx.slots.inject("shell.overlay", () =>
          ctx.slots.register(
            { name: "shell.overlay", id: NAME + ":hits", order: 910, label: () => "大白饭扣费" },
            Overlay,
          ),
        );
      },
      // Pure helpers, exported for tests (no React needed).
      __test: {
        formatYuan,
        formatBalance,
        moneyDigits,
        classify,
        dominantClass,
        formatCountdown,
        formatAmount,
        formatClock,
        shortModel,
        buildBill,
        decideCursor,
        normalizeTheme,
        nextTheme,
        pageIsHidden,
        pollDelayFor,
        POLL_MS,
        IDLE_POLL_MS,
        HIDDEN_POLL_MS,
        normalizePreset,
        normalizeDigitStyle,
        normalizeAudioPack,
        normalizeDensity,
        presetSettings,
        PRESETS,
        DIGIT_STYLES,
        AUDIO_PACKS,
        DENSITIES,
        DEFAULTS,
        PRESET_SETTINGS,
        normalizeFullBase,
        normalizeCritThreshold,
        isCritCharge,
        riceRatio,
        riceStage,
        riceMoundScale,
        grainDropCount,
        comboTitle,
        formatBite,
        pushSpark,
        sparkHeights,
        sparkGlyphs,
        budgetBlocks,
      },
    };
  },
});

// dsh-go-rice-meter — browser half (overlay island, shell.overlay).
//
// Loaded through the host module loader (`window.__ModuleLoader__.load`): no
// build step, no npm dependency, no JSX — React comes from the host module
// table. The overlay cell is clipped to the chat content area by DSH Go; in the
// Harness Web UI it floats over the page.
//
// 大白饭 v0.9.1 (compact card, all CSS / inline SVG, no assets):
//   - two selectable skins sharing one DOM: "theme-steel" (default brushed
//     stainless-steel card + tiny steel bowl badge) and "theme-blue" (cream
//     porcelain card + cobalt double rim + blue-and-white bowl with a tiny
//     whale emblem and stars); both keep the v0.6 144px compact size
//   - rows: balance, in-card rolling/odometer "-¥累计" (21px, each digit a
//     0–9 strip sliding with CSS transform), "tok/s · 峰/谷 ¥x/M · 距峰/谷 HH:MM:SS"
//     (countdown from market.nextChangeAt, updated every second)
//   - no flying damage numbers: each spend pulses the counter and briefly
//     tints it by dominant spend bucket (output orange-red, cache hit cyan,
//     miss input indigo, crit gold); combo is a small inline pill in the card
//   - idle hide: after no streaming / hits / interaction for a configurable
//     delay, the HUD fades out and leaves a 20px rice-bowl button (tap wakes
//     the HUD for 10 s, long press opens settings); a 30 s mount grace keeps
//     the HUD visible right after the engine restarts. Feed polls at 280 ms
//     while streaming, ~1 s when idle, 1.5 s while the document is hidden.
//   - tap the card opens the two-tab panel ("记账" default / "设置"); long
//     press or ⚙ opens settings. Ledger tab: today's spend, daily budget
//     progress, calls, hit/miss/out tokens, cache hit rate, cache savings,
//     balance, peak/valley countdown, last 10 flows, copy-bill + demo.
//     Settings tab keeps every v0.8 control plus low-balance warning and
//     daily budget number inputs.
//   - low-balance / over-budget alerts fire once per Beijing day (and per
//     crossing) with a soft chime when sound is on; over-budget chips show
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
    const IDLE_POLL_MS = 1000;
    const HIDDEN_POLL_MS = 1500;
    const START_GRACE_MS = 30000;
    const TONE_MS = 850;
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
      pos: "dsh-rice-meter:pos",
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
  --low: #a85d00;
  font-family: ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "PingFang SC", "Noto Sans SC", sans-serif; }
.dwd-root.theme-blue {
  --ink: #22375f; --ink-mut: #5d6d89; --line: #2d529a;
  --navy: #24478a; --navy-2: #2f57a3; --blue: #2f57a3; --blue-soft: #9db9ea; }
.dwd-anchor { position: absolute; pointer-events: none;
  transition: left 220ms cubic-bezier(0.22, 1, 0.36, 1), top 220ms cubic-bezier(0.22, 1, 0.36, 1);
  -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
.dwd-anchor.dragging { transition: none; }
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

/* ---- tiny steel bowl + rice corner badge ---- */
.dwd-mini { position: absolute; right: -3px; bottom: -3px; width: 28px; height: 28px;
  pointer-events: none; z-index: 3; transform-origin: 50% 90%; will-change: transform; }
.dwd-mini-art { display: block; width: 28px; height: 28px;
  pointer-events: none; transform-origin: 50% 88%; will-change: transform; }
.dwd-mini-svg { display: block; width: 28px; height: 28px; overflow: visible; pointer-events: none; }
.dwd-mini-svg.dwd-mini-blue { display: none; }
.dwd-root.theme-blue .dwd-mini-svg.dwd-mini-steel { display: none; }
.dwd-root.theme-blue .dwd-mini-svg.dwd-mini-blue { display: block; }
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
.dwd-digit { display: inline-block; position: relative; width: 0.58em; height: 1.05em;
  overflow: hidden; text-align: center; }
.dwd-digit-strip { position: absolute; left: 0; top: 0; width: 100%;
  display: flex; flex-direction: column; will-change: transform;
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1); }
.dwd-digit-strip span { display: block; height: 1.05em; line-height: 1.05em; text-align: center; }
.dwd-dot-sep { display: inline-block; width: 0.28em; height: 1.05em; line-height: 1.05em; text-align: center; }
.dwd-rate { display: flex; align-items: center; justify-content: flex-start; flex-wrap: wrap;
  column-gap: 3px; row-gap: 1px;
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
  background: linear-gradient(90deg, #3766b8 0%, #3766b8 var(--fill, 50%),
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

.dwd-combo-chip { display: inline-block; padding: 0 4px; border-radius: 999px; line-height: 1.55;
  font-size: 9px; font-weight: 800; color: #7a4a12; background: #fff6e2; border: 1px solid #c9a45a;
  white-space: nowrap; animation: dwd-combo-pop 200ms ease-out; }
.dwd-root.theme-blue .dwd-combo-chip { color: #24478a; background: #eaf1fd; border-color: #8fb0e6; }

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
  .dwd-steam i { animation: none; }
  .dwd-hud.streaming.eating .dwd-mini { animation: none; }
  .dwd-hud.streaming .dwd-steam { opacity: 0.6; }
  .dwd-svg-rice-shake { transition: none; }
  .dwd-pill { animation: none; }
  .dwd-progress-fill { transition: none; }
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
    function classify(hit) {
      const cost = Number(hit && hit.cost) || 0;
      const hitTokens = Number(hit && hit.hit) || 0;
      const missTokens = Number(hit && hit.miss) || 0;
      const total = hitTokens + missTokens;
      const ratio = total > 0 ? hitTokens / total : 0;
      if (cost >= 0.02) return "crit";
      if (ratio >= 0.6) return "hit";
      return "";
    }

    /**
     * Which spend bucket dominates this call, using the host's per-million
     * weights (hit 0.02, miss 1, out 4): "crit" | "out" | "hit" | "miss" | "".
     * Keeps classify()'s legacy contract intact while rendering uses this.
     */
    function dominantClass(hit) {
      const cost = Number(hit && hit.cost) || 0;
      if (cost >= 0.02) return "crit";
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
          const bucket = dominantClass(item) || "out";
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
        return window.localStorage.getItem(STORE.theme) === "blue" ? "blue" : "steel";
      } catch {
        return "steel";
      }
    }
    function writeTheme(value) {
      try {
        window.localStorage.setItem(STORE.theme, value === "blue" ? "blue" : "steel");
      } catch {
        // ignore
      }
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
    function blip(kind) {
      try {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        if (!audioCtx) audioCtx = new Ctor();
        if (audioCtx.state === "suspended") audioCtx.resume();
        const ctx = audioCtx;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        if (kind === "warn") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(760, t);
          osc.frequency.exponentialRampToValueAtTime(560, t + 0.16);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(0.045, t + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
          osc.connect(gain).connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.22);
          return;
        }
        if (kind === "tick") {
          osc.type = "square";
          osc.frequency.setValueAtTime(1180, t);
          osc.frequency.exponentialRampToValueAtTime(820, t + 0.035);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(0.035, t + 0.005);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
          osc.connect(gain).connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.07);
          return;
        }
        osc.type = "triangle";
        osc.frequency.setValueAtTime(240, t);
        osc.frequency.exponentialRampToValueAtTime(70, t + 0.1);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.09, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.16);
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
      const alertRef = useRef({ lowWas: false, lowDay: "", budgetWas: false, budgetDay: "" });
      const targetRef = useRef(0);
      const liveSumRef = useRef(0);
      const liveTokRef = useRef(0);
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
      const [sound, setSound] = useState(() => readFlag(STORE.sound, true));
      const [comboOn, setComboOn] = useState(() => readFlag(STORE.combo, true));
      const [bowlAnim, setBowlAnim] = useState(() => readFlag(STORE.bowlAnim, true));
      const [showBalance, setShowBalance] = useState(() => readFlag(STORE.showBalance, true));
      const [showRate, setShowRate] = useState(() => readFlag(STORE.showRate, true));
      const [showChip, setShowChip] = useState(() => readFlag(STORE.showChip, true));
      const [theme, setTheme] = useState(() => readTheme());
      const [showCountdown, setShowCountdown] = useState(() => readFlag(STORE.countdown, true));
      const [idleHide, setIdleHide] = useState(() => readFlag(STORE.idleHide, true));
      const [idleDelay, setIdleDelay] = useState(() => readNum(STORE.idleDelay, 8, 3, 30));
      const [warnBelow, setWarnBelow] = useState(() => readNum(STORE.warnBelow, 5, 0, 100000));
      const [budget, setBudget] = useState(() => readNum(STORE.budget, 0, 0, 100000));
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
      const balanceTargetRef = useRef(null);
      const hasBalanceRef = useRef(false);

      const scale = scalePct / 100;
      const opacity = opacityPct / 100;
      const fx = fxPct / 100;
      scaleRef.current = scale;

      const settings = useRef({});
      settings.current = { on, sound, combo: comboOn, bowlAnim, fx, scale };

      let liveSum = 0;
      let rate = 0;
      let current = null;
      for (const s of live) {
        liveSum += Number(s.estCost) || 0;
        if (!current || Number(s.tokPerSec) > Number(current.tokPerSec)) current = s;
      }
      if (current) rate = Number(current.tokPerSec) || 0;
      const liveActive = live.length > 0;
      targetRef.current = settled + liveSum;
      balanceTargetRef.current = balance && Number.isFinite(Number(balance.value)) ? Number(balance.value) : null;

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

      const shakeBowl = (big) => {
        const el = hudRef.current;
        if (!el || !settings.current.bowlAnim || typeof el.animate !== "function" || prefersReducedMotion()) return;
        const f = Math.max(0, Math.min(2, Number(settings.current.fx) || 0));
        if (f <= 0) return;
        const strength = Math.max(0.35, Math.min(1, f));
        const a = (big ? 1 : 0.45) * strength;
        try {
          el.animate(
            [
              { transform: "translate3d(0, 0, 0) rotate(0deg)" },
              {
                transform:
                  "translate3d(" + -1.8 * a + "px, " + 0.5 * a + "px, 0) rotate(" + -0.4 * a + "deg)",
                offset: 0.2,
              },
              {
                transform:
                  "translate3d(" + 1.8 * a + "px, " + -0.5 * a + "px, 0) rotate(" + 0.4 * a + "deg)",
                offset: 0.45,
              },
              {
                transform:
                  "translate3d(" + -0.9 * a + "px, " + 0.3 * a + "px, 0) rotate(" + -0.2 * a + "deg)",
                offset: 0.7,
              },
              { transform: "translate3d(0, 0, 0) rotate(0deg)" },
            ],
            { duration: big ? 280 : 180, easing: "ease-out" },
          );
        } catch {
          // older webviews
        }
      };

      const chomp = (big) => {
        const now = Date.now();
        if (!big && now - lastChompRef.current < 240) return;
        if (!settings.current.bowlAnim || prefersReducedMotion()) return;
        lastChompRef.current = now;
        const el = bowlArtRef.current;
        if (el && typeof el.animate === "function") {
          const sx = big ? 1.09 : 1.05;
          const sy = big ? 0.91 : 0.96;
          try {
            el.animate(
              [
                { transform: "scale(1, 1)" },
                { transform: "scale(" + sx + ", " + sy + ")", offset: 0.3 },
                { transform: "scale(0.95, 1.06)", offset: 0.62 },
                { transform: "scale(1, 1)" },
              ],
              { duration: big ? 280 : 180, easing: "ease-out" },
            );
          } catch {
            // older webviews
          }
        }
        for (const rice of [riceShakeRef.current, riceShakeBlueRef.current]) {
          if (rice && typeof rice.animate === "function") {
            try {
              rice.animate(
                [
                  { transform: "translateY(0) rotate(0deg) scale(1, 1)" },
                  { transform: "translateY(1px) rotate(" + (big ? -1.5 : -0.9) + "deg) scale(1.02, 0.96)", offset: 0.35 },
                  { transform: "translateY(0) rotate(" + (big ? 1.1 : 0.7) + "deg) scale(0.99, 1.02)", offset: 0.7 },
                  { transform: "translateY(0) rotate(0deg) scale(1, 1)" },
                ],
                { duration: big ? 280 : 180, easing: "ease-out" },
              );
            } catch {
              // older webviews
            }
          }
        }
      };
      chompRef.current = chomp;

      const pulseMoney = (big) => {
        const el = moneyRef.current;
        if (!el || typeof el.animate !== "function" || prefersReducedMotion()) return;
        const f = Math.max(0, Math.min(2, Number(settings.current.fx) || 0));
        if (f <= 0) return;
        const k = Math.max(0.6, Math.min(1.25, 0.7 + 0.5 * f));
        const s = (big ? 1.1 : 1.05) * k;
        try {
          el.animate(
            [
              { transform: "scale(1)" },
              { transform: "translateY(-1.5px) scale(" + s.toFixed(3) + ")", offset: 0.32 },
              { transform: "translateY(0.5px) scale(0.995)", offset: 0.68 },
              { transform: "scale(1)" },
            ],
            { duration: big ? 250 : 190, easing: "ease-out" },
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
      useEffect(() => writeFlag(STORE.sound, sound), [sound]);
      useEffect(() => writeFlag(STORE.combo, comboOn), [comboOn]);
      useEffect(() => writeFlag(STORE.bowlAnim, bowlAnim), [bowlAnim]);
      useEffect(() => writeFlag(STORE.showBalance, showBalance), [showBalance]);
      useEffect(() => writeFlag(STORE.showRate, showRate), [showRate]);
      useEffect(() => writeFlag(STORE.showChip, showChip), [showChip]);
      useEffect(() => writeTheme(theme), [theme]);
      useEffect(() => writeFlag(STORE.countdown, showCountdown), [showCountdown]);
      useEffect(() => writeFlag(STORE.idleHide, idleHide), [idleHide]);
      useEffect(() => writeNum(STORE.idleDelay, Math.round(idleDelay)), [idleDelay]);
      useEffect(() => writeNum(STORE.warnBelow, Math.round(warnBelow * 100) / 100), [warnBelow]);
      useEffect(() => writeNum(STORE.budget, Math.round(budget * 100) / 100), [budget]);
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
          if (pillHold.current) clearTimeout(pillHold.current);
          if (copiedTimer.current) clearTimeout(copiedTimer.current);
        };
      }, []);

      // One-second clock for the next peak/valley countdown and idle hiding.
      useEffect(() => {
        const timer = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(timer);
      }, []);

      // Tween the running total toward (settled + live estimate) so the digits
      // roll continuously instead of jumping four times per second.
      useEffect(() => {
        const timer = setInterval(() => {
          setShown((prev) => {
            const target = targetRef.current;
            const diff = target - prev;
            if (Math.abs(diff) < 0.0000004) return target;
            return prev + diff * 0.4;
          });
        }, 80);
        return () => clearInterval(timer);
      }, []);

      // Tween the balance the same way so the deduction rolls visibly.
      useEffect(() => {
        const timer = setInterval(() => {
          setShownBalance((prev) => {
            const target = balanceTargetRef.current;
            if (target === null) return prev;
            if (!hasBalanceRef.current) {
              hasBalanceRef.current = true;
              return target;
            }
            const diff = target - prev;
            if (Math.abs(diff) < 0.00005) return target;
            return prev + diff * 0.35;
          });
        }, 100);
        return () => clearInterval(timer);
      }, []);

      const spawn = (input, force) => {
        const cost = Number(input && input.cost) || 0;
        if (!(cost > 0)) return false;
        const isTick = !!input.tick;
        const r = Number(input.rate) || 0;
        let tone;
        if (isTick) {
          tone = r >= 45 ? "crit" : "out";
        } else {
          const kind = dominantClass(input);
          tone = kind || "out";
        }
        const isCrit = tone === "crit";
        const now = Date.now();
        lastActivityRef.current = now;
        chomp(isCrit);
        if (isCrit) shakeBowl(true);
        pulseMoney(isCrit);
        if (settings.current.sound) blip(isTick ? "tick" : "hit");
        if (!force && !settings.current.on) return false;
        // Short-lived colour highlight on the in-card counter, then back to normal.
        setSpendTone(tone);
        if (toneTimer.current) clearTimeout(toneTimer.current);
        toneTimer.current = setTimeout(() => setSpendTone(""), TONE_MS);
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
      useEffect(() => {
        let stopped = false;
        let timer = 0;
        let cursor = -1;
        let inflight = null;
        let streamActive = false;
        const tick = async () => {
          let killer = 0;
          try {
            if (typeof document === "undefined" || !document.hidden) {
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
                rateRef.current = maxRate;
                if (list.length > 0 && tokens > liveTokRef.current + 0.5) {
                  liveTokRef.current = tokens;
                  if (chompRef.current) chompRef.current(false);
                } else if (list.length === 0) {
                  liveTokRef.current = 0;
                }
              }
            }
          } catch {
            // offline / route not ready yet / request timed out
          } finally {
            clearTimeout(killer);
            inflight = null;
            if (!stopped) {
              const hidden = typeof document !== "undefined" && document.hidden;
              const delay = hidden ? HIDDEN_POLL_MS : streamActive ? POLL_MS : IDLE_POLL_MS;
              timer = setTimeout(tick, delay);
            }
          }
        };
        tick();
        return () => {
          stopped = true;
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
        const timer = setInterval(() => {
          const cur = liveSumRef.current;
          const base = lastTickRef.current;
          if (cur > base + 1e-9) {
            spawnRef.current(
              { seq: "tick-" + Date.now(), cost: cur - base, tick: true, rate: rateRef.current },
              false,
            );
          }
          lastTickRef.current = cur;
        }, freqMs);
        return () => clearInterval(timer);
      }, [freqMs]);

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
        setSound(true);
        setComboOn(true);
        setBowlAnim(true);
        setShowBalance(true);
        setShowRate(true);
        setShowChip(true);
        setTheme("steel");
        setShowCountdown(true);
        setIdleHide(true);
        setIdleDelay(8);
        setWarnBelow(5);
        setBudget(0);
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

      const numRow = (label, value, min, max, step, setter, suffix) => {
        const clampVal = (v) => Math.max(min, Math.min(max, Number.isFinite(v) ? v : min));
        const nudge = (delta) => setter(Math.round(clampVal(Number(value) + delta) * 100) / 100);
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
      const balValue =
        balance && Number.isFinite(Number(balance.value)) ? Number(balance.value) : null;
      const emptyBalance = balValue === null;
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
        rateItems.push(
          h("span", { key: "combo-" + combo.key, className: "dwd-combo-chip" }, "干饭 ×" + combo.n),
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
            if (settings.current.sound) blip("warn");
          }
          a.lowWas = true;
        } else {
          a.lowWas = false;
        }
        if (overBudget) {
          if (!a.budgetWas && a.budgetDay !== day) {
            a.budgetDay = day;
            if (settings.current.sound) blip("warn");
          }
          a.budgetWas = true;
        } else {
          a.budgetWas = false;
        }
      }, [lowBalance, overBudget, today, nowMs]);

      const copyBill = () => {
        const text = buildBill({
          today: todayData,
          recent,
          balance,
          marketPeak,
          countdown: countdownValue,
          budget,
          nowMs,
        });
        copyToClipboard(text);
        setCopied(true);
        if (copiedTimer.current) clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setCopied(false), 1400);
      };

      const recentList = Array.isArray(recent) ? recent.slice(0, 10) : [];
      const ledgerNode = h(
        "div",
        { className: "dwd-ledger" },
        statRow("今日花费", formatAmount(todaySpent), overBudget ? "over" : ""),
        budgetOn
          ? h(
              "div",
              { className: "dwd-progress-row" },
              h(
                "div",
                { className: "dwd-progress-head" },
                h("span", null, "每日预算 " + formatAmount(budget)),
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
        statRow("今日调用", todayCalls + " 笔"),
        statRow("缓存命中", formatTokens(todayHit)),
        statRow("未命中输入", formatTokens(todayMiss)),
        statRow("输出 tokens", formatTokens(todayOut)),
        statRow("缓存命中率", cacheRate),
        statRow("缓存省下", formatAmount(todaySaved)),
        statRow(
          "当前余额",
          balance && Number.isFinite(Number(balance.value))
            ? formatBalance(balance.currency, Number(balance.value))
            : "还没盛饭",
          lowBalance ? "warn" : "",
        ),
        statRow(
          "当前时段",
          (marketPeak ? "峰" : "谷") +
            (countdownValue ? " · 距" + (marketPeak ? "谷 " : "峰 ") + countdownValue : ""),
        ),
        h("div", { className: "dwd-ledger-sec" }, "最近流水"),
        recentList.length
          ? h(
              "div",
              { className: "dwd-ledger-list" },
              recentList.map((hit, index) => {
                const bucket = dominantClass(hit) || "out";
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

      return h(
        "div",
        { ref: root, className: "dwd-root theme-" + theme },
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
              h(
                "span",
                { className: "dwd-mini", "aria-hidden": "true" },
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
                        { id: "dwdSteelMini", x1: "0", y1: "0", x2: "0.25", y2: "1" },
                        h("stop", { offset: "0%", stopColor: "#f6f8fa" }),
                        h("stop", { offset: "45%", stopColor: "#cfd6dd" }),
                        h("stop", { offset: "78%", stopColor: "#aeb7c1" }),
                        h("stop", { offset: "100%", stopColor: "#c5ced7" }),
                      ),
                      h(
                        "linearGradient",
                        { id: "dwdRiceMini", x1: "0", y1: "0", x2: "0", y2: "1" },
                        h("stop", { offset: "0%", stopColor: "#fffefb" }),
                        h("stop", { offset: "100%", stopColor: "#f0e6d2" }),
                      ),
                    ),
                    // steel bowl body
                    h("path", {
                      d: "M4.5 17 C5.5 24.2 9.8 29.4 18 30 C26.2 29.4 30.5 24.2 31.5 17 Z",
                      fill: "url(#dwdSteelMini)",
                      stroke: "#46586e",
                      strokeWidth: "1.4",
                      strokeLinejoin: "round",
                    }),
                    // rim
                    h("ellipse", {
                      cx: "18",
                      cy: "16.8",
                      rx: "13.4",
                      ry: "4.2",
                      fill: "#edf1f5",
                      stroke: "#46586e",
                      strokeWidth: "1.4",
                    }),
                    // white rice mound (jiggles while streaming)
                    h(
                      "g",
                      { ref: riceShakeRef, className: "dwd-svg-rice-shake" },
                      h("path", {
                        d: "M8.2 16.4 C8.6 13 11.4 11.2 14.6 11.6 C16 8.6 20.2 8.6 21.8 11.6 C25 11.2 27.5 13 27.8 16.4 C24.2 18.6 12 18.6 8.2 16.4 Z",
                        fill: "url(#dwdRiceMini)",
                        stroke: "#c8bba2",
                        strokeWidth: "0.8",
                        strokeLinejoin: "round",
                      }),
                      h("path", {
                        d: "M12.5 14.2 q1.4 -1 2.8 -0.2 M18.4 12.6 q1.3 -0.9 2.6 -0.1",
                        fill: "none",
                        stroke: "#d8cbb2",
                        strokeWidth: "0.8",
                        strokeLinecap: "round",
                      }),
                      h("ellipse", {
                        cx: "14",
                        cy: "14.6",
                        rx: "3.4",
                        ry: "1.2",
                        fill: "#dfe9fb",
                        opacity: "0.55",
                      }),
                    ),
                    // steel highlights (cool left, warm right)
                    h("path", {
                      d: "M8.8 20.4 C9.4 23.4 11.4 25.8 14 27",
                      fill: "none",
                      stroke: "rgba(255,255,255,0.85)",
                      strokeWidth: "1.3",
                      strokeLinecap: "round",
                    }),
                    h("path", {
                      d: "M24.8 27.2 C27.2 25.7 29.1 23.3 29.8 20.3",
                      fill: "none",
                      stroke: "rgba(255,214,160,0.8)",
                      strokeWidth: "1.1",
                      strokeLinecap: "round",
                    }),
                    // tiny gold star + whale-blue dot
                    h("path", {
                      d: STAR_PATH,
                      transform: "translate(29 6.4) scale(0.34)",
                      fill: "#ffd06a",
                      stroke: "#b47a1e",
                      strokeWidth: "1.4",
                      strokeLinejoin: "round",
                    }),
                    h("circle", { cx: "9.4", cy: "8.2", r: "1.1", fill: "#6fa0e8", opacity: "0.9" }),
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
                    // rice mound on the rim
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
                h("span", { className: "dwd-roll", "aria-hidden": "true" }, rollingDigits),
              ),
              showRateRow
                ? h(
                    "div",
                    { className: "dwd-rate" },
                    rateRow,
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
                tab === "ledger"
                  ? ledgerNode
                  : h(
                      "div",
                      { className: "dwd-settings" },
                      h(
                        "div",
                        { className: "dwd-row" },
                        h("span", null, "主题"),
                  h(
                    "div",
                    { className: "dwd-seg" },
                    [
                      ["steel", "不锈钢盆"],
                      ["blue", "青花瓷碗"],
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
                sliderRow("特效强度", fxPct, 0, 200, 10, setFxPct, (v) => Math.round(v) + "%"),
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
                toggleRow("数字高亮", on, setOn),
                toggleRow("音效", sound, setSound),
                toggleRow("连击", comboOn, setComboOn),
                toggleRow("碗动画", bowlAnim, setBowlAnim),
                toggleRow("余额行", showBalance, setShowBalance),
                toggleRow("速率行", showRate, setShowRate),
                toggleRow("单价 chip", showChip, setShowChip),
                toggleRow("倒计时", showCountdown, setShowCountdown),
                toggleRow("空闲隐藏", idleHide, setIdleHide),
                sliderRow("隐藏延时", idleDelay, 3, 30, 1, setIdleDelay, (v) => Math.round(v) + " 秒"),
                numRow("余额预警", warnBelow, 0, 10000, 0.5, setWarnBelow, "元"),
                numRow("每日预算", budget, 0, 10000, 1, setBudget, "元"),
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
                  "干饭账本：输出按 4 字符≈1 token 估算，乘以当前峰/谷输出价，每 0.5 / 1 秒滚动一次；调用结束按真实 usage 结算校正总额。数字颜色按本次消费主导项：输出红橙、缓存命中青蓝、未命中输入紫蓝、暴击金色。余额取 DeepSeek 账户，已结算与实时估算同步扣除。",
                ),
              ),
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
      },
    };
  },
});

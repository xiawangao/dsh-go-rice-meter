// v1.2.1 creative helpers: snapshots, presets, audio packs, density, themes.
// bite row formatting, speed spark, themes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const clientSrc = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

function loadClient() {
  const entries = [];
  const sandbox = { window: { __ModuleLoader__: { load: (entry) => entries.push(entry) } } };
  vm.createContext(sandbox);
  vm.runInContext(clientSrc, sandbox, { filename: 'lib/client.js' });
  assert.equal(entries.length, 1);
  const fakeReact = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useEffect: () => {},
    useLayoutEffect: () => {},
    useRef: (value) => ({ current: value ?? null }),
    useState: (value) => [value, () => {}],
  };
  return entries[0].factory((name) => {
    if (name === 'react') return fakeReact;
    throw new Error('unexpected require: ' + name);
  });
}

function renderOverlay(theme, stateOverrides = {}, storeExtra = {}) {
  const store = new Map([['dsh-rice-meter:theme', theme]]);
  for (const [key, value] of Object.entries(storeExtra)) store.set(key, String(value));
  const entries = [];
  const sandbox = {
    window: {
      __ModuleLoader__: { load: (entry) => entries.push(entry) },
      localStorage: {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => store.set(key, String(value)),
      },
      matchMedia: () => ({ matches: false }),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(clientSrc, sandbox, { filename: 'lib/client.js' });
  let index = 0;
  const fakeReact = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useEffect: () => {},
    useLayoutEffect: () => {},
    useRef: (value) => ({ current: value ?? null }),
    useState: (initial) => {
      const i = index++;
      const value = Object.prototype.hasOwnProperty.call(stateOverrides, i)
        ? stateOverrides[i]
        : typeof initial === 'function'
          ? initial()
          : initial;
      return [value, () => {}];
    },
  };
  const mod = entries[0].factory((name) => {
    if (name === 'react') return fakeReact;
    throw new Error('unexpected require: ' + name);
  });
  let component;
  mod.apply({
    slots: {
      inject: (name, fn) => fn(),
      register: (meta, comp) => {
        component = comp;
        return () => {};
      },
    },
  });
  return component();
}

function hasClass(node, name) {
  if (Array.isArray(node)) return node.some((item) => hasClass(item, name));
  if (!node || typeof node !== 'object') return false;
  if (node.props && typeof node.props.className === 'string' &&
      node.props.className.split(/\s+/).includes(name)) {
    return true;
  }
  return (node.children || []).some((child) => hasClass(child, name));
}

test('v1.2.1 version, four themes and feature copy are wired', () => {
  const { __test: t } = loadClient();
  assert.equal(pkg.version, '1.2.1');
  assert.equal(t.normalizeTheme('steel'), 'steel');
  assert.equal(t.normalizeTheme('blue'), 'blue');
  assert.equal(t.normalizeTheme('cooker'), 'cooker');
  assert.equal(t.normalizeTheme('terminal'), 'terminal');
  assert.equal(t.normalizeTheme('weird'), 'steel');
  assert.equal(t.normalizeTheme(null), 'steel');
  assert.equal(t.nextTheme('steel'), 'blue');
  assert.equal(t.nextTheme('blue'), 'cooker');
  assert.equal(t.nextTheme('cooker'), 'terminal');
  assert.equal(t.nextTheme('terminal'), 'steel');
  assert.equal(t.nextTheme('bad'), 'blue');
  for (const text of [
    '["steel", "不锈钢锅"]',
    'dwdSteelPan',
    'dwdSteelRim',
    'dwdSteelInside',
    'theme-steel .dwd-hud::after',
    'theme-cooker',
    'dwd-mini-cooker',
    '电饭煲',
    'theme-terminal',
    'dwd-mini-terminal',
    'dwd-term-deco',
    '极夜终端',
    'dwd-spark',
    'dwd-budget-bar',
  ]) {
    assert.ok(clientSrc.includes(text), 'client should contain ' + text);
  }
  assert.match(readme, /电饭煲/);
  assert.match(readme, /极夜终端/);
  assert.match(readme, /不锈钢锅/);
  assert.ok(!readme.includes('不锈钢盆'));
  assert.ok(!clientSrc.includes('["steel", "不锈钢盆"]'));
});

test('new settings keys persist locally and are exposed in the panel', () => {
  for (const key of [
    'dsh-rice-meter:fullBase',
    'dsh-rice-meter:showBite',
    'dsh-rice-meter:showSpark',
    'dsh-rice-meter:showBudgetBar',
    'dsh-rice-meter:critThreshold',
  ]) {
    assert.ok(clientSrc.includes(key), 'missing store key ' + key);
  }
  for (const label of [
    '主题',
    '不锈钢锅',
    '电饭煲',
    '极夜终端',
    '满碗基准',
    '暴击阈值',
    '这一口',
    '速度条',
    '预算细条',
  ]) {
    assert.ok(clientSrc.includes(label), 'missing setting label ' + label);
  }
  const { __test: t } = loadClient();
  assert.equal(t.normalizeFullBase(50), 50);
  assert.equal(t.normalizeFullBase(0), 0);
  assert.equal(t.normalizeFullBase(-3), 0);
  assert.equal(t.normalizeFullBase(3), 5);
  assert.equal(t.normalizeFullBase(800), 500);
  assert.equal(t.normalizeCritThreshold(0.02), 0.02);
  assert.equal(t.normalizeCritThreshold(0.001), 0.005);
  assert.equal(t.normalizeCritThreshold(2), 0.5);
  assert.equal(t.normalizeCritThreshold('bad'), 0.02);
});

test('rice ratio follows balance and the full-bowl base', () => {
  const { __test: t } = loadClient();
  assert.equal(t.riceRatio(50, 50), 1);
  assert.equal(t.riceRatio(100, 50), 1);
  assert.equal(t.riceRatio(25, 50), 0.5);
  assert.equal(t.riceRatio(5, 50), 0.1);
  assert.equal(t.riceRatio(0, 50), 0);
  assert.equal(t.riceRatio(-4, 50), 0);
  // 0 = off, unknown balance → default full bowl
  assert.equal(t.riceRatio(0, 0), 1);
  assert.equal(t.riceRatio(null, 50), 1);
  assert.equal(t.riceRatio(undefined, 50), 1);
  assert.equal(t.riceRatio('x', 50), 1);
});

test('rice stages and mound scale descend smoothly to empty', () => {
  const { __test: t } = loadClient();
  assert.equal(t.riceStage(0), 'empty');
  assert.equal(t.riceStage(0.05), 'low');
  assert.equal(t.riceStage(0.14), 'low');
  assert.equal(t.riceStage(0.15), 'half');
  assert.equal(t.riceStage(0.44), 'half');
  assert.equal(t.riceStage(0.45), 'high');
  assert.equal(t.riceStage(0.84), 'high');
  assert.equal(t.riceStage(0.85), 'full');
  assert.equal(t.riceStage(1), 'full');
  assert.equal(t.riceMoundScale(0), 0);
  assert.equal(t.riceMoundScale(0.1), 0);
  const scales = [0.2, 0.4, 0.6, 0.84, 0.85, 1].map((r) => t.riceMoundScale(r));
  for (let i = 1; i < scales.length; i++) assert.ok(scales[i] >= scales[i - 1]);
  assert.ok(scales[0] >= 0.5 && scales[0] <= 0.75);
  assert.equal(scales[scales.length - 1], 1);
});

test('grain drops scale from 1 to 3 with charge size', () => {
  const { __test: t } = loadClient();
  assert.equal(t.grainDropCount(0.0004), 1);
  assert.equal(t.grainDropCount(0.019), 1);
  assert.equal(t.grainDropCount(0.02), 2);
  assert.equal(t.grainDropCount(0.049), 2);
  assert.equal(t.grainDropCount(0.05), 3);
  assert.equal(t.grainDropCount(0.1), 3);
  assert.equal(t.grainDropCount(0.02, 0.01), 2);
  assert.equal(t.grainDropCount(0.01, 0.01), 2);
  assert.equal(t.grainDropCount(0.004, 0.01), 1);
});

test('crit cue uses one threshold with no tiers', () => {
  const { __test: t } = loadClient();
  assert.equal(t.isCritCharge(0.019, 0.02), false);
  assert.equal(t.isCritCharge(0.02, 0.02), true);
  assert.equal(t.isCritCharge(0.5, 0.02), true);
  assert.equal(t.isCritCharge(0.03, 0.04), false);
  assert.equal(t.isCritCharge(0.04, 0.04), true);
  assert.equal(typeof t.critTier, 'undefined');
  assert.equal(typeof t.critCutoffs, 'undefined');
  assert.equal(typeof t.critTierLabel, 'undefined');
});

test('classify and dominantClass accept a custom crit threshold', () => {
  const { __test: t } = loadClient();
  assert.equal(t.classify({ cost: 0.03, hit: 0, miss: 100 }, 0.05), '');
  assert.equal(t.classify({ cost: 0.03, hit: 0, miss: 100 }, 0.02), 'crit');
  assert.equal(t.dominantClass({ cost: 0.03, hit: 0, miss: 100 }, 0.05), 'miss');
  assert.equal(t.dominantClass({ cost: 0.03, hit: 0, miss: 100 }, 0.02), 'crit');
});

test('combo titles use big-fat-fish memes and level up at 3 / 5 / 10 / 15 / 20 / 30', () => {
  const { __test: t } = loadClient();
  assert.equal(t.comboTitle(0), '');
  assert.equal(t.comboTitle(2), '');
  assert.equal(t.comboTitle(3), '干饭中');
  assert.equal(t.comboTitle(4), '干饭中');
  assert.equal(t.comboTitle(5), '添饭');
  assert.equal(t.comboTitle(9), '添饭');
  assert.equal(t.comboTitle(10), '我可不是便宜货');
  assert.equal(t.comboTitle(14), '我可不是便宜货');
  assert.equal(t.comboTitle(15), '得加钱');
  assert.equal(t.comboTitle(19), '得加钱');
  assert.equal(t.comboTitle(20), '干饭第一名');
  assert.equal(t.comboTitle(29), '干饭第一名');
  assert.equal(t.comboTitle(30), '白饭加特林');
  assert.equal(t.comboTitle(99), '白饭加特林');
  assert.equal(t.comboTitle('bad'), '');
  for (const n of [3, 5, 10, 15, 20, 30]) {
    const title = t.comboTitle(n);
    assert.ok(title.length >= 2 && title.length <= 7, 'combo title should stay short: ' + title);
  }
});

test('formatBite renders the latest bite line', () => {
  const { __test: t } = loadClient();
  assert.equal(t.formatBite(0.0004, 12), '这一口 -¥0.0004 · +12 tok');
  assert.equal(t.formatBite(0.02, 0), '这一口 -¥0.02 · +0 tok');
  assert.equal(t.formatBite(0.5, 12345), '这一口 -¥0.50 · +12.3k tok');
  assert.equal(t.formatBite(0, 12), '这一口 还没开吃');
  assert.equal(t.formatBite(null, null), '这一口 还没开吃');
});

test('speed spark keeps a padded 20-sample window and normalises bars', () => {
  const { __test: t } = loadClient();
  const empty = t.pushSpark([], 0);
  assert.equal(empty.length, 20);
  assert.ok(empty.every((v) => v === 0));
  let list = t.pushSpark([], 0.002);
  assert.equal(list.length, 20);
  assert.equal(list[19], 0.002);
  assert.equal(list[0], 0);
  list = t.pushSpark(list, -5);
  assert.equal(list[19], 0);
  assert.equal(list[18], 0.002);
  for (let i = 0; i < 25; i++) list = t.pushSpark(list, i + 1);
  assert.equal(list.length, 20);
  assert.equal(list[19], 25);
  assert.equal(list[0], 6);
  assert.deepEqual([...t.pushSpark([1, 2, 3], 0, 3)], [2, 3, 0]);
  assert.deepEqual([...t.sparkHeights([0, 1, 4])], [0, 0.25, 1]);
  assert.deepEqual([...t.sparkHeights([0, 0])], [0, 0]);
  assert.deepEqual([...t.sparkHeights([])], []);
});

test('reduced-motion CSS disables new effects and all effects stay in-card', () => {
  assert.match(clientSrc, /prefers-reduced-motion:\s*reduce/);
  assert.ok(clientSrc.includes('.dwd-fx-clip, .dwd-grain-clip { display: none; }'));
  assert.ok(clientSrc.includes('.dwd-fx-clip'));
  assert.ok(clientSrc.includes('animation: dwd-crit-ring 380ms'));
  assert.ok(clientSrc.includes('DOUBLE_TAP_MS'));
});

test('long card and panel copy stays compact and the combo chip cannot overflow', () => {
  assert.ok(clientSrc.includes('max-width: 100%; box-sizing: border-box;'));
  assert.ok(clientSrc.includes('text-overflow: ellipsis; font-size: 8px;'));
  assert.ok(clientSrc.includes('单价标签'));
  assert.ok(!clientSrc.includes('单价 chip'));
  assert.ok(clientSrc.includes('ledgerCell("输出", formatTokens(todayOut))'));
  assert.ok(!clientSrc.includes('输出 tokens'));
  assert.ok(clientSrc.includes('"预算 " + formatAmount(budget)'));
  assert.ok(!clientSrc.includes('"每日预算 " + formatAmount(budget)'));
  assert.ok(readme.includes('我可不是便宜货'));
  assert.ok(readme.includes('白饭加特林'));
  assert.ok(!readme.includes('干饭大师'));
  assert.ok(!readme.includes('满碗传说'));
});

test('terminal helpers render ASCII spark, budget blocks and prompt bite line', () => {
  const { __test: t } = loadClient();
  assert.equal(t.formatBite(0.0004, 12, true), '> 这一口 -¥0.0004 +12 tok');
  assert.equal(t.formatBite(0, 0, true), '> 这一口 还没开吃');
  assert.equal(t.formatBite(0.0004, 12), '这一口 -¥0.0004 · +12 tok');
  assert.equal(t.sparkGlyphs([0, 1, 4]), '·▂█');
  assert.equal(t.sparkGlyphs([]), '');
  assert.equal(t.budgetBlocks(0), '□□□□□□□□□□');
  assert.equal(t.budgetBlocks(0.3), '■■■□□□□□□□');
  assert.equal(t.budgetBlocks(1), '■■■■■■■■■■');
  assert.equal(t.budgetBlocks(1.2, 5), '■■■■■');
  assert.equal(t.budgetBlocks(0.01, 5), '■□□□□');
});

test('terminal theme render smoke: four-way cycle, badge, ASCII rows and panel', () => {
  const trees = {};
  for (const theme of ['steel', 'blue', 'cooker', 'terminal']) {
    const tree = renderOverlay(theme);
    trees[theme] = tree;
    assert.equal(tree.props.className, 'dwd-root theme-' + theme + ' density-standard');
    const json = JSON.stringify(tree, (key, value) => (typeof value === 'function' ? '[fn]' : value));
    if (theme === 'terminal') {
      assert.ok(hasClass(tree, 'dwd-term-deco'));
      assert.ok(hasClass(tree, 'dwd-mini-terminal'));
    } else {
      assert.ok(!hasClass(tree, 'dwd-term-deco'));
    }
  }
  const steelJson = JSON.stringify(trees.steel, (key, value) =>
    typeof value === 'function' ? '[fn]' : value,
  );
  assert.ok(hasClass(trees.steel, 'dwd-mini-steel'));
  assert.ok(steelJson.includes('dwdSteelPan'));
  assert.ok(steelJson.includes('dwdSteelRim'));
  assert.ok(steelJson.includes('dwdSteelInside'));
  const overrides = {
    3: { n: 10, key: 1 },
    5: true,
    6: 'settings',
    23: 'terminal',
    28: 5,
    40: { day: '2026-12-21', spent: 1.5, calls: 1, hit: 0, miss: 0, out: 0, saved: 0 },
    42: { currency: 'CNY', value: 25 },
    44: 25,
    46: { cost: 0.0004, tokens: 12, key: 't1' },
    47: [0, 0, 0.002, 0.004, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
  const tree = renderOverlay('terminal', overrides);
  const json = JSON.stringify(tree, (key, value) => (typeof value === 'function' ? '[fn]' : value));
  assert.ok(json.includes('theme-terminal'));
  assert.ok(hasClass(tree, 'dwd-mini-terminal'));
  assert.ok(hasClass(tree, 'dwd-term-deco'));
  assert.ok(hasClass(tree, 'dwd-spark-term'));
  assert.ok(hasClass(tree, 'dwd-budget-term'));
  assert.ok(json.includes('▄█'));
  assert.ok(json.includes('[■■■□□□□□□□]'));
  assert.ok(json.includes('> 这一口 -¥0.0004 +12 tok'));
  assert.ok(json.includes('干饭 ×10 我可不是便宜货'));
  assert.ok(json.includes('极夜终端'));
  assert.ok(json.includes('dwd-seg dwd-seg-4'));
});

test('v1.2 style presets, digit styles, audio packs and density normalise safely', () => {
  const { __test: t } = loadClient();
  assert.deepEqual([...t.PRESETS], ['classic', 'lively', 'minimal']);
  assert.deepEqual([...t.DIGIT_STYLES], ['roll', 'bounce', 'pulse']);
  assert.deepEqual([...t.AUDIO_PACKS], ['off', 'electronic', 'knock', 'ding']);
  assert.deepEqual([...t.DENSITIES], ['compact', 'standard', 'relaxed']);
  assert.equal(t.DEFAULTS.stylePreset, 'classic');
  assert.equal(t.DEFAULTS.digitStyle, 'roll');
  assert.equal(t.DEFAULTS.audioPack, 'electronic');
  assert.equal(t.DEFAULTS.volume, 30);
  assert.equal(t.DEFAULTS.density, 'standard');
  assert.equal(t.DEFAULTS.fx, 60);
  assert.equal(t.normalizePreset('lively'), 'lively');
  assert.equal(t.normalizePreset('custom'), 'custom');
  assert.equal(t.normalizePreset('bogus'), 'classic');
  assert.equal(t.normalizeDigitStyle('bounce'), 'bounce');
  assert.equal(t.normalizeDigitStyle('pulse'), 'pulse');
  assert.equal(t.normalizeDigitStyle('bogus'), 'roll');
  assert.equal(t.normalizeAudioPack('knock'), 'knock');
  assert.equal(t.normalizeAudioPack('ding'), 'ding');
  assert.equal(t.normalizeAudioPack('off'), 'off');
  assert.equal(t.normalizeAudioPack('bogus'), 'electronic');
  assert.equal(t.normalizeDensity('compact'), 'compact');
  assert.equal(t.normalizeDensity('relaxed'), 'relaxed');
  assert.equal(t.normalizeDensity('bogus'), 'standard');
  const classic = t.presetSettings('classic');
  assert.equal(classic.digitStyle, 'roll');
  assert.equal(classic.audioPack, 'electronic');
  assert.equal(classic.volume, 30);
  assert.equal(classic.density, 'standard');
  assert.equal(classic.fx, 60);
  const lively = t.presetSettings('lively');
  assert.equal(lively.digitStyle, 'bounce');
  assert.equal(lively.audioPack, 'knock');
  assert.equal(lively.volume, 35);
  assert.equal(lively.density, 'relaxed');
  assert.equal(lively.fx, 70);
  const minimal = t.presetSettings('minimal');
  assert.equal(minimal.digitStyle, 'pulse');
  assert.equal(minimal.audioPack, 'off');
  assert.equal(minimal.volume, 30);
  assert.equal(minimal.density, 'compact');
  assert.equal(minimal.fx, 40);
  assert.equal(t.presetSettings('unknown').digitStyle, 'roll');
});

test('v1.2 audio packs, digit motion, density and QA fixes are wired', () => {
  for (const key of [
    'dsh-rice-meter:stylePreset',
    'dsh-rice-meter:digitStyle',
    'dsh-rice-meter:audioPack',
    'dsh-rice-meter:volume',
    'dsh-rice-meter:density',
  ]) {
    assert.ok(clientSrc.includes(key), 'missing store key ' + key);
  }
  for (const label of [
    '风格预设',
    '经典',
    '灵动',
    '极简',
    '数字跳动',
    '翻牌',
    '轻跳',
    '脉冲',
    '密度',
    '紧凑',
    '标准',
    '宽松',
    '音效包',
    '电子轻音',
    '饭勺敲碗',
    '电饭煲提示',
    '音量',
  ]) {
    assert.ok(clientSrc.includes(label), 'missing v1.2 label ' + label);
  }
  assert.ok(clientSrc.includes('AudioContext'));
  assert.ok(clientSrc.includes('unlockAudio'));
  assert.ok(clientSrc.includes('audioTap'));
  assert.ok(clientSrc.includes('if (!isTick) playSound(isCrit ? "crit" : "settle");'));
  assert.ok(!clientSrc.includes('blip('));
  assert.ok(!clientSrc.includes('transition: left 220ms'));
  assert.ok(clientSrc.includes('.dwd-anchor.dwd-idle .dwd-mini { pointer-events: none; }'));
  assert.ok(clientSrc.includes('@keyframes dwd-digit-bounce'));
  assert.ok(clientSrc.includes('@keyframes dwd-digit-pulse'));
  assert.ok(clientSrc.includes('animation: dwd-digit-bounce 210ms'));
  assert.ok(clientSrc.includes('animation: dwd-digit-pulse 180ms'));
  assert.ok(clientSrc.includes('.dwd-roll.dwd-digit-anim { animation: none; }'));
  assert.ok(clientSrc.includes('.dwd-ledger-hero'));
  assert.ok(clientSrc.includes('.dwd-group-title'));
  assert.ok(clientSrc.includes('dwd-root.density-relaxed'));
  assert.ok(clientSrc.includes('dwd-root.density-compact'));
});

test('hidden/visible policy pauses high-frequency timers and resumes immediately', () => {
  const { __test: t } = loadClient();
  assert.equal(t.POLL_MS, 280);
  assert.equal(t.IDLE_POLL_MS, 1500);
  assert.equal(t.HIDDEN_POLL_MS, 3000);
  const hiddenDoc = { hidden: true };
  const visibleDoc = { hidden: false };
  // Simulate document.hidden flipping between hidden and visible.
  assert.equal(t.pageIsHidden(hiddenDoc), true);
  assert.equal(t.pageIsHidden(visibleDoc), false);
  assert.equal(t.pageIsHidden(null), false);
  assert.equal(t.pollDelayFor(t.pageIsHidden(hiddenDoc), true), 3000);
  assert.equal(t.pollDelayFor(t.pageIsHidden(hiddenDoc), false), 3000);
  assert.equal(t.pollDelayFor(t.pageIsHidden(visibleDoc), true), 280);
  assert.equal(t.pollDelayFor(t.pageIsHidden(visibleDoc), false), 1500);
  assert.ok(clientSrc.includes('visibilitychange'));
  assert.ok(clientSrc.includes('setPageVisible(visible)'));
  assert.ok(clientSrc.includes('feedKickRef.current()'));
  assert.ok(clientSrc.includes('resyncTickRef.current = true'));
  assert.ok(clientSrc.includes('if (!pageVisible) return undefined;'));
  assert.ok(clientSrc.includes('if (!pageVisible || balanceTarget === null)'));
  assert.ok(clientSrc.includes('if (Math.abs(tweenTarget - shownRef.current) >= 0.0000004)'));
  assert.ok(!clientSrc.includes('setInterval(() => {\n          setShown'));
  assert.ok(clientSrc.includes('pollDelayFor(pageIsHidden(), streamActive)'));
  assert.ok(clientSrc.includes('}, [freqMs, pageVisible]);'));
});

test('three style presets render with linked density and digit style', () => {
  const cases = [
    ['classic', 'roll', 'standard', true],
    ['lively', 'bounce', 'relaxed', false],
    ['minimal', 'pulse', 'compact', false],
  ];
  for (const [preset, digitStyle, density, rolling] of cases) {
    const tree = renderOverlay('steel', {}, {
      'dsh-rice-meter:stylePreset': preset,
      'dsh-rice-meter:digitStyle': digitStyle,
      'dsh-rice-meter:audioPack': preset === 'minimal' ? 'off' : preset === 'lively' ? 'knock' : 'electronic',
      'dsh-rice-meter:volume': preset === 'lively' ? '35' : '30',
      'dsh-rice-meter:density': density,
    });
    assert.ok(tree.props.className.includes('density-' + density), preset + ' density class');
    if (rolling) {
      assert.ok(hasClass(tree, 'dwd-digit-strip'), 'classic uses rolling strips');
      assert.ok(!hasClass(tree, 'dwd-static'), 'classic has no static digits');
    } else {
      assert.ok(!hasClass(tree, 'dwd-digit-strip'), preset + ' does not roll');
      assert.ok(hasClass(tree, 'dwd-static'), preset + ' uses static digits');
    }
  }
  // Unknown / legacy localStorage values fall back safely to defaults.
  const fallbackTree = renderOverlay('steel', {}, {
    'dsh-rice-meter:stylePreset': 'bogus',
    'dsh-rice-meter:digitStyle': 'weird',
    'dsh-rice-meter:audioPack': 'loud',
    'dsh-rice-meter:volume': '999',
    'dsh-rice-meter:density': 'huge',
  });
  assert.ok(fallbackTree.props.className.includes('density-standard'));
  assert.ok(hasClass(fallbackTree, 'dwd-digit-strip'));
});

test('sustained and harsh crit effects are fully removed', () => {
  const { __test: t } = loadClient();
  for (const gone of [
    'bowlMoodStep',
    'dwd-stuffed-chip',
    'dwd-recover-stamp',
    '.dwd-hud.stuffed',
    '嗝～消食了',
    '\u5403\u6491',
    'STUFFED_AFTER_MS',
    'RECOVER_IDLE_MS',
    'dwd-crit-stamp',
    'dwd-crit-steam',
    'dwd-splash',
    'dwd-steam-burst',
    'dwd-stamp',
    'dwd-grain-fly',
    'tone-super',
    'tone-big',
    'critTier',
    'critCutoffs',
    'shakeBowl',
    'navigator.vibrate',
    'dsh-rice-meter:vibrate',
    '震动',
  ]) {
    assert.ok(!clientSrc.includes(gone), 'client should not contain ' + gone);
  }
  assert.equal(t.comboTitle(20), '干饭第一名');
  assert.equal(t.comboTitle(30), '白饭加特林');
  assert.ok(clientSrc.includes('dwd-crit-ring'));
  assert.ok(clientSrc.includes('dwd-money.tone-crit'));
  assert.ok(readme.includes('暴击提示'));
  assert.ok(!readme.includes('超级暴击'));
  assert.ok(!readme.includes('大暴击'));
  assert.ok(!readme.includes('\u5403\u6491'));
  assert.ok(!readme.includes('震动'));
  assert.ok(!readme.includes('持续高速彩蛋'));
  assert.ok(!readme.includes('消食了'));
});

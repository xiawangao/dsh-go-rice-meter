# dsh-go-rice-meter

<p align="center"><img src="https://raw.githubusercontent.com/xiawangao/dsh-go-rice-meter/master/assets/avatar.png" width="160" alt="dsh-go-rice-meter"></p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-go-rice-meter"><img src="https://img.shields.io/npm/v/dsh-go-rice-meter?color=2f6fed" alt="npm"></a>
  <img src="https://img.shields.io/badge/license-MIT-2f6fed" alt="MIT">
  <img src="https://img.shields.io/badge/DSH->=0.3.0--rc.2-1d376f" alt="DSH">
  <img src="https://img.shields.io/badge/DSH%20Go%20%2F%20Web-supported-2f9e44" alt="DSH Go / Web">
</p>

**把 DeepSeek token 账单做成一只会滚的干饭碗。**

模型每输出一段，卡片里的数字就按实时 **tok/s × 当前峰/谷输出价** 滚动扣钱，余额同步往下掉，每 0.5 秒结一次"这一口吃了多少"；点开卡片就是「干饭账本」——今日花费、缓存命中率、缓存省下多少钱、最近每笔消费、预算和余额预警，全都有。可选**不锈钢盆 / 青花瓷碗**两套主题，支持 **DSH Go 手机 App** 和 **DSH Web**。

> 「大白饭」是网友调侃 DeepSeek 大肥鱼贪吃的梗：token 就是白饭，余额就是饭盆，峰时涨价就是贵价饭。本插件是独立第三方作品，非 DeepSeek 官方，也不含第三方美术素材。

## 设计初衷

- **去掉花里胡哨**：不做网页版那种鲸鱼气泡框、桌宠、满屏飘字特效，把干扰元素全部拿掉。
- **贴合 DSH Go 原生环境**：DSH Go 原生界面只提供悬浮窗、状态栏这类轻量位置，本插件选择了**悬浮窗**，用一张紧凑小卡片 + 大白饭元素（小饭碗、滚动数字、干饭账本）融进原生界面，不挡聊天内容。
- **没有大肥鱼互动也不缺主题**：不需要桌宠/对话互动也能表达「大肥鱼吃白饭」的梗——余额是白饭余额、消费是干饭、峰时是贵价饭，氛围到位但不抢戏。
- **滚动数字就是震撼点**：把金额做成会滚的翻牌数字和碰撞反馈，每一次计费都有明确的视觉回声，不靠堆特效放大。
- **给谁用**：想直观看到 token 计费和余额变化、又不想被花哨特效挡视野的人。

## 界面一眼看懂

```
┌──────────────────────────────┐
│ 白饭余额            ¥33.2147 │
│ -¥0.001284                   │  ← 0–9 滚动翻牌数字，随每次消费滚动/闪色
│ 62.4 tok/s · 谷 ¥4/M         │  ← 实时速度 + 当前峰/谷价
│ 距峰 02:13:45  干饭 ×3       │  ← 下一次峰谷切换倒计时 / 连击
│                       🍚 小盆 │  ← 角标小饭盆，吃 token 时会晃/咀嚼
└──────────────────────────────┘
```

- **空闲自动隐藏**：没有流式也没有消费时淡出，只留一个小碗把手；点一下唤回，长按进设置。
- **不飘屏**：数字都在卡片内滚动，不往聊天内容上撒特效。

<p align="center"><img src="https://raw.githubusercontent.com/xiawangao/dsh-go-rice-meter/master/assets/social-preview.png" width="640" alt="preview"></p>

## 亮点

- **实时计费**：宿主通过 `llm/stream` 旁路观察流式输出，按 4 字符 ≈ 1 token 估算，乘以当前峰/谷输出价，**每 0.5 秒**结一次（可调 1 秒）；调用结束再用真实 `usage` 结算校正，不吃估算误差。
- **余额同步扣减**：`DEEPSEEK_API_KEY` → 官方余额接口，没有 key 或失败时走 DeepSeek 账号登录态（充值 + 赠金合计）；按「已结算 + 实时估算」实时往下扣，后台每 20 秒向接口校准。
- **干饭账本**：点卡片看到今日花费、预算进度条、调用笔数、命中/未命中/输出 token、缓存命中率、缓存省下金额、最近 10 笔流水，一键复制纯文本账单。
- **预算与预警**：每日预算、余额预警阈值；超预算/快见底在卡片上提示，每个自然日只骚扰一次。
- **峰谷倒计时**：按北京时间工作日 9–12、14–18 高峰计价，周末与法定节假日空闲价；显示距下次切换的倒计时。
- **双主题**：不锈钢盆（拉丝银，默认）/ 青花瓷碗（奶白瓷 + 钴蓝描边 + 米饭堆 + 小鲸），全部纯 CSS / inline SVG，无外链资源。
- **可调项多**：大小 60–150%、透明度 50–100%、特效强度 0–200%、飘字频率、主题、倒计时、空闲隐藏与延时、余额/速率/单价行开关、音效、碗动画、连击、恢复默认，全部本地记忆。
- **安静、本地、轻**：无遥测、无外链图片字体、无 canvas、无 backdrop-filter；宿主路由需登录认证，只有本机读取的花费数据。

## 安装

**DSH Go 手机 App（推荐）**

1. 设置 › 插件 › 插件市场 → 搜 **`dsh-go-rice-meter`** 或「大白饭扣费」→ 安装。
2. 装完到 **设置 › 插件 › dsh-go-rice-meter › 详情 › App 内界面** 打开 **聊天页浮层**（已写进 `ui.json` 会自动开启）。
3. 重启引擎，回任意对话页，卡片会直接出现。

**命令行（本机引擎 / Web）**

```sh
dsh plugin --profile web add dsh-go-rice-meter
# 或从 GitHub：
dsh plugin --profile web add github:xiawangao/dsh-go-rice-meter
```

DSH Web 装完刷新页面即可。要求 DSH `>=0.3.0-rc.2 <0.4.0-0`。

## 计费口径（给较真的你）

| 项 | 口径 |
|---|---|
| 输出价 | `deepseek-flash` 空闲 ¥4 / 高峰 ¥8 每百万 token；`deepseek-pro` 空闲 ¥13.5 / 高峰 ¥27 |
| 输入 | 未命中输入 ¥1 / ¥2；缓存命中 ¥0.02 / ¥0.04；`cacheWriteTokens` 按未命中价计 |
| 实时估算 | 流式增量按 4 字符 ≈ 1 token 估算后 × 当次调用启动时刻的峰/谷输出价，金额滚动显示 |
| 结算 | 每次模型调用 `assistant/message` 到达后，用真实 `usage` 和调用时刻的峰/谷价重算，替换估算 |
| 峰谷 | 北京时间工作日 9:00–12:00、14:00–18:00 为峰，周末与 2026 法定节假日全天空闲（`lib/peak.js`，每年 11 月补下一年） |
| 余额 | DeepSeek 官方余额接口或账号余额，缓存 20 秒；显示值 = 接口余额 − 锚点后已结算花费 − 当前输出估算 |

> 金额为公开价目估算，不是官方账单；余额与最终扣费以 DeepSeek 后台为准。

## 常见问题

- **App 里看不到？** 先确认 设置 › 插件 › 详情 › App 内界面 的「聊天页浮层」已开启；刚重启有 30 秒启动宽限，之后空闲会收成小把手，点一下或随便发条消息就会回来。
- **需要 API Key 吗？** 不需要；没有 `DEEPSEEK_API_KEY` 时自动走已登录的 DeepSeek 账号余额。
- **数据会上传吗？** 除请求 DeepSeek 官方余额接口外不联网；账本在内存里，设置存本地 `localStorage`。

## 开发与自测

```sh
npm test        # 28 个单测：计价 / 去重 / 流式估算 / 余额缓存 / 峰谷边界 / 滚动数字 / 账单文本 / 清单
npm run check   # node --check
```

目录：`lib/index.js`（宿主：feed 路由 / 结算命中 / 流式估算 / 余额缓存）、`lib/peak.js`（峰谷日历）、`lib/client.js`（浮层界面，React 由宿主提供，无构建步骤）。

## 许可与致谢

MIT。来源与致谢见 [NOTICE.md](NOTICE.md)；本包不包含第三方美术、音效或文案，头像是本项目自制插画。

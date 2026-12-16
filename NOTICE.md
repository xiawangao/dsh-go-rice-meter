# 致谢与来源

- **接入方式**：`shell.overlay` 的注册、浮层内拖拽与本地偏好的做法，参考并改编自
  [dsh-go-whale-widget-gqxported](https://github.com/AGQXA/dsh-go-whale-widget-gqxported)
  （MIT，© 2026 dsh-go-whale-widget-gqxported contributors；其模块加载与指针拖拽思路改编自
  dsh-go 官方示例 `dsh-go-example-overlay`，MIT，© 2026 DSH-TUI）。
- **峰谷日历**：`lib/peak.js` 改编自 `dsh-go-whale-widget-gqxported` 的 `lib/peak.js`
  （同一来源曾改写自 `dsh-go-balance/lib/pricing.js`），MIT。
- **余额查询**：`lib/index.js` 里 API Key / DeepSeek 账号余额的取法改编自 `dsh-go-whale-widget-gqxported`（MIT）。
- **思路启发**：[dsh-damage-pulse](https://github.com/wssfk12138/dsh-damage-pulse)
  （MIT，© wssfk12138）的「缓存感知扣费动画」启发了本包的实时扣费浮层（最终改为卡片内滚动数字，不再飘字）。
- **没有包含**：本包不包含 MeteorNOX 的美术、音效与默认文案（小鲸鱼挂件里的 `assets/` 与台词），
  鲸鱼是系统 emoji 🐳，画面、CSS 动画、文案与计价实现均为本包原创。想用原版鲸鱼娘挂件请安装
  `dsh-go-whale-widget-gqxported`。

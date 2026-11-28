# 漫游电台 · Airwave

点「随便听听」，地球会在搜台时旋转，停稳后标出电台所在的国家。也可以先选地区或风格，再从那里开始听。[打开在线版](https://radio.clothpath.com/app) · [应用官网](https://radio.clothpath.com/)

## 应用截图

以下截图来自 iPhone 17 模拟器。收听页和收藏页使用浅色外观，足迹页使用深色外观。

<table>
  <tr>
    <th scope="col">收听</th>
    <th scope="col">电台簿 · 收藏</th>
    <th scope="col">电台簿 · 足迹</th>
  </tr>
  <tr>
    <td><img src="docs/images/ios-radio.webp" width="240" alt="地球标出德国，正在播放 hr1 Osthessen，下方可收藏、换台或暂停"></td>
    <td><img src="docs/images/ios-favorites.webp" width="240" alt="收藏列表展示电台的国旗、名称和风格，右侧红心可取消收藏"></td>
    <td><img src="docs/images/ios-history.webp" width="240" alt="深色外观下的足迹按今天和昨天分组，显示各电台的收听时间"></td>
  </tr>
</table>

电台簿默认打开收藏。点「足迹」可按日期回看听过的电台，点右上角的国家和地区数量可展开统计。两个列表都可以点选电台重新收听。

## 目录

| 路径 | 内容 |
| --- | --- |
| [site/](site/) | 产品官网、隐私政策和支持页源文件，与播放器由同一条流水线发布 |
| [airwave/](airwave/) | 应用本体：`app.contract`（视图）、`app.ts`（数据模块）、`app.json`（清单）、`app.test.contract`（交互测试） |
| [docs/01-research-exact.md](docs/01-research-exact.md) | Exact 框架深度调研：渲染模型、Contract 语言、音频/媒体会话/后台播放、网络与 ATS 限制、与 RN/Flutter/Tauri 的对比 |
| [docs/02-research-radio-browser.md](docs/02-research-radio-browser.md) | radio-browser API 实测：规模、端点、字段、数据质量（2000 条样本统计）、性能、许可与礼节、没有的东西 |
| [docs/03-plan.md](docs/03-plan.md) | **实现计划**：产品范围、架构、数据层、持久化、播放器状态机、跨平台差异矩阵、P0–P3 里程碑与验收、风险、决策记录 |
| [docs/04-build-log.md](docs/04-build-log.md) | 实现记录：Contract 语法踩坑、工具链补丁、三端布局经验、验证方式 |
| [docs/05-ui-redesign.md](docs/05-ui-redesign.md) | **UI/UX 重构**：同类 app 调研（Sonos / TuneIn / iHeartRadio / Radio Garden / iOS 26 Liquid Glass）、新信息架构、首页与播放面板规格、设计令牌、与第一版的对照 |
| [docs/06-hig-review.md](docs/06-hig-review.md) | **Liquid Glass / HIG 复核**：按 apple-design-skill 的五镜流程逐条对照，列出已修（浮动玻璃栏、regular 材质的迷你条、44×44 触控目标）与待办（面板改 sheet、辅助功能设置复核、macOS 快捷键） |

早期方案和实施记录保留在 `docs/`。

## 跑起来

先安装 Bun，并把 Exact SDK 放在项目根目录的 `.extern/exact/`，或用环境变量 `EXACT` 指向已有的 SDK 检出目录。

```sh
cd airwave
bun exact.mjs web          # 浏览器开发循环
bun exact.mjs test web     # 交互测试
bun test tests/            # 电台数据与地球动画回归测试
bun exact.mjs mac --run    # macOS 原生
bun exact.mjs ios --run    # iOS 模拟器
bun exact.mjs android --run # Android 设备或模拟器
```

## 平台与播放

Web、iOS、macOS 和 Android 共用一份 Exact Contract。电台目录来自 Radio Browser，应用选取 HTTPS 音频流，过滤 HLS 和播放列表文件。收藏、足迹和筛选条件保存在本地。[Radio Browser](https://www.radio-browser.info/)

iOS 和 Android 支持后台播放，也可以从系统播放卡暂停或恢复当前电台。Web 版由 GitHub Actions 构建并发布到 Cloudflare Pages。

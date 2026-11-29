# 漫游电台 · Roam Radio

点「随便听听」，地球会在搜台时旋转，停稳后标出电台所在的国家。也可以先选地区或风格，再从那里开始听。[打开在线版](https://radio.clothpath.com/app) · [应用官网](https://radio.clothpath.com/)

## 应用截图

以下截图来自 iPhone 模拟器。收听页和收藏页使用浅色外观，足迹页使用深色外观。

<table>
  <tr>
    <th scope="col">收听</th>
    <th scope="col">电台簿 · 收藏</th>
    <th scope="col">电台簿 · 足迹</th>
  </tr>
  <tr>
    <td><img src="site/media/ios-radio.webp" width="240" alt="地球标出德国，正在播放 hr1 Osthessen，下方可收藏、换台或暂停"></td>
    <td><img src="site/media/ios-favorites.webp" width="240" alt="收藏列表展示电台的国旗、名称和风格，右侧红心可取消收藏"></td>
    <td><img src="site/media/ios-history.webp" width="240" alt="深色外观下的足迹按今天和昨天分组，显示各电台的收听时间"></td>
  </tr>
</table>

电台簿默认打开收藏。点「足迹」可按日期回看听过的电台，点右上角的国家和地区数量可展开统计。两个列表都可以点选电台重新收听。

## 目录

| 路径 | 内容 |
| --- | --- |
| [site/](site/) | 产品官网、隐私政策、支持页及截图资源，与播放器由同一条流水线发布 |
| [airwave/](airwave/) | 应用本体（内部代号 `airwave`）：`app.contract`（视图）、`app.ts`（数据模块）、`app.json`（清单）、`app.test.contract`（交互测试） |
| [store/RELEASE.md](store/RELEASE.md) | App Store、Google Play、TestFlight 与 GitHub Release 发布手册 |
| [scripts/](scripts/) | 站点构建、商店签名打包、Play APK 拉取与 Release 定期清理脚本 |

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

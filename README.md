# <img src="site/media/app-icon.webp" width="64" height="64" align="absmiddle" alt=""> 漫游电台 · Roam Radio

灵感源自联盟号飞船 **ИМП-2 · Soyuz Globus** 仪表的极简全球网络电台。拖动地球或经纬度滚轮直接定位世界各地的直播电台，或点「随便听听」结合此刻氛围（此刻深夜 / 正在日落 / 专注背景）随机漫游。[打开在线版](https://radio.clothpath.com/app) · [应用官网](https://radio.clothpath.com/)

## 应用截图

<table>
  <tr>
    <th scope="col">移动端 · Soyuz IMP-2 仪表</th>
    <th scope="col">桌面端 · 宽屏布局</th>
  </tr>
  <tr>
    <td align="center"><img src="site/media/soyuz-mobile.png" width="260" alt="移动端 Soyuz IMP-2 地球仪界面，展示经纬度滚轮、轨道参数与底部播放控制"></td>
    <td align="center"><img src="site/media/soyuz-desktop.png" width="520" alt="桌面端宽屏布局，左侧为 Soyuz IMP-2 地球仪，右侧为电台信息、机械拨杆与音量控制"></td>
  </tr>
</table>

<table>
  <tr>
    <th scope="col">电台簿 · 收藏</th>
    <th scope="col">电台簿 · 足迹</th>
  </tr>
  <tr>
    <td align="center"><img src="site/media/ios-favorites.webp" width="240" alt="收藏列表展示电台的国旗、名称和风格，右侧红心可取消收藏"></td>
    <td align="center"><img src="site/media/ios-history.webp" width="240" alt="深色外观下的足迹按今天和昨天分组，显示各电台的收听时间"></td>
  </tr>
</table>

## 主要特性

- **ИМП-2 机械地球仪**：支持直接拖动球面或滑动顶部经度（`LON / Д`）、左侧纬度（`LAT / Ш`）滚轮瞄准国家并自动搜台。
- **此刻氛围预设**：内置「此刻深夜」「正在日落」「专注背景」三种氛围模式，按当地实时时区或标签偏好筛选随机电台。
- **精选模式与调频白噪音**：优先推荐码率更高、稳定性更好的电台；搜台时可开启短波调频白噪音，并支持定时关闭（15–60 分钟自动渐弱停止）。
- **电台簿与足迹**：本地保存收藏电台与按日期分组的收听足迹，点选任意记录即可重新收听。
- **多端自适应**：一套 Expo / React Native 代码同时支持 Web、iOS 与 Android，适配竖屏手机、横屏手机、平板与桌面宽屏。

## 目录结构

| 路径 | 内容 |
| --- | --- |
| [src/](src/) | 应用核心源码：地球仪渲染与交互、电台检索与缓存、状态管理、界面组件与多语言文案 |
| [assets/](assets/) | 地球纹理、Soyuz 机械控件素材、调频白噪音与移动端内嵌地球仪 HTML |
| [site/](site/) | 产品官网（`radio.clothpath.com`）、隐私政策、支持页、Cloudflare Pages 配置与截图资源 |
| [scripts/](scripts/) | 内嵌地球仪打包脚本（`build-globe.ts`）与官网+Web 应用一体化构建脚本（`build-store-site.sh`） |
| [tests/](tests/) | 地球仪布局/投影与电台调度逻辑单元测试 |

## 本地开发

需要安装 [Bun](https://bun.sh/)（或 Node.js）：

```sh
bun install
bun run web          # 启动 Web 开发服务器
bun run ios          # 启动 iOS 模拟器
bun run android      # 启动 Android 设备或模拟器
bun run build:globe  # 重新打包移动端 WebView 内嵌地球仪 HTML
bun run typecheck    # TypeScript 类型检查
bun test             # 运行单元测试
```

## 构建与发布网页版

官网与在线播放器（`https://radio.clothpath.com/` 与 `https://radio.clothpath.com/app`）由同一流水线构建并发布到 Cloudflare Pages（项目名 `clothpath-radio`）：

```sh
bash scripts/build-store-site.sh
cd site && npx wrangler pages deploy ../dist-site --project-name clothpath-radio --branch main
```

电台目录来自 [Radio Browser](https://www.radio-browser.info/)，应用仅选取 HTTPS 音频流，所有收藏、足迹与偏好设置均保存在本地。

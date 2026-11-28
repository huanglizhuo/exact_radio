# 官网与网页播放器部署

[产品首页](https://radio.clothpath.com/) 和 [网页播放器](https://radio.clothpath.com/app) 共用 Cloudflare Pages 项目 `clothpath-radio`。`site/` 包含中英文首页、样式、图片、隐私政策、支持页和 Pages 路由。播放器源码在 `airwave/`。主分支更新后，GitHub Actions 的 `store-site.yml` 在 Mac runner 构建并整站发布。

从仓库根目录运行 `scripts/build-store-site.sh`，并按需设置 `EXACT` 指向 Exact SDK。完整站点输出到 `airwave/target/store-site/`。本地验证 Pages 路由可运行：

```sh
cd site
npx --yes wrangler@4.169.0 pages dev ../airwave/target/store-site
```

`airwave/app.json` 设置 `host.web.base` 为 `/app/`。Pages 为电台簿、收藏和足迹的直接访问返回 Exact 的客户端页面。未知路径返回 404。网站部署与原生商店发布独立。

# 漫游电台商店发布

应用标识为 `com.clothpath.airwave`。中英文商品页文案在 `listing.json`，商店图片在 `media/`。介绍、隐私和支持页面与 /app 播放器由同一 Pages 项目 `clothpath-radio` 提供，官网和应用更新到 main 后自动部署。[官网](https://radio.clothpath.com/)

## GitHub Actions

在 Actions 中选择 **Store release**，选择 main、平台、版本和构建号。官网发布和商店发布使用本仓库的 Mac runner，其专用标签为 `airwave-store-mac`。启动服务随 macOS 用户登录运行。重新安装 launch agent 时，应将其 plist 的 `SessionCreate` 设为 `false`，使 codesign 能使用该用户已解锁的登录钥匙串。

| 操作 | iOS | Android |
| --- | --- | --- |
| build | 生成发行签名 IPA | 生成上传密钥签名 AAB |
| upload | 上传 IPA 至 App Store Connect，等待处理并自动分配至 TestFlight `Public Beta` 外部测试组 | 将新版本号的 AAB 发到内部测试轨道，并自动拉取 Play 签名的 Universal APK 发布至 GitHub Release |
| publish-apk | — | 跳过构建，直接拉取已上传至 Play 的指定构建号 Universal APK 并发布至 GitHub Release |
| submit | 将指定版本下已处理的构建关联至同版本商店草稿，提交审核 | 将已进入内部测试的指定版本号提交到正式轨道 |

每次上传使用新构建号。提交时复用测试过的构建号。iOS 的对应版本草稿、商品信息与必填声明需已在控制台就绪，Android 应用需先完成控制台建档和首次上传。Google Play 的审核及管理式发布设置会影响用户实际可见的时间。Android 正式轨道已有草稿或分阶段发布时，请先在控制台处理。

### iOS 加密声明与验包

`scripts/store-build.sh ios` 使用项目锁定的 Exact 提交，在独立的 SDK 副本中裁掉 iOS 的 AES-GCM 并生成发行声明。打包后会校验 IPA 签名，对照每个 Mach-O 的 UUID 检查调试符号，并确认 Info.plist 中的 `ITSAppUsesNonExemptEncryption` 为 false。升级 SDK 或增加加密功能时，应同时复核补丁、符号检查和声明。用同一 SDK 在模拟器复测时，可从 `airwave/` 执行 `export EXACT="$(python3 ../scripts/mobile-sdk.py)"`，再运行 `bun exact.mjs ios --release --sim <UDID>`。

### Android 加密与验包

`scripts/store-build.sh android` 使用同一份锁定的移动端 SDK。Android 发行包裁掉了应用可调用的 WebCrypto AES-GCM 实现和本应用用不到的 Android 凭据保险库。构建会检查 AAB 中各 ABI 的原生库以及所有主模块 DEX。也可以对待测 APK 执行 `python3 scripts/verify-android-encryption.py <apk>`。

Android 版使用随机数选台。访问电台目录所用的 HTTPS 客户端包含 rustls 和 ring，TLS 可以协商 AES-GCM。向审核方说明用途时应包括标准传输加密；美国出口合规声明还需结合产品主要功能、分发地区以及适用的出口分类判断。参见 [Google Play 出口合规说明](https://support.google.com/googleplay/android-developer/answer/113770) 和 [BIS 对主要功能的判断说明](https://www.bis.gov/learn-support/encryption-controls/5a002-a.1-a.5)。

### Mac App Store

在 Store release 选择 `macos` 可构建、上传或提交指定版本。Mac 商店包使用同一 App Store Connect 记录。中英文 Mac 实机窗口截图在 `media/mac/`。商店包单独关闭 OTA，签入 App Sandbox 和客户端网络权限，随自带的 dSYM 检查应用及播放器原生库，随后使用 Mac App Store 安装器证书签署 PKG。runner 需在本机签名目录保存该包名的 `mac-appstore.provisionprofile`，并在钥匙串安装其对应的应用分发身份及同团队的安装器身份。

随机选台和读取旧收藏、足迹、上次收听时，都检查 SomaFM 的名称及域名。该过滤不代表目录内其他电台授予了分发许可。Radio France 的 FIP 直播源仍可被选中，其条款对第三方应用系统性收录节目有书面许可要求。[Radio France 使用条款](https://www.radiofrance.com/conditions-generales-dutilisation-des-sites-de-radio-france)

## 签名和账号

当前 Mac 使用登录钥匙串中的 Apple Distribution 身份与已授权的 `asc` 登录。发行描述文件、身份指纹、Android 上传密钥和对应口令在运行用户的 `~/Library/Application Support/clothpath/airwave-release/`，目录仅账户本人可访问。迁移 runner 或轮换证书时需要重新配置该目录。请将 Android 上传密钥及其口令备份至开发者自己的加密存储。

Play 自动上传读取 GitHub Environment **airwave-stores** 中的 `PLAY_SERVICE_ACCOUNT_JSON`。Google Cloud 项目为 `clothpath-airwave`，专用身份为 `play-publisher@clothpath-airwave.iam.gserviceaccount.com`。建档后，在 Play Console 的用户和权限中仅为 `com.clothpath.airwave` 授予测试和正式轨道发布权限。环境只允许 main 分支部署。商店构建号由输入指定，原生 iOS 和 Android 新功能随商店构建交付。

## 审核资料

审核人员可直接点击「随便听听」，播放后点爱心，然后进入电台簿查看收藏和足迹。锁屏或切到后台后，使用系统媒体播放卡暂停和恢复同一电台。隐私政策位于收听页右上角的地区筛选面板。

- [App Store Connect](https://appstoreconnect.apple.com/apps/6840402254/distribution)
- [隐私政策](https://radio.clothpath.com/privacy/)
- [用户支持和内容下架请求](https://radio.clothpath.com/support/)

## 首发申报依据

- 首发为免费直播收听。Apple 参考 EchoPod 的 175 个已选地区和自动开放新地区设置。Play 参考 EchoPod 正式轨道的 178 个目标地区，包含 Rest of World。
- 收藏、足迹和筛选偏好保存在设备。电台经纬度来自目录。播放成功会向 Radio Browser 发送该电台的 ID，其服务按同一 IP、同一电台、每天一次统计播放。根据其 FAQ，为去重会保留 IP 地址 24 小时。应将这一处理纳入 Apple 隐私标签和 Play Data safety 评估。音频与台标还会直接向各自的提供方请求。[Radio Browser FAQ](https://www.radio-browser.info/faq)
- Android 前台服务类型为 `mediaPlayback`。用户在收听页开始播放，退到后台仍需持续接收直播音频。停止该服务会中断用户主动开始的收听。系统媒体卡用于暂停或恢复当前电台。审核演示应同时展示发起播放和后台媒体控制。
- Radio Browser 的公共领域声明覆盖目录数据。正式送审前，应按最终台单、流媒体服务条款、台标使用权及地域授权核对 Apple 第三方内容声明、Google 开发者政策声明和直播节目分级。[目录许可](https://www.radio-browser.info/) · [Apple 审核指南 5.2](https://developer.apple.com/app-store/review/guidelines/#intellectual-property)

## Google Play 审核表文案

构建 3 的签名 AAB 声明了 `FOREGROUND_SERVICE_MEDIA_PLAYBACK`。在前台服务问卷选择 Media playback。以下英文可用于对应说明栏：

- **Feature:** The listener taps Shuffle or selects a saved station to start a live radio stream. The media playback foreground service keeps that stream playing when the listener leaves the app or locks the screen. The Android media card lets the listener pause and resume the station.
- **Impact of deferral or interruption:** Deferring the service delays or interrupts the station the listener has just selected. Interrupting it during background playback cuts off the live broadcast and the listener misses that portion of the program.

提交时附构建 2 的后台播放演示或相同行为的新录屏。视频只需展示用户发起播放、离开前台及系统媒体控制。[Google Play 填写说明](https://support.google.com/googleplay/android-developer/answer/13392821)

商品页、审核说明和权利人入口应一致。对外使用“目录来自 Radio Browser，设备直连各台，节目与台标归各自权利人”的表述。审核员可通过[英文支持页](https://radio.clothpath.com/support/#station-rights)了解播放方式和请求移除的渠道。

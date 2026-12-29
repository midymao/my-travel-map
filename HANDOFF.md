# Midy's Adventure 项目交接

更新于 2026-12-02。本文件用于在新电脑上继续开发现有网站。

## 项目与部署

- GitHub 仓库为 https://github.com/midymao/my-travel-map ，主分支为 main。
- 正式站点为 https://midy-travel-map.pages.dev/ 。
- Cloudflare Pages 项目名称为 midy-travel-map，连接上述 GitHub 仓库。
- 已使用向 main 推送提交的方式发布，发布后须检查 Cloudflare 结果和正式页面。
- 迁移检查时最新业务提交为 4e2a0b4，手机端河南引言纹饰铺满整条背景。
- 本机项目位置为 C:/dev/my-travel-map，新电脑可以使用其他目录。

## 新电脑恢复

安装 Git 和 Node.js。package.json 要求 Node.js >=22.23.4，本项目此前使用 Node.js 24。
登录自己的 GitHub 账号以便继续推送。用项目的锁文件安装依赖。

```powershell
git clone https://github.com/midymao/my-travel-map.git C:\dev\my-travel-map
cd C:\dev\my-travel-map
npm ci
npm run dev -- --background
```

本地预览通常为 http://localhost:4321/ 。先阅读 AGENTS.md。
通过 npm run astro -- dev status、npm run astro -- dev logs 和 npm run astro -- dev stop 管理后台预览。

```powershell
npm test
npm run build
git status --short --branch
```

Windows 上曾遇到预览服务占用 node_modules/.astro 缓存，导致构建出现 EPERM。
遇到同样问题时，先停止后台预览再重试构建，或使用临时独立 cacheDir 构建。
无需把旧电脑的 node_modules、dist、.astro 目录复制到新电脑。
本次检查没有发现被 Git 忽略的 .env 或 Cloudflare 本地凭证文件。
GitHub、Cloudflare 和 Codex 的账号登录需要在新电脑重新完成。

## 主要文件

| 内容 | 位置 |
| --- | --- |
| 首页入口 | src/pages/index.astro |
| 地球仪与输入控制 | src/components/HomeGlobe.astro |
| 地球表面着色 | src/components/earthSurface.ts |
| 国家和中国省级高亮 | src/components/HighlightLayer.ts、src/components/globeHighlights.ts |
| 瓦片、缓存与下载优先级 | src/components/SurfaceTiles.ts、TileViewCache.ts、TileImageCache.ts、TilePriority.ts |
| 地球球面拾取优化 | src/components/globePicking.ts |
| 中国立体地图及省份交互 | src/components/ChinaRelief.astro、chinaRelief.ts |
| 居住地介绍、引言与文章 | src/data/residencePages.ts |
| 居住地页面模板 | src/components/ResidenceStory.astro |
| 居住地路由 | src/pages/residence/[region].astro |
| 加载画面 | src/components/HomeLoading.astro |
| 顶栏与居住地菜单 | src/components/SiteHeader.astro、ResidenceScene.astro |
| 城市资料及内容 | src/content/places/ |
| 城市卡片图片配置 | src/data/placeImages.ts |
| 年份页面 | src/pages/yearly/ |

## 图片与原始素材

- .local-assets/ 是本机素材目录，Git 忽略此目录，网站构建无需这些文件。迁移电脑时需单独备份。可将 C:/dev/backups/travel-map-assets-ab3742f/public/ 下的 images/ 和 textures/ 复制到 .local-assets/ 恢复本次归档。
- .local-assets/images/countries/ 保存旧国家图册原片、_optimized/ 和 _previews/。制作脚本 build-country-deck-images.mjs 在此读写。
- .local-assets/images/loading-collage/ 保存拼贴原片。首页加载只使用 public/images/ 下的 loading-collage-30-desktop.webp 和 loading-collage-30-portrait.webp。
- public/images/places/ 用于城市图片，具体对应关系见 placeImages.ts。
- public/images/residences/ 保存当前艺术背景和首图 800、1200、1600 宽度 WebP。原图及旧设计在 .local-assets/images/residences/。
- public/textures/earth-day-8k.jpg 用于桌面地球，earth-day-4k.webp 用于手机地球。
- 原照片替换后，需要同时更新页面正在引用的压缩版本。只替换原始 JPG 不会自动更新现有 WebP。
- public 下现有照片和素材随 Git 仓库保存。聊天附件、微信临时目录中的照片需自行另行备份。
- 项目里的 .preview-* 为被 Git 忽略的历史预览目录，可能含旧效果截图，需保存这些过程资料时另行复制。

## 已确认的设计与行为

- 网站名为 Midy's Adventure，首页地图标题为 Midy's Travel Map。
- 黑白线条飞机 Logo，悬停螺旋起飞。手机顶栏只显示飞机标志。
- Yearly 和 Residence 使用右侧菜单，菜单可直接切换，点外部或按 Esc 收起。
- 地球全天显示白天，海洋保留纹理。中国显示选定省界，不画国境线。
- 城市定位采用国家级尺度，允许手动再近一档，避免进入城市街道尺度。
- 滚轮缩放需 Ctrl 或 Command，已增强缩放步长与惯性。拖动旋转有惯性。
- 手机地图支持单指旋转和双指缩放。首页地球下方是中国立体地图。
- 首页通过 HomeLoading 显示加载进度，手机和桌面分别使用竖版和横版拼贴背景。
- 居住地页面采用英文主标题、中文副标题与渐隐首图，下接介绍、艺术引言条带和正文。
- 居住地入场动画等待首图及引言背景解码后播放，失败或超过 10 秒会放行。
- 河南为第一篇正式文章。全文位于 residencePages.ts，按用户最终版本保留措辞。
- 河南文章中的“学者”是讽刺评论家的表达，用户明确要求保留，不应擅自改写。
- 正文共用居中单栏模板，文章标题与副标题分开，单篇无编号。
- 河南五处场景转换使用额外段后留白，独立引文使用衬线体和细竖线。
- 河南手机引言纹饰已放大铺满背景，使用 brightness(.8) contrast(1.6)，中央不淡化。
- 河南电脑端引言纹饰效果已获用户认可。调整手机样式时注意媒体查询的范围。

## 待办与验证边界

- Yearly 页面继续留空，其他居住地正文仍有占位内容。
- 多项手机优化已通过构建和结构检查，真实 iPhone 上的加载耗时与手感仍以真机为准。
- 云雷纹曾因单独使用 contrast(1.6) 而被滤白。不要恢复该滤镜组合。
- 不要把代码构建通过等同于视觉验收，手机样式尤其需要截图或真机检查。
- ?globe-perf 性能面板仅用于开发环境，不进入生产页面。
- 没有重新采集与 Google Earth 同机对比数据，不应声称已经达到相同帧率或手感。

## 给新电脑上的开发助手

先读本文件和 AGENTS.md，检查 git status、当前代码和最新用户要求。
遵循用户已确认的文章原文、图片主体裁剪和页面交互。
素材转换使用项目已有 sharp，依赖通过 npm ci 恢复。
用户明确说“推送上线”时，提交和推送后持续检查正式站点，确认新版内容实际返回。

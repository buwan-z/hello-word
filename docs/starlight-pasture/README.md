# 星辉牧场（Starlight Pasture）

「单词异世界」牧场页的原创像素风主题：用统一色板、角色精灵、物品插画与动效替代 Emoji 拼贴，并保留原应用的 SQLite 数据与 IPC 业务流程。

## 预览

![星辉牧场页面](pasture-preview.png)

![原创素材总览](completion-sheet.png)

## 在应用中的位置

- `app/public/starlight/pasture.css`、`app/public/starlight/pasture.js`：牧场覆盖层、商店、响应式布局、动效与兜底逻辑。`index.html` 加载这两个静态资源；Vite 构建时会原样复制到 `dist/starlight/`。
- `app/public/starlight/assets/`：63 个原创 PNG 母版（小词灵 14、动物 8、装饰 7 + 栅栏 1、消耗品 6、环境底图 1、UI 图标 12、特效 14）。
- `app/public/starlight/app-icon.ico` / `.png`：小词灵星夜应用图标，供窗口和打包资源使用。
- `app/electron/main.ts`：为 `BrowserWindow` 设置原创图标。
- `app/electron/pastureBlessing.ts`：主进程中注册 `getPastureBlessing`，复用用户本机已配置的 LLM 生成星星祝福；没有配置、网络错误或超时由前端 28 条本地祝福兜底。密钥只从本机设置读取，不写进源码或日志，也不回传渲染进程。
- `app/electron/preload.ts`、`app/src/types/index.ts`：暴露并声明 `getPastureBlessing(context)`。

## 角色与动效

- 小词灵：待机 4 帧、眨眼 2 帧、进食 4 帧、升级 4 帧；点击触发星光/星屑/涟漪，并随机显示一条星辉祝福。
- 墨团猫：待机摆尾 2 帧、开心 2 帧；柴犬、小兔、小鹦鹉、小龙崽为同风格单帧母版。
- 场景物件使用 448×160 设计基准，按百分比定位；小词灵/动物/装饰的可视尺寸在 `pasture.js` 的 `ANIMAL_LAYOUT`、`DECOR_LAYOUT` 中调整。
- 祝福条停留 7–10 秒自适应，重复点击替换旧条；LLM 文案带 `AI 星语` 标记，本地兜底不带标记。

## 素材约定

所有美术素材均为本项目从零绘制的原创像素图，没有使用其他商业游戏的解包资源。素材为透明 PNG（环境底图为不透明 RGB），界面采用最近邻像素渲染。

完整设计与验证记录保留在本地设计工作区；本仓库只收录应用运行所需素材和精简说明，不包含本机数据库、用户配置、备份二进制或任何 API 凭据。

# 单词异世界（word-isekai）

一款基于 Electron + React + TypeScript 的英语单词学习桌面应用，把背单词、复习、轻量养成和 AI 口语对话放在一起。

## 主要功能

- 词典查询、生词本与导入导出
- 间隔重复复习、学习统计与每周报告
- 宠物、牧场、竞技场等学习激励玩法
- 星辉牧场原创像素主题：小词灵逐帧动画、五种动物伙伴、完整商店插画、星辉祝福与响应式牧场布局
- AI 实时语音对话：内置自由聊天、咖啡店点单、旅行入住、英文面试、用生词聊天等场景
- 支持 Gemini Live、DeepSeek、OpenAI 兼容实时语音，以及可选的本地 MiniCPM-o / LocalAI 服务
- 挂断后生成中文口语点评

## 技术栈

- Electron 33 + React 18 + TypeScript 5
- Vite 6 构建渲染进程，`tsc` 编译 Electron 主进程
- better-sqlite3 本地存储
- `ws` + `https-proxy-agent` 实现 Gemini Live / DeepSeek 流式语音连接
- electron-builder 打包 Windows NSIS 安装程序

## 目录结构

```text
hello-word/
├─ app/                    # 桌面应用
│  ├─ electron/           # 主进程源码（数据库、词典、IPC、语音驱动）
│  ├─ src/                # React 渲染进程源码
│  ├─ word-data/          # 初始词库数据
│  ├─ package.json
│  └─ vite.config.ts / tsconfig*.json
├─ docs/
│  └─ PRD-单词异世界.md   # 产品需求文档
└─ ECDICT/                # 第三方离线词典（Git 子模块）
```

`node_modules/`、`dist/`、`dist-electron/`、`release*/` 和 `.codex-run/` 是本地依赖、构建产物或运行日志，不纳入版本控制。

## 本地开发

环境要求：Windows 10/11 x64、Node.js 20 或更高版本、npm。

```powershell
# 首次克隆时连同 ECDICT 词典一起拉取
git clone --recursive https://github.com/buwan-z/hello-word.git
cd hello-word\app

npm install
npm run electron:dev
```

`electron:dev` 会先构建渲染进程和主进程，再启动桌面应用。只调页面时可以运行 `npm run dev`，然后用浏览器访问 Vite 输出的地址（涉及数据库和语音配置的接口只在 Electron 中可用）。

常用脚本：

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动 Vite 开发服务器（仅渲染进程） |
| `npm run build` | 类型检查并构建 `dist/`、`dist-electron/` |
| `npm run electron:dev` | 构建后启动 Electron |
| `npm run electron:build` | 构建并使用 electron-builder 生成 Windows 安装程序 |
| `npm test` | 运行 Vitest |

## 语音服务配置

打开应用中的「AI 对话 → 语音 API 配置」，可以分别设置「实时语音」和「挂断点评」的服务商。

- **Gemini**：实时语音服务商选择 Gemini，填写自己的 API Key。默认 API 地址为 `https://generativelanguage.googleapis.com/v1beta`，模型示例为 `gemini-4-live`（需使用支持 `BidiGenerateContent` 的 Live 模型）。应用会自动读取系统代理；系统代理不可用时回退读取 `HTTPS_PROXY` / `HTTP_PROXY` 环境变量。
- **DeepSeek**：用于实时语音转写/回复与文字点评，需要填写自己的 API Key。
- **MiniCPM-o / buwan-3090**：可选的本地服务方案，通过 SSH 别名 `buwan-3090` 连接私有的 3090 服务，需要自行准备服务器环境与 SSH 配置；仓库不包含任何服务器密钥。

API Key 只保存在用户本机（`%APPDATA%\word-isekai\voice-settings.json`），由 Electron `safeStorage` 加密，不会写入源码或版本库。

## 星辉牧场

牧场页使用原创像素主题，素材位于 `app/public/starlight/`。点击小词灵会播放动作与星辉祝福；祝福优先复用设置中已配置的 OpenAI-compatible LLM，由主进程读取本机配置发起请求，失败或未配置时自动使用本地祝福兜底，不会将 API Key 写入源码、日志或渲染进程返回值。详见 [docs/starlight-pasture/README.md](docs/starlight-pasture/README.md)。

## 词典数据

离线词典来自 [skywind3000/ECDICT](https://github.com/skywind3000/ECDICT)，以 Git 子模块放在 `ECDICT/`。首次克隆请使用 `git clone --recursive`，或之后执行：

```powershell
git submodule update --init --recursive
```

应用的词典页也可以手动导入 ECDICT CSV。第三方词典遵循其自身的 LICENSE。

## 打包

```powershell
cd app
npm run electron:build
```

构建完成后安装包位于 `app/release/`。若本机 `TMP`/`TEMP` 指向不可写目录导致 NSIS 打包失败，请先把 `TEMP` 和 `TMP` 指向一个可写临时目录再执行构建。

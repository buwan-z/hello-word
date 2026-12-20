# 单词异世界 (Word Isekai) - 实施版产品需求文档

> **版本**：v1.1 MVP 实施版  
> **日期**：2026-05-26  
> **项目代号**：hello-word / 单词异世界  
> **产品方向**：学习工具优先，轻游戏化增强留存  
> **技术方向**：Electron + React + TypeScript + SQLite  
> **开发假设**：单人开发，具备前后端与 AI 辅助编码经验，美术资源主要依赖 AI 生成或轻量素材

---

## 目录

1. [产品定位](#1-产品定位)
2. [MVP 目标](#2-mvp-目标)
3. [用户场景](#3-用户场景)
4. [MVP 功能规格](#4-mvp-功能规格)
5. [游戏化系统 MVP](#5-游戏化系统-mvp)
6. [学习算法](#6-学习算法)
7. [技术架构](#7-技术架构)
8. [数据模型](#8-数据模型)
9. [开发路线图](#9-开发路线图)
10. [后续版本规划](#10-后续版本规划)
11. [风险与取舍](#11-风险与取舍)
12. [测试与验收](#12-测试与验收)

---

## 1. 产品定位

### 1.1 一句话描述

**单词异世界** 是一款桌面端英语单词学习工具，核心能力是查词、生词管理和间隔复习，并通过金币、连击、每日目标和宠物成长提供轻量游戏反馈。

### 1.2 核心原则

第一版不是完整 RPG，也不是大型背单词游戏平台。第一版要先证明一个核心闭环：

```text
查词 / 添加单词 -> 生词本沉淀 -> 每日复习 -> 更新记忆状态 -> 获得游戏反馈 -> 第二天继续学习
```

产品设计遵循以下原则：

- **学习工具优先**：查词、生词本、复习必须稳定、快速、可信。
- **游戏性服务学习**：金币、宠物、连击用于增强反馈，不抢占主流程。
- **单人可实现**：第一版避免服务器、复杂联网、多人对战和重美术依赖。
- **本地优先**：数据默认保存在本机 SQLite，先不做账号系统和云同步。
- **可逐步扩展**：长期保留农场、爬塔、竞技场等想象空间，但不进入 MVP。

### 1.3 产品差异化

| 用户痛点         | 传统方案       | 单词异世界 MVP                 |
| ---------------- | -------------- | ------------------------------ |
| 查完单词很快忘   | 只显示释义     | 一键加入生词本，并进入复习计划 |
| 背词反馈单调     | 正确/错误提示  | 金币、连击、每日目标、宠物经验 |
| 复习缺乏节奏     | 靠用户自觉     | 每日到期词 + 简化 SM-2         |
| 词汇来源分散     | 手动整理困难   | 支持来源、上下文、标签沉淀     |
| 游戏化开发成本高 | 容易做成大项目 | MVP 只做轻成长和即时反馈       |

### 1.4 不做什么

MVP 阶段明确不做以下内容：

- 不做 FastAPI 后端服务。
- 不做账号注册、登录、云同步。
- ~~牧场系统已实现（v0.1.0），含商店、装饰和动物伙伴~~
- 不做深渊之塔完整战斗玩法。
- ~~竞技场排位赛已实现（v0.1.0）~~
- 不做排行榜、赛季、社交系统。
- 不做复杂宠物技能和道具体系。
- 不依赖付费翻译 API 作为核心能力。

---

## 2. MVP 目标

### 2.1 MVP 成功标准

MVP 成功不以功能数量衡量，而以学习闭环是否顺畅衡量。

必须达到：

- 用户可以在桌面应用中查询英文单词。
- 用户可以将单词加入生词本，并保存释义、例句、标签和来源上下文。
- 用户可以完成一次每日复习。
- 系统可以根据答题结果更新下次复习时间。
- 用户可以看到今日学习进度、金币变化和宠物成长反馈。
- 关闭并重启应用后，所有学习和游戏状态仍然保留。

### 2.2 MVP 核心体验

```text
用户打开应用
-> Dashboard 显示今日目标、到期复习数、金币、宠物状态
-> 用户查词并添加到生词本
-> 用户开始每日复习
-> 每道题答完后获得即时反馈
-> 完成复习后获得金币、连击奖励和宠物经验
-> 系统更新统计与下一次复习时间
```

### 2.3 MVP 范围

#### 必做功能

| 模块       | MVP 内容                                                          |
| ---------- | ----------------------------------------------------------------- |
| 查词       | ECDICT 离线英汉词典查询、本地未命中自动在线查词、一键添加到生词本 |
| 生词本     | 增删改查、搜索、标签、来源上下文、掌握状态                        |
| 复习       | 每日复习、英->中选择题、答题反馈                                  |
| 算法       | 简化 SM-2，正确/错误更新复习间隔                                  |
| 游戏反馈   | 金币、连击、每日目标、签到、简易宠物成长                          |
| 统计       | 今日学习量、总词数、正确率、连续学习天数                          |
| 数据持久化 | SQLite 本地保存                                                   |

#### 可选增强

| 模块       | 说明                                                     |
| ---------- | -------------------------------------------------------- |
| 全局快捷键 | `Ctrl+Shift+L` 呼出迷你查词窗口                          |
| 剪贴板查词 | 默认关闭，用户主动开启                                   |
| TTS 发音   | 优先 Web Speech API，失败不阻塞主流程                    |
| 导入导出   | CSV / JSON 优先，Anki 兼容后置                           |
| 联网翻译   | OpenAI-compatible LLM / DeepL 等作为离线词典缺失时的增强 |

#### 延后功能

| 模块         | 延后原因                           |
| ------------ | ---------------------------------- |
| FastAPI 后端 | 增加打包、进程管理和跨平台复杂度   |
| 爬塔         | 需要完整战斗、怪物、关卡和动效设计 |
| 云同步       | 涉及账号、服务端、冲突合并和隐私   |

> **已实现**：牧场系统（v0.1.0）、竞技场排位赛（v0.1.0）

---

## 3. 用户场景

### 3.1 主要用户

**研究生 / 科研工作者 / 考研学生**

- 需要阅读英语论文、英文教材或考试材料。
- 经常遇到不认识或不熟悉的单词。
- 痛点不是“查不到”，而是“查完就忘”。
- 希望背单词过程不那么枯燥，但不希望游戏系统过重。

### 3.2 场景一：文献阅读后整理生词

```text
用户阅读 PDF 或网页时遇到单词 "ubiquitous"
-> 打开单词异世界
-> 在查词框输入 ubiquitous
-> 查看释义、音标、例句
-> 粘贴一句原文上下文
-> 添加到生词本
-> 系统提示 +2 金币，宠物获得少量经验
```

验收标准：

- 用户能在 3 秒内从主界面进入查词。
- 添加成功后，生词本中能立即看到该词。
- 重复添加同一单词不会产生重复记录。
- 如果本地词库没有该词，用户仍可手动创建条目。

### 3.3 场景二：每日复习

```text
用户打开应用
-> Dashboard 显示今日需要复习 20 个单词
-> 点击“开始复习”
-> 进入英->中选择题
-> 答对获得金币和连击
-> 答错显示正确答案，并降低该词记忆状态
-> 完成后生成今日总结
```

验收标准：

- 系统能自动选出到期复习词。
- 复习题至少包含 1 个正确答案和最多 3 个干扰项。
- 选项不足时允许降级为 2 选 1 或 3 选 1。
- 完成复习后更新 `next_review_at`、金币、统计和宠物经验。

### 3.4 场景三：轻游戏反馈

```text
用户连续答对 5 题
-> 出现连击提示
-> 金币奖励增加
-> 宠物显示鼓励台词
-> 今日目标进度更新
```

验收标准：

- 连击只在连续答对时递增，答错后清零。
- 连击奖励只在有效复习中触发。
- 宠物状态可持久化，重启应用后保持。
- 游戏反馈不影响继续答题的效率。

---

## 4. MVP 功能规格

### 4.1 Dashboard 首页

首页承担“今天该做什么”的导航作用。

必须展示：

- 今日目标进度：如 `12 / 20`。
- 到期复习数量。
- 生词总数。
- 今日正确率。
- 当前金币。
- 连续学习天数。
- 当前宠物等级、经验、心情和一句台词。
- 快捷入口：查词、生词本、开始复习、统计、设置。

验收标准：

- 打开应用后默认进入 Dashboard。
- 今日目标和统计来自 SQLite 数据，不是前端假数据。
- 没有任何单词时，首页应引导用户先查词或导入词库。

### 4.2 查词系统

#### 4.2.1 查词来源

MVP 优先级：

1. ECDICT 离线英汉词典。
2. 用户已加入的生词本记录。
3. 本地未命中时自动调用在线查词 Provider。
4. 在线查询失败或用户未配置 API 时，允许手动添加释义作为兜底。

ECDICT 离线词典：

| 能力     | 说明                                                        |
| -------- | ----------------------------------------------------------- |
| 数据文件 | 默认读取项目根目录 `ECDICT/ecdict.csv`                      |
| 导入表   | `dictionary_entries`                                        |
| 查询能力 | 精确查询、前缀联想、包含匹配                                |
| 展示字段 | 单词、音标、中文释义、词性、来源标签                        |
| 导入策略 | 首次启动检测到 CSV 且本地表为空时自动导入；设置页可手动重建 |
| 优先级   | 作为查词主路径，在线查词只做缺失兜底或学习增强              |

在线查词 Provider：

| Provider              | 用途           | 说明                                                                     |
| --------------------- | -------------- | ------------------------------------------------------------------------ |
| OpenAI-compatible LLM | 结构化词典补全 | 用于音标、词性、中文释义、英文例句、标签，可接入小米 MiMo 或其他兼容服务 |

> **注意**：DeepL 支持已在 v0.1.0 中移除，仅保留 OpenAI-compatible LLM。

API Key 存储要求：

- LLM Base URL、LLM API Token、Model 配置存入 Electron `userData` 目录中的 SQLite `settings` 表。
- 设置页的 token 输入框使用 password 类型展示。
- 导出单词数据不导出 API Key。
- 后续若加入系统级加密存储，可迁移到 Electron safeStorage 或系统凭据管理。

本地词库字段建议：

```json
{
  "word": "ubiquitous",
  "phonetic": "/juːˈbɪkwɪtəs/",
  "definitions": [{ "pos": "adj.", "meaning": "无所不在的；普遍存在的" }],
  "examples": ["Smartphones have become ubiquitous in modern society."],
  "tags": ["academic", "GRE"],
  "frequency": 3
}
```

#### 4.2.2 查词结果展示

查词面板展示：

- 单词原文。
- 音标。
- 词性和中文释义。
- 例句。
- 标签。
- 来源上下文输入框。
- 添加到生词本按钮。
- 已添加状态。

本地查询流程：

```text
用户输入 de
-> 查询 words 表和 dictionary_entries 表
-> 即时显示 deep / depth / desperate 等候选词和中文释义
```

完整查词流程：

```text
用户输入单词
-> 查询本地 words 表
-> 查询 ECDICT dictionary_entries 表
-> 本地无结果
-> 自动调用在线查词 Provider
-> 展示在线查询结果卡片
-> 用户点击“加入生词本”
-> 系统写入 words 表，并将 next_review_at 设为当前时间
-> 该词立即进入复习计划
```

在线查询结果至少包含：

- `word`：单词原文。
- `phonetic`：音标，可为空，DeepL 单独模式通常为空。
- `definitions`：中文释义数组。
- `examples`：英文例句数组，可为空。
- `tags`：来源或分类标签。
- `provider`：deepl / openai-compatible / deepl+openai-compatible。

为降低 API 调用成本，同一个单词和 Provider 的在线查询结果写入 `lookup_cache` 表，重复查询优先读取缓存。

#### 4.2.3 迷你查词窗口

MVP 可先不做迷你窗口。若实现，要求：

- 全局快捷键默认可配置。
- 剪贴板监听默认关闭。
- 只在用户主动触发时读取剪贴板。
- 不自动保存剪贴板内容，除非用户点击添加。

验收标准：

- 查到本地词库中存在的单词时，显示完整信息。
- 查不到时，如果在线查词已启用，应自动调用 Provider 并展示结果。
- 在线结果可以一键加入生词本，不要求用户填写音标、释义和例句。
- 加入成功后奖励金币，并默认进入复习计划。
- 在线查询失败时，允许用户手动填写释义后添加。
- 同一单词只创建一条记录，重复添加不重复奖励。
- 批量导入和重复添加不给金币。

### 4.3 生词本系统

#### 4.3.1 单词条目

每个单词至少包含：

- `word`：英文单词。
- `phonetic`：音标，可为空。
- `definitions`：释义 JSON。
- `examples`：例句 JSON。
- `tags`：标签 JSON。
- `source_type`：manual / dictionary / import / clipboard。
- `source_context`：原文上下文。
- `added_at`：添加时间。
- `review_count`：复习次数。
- `correct_count`：答对次数。
- `mastery_level`：掌握等级。
- `next_review_at`：下次复习时间。

#### 4.3.2 列表能力

必须支持：

- 按单词搜索。
- 按标签筛选。
- 按掌握状态筛选。
- 编辑释义、标签、例句、上下文。
- 删除单词。
- 查看复习记录摘要。

验收标准：

- 生词本支持至少 1000 个词的流畅浏览。
- 编辑后数据立即保存。
- 删除单词前有确认。
- 删除单词不删除历史 `review_logs`，但日志可通过 `word_id` 保留历史引用。

### 4.4 复习系统

#### 4.4.1 MVP 题型

MVP 只强制实现 **英->中选择题**：

```text
题目：ubiquitous

A. 稀有的
B. 无所不在的
C. 短暂的
D. 模糊的
```

后续再扩展：

- 中->英选择题。
- 听音选词。
- 语境填空。
- 拼写题。

#### 4.4.2 出题规则

选词优先级：

1. `next_review_at <= now` 的到期词。
2. 新添加且未复习的词。
3. 错误率高的薄弱词。

干扰项规则：

- 优先从用户生词本中选择。
- 词性尽量一致。
- 避免与正确答案释义高度重合。
- 不足 3 个干扰项时，从本地词库补充。
- 仍不足时降级为少选项题，不阻塞复习。

#### 4.4.3 答题反馈

答对：

- 显示正确反馈。
- 增加金币。
- 增加连击。
- 增加宠物经验。
- 更新复习间隔。

答错：

- 显示正确答案。
- 连击清零。
- 降低该词复习间隔。
- 记录错误日志。
- 可展示宠物安慰台词。

验收标准：

- 一次复习可以正常完成并生成总结。
- 每题答题结果写入 `review_logs`。
- 答题过程中退出应用，已答题记录不丢失。
- 题目生成失败时给出友好提示，而不是空白页面。

### 4.5 统计系统

MVP 统计保持克制，优先展示可解释数据。

必须展示：

- 生词总数。
- 已掌握词数。
- 今日新增词数。
- 今日复习词数。
- 今日正确率。
- 连续学习天数。
- 当前金币。
- 宠物等级。

可选展示：

- 最近 7 天学习趋势。
- 最常错的 10 个单词。
- 掌握率变化。

验收标准：

- 统计数据由 `words`、`review_logs`、`daily_stats` 聚合得到。
- 统计页面能处理无数据状态。
- 今日统计以本地日期为准。

### 4.6 设置系统

必须包含：

- 今日目标词数设置，默认 20。
- 是否启用全局快捷键。
- 快捷键配置。
- 是否启用剪贴板监听，默认关闭。
- TTS 开关。
- 在线查词配置，默认关闭。
- 离线词典配置，默认启用。
- ECDICT CSV 路径。
- ECDICT 导入/重建入口。
- ECDICT 词条数量和上次导入时间。
- OpenAI-compatible Base URL、API Token 和 Model。
- 数据库位置展示。
- 导出数据入口。

验收标准：

- 设置变更后持久化。
- 隐私相关功能默认关闭。
- API Key / Token 存储在 Electron 用户数据目录，不写入项目源码。
- API Key / Token 不在界面明文长期展示。

#### 4.6.1 键盘快捷键

作为桌面应用，键盘操作效率直接影响用户体验。

**全局快捷键（系统级）**

| 快捷键         | 功能             | 默认状态 |
| -------------- | ---------------- | -------- |
| `Ctrl+Shift+L` | 呼出迷你查词窗口 | 可选启用 |
| `Ctrl+Shift+C` | 读取剪贴板并查词 | 默认关闭 |

**应用内快捷键**

| 快捷键                | 功能                  | 适用页面       |
| --------------------- | --------------------- | -------------- |
| `1` / `2` / `3` / `4` | 选择题选项 A/B/C/D    | 复习页         |
| `Enter`               | 确认选择 / 进入下一题 | 复习页         |
| `Space`               | 播放当前单词发音      | 复习页、查词页 |
| `Ctrl+Enter`          | 快速添加到生词本      | 查词页         |
| `Esc`                 | 关闭弹窗 / 返回       | 全局           |
| `Ctrl+1`              | 切换到 Dashboard      | 全局           |
| `Ctrl+2`              | 切换到查词页          | 全局           |
| `Ctrl+3`              | 切换到生词本          | 全局           |
| `Ctrl+4`              | 切换到复习页          | 全局           |
| `Ctrl+5`              | 切换到统计页          | 全局           |

**快捷键设计原则**：

- 复习页支持纯键盘操作，无需鼠标即可完成整轮复习。
- 全局快捷键可在设置中自定义或禁用。
- 快捷键不应与系统或其他应用常用快捷键冲突。
- 所有快捷键在应用内应有 tooltip 提示。

---

## 5. 游戏化系统 MVP

### 5.0 竞技场排位系统

MVP 版本内置竞技场排位对战，与 AI 机器人实时对战。

**段位体系（6级）**：

| 段位 | 图标 | 分数区间  | 机器人难度 |
| ---- | ---- | --------- | ---------- |
| 青铜 | 🥉   | 0-1199    | 40% 正确率 |
| 白银 | 🥈   | 1200-1499 | 55% 正确率 |
| 黄金 | 🥇   | 1500-1799 | 70% 正确率 |
| 铂金 | 💎   | 1800-2099 | 80% 正确率 |
| 钻石 | 💠   | 2100-2499 | 90% 正确率 |
| 王者 | 👑   | 2500+     | 95% 正确率 |

**对战规则**：

- 10 道英文单词选择题，玩家和机器人同时作答
- 机器人通过 LLM API（OpenAI-compatible）答题，无配置时降级为本地随机模拟
- 胜利 +15 金币 + 宠物经验，排位分增加
- 平局不加分不扣分，失败扣分

### 5.1 牧场系统

牧场采用像素风场景，包含天空、草地、栅栏和动画效果。

**商店物品分类**：

- **消耗品**（6种）：浆果饲料、奶油蛋糕、花茶、弹力球、故事书、星星糖
- **装饰**（8种）：红色小花、向日葵、小蘑菇、小树苗、小池塘、木栅栏、灯笼、小长椅
- **动物伙伴**（5种）：小猫咪、小柴犬、小兔子、小鹦鹉、小龙崽

消耗品购买后立即使用，装饰和动物伙伴会出现在牧场场景中。

### 5.2 金币获取途径

- 添加生词：+2 金币
- 复习答对：+3 金币（连击额外奖励）
- 每日目标完成：+20 金币 + 连续学习奖励
- 竞技场胜利：+15 金币

### 5.1 游戏化边界

MVP 的游戏化目标是“让学习反馈更强”，不是做完整游戏。

第一版只做：

- 金币。
- 连击。
- 每日目标。
- 签到 / 连续学习。
- 简易宠物成长。

不做：

- 宠物技能。
- 道具背包。
- 农场经营。
- 爬塔战斗。
- 排位赛。
- 稀有掉落。
- 赛季奖励。

### 5.2 金币系统

#### 5.2.1 金币获取

| 行为                 |       奖励 | 限制               |
| -------------------- | ---------: | ------------------ |
| 首次添加单词到生词本 |         +2 | 每个单词一次       |
| 答对一道复习题       |         +3 | 仅有效复习         |
| 连续答对 3 题        |         +5 | 每轮复习可多次触发 |
| 连续答对 5 题        |        +10 | 每轮复习可多次触发 |
| 连续答对 10 题       |        +25 | 每轮复习可多次触发 |
| 完成每日目标         |        +20 | 每日一次           |
| 连续学习奖励         | +10 ~ +100 | 每日一次           |
| 竞技场胜利           |        +15 | 每次胜利           |

#### 5.2.2 防刷规则

- 重复添加同一单词不给金币。
- 批量导入不给单词添加金币。
- 手动修改学习记录不给金币。
- 当日完成奖励只能领取一次。
- 非复习模式的预览题不给金币。

#### 5.2.3 金币消耗

MVP 可以先不做复杂消费系统，只保留轻量用途：

- 给宠物购买食物或装饰，作为纯展示。
- 解锁宠物台词或外观色。

若来不及实现消费，金币可先作为进度反馈数值保留。

### 5.3 连击系统

规则：

- 连续答对时 `combo += 1`。
- 答错时 `combo = 0`。
- 连击达到 3、5、10 时触发额外金币和 UI 动效。
- 一轮复习结束后记录最大连击。

验收标准：

- 连击数字在答题页实时可见。
- 答错后清零。
- 总结页展示最大连击。

### 5.4 每日目标与签到

默认每日目标：复习 20 个词。

每日状态：

- 今日新增词数。
- 今日复习词数。
- 今日正确率。
- 是否完成目标。
- 是否领取完成奖励。
- 连续学习天数。

连续学习定义：

- 当天完成至少 1 次有效复习，记为学习日。
- 完成每日目标后可领取额外金币。
- 中断一天后连续天数清零，但保留历史最高连续天数。

### 5.5 宠物 MVP

宠物是 MVP 中最重要的情绪反馈系统，但第一版必须简单。

#### 5.5.1 宠物属性

- `name`：默认“小词灵”。
- `level`：等级。
- `exp`：经验。
- `mood`：心情，0-100。
- `intimacy`：亲密度，0-100。
- `active_pet_id`：当前展示宠物。

#### 5.5.2 成长规则

| 行为         | 宠物变化          |
| ------------ | ----------------- |
| 添加新词     | +1 exp            |
| 答对复习题   | +2 exp            |
| 完成每日目标 | +20 exp，心情 +5  |
| 当天没有学习 | 下次打开时心情 -5 |
| 连续学习     | 亲密度逐步增加    |

升级规则：

```text
level 1 -> 2: 50 exp
level 2 -> 3: 100 exp
level 3+: 每级需要 level * 60 exp
```

#### 5.5.3 宠物表现

MVP 表现形式：

- 一张静态或轻动画宠物图。
- 根据心情切换表情或台词。
- 答对、答错、完成目标时显示短台词。

宠物台词按场景分类，增加覆盖度：

| 场景                      | 台词示例                                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| 答对                      | "这个词已经被你收服啦！" / "太厉害了，又记住一个！" / "你的词汇量在增长哦~"                           |
| 答错                      | "没关系，下次遇见它我们再赢回来。" / "这个词有点狡猾，我们下次一定拿下它！" / "别灰心，记忆需要时间~" |
| 完成目标                  | "今天的能量满满，明天也一起继续吧。" / "目标达成！主人今天超棒的！" / "又是一天的努力，我为主人骄傲~" |
| 打开应用但今天还没学习    | "主人，今天还没有背词哦~" / "快来快来，今天的目标等着我们！" / "我在这里等你好久了~"                  |
| 连续学习多天              | "主人好厉害，已经连续学习 N 天了！" / "连续 N 天！主人的意志力太强了！"                               |
| 长时间未打开应用（≥3 天） | "好久不见，我好想你！" / "你终于回来了！我差点以为你忘了我~" / "欢迎回来！让我们重新开始冒险吧！"     |
| 答对连击 3+               | "连击！连击！主人太帅了！" / "COMBO！这种感觉太爽了！"                                                |
| 答对连击 10+              | "不可阻挡！！！主人今天状态爆表！" / "传说中的连击之王！我的主人！"                                   |

实现建议：台词存储在 JSON 配置文件中，按场景分类，每个场景有多条台词随机抽取，避免重复感。

验收标准：

- 宠物状态随学习行为变化。
- 重启应用后状态不丢失。
- 没有宠物素材时，使用默认占位图或 CSS 图形，不阻塞开发。

---

## 6. 学习算法

### 6.1 简化 SM-2

MVP 采用简化版 SM-2，避免过早引入复杂评分。

每个单词保存：

- `repetitions`：连续正确次数。
- `ease_factor`：难度因子，默认 2.5，最低 1.3。
- `interval_days`：当前间隔天数。
- `next_review_at`：下次复习时间。

### 6.2 更新规则

答对：

```text
如果 repetitions = 0: interval_days = 1
如果 repetitions = 1: interval_days = 3
如果 repetitions = 2: interval_days = 7
如果 repetitions >= 3: interval_days = round(interval_days * ease_factor)
repetitions += 1
ease_factor += 0.05，上限 3.0
next_review_at = now + interval_days
```

答错：

```text
repetitions = 0
interval_days = 1
ease_factor = max(1.3, ease_factor - 0.2)
next_review_at = tomorrow
```

### 6.3 掌握等级

`mastery_level` 用于 UI 展示，不直接替代复习算法。

建议规则：

| 条件                           | 掌握等级 |
| ------------------------------ | -------- |
| 从未复习                       | 0 新词   |
| 正确 1-2 次                    | 1 熟悉   |
| 正确 3-4 次且正确率 >= 70%     | 2 掌握中 |
| 正确 5 次以上且正确率 >= 80%   | 3 已掌握 |
| 最近 3 次均正确且间隔 >= 30 天 | 4 稳固   |

### 6.4 多场景记录原则

MVP 中只有每日复习会推进 SM-2。

后续爬塔、竞技场若加入，需要明确：

- 是否影响 `next_review_at`。
- 是否只记录表现，不推进算法。
- 是否作为额外强化而不改变每日复习节奏。

---

## 7. 技术架构

### 7.1 技术选型

| 层级        | 技术                     | 说明                               |
| ----------- | ------------------------ | ---------------------------------- |
| 桌面框架    | Electron                 | 跨平台桌面能力、全局快捷键、剪贴板 |
| 前端框架    | React + TypeScript       | 组件化 UI 和业务逻辑               |
| 构建工具    | Vite                     | 快速开发与构建                     |
| 本地数据库  | SQLite                   | 本地持久化                         |
| SQLite 访问 | better-sqlite3 或 sqlite | 优先同步简单方案                   |
| 状态管理    | Zustand                  | 管理 UI 状态和轻量全局状态         |
| UI 方案     | Ant Design / 自定义组件  | 工具型界面优先，游戏组件自定义     |
| 动效        | CSS / Framer Motion      | MVP 只做轻动效                     |
| TTS         | Web Speech API           | 可选能力                           |

### 7.2 架构原则

MVP 不启动独立 FastAPI 服务。

推荐架构：

```text
Electron Main Process
  - 创建窗口
  - 管理 SQLite 文件路径
  - 注册全局快捷键
  - 访问剪贴板
  - 暴露安全 IPC API

Electron Preload
  - 暴露 window.wordIsekai API
  - 隔离 Node 能力

React Renderer
  - 页面与交互
  - 调用 IPC API
  - 展示学习和游戏状态

SQLite
  - words
  - review_logs
  - game_state
  - daily_stats
  - settings
  - pets
```

### 7.3 建议目录结构

```text
hello-word/
├── docs/
│   └── PRD-单词异世界.md
├── app/
│   ├── electron/
│   │   ├── main.ts
│   │   ├── preload.ts
│   │   ├── ipc.ts
│   │   └── db.ts
│   ├── src/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Dictionary.tsx
│   │   │   ├── Wordbook.tsx
│   │   │   ├── Review.tsx
│   │   │   ├── Stats.tsx
│   │   │   ├── Pasture.tsx
│   │   │   ├── Arena.tsx
│   │   │   └── Settings.tsx
│   │   ├── types/
│   │   │   └── index.ts
│   │   └── styles/
│   │       └── global.css
│   ├── electron/
│   │   ├── main.ts
│   │   ├── preload.ts
│   │   ├── ipc.ts
│   │   ├── db.ts
│   │   ├── ecdict.ts
│   │   └── lookup.ts
│   ├── word-data/
│   │   └── seed-words.json
│   ├── package.json
│   ├── vite.config.ts
│   └── electron-builder.yml
└── assets/
    ├── pets/
    ├── sounds/
    └── icons/
```

### 7.4 IPC API 草案

Renderer 不直接访问数据库，通过 preload 暴露有限 API。

```ts
type WordIsekaiAPI = {
  // 词典与生词本
  searchDictionary(query: string): Promise<DictionaryEntry[]>;
  lookupWordOnline(query: string): Promise<OnlineLookupResult | null>;
  getEcdictStatus(): Promise<EcdictStatus>;
  importEcdict(csvPath?: string): Promise<ImportEcdictResult>;
  addWord(input: AddWordInput): Promise<Word>;
  updateWord(id: string, input: UpdateWordInput): Promise<Word>;
  deleteWord(id: string): Promise<void>;
  listWords(filter: WordFilter): Promise<Word[]>;
  getAllTags(): Promise<string[]>;
  importWords(input: ImportWordsInput): Promise<ImportResult>;
  exportWords(format: "csv" | "json"): Promise<string>;

  // 复习
  getDueReviewWords(limit: number): Promise<Word[]>;
  submitReviewAnswer(input: ReviewAnswerInput): Promise<ReviewResult>;
  getReviewSummary(sessionId: string): Promise<ReviewSummary>;

  // Dashboard 与统计
  getDashboard(): Promise<DashboardData>;
  getWeeklyStats(): Promise<WeeklyStat[]>;
  getMostWrongWords(limit: number): Promise<any[]>;

  // 签到
  claimDailyReward(): Promise<DailyRewardResult>;

  // 宠物
  getPet(): Promise<Pet>;
  purchasePetItem(item: any): Promise<any>;

  // 设置
  getSettings(): Promise<Record<string, string>>;
  updateSettings(input: Record<string, string>): Promise<any>;

  // 竞技场（v0.1.0 新增）
  getArenaRating(): Promise<ArenaRating>;
  updateArenaRating(newRating: number, won: boolean): Promise<any>;
  arenaBotAnswer(
    words: string[],
    optionsList: string[][],
    botDifficulty: string,
  ): Promise<number[]>;

  // 牧场（v0.1.0 新增）
  getPastureShopItems(): Promise<any[]>;
  purchasePastureItem(itemKey: string): Promise<any>;
  getPastureInventory(): Promise<any[]>;

  // 导航
  onNavigate(callback: (page: string) => void): void;
};
```

### 7.5 词库策略

MVP 使用本地词库或自建 JSON 词库。

要求：

- 实现前确认词库许可证。
- 词库可以先小规模，例如 1000-3000 个高频词。
- 用户手动添加的单词优先级高于预置词库。
- 联网翻译只作为可选增强，不影响主流程。
- MVP 词库来源建议优先采用开源词库（例如 ECDICT / 本地释义 JSON），并记录许可证信息。
- 第一版词库规模建议先覆盖 CET4/6 高频 + 学术高频词（约 2000-3000 词），确保可快速上线。
- 用户手动添加的单词优先级始终高于预置词库，预置词库只作为基础释义来源。

### 7.6 UI/UX 简化方案

MVP 不追求完整视觉设计稿，但需要统一的设计方向，避免开发过程中反复修改。

#### 7.6.1 设计风格

- **风格定位**：现代扁平化 + 暗色主题为主，工具感优先，游戏元素轻点缀。
- **不追求**：像素风、重度插画、复杂动画。
- **参考方向**：Notion 的简洁布局 + 游戏化数值反馈。

#### 7.6.2 配色方案

| 用途     | 颜色      | 说明                     |
| -------- | --------- | ------------------------ |
| 背景主色 | `#1a1a2e` | 深蓝紫，护眼且有沉浸感   |
| 背景次色 | `#16213e` | 卡片/面板背景            |
| 强调色   | `#e2b714` | 金币、重要提示、CTA 按钮 |
| 成功色   | `#00d4aa` | 答对、完成目标           |
| 危险色   | `#ff6b6b` | 答错、删除               |
| 文字主色 | `#e0e0e0` | 主要文字                 |
| 文字次色 | `#8892b0` | 次要说明文字             |

#### 7.6.3 主要页面布局

**Dashboard 首页**：上方统计卡片（今日目标、金币、连续天数），中间快捷入口，下方宠物展示区。

**查词页**：顶部搜索框，下方结果卡片（音标、释义、例句、标签、来源上下文、添加按钮）。

**生词本页**：顶部搜索和筛选栏，下方表格/列表展示单词，支持行内编辑。

**复习页**：居中显示题目，下方四个选项按钮，右上角显示连击和进度，底部显示宠物反应。

**统计页**：上方数字卡片，下方趋势图表（最近 7 天）。

**设置页**：表单布局，分组展示（通用、快捷键、隐私、数据）。

#### 7.6.4 关键动效清单（轻量级）

| 场景         | 动效                            | 实现方式                      |
| ------------ | ------------------------------- | ----------------------------- |
| 答对题目     | 金币数字从选项飞入右上角余额    | CSS animation + Framer Motion |
| 连击达到阈值 | 连击数字放大弹跳 + 边缘金色光芒 | CSS transform + box-shadow    |
| 答错题目     | 选项轻微红色闪烁 + 正确答案高亮 | CSS transition                |
| 签到成功     | 日历格子点亮 + 火焰图标跳动     | CSS animation                 |
| 宠物心情变化 | 表情切换 + 台词气泡淡入         | CSS opacity transition        |
| 页面切换     | 内容区域淡入（200ms）           | Framer Motion AnimatePresence |
| 金币余额变化 | 数字滚动效果                    | 自定义 Counter 组件           |

动效原则：

- 所有动效时长控制在 200-500ms，不拖慢操作节奏。
- 动效不应阻塞用户继续操作。
- 可在设置中关闭动效（降低性能消耗）。

#### 7.6.5 字体方案

- 中文：思源黑体 (Noto Sans SC) 或系统默认黑体。
- 英文：Inter（正文）/ JetBrains Mono（单词、音标等宽显示）。
- 字号：正文 14px，标题 18-24px，单词展示 20-28px。

#### 7.6.6 美术资源策略

MVP 阶段美术资源保持轻量：

- 宠物：优先使用 CSS 图形或简单 SVG，后续用 AI 生成图片替换。
- 怪物（爬塔）：后续版本再考虑。
- 图标：使用 Lucide Icons 或 Phosphor Icons（开源免费）。
- 音效：使用免费音效库（如 freesound.org），仅保留答题正确/错误/连击三个核心音效。
- 不引入大型插画或 Lottie 动画库，避免包体积膨胀。

---

## 8. 数据模型

### 8.1 SQLite 设计原则

- 使用 `TEXT` 存储 JSON 字段。
- 时间统一使用 ISO 8601 字符串。
- 金币、经验等数值使用 INTEGER。
- 单用户本地应用先不做多用户表，保留 `profile_id` 扩展空间。

#### 8.1.1 数据迁移策略

MVP 期间 schema 可能频繁迭代，需要尽早建立迁移机制，避免后续手动处理数据丢失。

**版本管理方案：**

- 在 `settings` 表中存储 `schema_version` 键，值为整数版本号。
- 每次应用启动时检查 `schema_version`，若低于当前版本则执行增量迁移。
- 迁移脚本按版本号命名，如 `migrations/001_initial.sql`、`migrations/002_add_pet_skills.sql`。

**迁移执行流程：**

```text
应用启动
-> 读取 schema_version
-> 若不存在，执行全量建表（首次安装）
-> 若版本低于当前，按顺序执行增量迁移脚本
-> 更新 schema_version
-> 继续正常启动
```

**迁移脚本规范：**

- 每个迁移脚本必须是幂等的（可重复执行不报错）。
- 使用 `ALTER TABLE ... ADD COLUMN` 而非重建表。
- 新增列必须指定 `DEFAULT` 值，确保旧数据兼容。
- 删除列在 SQLite 中需要重建表，应谨慎操作。
- 迁移失败时记录错误日志，但不阻塞应用启动（降级为当前可用状态）。

**备份策略：**

- 迁移前自动备份数据库文件到 `db-backup-{version}-{timestamp}.sqlite`。
- 最多保留最近 5 个备份文件。
- 用户可在设置中手动触发备份。

**开发阶段建议：**

- Phase 0-2 可以直接重建数据库（无用户数据）。
- Phase 3 开始必须使用迁移机制（已有学习数据）。
- 发布前至少测试一次完整的迁移流程。

### 8.2 核心表

```sql
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE lookup_cache (
  word TEXT NOT NULL,
  provider TEXT NOT NULL,
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (word, provider)
);

CREATE TABLE dictionary_entries (
  word TEXT PRIMARY KEY,
  phonetic TEXT,
  definition TEXT,
  translation TEXT,
  pos TEXT,
  collins INTEGER NOT NULL DEFAULT 0,
  oxford INTEGER NOT NULL DEFAULT 0,
  tag TEXT,
  bnc INTEGER NOT NULL DEFAULT 0,
  frq INTEGER NOT NULL DEFAULT 0,
  exchange TEXT,
  detail TEXT,
  audio TEXT
);

CREATE TABLE words (
  id TEXT PRIMARY KEY,
  word TEXT NOT NULL UNIQUE,
  phonetic TEXT,
  definitions TEXT NOT NULL DEFAULT '[]',
  examples TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  source_type TEXT NOT NULL DEFAULT 'manual',
  source_context TEXT,
  source_document TEXT,
  added_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,

  repetitions INTEGER NOT NULL DEFAULT 0,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 1,
  next_review_at TEXT,
  last_review_at TEXT,
  review_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  mastery_level INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE review_logs (
  id TEXT PRIMARY KEY,
  word_id TEXT NOT NULL,
  review_type TEXT NOT NULL,
  question_type TEXT NOT NULL,
  is_correct INTEGER NOT NULL,
  selected_answer TEXT,
  correct_answer TEXT,
  response_time_ms INTEGER,
  combo_after_answer INTEGER NOT NULL DEFAULT 0,
  coins_earned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (word_id) REFERENCES words(id)
);

CREATE TABLE game_state (
  id TEXT PRIMARY KEY CHECK (id = 'default'),
  coins INTEGER NOT NULL DEFAULT 0,
  current_combo INTEGER NOT NULL DEFAULT 0,
  max_combo INTEGER NOT NULL DEFAULT 0,
  current_streak_days INTEGER NOT NULL DEFAULT 0,
  max_streak_days INTEGER NOT NULL DEFAULT 0,
  last_study_date TEXT,
  daily_goal INTEGER NOT NULL DEFAULT 20,
  daily_goal_reward_claimed_date TEXT,
  arena_rating INTEGER NOT NULL DEFAULT 1000,
  arena_max_rating INTEGER NOT NULL DEFAULT 1000,
  arena_matches INTEGER NOT NULL DEFAULT 0,
  arena_wins INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE daily_stats (
  date TEXT PRIMARY KEY,
  words_added INTEGER NOT NULL DEFAULT 0,
  words_reviewed INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  coins_earned INTEGER NOT NULL DEFAULT 0,
  max_combo INTEGER NOT NULL DEFAULT 0,
  goal_completed INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE pets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  pet_type TEXT NOT NULL DEFAULT 'sprite',
  level INTEGER NOT NULL DEFAULT 1,
  exp INTEGER NOT NULL DEFAULT 0,
  mood INTEGER NOT NULL DEFAULT 80,
  intimacy INTEGER NOT NULL DEFAULT 50,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE pasture_items (
  id TEXT PRIMARY KEY,
  item_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  icon TEXT NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  mood_bonus INTEGER NOT NULL DEFAULT 0,
  intimacy_bonus INTEGER NOT NULL DEFAULT 0,
  exp_bonus INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE pasture_inventory (
  id TEXT PRIMARY KEY,
  item_key TEXT NOT NULL,
  grid_x INTEGER NOT NULL DEFAULT 0,
  grid_y INTEGER NOT NULL DEFAULT 0,
  purchased_at TEXT NOT NULL,
  FOREIGN KEY (item_key) REFERENCES pasture_items(item_key)
);
```

### 8.3 数据初始化

首次启动时：

- 创建 SQLite 数据库。
- 执行 schema 初始化。
- 写入默认设置。
- 创建默认 `game_state`。
- 创建默认宠物“小词灵”。
- 可选导入预置词库索引。

---

## 9. 开发路线图

### Phase 0：项目初始化与技术验证（2-4 天）

目标：确认桌面应用和 SQLite 能跑通。

任务：

- 初始化 Electron + React + TypeScript + Vite 项目。
- 配置 Electron main / preload / renderer。
- 接入 SQLite。
- 实现数据库初始化。
- 实现一个 IPC demo：Renderer 调用 Main 读取 Dashboard 数据。

验收：

- 应用可启动。
- 应用可关闭并重启。
- SQLite 文件路径稳定。
- Renderer 能通过安全 IPC 读取数据。

### Phase 1：查词 + 生词本（1-2 周）

目标：完成单词沉淀能力。

任务：

- 准备小型本地词库。
- 实现查词页面。
- 实现手动添加单词。
- 实现添加到生词本。
- 实现生词本列表、搜索、编辑、删除。
- 实现标签和来源上下文。

验收：

- 可以查询本地词库存在的单词。
- 查不到时可以手动添加。
- 重复添加不会创建重复记录。
- 应用重启后生词仍存在。

### Phase 2：复习算法 + 每日复习（1-2 周）

目标：完成学习闭环。

任务：

- 实现到期词选择。
- 实现英->中选择题。
- 实现干扰项生成。
- 实现答题反馈。
- 实现简化 SM-2 更新。
- 实现复习总结。

验收：

- 可以完成一轮每日复习。
- 答题记录写入 `review_logs`。
- 答对/答错会改变 `next_review_at`。
- 选项不足时能降级处理。

### Phase 3：游戏反馈 MVP（1 周）

目标：让学习行为产生即时情绪反馈。

任务：

- 实现金币奖励。
- 实现连击系统。
- 实现每日目标与奖励。
- 实现连续学习天数。
- 实现宠物等级、经验、心情。
- 实现 Dashboard 宠物展示。

验收：

- 答题正确获得金币。
- 连击达到阈值触发奖励。
- 每日目标奖励每天只能领取一次。
- 宠物状态持久化。

### Phase 4：桌面能力增强（1-2 周）

目标：增强桌面使用体验。

任务：

- 实现全局快捷键查词。
- 实现迷你查词窗口。
- 实现剪贴板监听开关。
- 实现 Web Speech API 发音。
- 实现 CSV / JSON 导入导出。
- 完成基础打包配置。

验收：

- 快捷键可开启/关闭。
- 剪贴板监听默认关闭。
- 导出文件可重新导入。
- 打包后核心功能可运行。

### Phase 5：打磨与小范围试用（1-2 周）

目标：准备给自己或小范围用户真实使用。

任务：

- 修复核心 bug。
- 优化空状态和错误提示。
- 优化复习页键盘操作。
- 优化 Dashboard 信息密度。
- 补充基础测试。
- 整理 README 和使用说明。

验收：

- 连续使用 7 天不丢数据。
- 复习流程无明显阻塞。
- 能导出备份。
- 新用户可以在 5 分钟内理解主流程。

---

## 10. 后续版本规划

### V1.1：复习体验增强

- 中->英选择题。
- 听音选词。
- 语境填空。
- 错词强化。
- 最近 7 天趋势图。
- 更好的干扰项算法。

### V1.2：宠物与装饰增强

- 宠物外观阶段。
- 宠物台词库。
- 宠物房间或桌面角落展示。
- 金币消费：食物、装饰、主题。

### V1.3：农场轻量版

- 少量田地。
- 学习行为转化为浇水次数。
- 植物成熟后产出金币或装饰。
- 不做复杂稀有掉落。

### V1.4：爬塔模式

- 将每日复习包装为战斗关卡。
- 简化怪物 HP 和攻击逻辑。
- 答对造成伤害，答错受伤。
- 先做 10 层，而不是 100 层。

### V1.5：竞技场 AI 版

- 本地 AI 对手。
- 10 题抢答模拟。
- 段位只做本地分数。
- 不做联网匹配。

### V2.0：同步与多人能力

- 账号系统。
- 云同步。
- 局域网或在线对战。
- 排行榜。
- 赛季。

---

## 11. 风险与取舍

| 风险                   | 影响           | 对策                                   |
| ---------------------- | -------------- | -------------------------------------- |
| 功能范围再次膨胀       | MVP 延期       | 严格遵守必做/可选/延后范围             |
| 词库版权不清晰         | 无法发布       | 实现前确认许可证，先用小型自建词库     |
| 游戏化喧宾夺主         | 学习效率下降   | 游戏反馈轻量化，不打断复习流程         |
| Electron 打包复杂      | 发布受阻       | 早期验证打包，不到最后才处理           |
| SQLite schema 频繁变化 | 数据迁移麻烦   | 早期加简单 migration 机制              |
| 美术资源不足           | 界面缺少吸引力 | 先用统一占位风格，后续 AI 生成替换     |
| 干扰项质量低           | 复习体验差     | 先保证词性一致和基础可用，再做智能化   |
| 剪贴板监听引发隐私担忧 | 用户不信任     | 默认关闭，明确提示，只在用户允许时启用 |

### 11.1 关键取舍

- 选择桌面 MVP，而不是 Web MVP：因为最终核心场景包含文献阅读、快捷键和剪贴板。
- 选择 TypeScript 本地业务逻辑，而不是 FastAPI：因为单人开发要优先降低启动、打包和调试复杂度。
- 选择轻游戏化，而不是完整 RPG：因为第一目标是验证学习闭环。
- 选择 SQLite 本地存储，而不是云同步：因为第一版面向个人或小范围试用。

---

## 12. 测试与验收

### 12.1 查词测试

- 启动后能检测 `ECDICT/ecdict.csv` 并导入到 `dictionary_entries`。
- 输入 `de` 时能出现 `deep`、`depth`、`desperate` 等本地候选词和中文释义。
- 查询 ECDICT 存在的单词，结果包含音标和中文释义。
- 查询不存在的单词，在线查词启用时自动调用 Provider。
- DeepL 配置有效时，查询英文单词能返回中文释义。
- OpenAI-compatible 配置有效时，查询英文单词能返回结构化释义、音标和例句。
- 在线查询结果可一键加入生词本，且 `next_review_at` 为当前时间或更早。
- 在线查询失败或未配置时，允许手动添加。
- 添加单词后可在生词本看到。
- 重复添加同一单词时不创建重复记录。
- 添加单词奖励金币，但重复添加不奖励。

### 12.2 生词本测试

- 添加、编辑、删除、搜索单词。
- 按标签筛选。
- 保存和展示来源上下文。
- 应用重启后数据仍存在。
- 删除单词前出现确认。

### 12.3 复习测试

- 能生成每日复习题。
- 答对后更新复习间隔。
- 答错后降低复习间隔。
- 每题写入 `review_logs`。
- 选项不足时降级，不崩溃。
- 完成一轮复习后显示总结。

### 12.4 游戏化测试

- 答题正确获得金币。
- 连续答对触发连击奖励。
- 答错后连击清零。
- 每日目标完成后只发一次奖励。
- 宠物经验、等级、心情随学习行为变化。
- 重启应用后金币和宠物状态仍存在。

### 12.5 桌面能力测试

- Electron 应用可启动、关闭、重启。
- SQLite 数据文件路径稳定。
- 全局快捷键可开启/关闭。
- 剪贴板监听默认关闭。
- TTS 失败不会阻塞查词或复习。
- 打包后核心功能可运行。

### 12.6 验收结论标准

MVP 可发布试用的最低标准：

- 一个新用户可以完成“添加 5 个词 -> 复习 5 个词 -> 看到金币和宠物变化”。
- 连续使用 7 天不丢失数据。
- 没有阻断学习主流程的崩溃。
- 用户不配置任何 API key 也能使用核心功能。

---

## 附录 A：长期世界观保留

在“单词异世界”中，知识就是力量。每一个被记住的单词，都会转化为世界中的能量。用户是一位“词灵师”，通过掌握词汇来培养伙伴、探索区域、建设农场、挑战高塔，并最终与其他词灵师竞技。

长期玩法可以围绕以下方向展开：

- 宠物牧场：学习行为驱动宠物成长。
- 农场经营：复习次数转化为浇水和作物成长。
- 深渊之塔：复习题包装为战斗关卡。
- 竞技场：本地 AI 或局域网对战。
- 成就图鉴：记录学习里程碑。

这些设定是长期产品资产，但不进入 MVP 强制范围。

## 附录 B：竞品参考

| 产品           | 值得学习     | MVP 中的取舍               |
| -------------- | ------------ | -------------------------- |
| Anki           | 间隔重复强   | 学习算法借鉴，但 UI 更友好 |
| 墨墨背单词     | 复习节奏成熟 | 不做付费墙和复杂词库商业化 |
| 不背单词       | 语境体验好   | 保留来源上下文能力         |
| 百词斩         | 反馈轻松     | 不依赖大量图片素材         |
| 桌面宠物类应用 | 情绪陪伴强   | 宠物轻量接入学习反馈       |

## 附录 C：实现前待确认事项

- 本地词库来源和许可证。
- 是否使用 Ant Design，还是自建轻量组件。
- SQLite 库选择：`better-sqlite3` 或异步 `sqlite`。
- 是否第一版就做全局快捷键。
- 宠物第一版使用 AI 生成图片、CSS 图形，还是简单 Lottie。

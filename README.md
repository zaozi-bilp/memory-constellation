# dsh-memory-constellation

给 [DeepSeek Harness](https://github.com/deepseek-ai)（DSH）用的**跨会话长期记忆**插件：记忆存在本机一个 JSON 里，每一步对话都会按「关键词重叠 + 权重 + 遗忘曲线 + 一跳联想」挑出相关记忆注入上下文；左侧栏有一张可交互的星系图，每条记忆是一颗星，你可以改、删、钉住、连线。

> 一个 DSH 插件包：Host 半边（记忆库 + 5 个 `memory_*` 工具 + HTTP 数据口）+ Client 半边（左侧栏星系面板）。当前版本 **v11.0.0**。

---

## v11 里有什么

### 🧭 星座 · Constellations（`C`）
- 用 TF-IDF 向量 + 球形 k-means 自动把记忆按主题聚成最多 10 组星座，不需要你手动分类。
- 左侧「星座」抽屉列出每组名字、成员星数和摘要；点一组聚焦过去，点空白处回到整个银河。
- 可以给星座**改名**（写回本机 `clusters.json`，成员变化时自动迁移），也能一键重置。
- 星图上用加亮的星座弧线和小标签标出当前星座，成员星带光针。

### 🔭 回想 · Recall（`V`）
- 宿主记下每次召回：这一步的输入、直接命中的记忆、一跳扩散到的记忆、各自的激活得分与原因。
- 右侧「回想」抽屉实时显示**这一步到底点亮了哪些记忆**；星图同步画出激活弧线和得分标签。
- 回想历史只留在本机的 `recalls.json` 里，可以随时清空。

### 🧹 整理 · Tidy（`T`）
- 本地计算三类建议，**只给建议，不会自动改库**：
  - **合并**：足够相似的近似重复记忆，可以改一改再合并；每次合并前自动留备份，支持撤销上次合并。
  - **补线**：共享标签明显的两条记忆，一键补一条联想。
  - **休眠**：30 天没被想起且没钉住的星，可以降权让它安静，或者钉住。
- 所有写操作都要你点确认；整理从不自动删除任何记忆。左侧三个抽屉（索引 / 星座 / 整理）同一时间只开一个。

### 🌌 星系图本身
- 七条旋臂，按记忆类别分盘（事实 / 偏好 / 约定 / 事件 / 念头 / 刻痕 / 现在），臂内按时间从核心往外。
- 常驻计数：**今日被想起 / 冷星 / 孤岛**；孤岛视图 + 补线候选（按标签重合给出最多 3 个候选）。
- 召回命中时那颗星会闪一下（光环 + 星雨）；冷星变灰并慢慢外移；被想起会续命。
- 「观感」面板只调画面：盘面浓度、臂间填充、尘点颗粒；全部本机记忆，不改数据。
- 搜索 / 按类别筛选 / `I` 逐条索引 / `▶ 重播` 按日期点亮 / 导出、导入 JSON / 离线只读示例星图。

---

## 它解决什么

| 问题 | 这个插件的做法 |
|---|---|
| 换个会话就忘了之前说好的事 | 记忆落盘在本机，新会话照样能召回，不用重新交代背景 |
| 上下文塞满无关历史，烧 token | 每步只注入**相关**的记忆（关键词 + 标签 + 类别 + 一跳扩散），其余不动 |
| 记了一堆却不知道记了什么 | 左侧栏星系图：星=记忆、连线=关联，点星看全文，可搜索、可按类别筛、可回放时间；「星座」看主题结构，「回想」看每一步真正用到了什么 |
| 记忆只会越堆越多 | 每类有半衰期，被想起会续命，钉住则不衰减；「整理」给合并、补线、休眠建议，由你确认后执行 |
| 改不动、看不见 | 人和模型改的是同一份库；面板改完，模型下一步就按新的来 |

## 安装

要求：DSH 桌面版或 Web 版（带 Web GUI 的 profile）。目前通过 GitHub 源码安装，还没有发布到 npm。

```bash
git clone https://github.com/zaozi-bilp/memory-constellation.git
```

然后在 DSH 里用**插件管理器从本地目录安装**，目标指向 clone 下来的目录（会链接而不是复制，之后 `git pull` 即生效）。包内的 `cordis.patch.yml` 会插入 `memory-constellation` 一行，包名是 `dsh-memory-constellation`。

安装后左侧栏出现星图图标，面板标题旁显示版本号。升级时 `git pull` 后重启/重载 DSH 即可。

> 发布仓库里的种子记忆是 7 条通用示例，不含任何真实个人数据。你的记忆库默认存在 `~/.dsh/plugins/memory-constellation/memories.json`，**不会**进仓库，也不会上传。

## 用法

1. **先种几条**：点右上「?」→「导入示例」，会写入 7 条通用示例记忆（随时可删）；或者双击空白处种下第一颗星。
2. **让模型记**：直接说「记住：周五下午不排会」，模型会调 `memory_write`。
3. **让它想起来**：正常聊天即可；相关记忆会被自动注入，星图上对应的星会闪一下。也可以点名让它「用 memory-recall 搜一下……」。
4. **看它刚才想起了什么**：按 `V`（或点顶栏「回想」），右侧会列出这一步直接命中 / 一跳扩散的记忆、得分和原因。
5. **看懂主题**：按 `C` 打开「星座」，同一主题的星会聚成一组，可以聚焦、改名。
6. **人肉整理**：点星 → 改正文 / 权重 / 标签 / 类别 / 日期 → 保存；按住 `Shift` 从一颗星拖到另一颗拉一条连线；或按 `T` 看「整理」建议：合并重复、补线、让冷星休眠。
7. **看不下时可以藏**：顶栏「观感」调盘面 / 臂间 / 尘点；左侧抽屉互斥，`I` 索引、`C` 星座、`T` 整理、`V` 回想。

### 快捷键速查

| 按键 | 作用 |
|---|---|
| `I` / `C` / `T` / `V` | 开关 索引 / 星座 / 整理 / 回想 抽屉（左侧三个同时只开一个） |
| `↑` `↓` 或 `J` `K` | 逐条走完全部记忆 |
| `Enter` / `Del` | 重新对准选中的星 / 删除（最后一条受保护） |
| `+` `-` / 鼠标滚轮 | 缩放 |
| `Shift` + 拖动两颗星 | 建立联想连线 |
| 双击空白处 / 拖动星点 | 在那个日子新建记忆 / 改它的日期 |
| `Ctrl+Z` | 撤销面板里的上一步改动 |
| `▶ 重播` | 从第一天开始，按日期一颗一颗点亮 |

## 工具（给模型）

| 工具 | 作用 |
|---|---|
| `memory_write` | 写入或更新一条记忆（文本、类别、标签、权重、钉住等） |
| `memory_recall` | 主动按查询召回记忆并返回匹配项 |
| `memory_forget` | 删除一条记忆 |
| `memory_link` | 在两条记忆之间建立/调整联想 |
| `memory_status` | 查看记忆库规模、分类与健康状态 |

## 记忆层怎么算

- **存储**：`~/.dsh/plugins/memory-constellation/memories.json`（纯本地，不上传）；`$DSH_HOME` 存在时用 `$DSH_HOME/plugins/memory-constellation/`。辅助文件 `recalls.json`（回想日志）、`clusters.json`（星座改名）、`merges.json`（合并备份）放在同一目录。
- **衰减半衰期**：`fact` 180 天 / `pref` 365 / `commit` 120 / `event` 60 / `mind` 45 / `scar` 3650 / `now` 30；`pinned` 不衰减。
- **召回**：关键词重叠（英文词 + 中文二元切分）+ 标签 + 类别权重 + 遗忘曲线 + 一跳联想扩散，按激活度取前 N 条注入。
- **续命**：被召回一次就刷新 `lastUsedAt` 并 `uses++`，所以「越用越重要、闲聊慢慢淡出」是算出来的。
- **人机同库**：面板和模型工具读写同一份数据，你在面板里改完，模型下一步就按新的来。

## 数据结构

```jsonc
{
  "memories": [
    {
      "id": "m...",           // 唯一 id
      "text": "一句话记忆",
      "kind": "fact",         // fact|pref|commit|event|mind|scar|now
      "tags": ["标签"],
      "weight": 0.7,          // 0.05–1，越重越容易被想起
      "pinned": false,        // 钉住则永不衰减
      "createdAt": 1767225600000,
      "uses": 3,              // 被想起次数
      "lastUsedAt": 1767312000000,
      "links": [{ "to": "m...", "s": 0.5 }]
    }
  ]
}
```

`recalls.json`、`clusters.json`、`merges.json` 都是插件自己管理的派生数据；删掉最多丢掉回想历史 / 星座改名 / 合并撤销点，不会动到记忆本身。

## Host HTTP 接口

面板通过同源请求访问宿主（路由带同源校验），诊断时也可以直接看：

- `GET /memory-constellation/state` —— 记忆、统计、类别、星座快照
- `GET /memory-constellation/recalls?since=<timestamp>` —— 回想日志
- `GET /memory-constellation/tidy` —— 整理建议
- `POST /memory-constellation/{write,delete,link,unlink,clusters,merge,undo-merge,recall-clear,replace,seed}` —— 面板用的写入口

## 已知限制

- 召回是**词面 + 标签**匹配加一跳扩散，不是稠密向量检索：同义改写得靠标签补。星座分组用的是 TF-IDF 聚类，只用于可视化理解，不参与注入打分。
- 「今日被想起」统计的是 `lastUsedAt` 落在今天，等于「今天被注入过」。
- 星图是 Canvas 2D 逐点绘制，尘点数量大；极低端显卡上 60fps 可能不稳。
- 只在 Windows + DSH 桌面版的 Web GUI 上实测过。
- 摘要与召回质量取决于你当时的模型和记忆写法；插件不替你编造记忆。

## 开发

- `index.js`：Host 半边。`export function apply(ctx)`，注册 `webServer` 前缀路由 `/memory-constellation/*`，并在插件卸载/重载时注销这些路由。
- `client.js`：Client 半边。`window.__ModuleLoader__.load({ id, factory })`，把面板注册进 `main` 与 `sidebar.panellist`，无构建步骤。
- 修改 `index.js` / `client.js` 后重启或重载插件即可；发包前建议先 `node --check index.js && node --check client.js`。
- 调试：打开 `http://127.0.0.1:<gui>/memory-constellation/state` 直接看宿主侧状态。
- 仓库里的示例记忆仅用于演示：Host 的 `SEED_MEMORIES` 在 `index.js` 末尾，Client 的离线只读示例在 `client.js` 的 `SEED_NODES` / `SEED_LINKS`。

## 许可

MIT，见 [LICENSE](LICENSE)。

---

# English

**dsh-memory-constellation** is a plugin for DeepSeek Harness (DSH) that gives the agent cross-session long-term memory: a local JSON store, five `memory_*` tools, per-step relevance injection (keyword overlap + tags + weight + forgetting curve + one-hop spreading activation), and an interactive galaxy panel in the left sidebar where every memory is a star you can edit, pin, link or delete.

**v11.0.0 adds three views on the same store:**

- **Constellations (`C`)** — TF-IDF + spherical k-means groups memories into up to 10 topic constellations; focus, rename or reset them from the left drawer.
- **Recall (`V`)** — the host logs every recall (query, direct hits, one-hop spread, scores and reasons); the right drawer and the galaxy arcs show exactly which memories this step lit up.
- **Tidy (`T`)** — local suggestions only: merge near-duplicates (with backup and undo), link obvious neighbours, and quiet cold stars. Nothing is written or deleted without your confirmation.

Memory lives at `~/.dsh/plugins/memory-constellation/memories.json` and never leaves your machine. Clone the repository, install this directory through the DSH plugin manager (linked, not copied), then open the Constellation icon in the left sidebar. Only generic sample memories ship with the repo.

MIT licensed.

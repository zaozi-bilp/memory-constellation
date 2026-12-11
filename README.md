# dsh-memory-constellation

给 [DeepSeek Harness](https://github.com/deepseek-ai)（DSH）用的**跨会话长期记忆**插件：记忆存在本机一个 JSON 里，每一步对话都会按「关键词重叠 + 权重 + 遗忘曲线 + 一跳联想」挑出相关记忆注入上下文；左侧栏有一张可交互的星系图，每条记忆是一颗星，你可以改、删、钉住、连线。

> 一个 DSH 插件包：Host 半边（记忆库 + 5 个 `memory_*` 工具 + HTTP 数据口）+ Client 半边（左侧栏星系面板）。

---

## 它解决什么

| 问题 | 这个插件的做法 |
|---|---|
| 换个会话就忘了之前说好的事 | 记忆落盘在本机，新会话照样能召回，不用重新交代背景 |
| 上下文塞满无关历史，烧 token | 每步只注入**相关**的记忆（关键词 + 标签 + 类别 + 一跳扩散），其余不动 |
| 记了一堆却不知道记了什么 | 左侧栏星系图：星=记忆、连线=关联，点星看全文，可搜索、可按类别筛、可回放时间 |
| 记忆只会越堆越多 | 每类有半衰期，被想起会续命，钉住则不衰减；冷星会灰化并外移，孤岛可一键补连线 |

## 功能

**记忆层（Host）**
- 存储：`~/.dsh/plugins/memory-constellation/memories.json`（纯本地，不上传）
- 衰减：`fact` 180 天 / `pref` 365 / `commit` 120 / `event` 60 / `mind` 45 / `scar` 3650 / `now` 30（半衰期），`pinned` 不衰减
- 召回：关键词重叠 + 标签 + 类别权重 + 遗忘曲线 + 一跳联想扩散，按激活度取前 N 条注入
- 工具：`memory_write` / `memory_recall` / `memory_forget` / `memory_link` / `memory_status`
- 人也能改：面板改的是同一份库，模型下一步就按你改的来

**星图层（Client）**
- 六条旋臂，类别分盘；臂内按时间从核心往外
- 常驻计数：今日被想起 / 冷星 / 孤岛
- 孤岛视图 + 补连线建议（按标签重合给出 3 个候选，点一下就写进库）
- 召回命中时那颗星会闪一下（光环 + 星雨）
- 面板旋钮：盘面浓淡（0.7/1/1.4）、臂间填充（1/1.8/2.6）
- 交互：点星看详情 → 点空白取消选中 → 点下一颗；Esc 三级退让；`↑↓/JK` 逐条、`I` 索引、`+/-` 缩放

## 安装

要求：DSH 桌面版或 Web 版（带 Web GUI 的 profile）。

**方式一：插件管理器（推荐）**

```bash
git clone https://github.com/<you>/memory-constellation.git
```

然后在 DSH 里用插件管理器从**本地目录**安装，目标指向 clone 下来的目录（会链接而不是复制，之后 `git pull` 即生效）。

**方式二：直接放进 profile 的依赖**

```bash
cd ~/.dsh/profiles/<profile>
pnpm add /绝对路径/memory-constellation
```

再在 `cordis.patch.yml` 里保留本包自带的 patch 行（包内 `cordis.patch.yml` 会插一行 `id: memory-constellation`）。

安装后左侧栏出现星图图标，面板标题旁显示版本号。

## 用法

1. **先种几条**：点右上「?」→「导入示例」，会写入 7 条通用示例记忆（随时可删）。
2. **让模型记**：直接说「记住：周五下午不排会」，模型会调 `memory_write`。
3. **让它想起来**：正常聊天即可；相关记忆会被自动注入，星图上对应的星会闪一下。
4. **人肉整理**：点星 → 改正文/权重/标签 → 保存；或 Shift+拖两颗星之间拉一条连线；或点「孤岛」给孤立记忆补线。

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

## 已知限制

- 召回是**词面 + 标签**匹配，不是向量检索：同义改写得靠标签补。
- 「今日被想起」统计的是 `lastUsedAt` 落在今天，等于「今天被注入过」。
- 星图是 Canvas 2D 逐点绘制，尘点约 6 万；极低端显卡上 60fps 可能不稳。
- 只在 Windows + DSH 桌面版的 Web GUI 上实测过。

## 开发

- `index.js`：Host 半边。`export function apply(ctx)`，注册 `webServer` 前缀路由 `/memory-constellation/*`。
- `client.js`：Client 半边。`window.__ModuleLoader__.load({ id, factory })`，把面板注册进 `main` 与 `sidebar.panellist`。
- 调试：`GET http://127.0.0.1:<gui>/memory-constellation/state` 直接看宿主侧状态。

## 许可

MIT，见 [LICENSE](LICENSE)。

---

# English

**dsh-memory-constellation** is a plugin for DeepSeek Harness that gives the agent cross-session long-term memory with a local JSON store, five `memory_*` tools, per-step relevance injection (keyword overlap + weight + forgetting curve + one-hop spreading activation), and an interactive galaxy panel in the left sidebar where every memory is a star you can edit, pin, link or delete.

Install by cloning and installing the package directory through the DSH plugin manager, then open the constellation icon in the left sidebar. Memory lives at `~/.dsh/plugins/memory-constellation/memories.json` and never leaves your machine.

MIT licensed.

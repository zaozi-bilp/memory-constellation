/**
 * Client half of the Memory Constellation bundle — v2.
 *
 * A left-sidebar entry (`sidebar.panellist`) and the panel it opens (`main`),
 * sharing one id. The panel is an editable, persistent star map:
 *
 *   • 星是可编辑的对象：新建 / 改标题、日期、类别、引语、注解、标签、重量 / 删除
 *   • 记忆是可连的：Shift+拖动两颗星之间拉一条新连线，连线带强度
 *   • 时间是可回放的：滑杆或 ▶ 重播，星星会在各自那一天被点亮
 *   • 找得到：搜索、按类别筛掉、沿时间方向键跳、选中后预览两颗星之间的记忆链
 *   • 活得下来：写入 localStorage，可导出 / 导入 / 重置为初始星图，支持 Ctrl+Z 撤销
 *
 * Artwork is canvas; chrome around it uses host theme tokens.
 */
window.__ModuleLoader__.load({
  id: '@local/memory-constellation',
  factory(require) {
    'use strict';

    const React = require('react');
    const h = React.createElement;

    const BUILD = 'v11.0.0';
    const NS = 'memory-constellation';
    const PANEL_ID = 'memory-constellation';
    const STORE_KEY = 'dsh-memory-constellation/v2';
    const INDEX_KEY = 'dsh-memory-constellation/index';
    const LEFT_KEY = 'dsh-memory-constellation/left';
    const RECALL_KEY = 'dsh-memory-constellation/recall';
    const LOOK_KEY = 'dsh-memory-constellation/look';
    const CLUSTER_INTRO_KEY = 'dsh-memory-constellation/seen-clusters';
    const DENSITY_KEY = 'dsh-memory-constellation/density';
    const DENSITY_STEPS = [0.7, 1, 1.4];
    const GAP_KEY = 'dsh-memory-constellation/gapfill';
    const GAP_STEPS = [1, 1.8, 2.6];
    const DUST_KEY = 'dsh-memory-constellation/dustgain';
    const DUST_STEPS = [0.72, 1, 1.3];
    const DAY = 86400000;
    /** 和宿主 index.js 的 HALF_LIFE 保持同一口径（天）。 */
    const HALF_LIFE = { fact: 180, pref: 365, commit: 120, event: 60, mind: 45, scar: 3650, now: 30 };

    /* ═══════════════════════════════════════════════════════════
       Text
       ═══════════════════════════════════════════════════════════ */

    const ZH = {
      label: '记忆星图',
      'panel.title': '记忆星图',
      'panel.subtitle': 'MEMORY CONSTELLATION',
      'panel.summary': '跨会话长期记忆 · 可编辑 · 会衰减 · 会联想',
      'unit.stars': '条记忆',
      'unit.links': '条联想',
      'action.replay': '▶ 重播',
      'action.pause': '❚❚ 暂停',
      'action.fit': '全览',
      'action.new': '＋ 新星',
      'action.help': '?',
      'action.index': '☰ 索引',
      'action.indexOff': '☰',
      'action.zoomIn': '＋',
      'action.zoomOut': '－',
      'action.prev': '上一条',
      'action.next': '下一条',
      'index.title': '逐 条',
      'index.sub': 'MEMORY INDEX',
      'index.hint': '点一行就飞过去；↑ ↓ 一条一条走；左键拖空白左右挪',
      'index.count': '条',
      'index.empty': '这个条件下没有记忆。换个词，或者把类别点回来。',
      'use.today': '今日',
      'use.cold': '冷星',
      'use.iso': '孤岛',
      'use.isoHint': '只看一条连线都没有的星，点一颗就能给它补线',
      'detailToggle.label': '详情',
      'detailToggle.hint': '显示 / 收起详情卡；收起后选中的星和它的连线仍然亮着，方便看关联',
      'detailToggle.pick': '先点一颗星，再决定要不要看详情',
      'use.linkHint': '给它补一条连线：',
      'detail.more': '展开全文',
      'detail.less': '收起',
      'density.low': '淡',
      'density.mid': '中',
      'density.high': '浓',
      'use.density': '盘面',
      'use.gap': '臂间',
      'gap.hint': '臂间填充：只调"缝里的尘"，不动旋臂。觉得臂间空了调浓，觉得臂被糊了调淡',
      'use.dust': '尘点',
      'dust.soft': '柔',
      'dust.mid': '中',
      'dust.hard': '实',
      'dust.hint': '尘点颗粒：实=更亮更硬（一颗颗分得清），柔=更暗更融（更像雾）。觉得棉絮就往实调',
      'density.hint': '盘面浓度（辉光 + 薄雾）：觉得臂间太空就调浓，觉得臂糊了就调淡',
      'new.title': '新的记忆',
      'new.date': '今天',
      'search.placeholder': '搜索记忆 / 标签…',
      'kind.fact': '事实',
      'kind.pref': '偏好',
      'kind.commit': '约定',
      'kind.event': '事件',
      'kind.mind': '念头',
      'kind.scar': '刻痕',
      'kind.now': '现在',
      'detail.connected': '连 着',
      'detail.close': '关闭',
      'detail.edit': '编辑',
      'detail.delete': '删除',
      'detail.save': '保存',
      'detail.cancel': '取消',
      'detail.text': '这条记忆',
      'detail.pin': '钉住（不再衰减）',
      'detail.pinned': '钉住',
      'detail.uses': '被想起',
      'detail.tags': '标签',
      'detail.weight': '重量',
      'detail.date': '日子',
      'detail.kind': '类别',
      'detail.emptyQuote': '（没有留下原话）',
      'detail.linkHint': '按住 Shift，从这颗星拖到另一颗，拉一条新的连线。',
      'detail.chain': '记忆链',
      'detail.unlink': '断开',
      'timeline.today': '今天',
      'toast.created': '多了一颗星，写点什么',
      'toast.linked': '连线已拉好',
      'toast.deleted': '那颗星被摘掉了',
      'toast.saved': '记下了',
      'toast.undo': '退回去了',
      'toast.exported': '已导出 JSON',
      'toast.imported': '记忆库已替换',
      'toast.refreshed': '已刷新',
      'toast.seeded': '示例记忆已导入',
      'toast.noPath': '这两颗星之间没有路',
      'toast.guard': '最后一条别删，那是现在',
      'conn.loading': '正在连宿主记忆库…',
      'offline.banner': '宿主记忆库未启动，现在看到的是示例星图（只读）',
      'offline.readonly': '只读：宿主记忆库没连上',
      'empty.title': '这里还是空的',
      'empty.hint': '双击空白处种第一颗星，或者先导入示例',
      'help.title': '怎么玩',
      'help.k1': '悬停：看这条记忆；点一下：展开它。',
      'help.k2': '左键拖空白：整片星空跟着手走（左右 / 上下平移）；右键或 Shift+拖：绕着星空转；滚轮 / 双指：推近拉远；← →（或 A D）、W S：键盘平移。',
      'help.k3': '双击空白处：在那个日子种一条新记忆；拖星点：改它的日期。',
      'help.k4': 'Shift + 从一颗星拖到另一颗：把两条记忆连起来（联想）。',
      'help.k5': '↑ ↓（或 J K）：一条一条走完全部记忆；Enter：重新对准；Del：删掉。',
      'help.k6': '选中一条、把鼠标移到另一条：中间那条记忆链会亮起来。',
      'help.k7': '顶部搜索框：只留匹配的星；左下角类别：点一下筛掉一类。I 开关左侧逐条索引。',
      'help.k8': '▶ 重播：从第一天开始，按日期一颗一颗点亮。',
      'help.k9': '你在这里改的，就是模型下一次会想起的东西——同一份库。',
      'help.data': '这份记忆存在宿主的一个 JSON 里',
      'help.seed': '导入示例',
      'help.export': '导出',
      'help.import': '导入',
      'help.reset': '刷新',
      'help.close': '知道了',
      'intro.title': '记忆星图',
      'intro.sub': 'MEMORY CONSTELLATION',
      'intro.l1': '这不是仪表盘，是我记得的东西。',
      'intro.l2': '每一颗星是一条记忆，越往右越近；淡的那些快被忘掉了。',
      'intro.l3': '它和模型下一句话用的记忆，是同一份库。',
      'intro.enter': '进 入',
      'tool.index': '索引',
      'tool.clusters': '星座',
      'tool.tidy': '整理',
      'tool.recall': '回想',
      'tool.look': '观感',
      'tool.detail': '详情',
      'tool.iso': '孤岛',
      'tool.replay': '▶ 重播',
      'tool.pause': '❚❚ 暂停',
      'tool.new': '＋ 新星',
      'tool.fit': '全览',
      'look.title': '观感',
      'look.note': '只调画面，不动记忆。',
      'look.density': '盘面',
      'look.gap': '臂间',
      'look.dust': '尘点',
      'filter.hint': '点一下只看这类；再点一下恢复',
      'clusters.title': '星 座',
      'clusters.sub': 'CONSTELLATIONS',
      'clusters.groups': '组',
      'clusters.stars': '星',
      'clusters.hint': '同一主题的星，聚成一组；点一下聚焦，点空白处回到整个银河。',
      'clusters.allSky': '整个银河',
      'clusters.empty': '还没有攒出星座。',
      'clusters.recent': '最近',
      'clusters.rename': '改名',
      'clusters.save': '保存',
      'clusters.cancel': '取消',
      'clusters.namePlaceholder': '星座名字',
      'clusters.renamed': '星座已改名',
      'clusters.focus': '聚焦这组',
      'clusters.members': '组里的星',
      'clusters.all': '全部星座',
      'clusters.moreBefore': '还有 ',
      'clusters.moreAfter': ' 颗 · 点一颗星看它的原文',
      'clusters.countAt': '最近更新 ',
      'mode.cluster': '当前星座',
      'mode.tidy': '整理模式',
      'mode.tidyHint': '只建议，不动手',
      'mode.tidyHint2': '点「合并 / 连线」才写入',
      'recall.title': '回 想',
      'recall.sub': 'RECALL',
      'recall.live': 'LIVE',
      'recall.hint': '我每次开口前，都会拿你这句话去唤醒记忆。亮起来的那几条，就是这一步真正被我想起来的。',
      'recall.query': '这一步的输入',
      'recall.hits': '本次点亮',
      'recall.unit': '条',
      'recall.sort': '按激活强度',
      'recall.direct': '直接命中',
      'recall.spread': '一跳扩散',
      'recall.both': '命中+扩散',
      'recall.match': '匹配',
      'recall.via': '经',
      'recall.nearBefore': '还有 ',
      'recall.nearMid': ' 条接近门槛（',
      'recall.nearAfter': '）',
      'recall.history': '最近的回想起',
      'recall.localOnly': '只留在本机',
      'recall.clear': '清空',
      'recall.empty': '还没有回想记录。和我说句话，这里会亮起我想到的记忆。',
      'recall.emptyHits': '这一步没有命中任何记忆。',
      'recall.tool': '工具召回',
      'recall.auto': '自动召回',
      'recall.cleared': '回想记录已清空',
      'mode.recall': '正在回想',
      'mode.recallLit': '条被点亮',
      'recall.toggleTitle': '看这一步点亮了哪些记忆',
      'tidy.title': '整 理',
      'tidy.sub': 'TIDY',
      'tidy.suggestions': '条建议',
      'tidy.merge': '合并',
      'tidy.link': '补线',
      'tidy.sleep': '休眠',
      'tidy.summary': '把重复的合掉、把该连的补上、让冷掉的安静下来。',
      'tidy.similar': '相似度',
      'tidy.suggest': '建议',
      'tidy.mergeBtn': '合并',
      'tidy.editBtn': '改一改',
      'tidy.skipBtn': '跳过',
      'tidy.cancel': '取消',
      'tidy.saveMerge': '保存并合并',
      'tidy.linkBtn': '连线',
      'tidy.shared': '共享标签',
      'tidy.linkWhy': '共享标签：',
      'tidy.sleepEmpty': '没有需要休眠的记忆。',
      'tidy.sleepHint': '30 天没被想起、且没钉住的星会变灰、慢慢往外移。它们没有消失，只是不再抢注意力。',
      'tidy.weaken': '降权',
      'tidy.pin': '钉住',
      'tidy.pinned': '已钉住',
      'tidy.weakened': '已降权',
      'tidy.lastUsed': '上次想起',
      'tidy.neverUsed': '还没想起过',
      'tidy.daysAgoBefore': '休眠 ',
      'tidy.daysAgoAfter': ' 天',
      'tidy.policyTitle': '整理只做三件事',
      'tidy.policy': '合并重复的 · 补线语义相邻的 · 休眠 30 天没被想起的。不动钉住的星；删除永远由你亲手点。每次合并前自动留一份备份。',
      'tidy.footer': '全部在本机计算 · 未自动修改任何记忆',
      'tidy.undo': '撤销上次合并',
      'tidy.undoTitle': '上次合并：',
      'tidy.merged': '已合并，可撤销',
      'tidy.undone': '已撤销合并',
      'tidy.noMerge': '没有足够相似的记忆可以合并。',
      'tidy.noLink': '没有明显的补线候选。',
      'tidy.loading': '正在算…',
      'tidy.end': '已经到底了。',
      'tidy.dormant': '休眠中',
      'health.halfLife': '半衰期',
      'health.days': '天',
      'health.today': '今天',
      'health.after': '天后',
      'health.weight': '权重',
      'health.lastUsed': '上次想起',
      'health.never': '还没想起过',
      'health.pin': '钉住',
      'health.unpin': '取消钉住',
      'health.weaken': '降权',
      'health.open': '看原条',
      'health.pinnedTag': '已钉住',
      'health.notPinned': '未钉住',
      'health.noDecay': '不衰减',
      'help.k10': 'C 开关星座抽屉，T 开关整理抽屉，V 开关右侧回想。左侧三个抽屉同一时间只开一个。',
      'help.k11': '回想记录只留在本机的 recalls.json，可随时清空；整理只给建议，不自动删除。',
    };

    const EN = {
      label: 'Memory Constellation',
      'panel.title': 'Memory Constellation',
      'panel.subtitle': 'MEMORY CONSTELLATION',
      'panel.summary': 'Cross-session memory · editable · decaying · associative',
      'unit.stars': 'memories',
      'unit.links': 'links',
      'action.replay': '▶ Replay',
      'action.pause': '❚❚ Pause',
      'action.fit': 'Fit',
      'action.new': '+ Star',
      'action.help': '?',
      'action.index': '☰ Index',
      'action.indexOff': '☰',
      'action.zoomIn': '+',
      'action.zoomOut': '−',
      'action.prev': 'Previous',
      'action.next': 'Next',
      'index.title': 'O N E  B Y  O N E',
      'index.sub': 'MEMORY INDEX',
      'index.hint': 'Click a row to fly there; ↑ ↓ steps through; drag empty space to pan',
      'index.count': 'items',
      'index.empty': 'Nothing matches. Try another word, or bring a kind back.',
      'use.today': 'today',
      'use.cold': 'cold',
      'use.iso': 'islands',
      'use.isoHint': 'Show only stars with no link; pick one to attach a link',
      'detailToggle.label': 'info',
      'detailToggle.hint': 'Show or hide the detail card; the selected star keeps its links lit',
      'detailToggle.pick': 'Pick a star first',
      'use.linkHint': 'Link it to:',
      'detail.more': 'Show all',
      'detail.less': 'Collapse',
      'density.low': 'sparse',
      'density.mid': 'medium',
      'density.high': 'dense',
      'use.density': 'disc',
      'use.gap': 'gaps',
      'gap.hint': 'Gap fill: only the dust between arms, never the arms themselves',
      'use.dust': 'grain',
      'dust.soft': 'soft',
      'dust.mid': 'mid',
      'dust.hard': 'hard',
      'dust.hint': 'Dust grain: harder = brighter separated grains, softer = dimmer and blended. Turn it harder if it looks cottony',
      'density.hint': 'Disc density (glow + haze): raise it if the space between arms feels empty, lower it if arms go mushy',
      'new.title': 'New memory',
      'new.date': 'Today',
      'search.placeholder': 'Search memories / tags…',
      'kind.fact': 'Facts',
      'kind.pref': 'Preferences',
      'kind.commit': 'Commitments',
      'kind.event': 'Events',
      'kind.mind': 'Thoughts',
      'kind.scar': 'Scars',
      'kind.now': 'Now',
      'detail.connected': 'Connected',
      'detail.close': 'Close',
      'detail.edit': 'Edit',
      'detail.delete': 'Delete',
      'detail.save': 'Save',
      'detail.cancel': 'Cancel',
      'detail.text': 'This memory',
      'detail.pin': 'Pinned (never decays)',
      'detail.pinned': 'pinned',
      'detail.uses': 'recalled',
      'detail.tags': 'Tags',
      'detail.weight': 'Weight',
      'detail.date': 'Date',
      'detail.kind': 'Kind',
      'detail.emptyQuote': '(nothing recorded)',
      'detail.linkHint': 'Hold Shift and drag from this star to another to draw a link.',
      'detail.chain': 'Memory chain',
      'detail.unlink': 'Cut',
      'timeline.today': 'Today',
      'toast.created': 'A new star — write something',
      'toast.linked': 'Link drawn',
      'toast.deleted': 'That star is gone',
      'toast.saved': 'Saved',
      'toast.undo': 'Undone',
      'toast.exported': 'JSON exported',
      'toast.imported': 'Memory store replaced',
      'toast.refreshed': 'Refreshed',
      'toast.seeded': 'Example memories imported',
      'toast.noPath': 'No path between these two',
      'toast.guard': 'Keep the last one — that is now',
      'conn.loading': 'Connecting to the host memory store…',
      'offline.banner': 'Host memory store is not running — showing the example map (read-only)',
      'offline.readonly': 'Read-only: host memory store is not connected',
      'empty.title': 'Nothing here yet',
      'empty.hint': 'Double-click empty space to plant the first star, or import the examples',
      'help.title': 'How it works',
      'help.k1': 'Hover a star for the memory; click to open it.',
      'help.k2': 'Drag empty space with the left button: the whole sky follows your hand (pan). Right-drag or Shift+drag: orbit. Wheel or pinch: dolly. ← → (A D) and W S: keyboard pan.',
      'help.k3': 'Double-click empty space: plant a memory on that day. Drag a star: move its date.',
      'help.k4': 'Shift + drag from one star to another: link two memories.',
      'help.k5': 'Selected: ↑ ↓ (or J K) walk every memory one by one, ← → hop along time, Enter re-centers, Del removes.',
      'help.k6': 'Select one star, hover another: the chain between them lights up.',
      'help.k7': 'Search keeps only matches; kind chips at bottom-left hide a kind. I toggles the index.',
      'help.k8': 'Replay ignites every memory on its own day, from the first day.',
      'help.k9': 'What you change here is what the model recalls next time — one store.',
      'help.data': 'Memories live in one JSON file on the host',
      'help.seed': 'Seed',
      'help.export': 'Export',
      'help.import': 'Import',
      'help.reset': 'Refresh',
      'help.close': 'Got it',
      'intro.title': 'Memory Constellation',
      'intro.sub': 'MEMORY CONSTELLATION',
      'intro.l1': 'This is not a dashboard. It is what I remember.',
      'intro.l2': 'Each star is one memory; nearer to the right, dimmer means fading.',
      'intro.l3': 'It is the same store the model recalls from next turn.',
      'intro.enter': 'Enter',
      'tool.index': 'Index',
      'tool.clusters': 'Clusters',
      'tool.tidy': 'Tidy',
      'tool.recall': 'Recall',
      'tool.look': 'Look',
      'tool.detail': 'Details',
      'tool.iso': 'Islands',
      'tool.replay': '▶ Replay',
      'tool.pause': '❚❚ Pause',
      'tool.new': '+ Star',
      'tool.fit': 'Fit',
      'look.title': 'Look',
      'look.note': 'Only the visuals — never the memories.',
      'look.density': 'Disc',
      'look.gap': 'Gaps',
      'look.dust': 'Grain',
      'filter.hint': 'Click to show only these; click again to restore',
      'clusters.title': 'C O N S T E L L A T I O N S',
      'clusters.sub': 'CONSTELLATIONS',
      'clusters.groups': 'groups',
      'clusters.stars': 'stars',
      'clusters.hint': 'Stars on the same theme are grouped together; click to focus, click empty space to return to the whole galaxy.',
      'clusters.allSky': 'Whole galaxy',
      'clusters.empty': 'No constellations yet.',
      'clusters.recent': 'updated',
      'clusters.rename': 'Rename',
      'clusters.save': 'Save',
      'clusters.cancel': 'Cancel',
      'clusters.namePlaceholder': 'Constellation name',
      'clusters.renamed': 'Constellation renamed',
      'clusters.focus': 'Focus group',
      'clusters.members': 'Stars in this group',
      'clusters.all': 'All constellations',
      'clusters.moreBefore': 'and ',
      'clusters.moreAfter': ' more · click a star to read it',
      'clusters.countAt': 'updated ',
      'mode.cluster': 'Constellation',
      'mode.tidy': 'Tidy mode',
      'mode.tidyHint': 'Suggestions only',
      'mode.tidyHint2': 'Writes only when you confirm',
      'recall.title': 'R E C A L L',
      'recall.sub': 'RECALL',
      'recall.live': 'LIVE',
      'recall.hint': 'Before I answer, I use your message to wake memories. The lit stars are what this step recalls.',
      'recall.query': 'This step’s input',
      'recall.hits': 'Recalled now',
      'recall.unit': 'items',
      'recall.sort': 'by activation',
      'recall.direct': 'direct',
      'recall.spread': 'one-hop',
      'recall.both': 'direct+spread',
      'recall.match': 'matched',
      'recall.via': 'via',
      'recall.nearBefore': '',
      'recall.nearMid': ' more near the threshold (',
      'recall.nearAfter': ')',
      'recall.history': 'Recent recalls',
      'recall.localOnly': 'stays local',
      'recall.clear': 'Clear',
      'recall.empty': 'No recalls yet. Say something and the memories I wake will light up here.',
      'recall.emptyHits': 'Nothing was recalled this step.',
      'recall.tool': 'tool recall',
      'recall.auto': 'auto recall',
      'recall.cleared': 'Recall log cleared',
      'mode.recall': 'Recalling',
      'mode.recallLit': 'lit',
      'recall.toggleTitle': 'See which memories this step woke',
      'tidy.title': 'T I D Y',
      'tidy.sub': 'TIDY',
      'tidy.suggestions': 'suggestions',
      'tidy.merge': 'Merge',
      'tidy.link': 'Link',
      'tidy.sleep': 'Sleep',
      'tidy.summary': 'Merge near-duplicates, add missing links, let cold stars rest.',
      'tidy.similar': 'similarity',
      'tidy.suggest': 'Suggestion',
      'tidy.mergeBtn': 'Merge',
      'tidy.editBtn': 'Edit',
      'tidy.skipBtn': 'Skip',
      'tidy.cancel': 'Cancel',
      'tidy.saveMerge': 'Save & merge',
      'tidy.linkBtn': 'Link',
      'tidy.shared': 'shared tags',
      'tidy.linkWhy': 'Shared tags: ',
      'tidy.sleepEmpty': 'Nothing needs to sleep.',
      'tidy.sleepHint': 'Stars unseen for 30 days and not pinned fade and drift out. They are still here, just quieter.',
      'tidy.weaken': 'Weaken',
      'tidy.pin': 'Pin',
      'tidy.pinned': 'Pinned',
      'tidy.weakened': 'Weakened',
      'tidy.lastUsed': 'last used',
      'tidy.neverUsed': 'never used',
      'tidy.daysAgoBefore': 'dormant ',
      'tidy.daysAgoAfter': 'd',
      'tidy.policyTitle': 'Tidy only does three things',
      'tidy.policy': 'Merge near-duplicates, link neighbours, rest cold stars. Pinned stars stay untouched; deletion is always yours. Every merge keeps a backup.',
      'tidy.footer': 'Computed locally · nothing changes without you',
      'tidy.undo': 'Undo last merge',
      'tidy.undoTitle': 'Last merge: ',
      'tidy.merged': 'Merged — you can undo',
      'tidy.undone': 'Merge undone',
      'tidy.noMerge': 'No near-duplicate memories right now.',
      'tidy.noLink': 'No obvious link candidates.',
      'tidy.loading': 'Working…',
      'tidy.end': 'That’s all.',
      'tidy.dormant': 'dormant',
      'health.halfLife': 'half-life',
      'health.days': 'days',
      'health.today': 'today',
      'health.after': 'later',
      'health.weight': 'weight',
      'health.lastUsed': 'last used',
      'health.never': 'never used',
      'health.pin': 'Pin',
      'health.unpin': 'Unpin',
      'health.weaken': 'Weaken',
      'health.open': 'Open',
      'health.pinnedTag': 'pinned',
      'health.notPinned': 'not pinned',
      'health.noDecay': 'never decays',
      'help.k10': 'C toggles constellations, T toggles tidy, V toggles recall. Only one left drawer opens at a time.',
      'help.k11': 'Recall history stays in local recalls.json and can be cleared; tidy never deletes on its own.',
    };

    /* ═══════════════════════════════════════════════════════════
       Seed constellation
       ═══════════════════════════════════════════════════════════ */

    const KIND = {
      fact: { c: '#7fe3ff' },
      pref: { c: '#ffbe7a' },
      commit: { c: '#9aa8ff' },
      event: { c: '#c7a6ff' },
      mind: { c: '#7bffcf' },
      scar: { c: '#ff6b81' },
      now: { c: '#ffffff' },
    };
    const KIND_ORDER = ['fact', 'pref', 'commit', 'event', 'mind', 'scar', 'now'];

    /** 离线示例用的旧分类 → 记忆分类。 */
    const LEGACY_KIND = { task: 'event', human: 'pref', work: 'event', idea: 'event', scar: 'scar', now: 'now' };

    const SEED_NODES = [
      { id: 'n01', t: '2026-01-05', kind: 'fact', w: .6,
        title: '示例·事实：常用工具',
        quote: '',
        note: '我平时用 VS Code，终端是 PowerShell。这类事实适合放在最里圈，很少改动。',
        tags: ['示例', '工具'] },
      { id: 'n02', t: '2026-01-06', kind: 'pref', w: .75,
        title: '示例·偏好：先结论',
        quote: '',
        note: '回答先给结论，再补细节；能动手就别先开会。偏好会被钉住，不随时间衰减。',
        tags: ['示例', '风格'] },
      { id: 'n03', t: '2026-01-08', kind: 'commit', w: .8,
        title: '示例·约定：周五下午',
        quote: '',
        note: '周五下午不排会，留给收尾和复盘。约定是双边的，改之前要问一声。',
        tags: ['示例', '节奏'] },
      { id: 'n04', t: '2026-01-12', kind: 'event', w: .55,
        title: '示例·事件：接上记忆库',
        quote: '',
        note: '把记忆库接进了聊天，第一次让它跨会话记住一件事。事件衰减最快，久不提起就会淡出。',
        tags: ['示例', '里程碑'] },
      { id: 'n05', t: '2026-01-12', kind: 'mind', w: .5,
        title: '示例·念头：想得起来才算',
        quote: '',
        note: '记得越多不一定越聪明，想得起来才算。念头常常连着好几条事实。',
        tags: ['示例', '设计'] },
      { id: 'n06', t: '2026-01-15', kind: 'scar', w: .85,
        title: '示例·刻痕：重读一遍',
        quote: '',
        note: '被指出一次错误之后，每次输出前都重读一遍。刻痕几乎不衰减。',
        tags: ['示例', '习惯'] },
      { id: 'n07', t: '2026-01-16', kind: 'fact', w: .65,
        title: '示例·事实：存在哪',
        quote: '',
        note: '这个库默认存在本机 ~/.dsh/plugins/memory-constellation/memories.json，不上传任何服务器。',
        tags: ['示例', '存储'] },
    ];

    const SEED_LINKS = [
      ['n01', 'n07', .6], ['n02', 'n03', .5], ['n04', 'n05', .7],
      ['n06', 'n02', .4], ['n05', 'n01', .35], ['n07', 'n04', .45],
    ];


    function seedData() {
      return {
        version: 2,
        nodes: SEED_NODES.map((n) => ({
          id: n.id, t: n.t, kind: n.kind, w: n.w,
          title: n.title, quote: n.quote, note: n.note, tags: n.tags.slice(),
        })),
        links: SEED_LINKS.map(([a, b, s]) => ({ a: a, b: b, s: s })),
      };
    }

    /* ═══════════════════════════════════════════════════════════
       Helpers
       ═══════════════════════════════════════════════════════════ */

    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const lerp = (a, b, t) => a + (b - a) * t;
    const mod = (v, m) => ((v % m) + m) % m;

    function day(s) {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
      return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
    }

    function isoOf(ms) {
      const d = new Date(ms);
      return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
    }

    function fmt(ms) {
      return isoOf(ms).replace(/-/g, '.');
    }

    function hexA(hex, a) {
      const s = String(hex).replace('#', '');
      const r = parseInt(s.slice(0, 2), 16);
      const g = parseInt(s.slice(2, 4), 16);
      const b = parseInt(s.slice(4, 6), 16);
      return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
    }

    function uid() {
      return 'm' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    }

    function clone(v) {
      return JSON.parse(JSON.stringify(v));
    }

    function computeDomain(nodes) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const n of nodes) {
        const t = day(n.t);
        if (!isFinite(t)) continue;
        if (t < lo) lo = t;
        if (t > hi) hi = t;
      }
      if (!isFinite(lo)) {
        lo = Date.UTC(2026, 9, 26);
        hi = Date.UTC(2026, 11, 11);
      }
      if (hi - lo < 20 * DAY) hi = lo + 20 * DAY;
      return { lo: lo, hi: hi };
    }

    function findPath(links, from, to) {
      if (!from || !to) return null;
      if (from === to) return [from];
      const adj = new Map();
      for (const l of links) {
        if (!adj.has(l.a)) adj.set(l.a, []);
        if (!adj.has(l.b)) adj.set(l.b, []);
        adj.get(l.a).push(l.b);
        adj.get(l.b).push(l.a);
      }
      const prev = new Map();
      prev.set(from, null);
      const queue = [from];
      while (queue.length) {
        const cur = queue.shift();
        if (cur === to) break;
        const nxt = adj.get(cur) || [];
        for (const nx of nxt) {
          if (prev.has(nx)) continue;
          prev.set(nx, cur);
          queue.push(nx);
        }
      }
      if (!prev.has(to)) return null;
      const out = [];
      let cur = to;
      while (cur !== null && cur !== undefined) {
        out.push(cur);
        cur = prev.get(cur);
      }
      return out.reverse();
    }

    /* ═══════════════════════════════════════════════════════════
       宿主记忆库（Host half 的 /memory-constellation/* 口）
       ═══════════════════════════════════════════════════════════ */

    const API = '/memory-constellation/';

    async function apiState() {
      const res = await fetch(API + 'state', {
        method: 'GET',
        headers: { accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('state HTTP ' + res.status);
      return res.json();
    }

    async function apiPost(action, body) {
      const res = await fetch(API + action, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body || {}),
      });
      if (!res.ok) {
        let detail = '';
        try {
          const errPayload = await res.json();
          if (errPayload && errPayload.error) detail = ' · ' + errPayload.error;
        } catch (err) {
          /* keep the HTTP status as the message */
        }
        throw new Error(action + ' HTTP ' + res.status + detail);
      }
      const payload = await res.json();
      if (!payload || payload.ok !== true) throw new Error((payload && payload.error) || action + ' failed');
      return payload;
    }

    async function apiRecalls(since) {
      const res = await fetch(API + 'recalls?since=' + encodeURIComponent(String(since || 0)), {
        method: 'GET',
        headers: { accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('recalls HTTP ' + res.status);
      return res.json();
    }

    async function apiTidy() {
      const res = await fetch(API + 'tidy', {
        method: 'GET',
        headers: { accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('tidy HTTP ' + res.status);
      return res.json();
    }

    /** 一条记忆 → 一颗星（引擎要的数据形状）。 */
    function toSpec(m) {
      const text = String((m && m.text) || '');
      const created = Number(m && m.createdAt) || Date.now();
      const kind = m && KIND[m.kind] ? m.kind : 'event';
      return {
        id: String(m.id),
        t: isoOf(created),
        kind: kind,
        w: clamp(Number(m && m.weight) || .5, .05, 1),
        title: text.length > 28 ? text.slice(0, 28) + '…' : text,
        quote: '',
        note: text,
        tags: Array.isArray(m && m.tags) ? m.tags.map(String) : [],
        uses: Number(m && m.uses) || 0,
        pinned: !!(m && m.pinned === true),
        lastUsedAt: Number(m && m.lastUsedAt) || 0,
      };
    }

    function specsFrom(payload) {
      const memories = payload && Array.isArray(payload.memories) ? payload.memories : [];
      const nodes = memories.map(toSpec).filter((n) => n.id);
      const ids = new Set(nodes.map((n) => n.id));
      const seen = new Set();
      const links = [];
      for (const m of memories) {
        for (const l of m && Array.isArray(m.links) ? m.links : []) {
          if (!l || !ids.has(l.to) || !ids.has(m.id)) continue;
          const key = m.id < l.to ? m.id + '|' + l.to : l.to + '|' + m.id;
          if (seen.has(key)) continue;
          seen.add(key);
          links.push({ a: m.id, b: l.to, s: clamp(Number(l.s) || .5, .05, 1) });
        }
      }
      /**
       * 三个"利用度"维度，都是算出来的，不额外存字段：
       *   iso   孤立星（一条连线都没有）—— 星图空不空，看这个数
       *   cold  冷星（30 天没被想起，且没钉住）—— 该重写、该合并、还是该删
       *   hitsToday 今天被召回过的 —— 让"被想起"这件事在图上看得见
       */
      const deg = new Map();
      for (const l of links) {
        deg.set(l.a, (deg.get(l.a) || 0) + 1);
        deg.set(l.b, (deg.get(l.b) || 0) + 1);
      }
      const byMemId = new Map(memories.map((m) => [String(m && m.id), m]));
      const nowMs = Date.now();
      const sameDay = (a, b) => {
        const da = new Date(a);
        const db = new Date(b);
        return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
      };
      for (const n of nodes) {
        const m = byMemId.get(n.id);
        const pinned = !!(m && m.pinned === true);
        const lastUsed = Number(m && m.lastUsedAt) || 0;
        const useCount = Number(m && m.uses) || 0;
        const weight = Number(m && m.weight) || .5;
        const stale = lastUsed ? nowMs - lastUsed > 30 * DAY : nowMs - (day(n.t) || nowMs) > 30 * DAY;
        n.iso = !deg.get(n.id);
        // 冷 = 钉住之外，三种情况之一：30 天没被想起 / 从没被想起 / 又轻又少被想起
        n.cold = !pinned && (stale || useCount === 0 || (weight <= 0.6 && useCount <= 1));
        n.hitsToday = !!lastUsed && sameDay(lastUsed, nowMs);
      }
      return { nodes: nodes, links: links, stats: (payload && payload.stats) || null };
    }

    /** 宿主没起来时的示例星图（只读）。 */
    function demoData() {
      const nodes = SEED_NODES.map((n) => ({
        id: n.id,
        t: n.t,
        kind: LEGACY_KIND[n.kind] || 'event',
        w: n.w,
        title: n.title,
        quote: n.quote,
        note: n.note,
        tags: (n.tags || []).slice(),
        uses: 0,
        pinned: false,
      }));
      const ids = new Set(nodes.map((n) => n.id));
      const links = SEED_LINKS.filter((l) => ids.has(l[0]) && ids.has(l[1])).map(([a, b, s]) => ({ a: a, b: b, s: s }));
      return { nodes: nodes, links: links, stats: null };
    }

    /* ═══════════════════════════════════════════════════════════
       Styles
       ═══════════════════════════════════════════════════════════ */

    const CSS = `
.dswmc-root{position:relative;height:100%;min-height:440px;overflow:hidden;background:transparent;color:#dcebfb;font-family:"PingFang SC","Microsoft YaHei",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
.dswmc-head{position:absolute;top:0;left:0;right:0;z-index:6;display:flex;align-items:center;gap:10px;height:44px;padding:0 14px;border:0;pointer-events:none;background:linear-gradient(180deg,rgba(5,9,17,.94),rgba(5,9,17,.55) 58%,rgba(5,9,17,0))}
.dswmc-head>*{pointer-events:auto}
.dswmc-title{font-size:13px;font-weight:600;letter-spacing:.05em;color:#e9f4ff;white-space:nowrap;text-shadow:0 0 18px rgba(0,0,0,.6)}
.dswmc-search{flex:0 0 170px;min-width:96px;display:flex;align-items:center;gap:5px;padding:3px 8px;border:1px solid rgba(120,180,255,.18);border-radius:6px;background:rgba(10,18,30,.55);transition:flex .18s,border-color .18s,background .18s}
.dswmc-search:focus-within{border-color:rgba(127,227,255,.45);background:rgba(10,18,30,.8);flex:0 1 260px}
.dswmc-search input{flex:1;min-width:0;border:0;outline:none;background:transparent;color:#dcebfb;font:inherit;font-size:12px}
.dswmc-search input::placeholder{color:#5d7a9c;opacity:.85}
.dswmc-search .dswmc-kbd{font-size:9.5px;color:#5d7a9c;border:1px solid rgba(120,180,255,.18);border-radius:4px;padding:0 4px;line-height:14px}
.dswmc-build{font-size:8.5px;letter-spacing:.1em;color:#3f5878;transform:translateY(1px)}
.dswmc-stats{margin-left:auto;font-size:11px;color:#7c95b3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums;opacity:.9}
.dswmc-hbtn{flex:0 0 auto;width:24px;height:24px;border:1px solid rgba(120,180,255,.2);border-radius:6px;background:rgba(10,18,30,.5);color:#8ba8c9;font:inherit;font-size:12px;line-height:1;cursor:pointer;transition:border-color .18s,color .18s}
.dswmc-hbtn:hover{border-color:rgba(127,227,255,.45);color:#eaf8ff}
.dswmc-banner{position:absolute;bottom:84px;left:0;right:0;z-index:7;text-align:center;padding:5px 18px;font-size:10.5px;letter-spacing:.06em;color:#ffd6a8;background:rgba(255,190,122,.08);border-bottom:1px solid rgba(255,190,122,.18)}
.dswmc-banner.bad{color:#ffc9d1;background:rgba(255,107,129,.08);border-bottom-color:rgba(255,107,129,.2)}
.dswmc-empty{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:7;pointer-events:none}
.dswmc-empty h3{margin:0;font-size:14px;font-weight:400;letter-spacing:.3em;color:#9fc0e2}
.dswmc-empty p{margin:0;font-size:11.5px;line-height:1.9;color:#5d7a9c;letter-spacing:.04em}
.dswmc-empty button{pointer-events:auto;margin-top:6px;border:1px solid rgba(127,227,255,.32);background:rgba(127,227,255,.06);color:#bdeaff;font:inherit;font-size:11.5px;letter-spacing:.16em;padding:7px 16px;border-radius:7px;cursor:pointer}
.dswmc-empty button:hover{background:rgba(127,227,255,.14)}
.dswmc-check{display:flex;align-items:center;gap:7px;font-size:11px;color:#8ea9c8;letter-spacing:.04em;cursor:pointer}
.dswmc-check input{accent-color:#7fe3ff;width:13px;height:13px}
.dswmc-stage{position:absolute;inset:0;overflow:hidden;background:transparent;outline:none}
.dswmc-stage:focus,.dswmc-stage:focus-visible{outline:none}
.dswmc-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:crosshair}
.dswmc-hud{position:absolute;z-index:6;pointer-events:none}
.dswmc-hud>*{pointer-events:auto}
.dswmc-tools{top:54px;right:18px;display:flex;gap:6px;align-items:center;transition:right .42s cubic-bezier(.22,.9,.28,1)}
.dswmc-abtn{border:1px solid rgba(120,180,255,.16);background:rgba(12,20,34,.6);color:#a9c8e8;font:inherit;font-size:11px;letter-spacing:.1em;padding:6px 10px;border-radius:7px;cursor:pointer;transition:border-color .2s,color .2s,box-shadow .2s,background .2s;backdrop-filter:blur(8px)}
.dswmc-abtn:hover{border-color:rgba(127,227,255,.45);color:#eaf8ff;box-shadow:0 0 20px rgba(70,190,255,.16);background:rgba(16,26,44,.75)}
.dswmc-abtn:active{transform:translateY(1px)}
.dswmc-abtn.on{border-color:rgba(255,190,122,.55);color:#ffd6a8}
.dswmc-chips{bottom:22px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:11px;max-width:94%}
.dswmc-chip{display:flex;align-items:center;gap:5px;border:0;background:transparent;color:inherit;font:inherit;font-size:9.5px;letter-spacing:.1em;padding:1px 0;cursor:pointer;opacity:.7;transition:opacity .18s;white-space:nowrap}
.dswmc-chip:hover{opacity:1}
.dswmc-chip.off{opacity:.2}
.dswmc-chip.off .dswmc-dot{box-shadow:none}
.dswmc-chip .dswmc-dot{width:4px;height:4px;border-radius:50%;box-shadow:0 0 7px currentColor;flex:0 0 auto}
.dswmc-chip .dswmc-cnt{font-size:8.5px;opacity:.5;letter-spacing:0}

.dswmc-rail{position:relative;height:22px}
.dswmc-track{position:absolute;top:10px;left:0;right:0;height:1px;background:linear-gradient(90deg,rgba(120,180,255,.05),rgba(120,180,255,.28),rgba(120,180,255,.05))}
.dswmc-fill{position:absolute;top:10px;left:0;height:1px;background:linear-gradient(90deg,rgba(127,227,255,.1),rgba(127,227,255,.85));box-shadow:0 0 12px rgba(127,227,255,.55)}
.dswmc-ticks{position:absolute;inset:0;pointer-events:none}
.dswmc-tick{position:absolute;top:7px;width:1px;height:7px;background:rgba(127,227,255,.35)}
.dswmc-range{-webkit-appearance:none;appearance:none;position:absolute;inset:0;width:100%;height:22px;margin:0;background:transparent;cursor:pointer}
.dswmc-range::-webkit-slider-thumb{-webkit-appearance:none;width:9px;height:9px;border-radius:50%;background:#eafcff;border:0;box-shadow:0 0 14px rgba(127,227,255,.95)}
.dswmc-range::-moz-range-thumb{width:9px;height:9px;border-radius:50%;background:#eafcff;border:0;box-shadow:0 0 14px rgba(127,227,255,.95)}
.dswmc-tlabels{display:flex;justify-content:space-between;font-size:8.5px;letter-spacing:.14em;color:#33475f;margin-top:3px}
.dswmc-tlabels .now{color:#9fe3ff;letter-spacing:.1em;font-variant-numeric:tabular-nums}
.dswmc-hover{position:absolute;z-index:8;pointer-events:none;opacity:0;transition:opacity .16s;max-width:280px;padding:9px 12px;border-radius:8px;background:rgba(8,15,26,.92);border:1px solid rgba(120,180,255,.2);transform:translate(-50%,-150%);backdrop-filter:blur(10px)}
.dswmc-hover.on{opacity:1}
.dswmc-hover .dswmc-hrow{display:flex;align-items:center;gap:6px;font-size:9px;letter-spacing:.18em;color:#5d7a9c;margin-bottom:5px}
.dswmc-hover .dswmc-hrow i{width:5px;height:5px;border-radius:50%;box-shadow:0 0 8px currentColor}
.dswmc-hover b{display:block;font-size:12.5px;font-weight:500;color:#eaf6ff;line-height:1.6;margin-bottom:4px}
.dswmc-hover p{margin:0;font-size:11px;line-height:1.85;color:#88a3c2;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
/* 详情卡：半透明浮层，压在盘面上而不是把盘挤走；卡片外面仍然看得见星星 */
.dswmc-panel{position:absolute;left:50%;bottom:14px;width:min(760px,94%);max-height:min(40%,300px);background:linear-gradient(0deg,rgba(8,14,26,.5),rgba(6,11,20,.34));border:1px solid rgba(120,180,255,.2);border-radius:12px;box-shadow:0 18px 50px rgba(2,5,12,.45);backdrop-filter:blur(14px) saturate(1.05);-webkit-backdrop-filter:blur(14px) saturate(1.05);z-index:9;padding:13px 18px 15px;transform:translate(-50%,118%);transition:transform .34s cubic-bezier(.22,.9,.28,1),opacity .28s;opacity:0;pointer-events:none;overflow-y:auto;overscroll-behavior:contain}
.dswmc-panel.on{transform:translate(-50%,0);opacity:1;pointer-events:auto}
.dswmc-panel::-webkit-scrollbar{width:3px}
.dswmc-panel::-webkit-scrollbar-thumb{background:rgba(120,180,255,.2)}
.dswmc-close{position:absolute;top:10px;right:14px;width:26px;height:26px;border:0;background:transparent;color:#52708f;font-size:16px;cursor:pointer;line-height:1;transition:color .2s,transform .2s}
.dswmc-close:hover{color:#dff3ff;transform:rotate(90deg)}
.dswmc-pdate{font-size:9px;letter-spacing:.2em;color:#6b8cb0;font-variant-numeric:tabular-nums}
.dswmc-badge{display:inline-flex;align-items:center;gap:5px;font-size:8.5px;letter-spacing:.14em;padding:2px 7px;border-radius:99px;border:1px solid currentColor;opacity:.9}
.dswmc-meta{display:flex;align-items:center;gap:8px;margin-bottom:11px;flex-wrap:wrap}
.dswmc-ptitle{margin:0 0 18px;font-size:21px;font-weight:500;line-height:1.5;color:#f0f9ff;letter-spacing:.02em}
.dswmc-pquote{margin:0 0 20px;padding-left:13px;border-left:1px solid rgba(255,190,122,.42);font-size:13px;line-height:1.95;color:#cbb79f}
.dswmc-pquote.empty{border-left-color:rgba(120,180,255,.2);color:#4d6788;font-size:12px}
.dswmc-pnote{font-size:12px;line-height:1.95;color:#8ea9c8;margin:0 0 16px;letter-spacing:.01em}
.dswmc-tags{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:16px}
.dswmc-tags span{font-size:9.5px;letter-spacing:.1em;color:#5d7a9c;padding:3px 8px;border:1px solid rgba(120,180,255,.14);border-radius:5px}
.dswmc-chain{margin:0 0 20px;padding:11px 13px;border-radius:9px;border:1px solid rgba(255,196,110,.28);background:rgba(255,196,110,.05)}
.dswmc-chain h4{margin:0 0 7px;font-size:9px;letter-spacing:.24em;color:#b9945f;font-weight:400}
.dswmc-chain .dswmc-step{display:block;width:100%;text-align:left;border:0;background:transparent;color:#d8c3a0;font:inherit;font-size:11.5px;line-height:1.9;padding:1px 0;cursor:pointer}
.dswmc-chain .dswmc-step:hover{color:#ffe6bd}
.dswmc-chain .dswmc-step i{font-style:normal;color:#8a6f45;margin-right:7px;font-size:9px}
.dswmc-links{border-top:1px solid rgba(120,180,255,.09);padding-top:12px;margin-bottom:14px}
.dswmc-links h4{margin:0 0 8px;font-size:9px;letter-spacing:.26em;color:#48607e;font-weight:400}
.dswmc-lrow{display:flex;align-items:center;gap:7px}
.dswmc-lrow .dswmc-step{flex:1;min-width:0;text-align:left;border:0;background:transparent;color:#8ba8c9;font:inherit;font-size:12px;padding:6px 0;cursor:pointer;transition:color .18s,transform .18s;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dswmc-lrow .dswmc-step:hover{color:#cfeaff;transform:translateX(2px)}
.dswmc-lrow .dswmc-step i{font-style:normal;color:#3f5878;margin-right:7px;font-size:10px}
.dswmc-lrow .dswmc-bar{width:34px;height:2px;border-radius:2px;background:rgba(120,180,255,.16);position:relative;overflow:hidden;flex:0 0 auto}
.dswmc-lrow .dswmc-bar b{position:absolute;inset:0;width:50%;background:rgba(120,190,255,.75)}
.dswmc-unlink{border:0;background:transparent;color:#3f5878;font:inherit;font-size:10px;cursor:pointer;padding:2px 4px;transition:color .18s;flex:0 0 auto}
.dswmc-unlink:hover{color:#ff6b81}
.dswmc-pfoot{display:flex;gap:8px;border-top:1px solid rgba(120,180,255,.09);padding-top:12px}
.dswmc-pbtn{flex:1;border:1px solid rgba(120,180,255,.2);background:rgba(120,180,255,.05);color:#a9c8e8;font:inherit;font-size:11.5px;letter-spacing:.1em;padding:7px 0;border-radius:7px;cursor:pointer;transition:border-color .2s,color .2s,background .2s}
.dswmc-pbtn:hover{border-color:rgba(127,227,255,.45);color:#eaf8ff;background:rgba(127,227,255,.1)}
.dswmc-pbtn.danger:hover{border-color:rgba(255,107,129,.5);color:#ffceded;background:rgba(255,107,129,.08);color:#ffc9d1}
.dswmc-pbtn.primary{border-color:rgba(127,227,255,.45);color:#d6f4ff;background:rgba(127,227,255,.12)}
.dswmc-field{margin-bottom:14px}
.dswmc-field>label{display:block;font-size:9px;letter-spacing:.24em;color:#4f6b8c;margin-bottom:6px}
.dswmc-field input[type=text],.dswmc-field input[type=date],.dswmc-field textarea,.dswmc-field select{width:100%;box-sizing:border-box;border:1px solid rgba(120,180,255,.18);border-radius:6px;background:rgba(6,12,22,.7);color:#dcebfb;font:inherit;font-size:12px;padding:7px 9px;outline:none;transition:border-color .18s}
.dswmc-field input:focus,.dswmc-field textarea:focus,.dswmc-field select:focus{border-color:rgba(127,227,255,.5)}
.dswmc-field textarea{resize:vertical;min-height:88px;line-height:1.9}
.dswmc-field select option{background:#0a1320}
.dswmc-field input[type=range]{width:100%;margin:6px 0 0}
.dswmc-kinds{display:flex;flex-wrap:wrap;gap:5px}
.dswmc-kbtn{border:1px solid rgba(120,180,255,.16);background:transparent;color:#6d88a8;font:inherit;font-size:10px;letter-spacing:.08em;padding:4px 8px;border-radius:5px;cursor:pointer;transition:.18s}
.dswmc-kbtn.on{color:#eaf8ff;background:rgba(120,180,255,.1)}
.dswmc-intro,.dswmc-help{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 45%,rgba(4,8,16,.72),rgba(2,4,9,.96) 68%);backdrop-filter:blur(2px);transition:opacity .6s ease;padding:24px}
.dswmc-intro.gone,.dswmc-help.gone{opacity:0;pointer-events:none;display:none}
.dswmc-card{max-width:440px;padding:0 26px;text-align:center}
.dswmc-card h2{margin:0 0 10px;font-size:25px;font-weight:300;letter-spacing:.46em;color:#eaf8ff;text-shadow:0 0 40px rgba(120,220,255,.45)}
.dswmc-isub{font-size:8.5px;letter-spacing:.44em;color:#45607f}
.dswmc-card p{margin:22px 0 0;font-size:12.5px;line-height:2.2;color:#7d97b8;letter-spacing:.04em}
.dswmc-card button{margin-top:26px;padding:10px 26px;border-radius:8px;border:1px solid rgba(127,227,255,.32);background:rgba(127,227,255,.06);color:#bdeaff;font:inherit;font-size:12px;letter-spacing:.3em;cursor:pointer;transition:background .25s,box-shadow .25s}
.dswmc-card button:hover{background:rgba(127,227,255,.13);box-shadow:0 0 34px rgba(90,210,255,.28)}
.dswmc-helpcard{width:min(520px,94%);max-height:100%;overflow:auto;padding:26px 26px 20px;border-radius:14px;border:1px solid rgba(120,180,255,.16);background:linear-gradient(200deg,rgba(10,18,32,.97),rgba(5,9,17,.99))}
.dswmc-helpcard h2{margin:0 0 16px;font-size:13px;letter-spacing:.3em;color:#cfe6ff;font-weight:400}
.dswmc-helpcard ol{margin:0;padding-left:20px;color:#8ea9c8;font-size:12px;line-height:2}
.dswmc-helpcard li{margin-bottom:2px}
.dswmc-helpcard .dswmc-hdata{margin-top:16px;padding-top:14px;border-top:1px solid rgba(120,180,255,.12);font-size:10px;letter-spacing:.16em;color:#4f6b8c;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dswmc-helpcard .dswmc-hdata button{border:1px solid rgba(120,180,255,.2);background:transparent;color:#9fc0e2;font:inherit;font-size:10.5px;letter-spacing:.1em;padding:4px 10px;border-radius:6px;cursor:pointer}
.dswmc-helpcard .dswmc-hdata button:hover{border-color:rgba(127,227,255,.45);color:#eaf8ff}
.dswmc-helpcard .dswmc-closehelp{margin-left:auto;margin-top:0}
.dswmc-index{position:absolute;top:54px;bottom:104px;left:14px;width:252px;z-index:8;display:flex;flex-direction:column;border:1px solid rgba(120,180,255,.13);border-radius:10px;background:linear-gradient(200deg,rgba(9,16,29,.9),rgba(5,9,17,.96));backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 18px 44px rgba(2,5,12,.5);overflow:hidden;opacity:0;transform:translateX(-116%);transition:transform .38s cubic-bezier(.22,.9,.28,1),opacity .3s}
.dswmc-index.on{opacity:1;transform:translateX(0)}
.dswmc-indexhead{flex:0 0 auto;padding:11px 13px 8px;border-bottom:1px solid rgba(120,180,255,.08)}
.dswmc-indexhead h3{margin:0;font-size:10px;font-weight:400;letter-spacing:.3em;color:#9fc0e2;display:flex;align-items:center;gap:7px}
.dswmc-indexhead h3 small{font-size:8px;letter-spacing:.16em;color:#3f5878;font-weight:400}
.dswmc-indexhead em{margin-left:auto;font-style:normal;font-size:9px;letter-spacing:.04em;color:#7fe3ff;font-variant-numeric:tabular-nums;opacity:.85}
.dswmc-indexhint{margin:5px 0 0;font-size:8.5px;letter-spacing:.06em;color:#3f5878;line-height:1.7}
.dswmc-idxnav{display:flex;gap:5px;margin-top:8px}
.dswmc-idxnav button{flex:1;border:1px solid rgba(120,180,255,.18);background:rgba(120,180,255,.05);color:#a9c8e8;font:inherit;font-size:10.5px;letter-spacing:.06em;padding:4px 0;border-radius:6px;cursor:pointer;transition:border-color .18s,color .18s,background .18s;white-space:nowrap}
.dswmc-idxnav button:hover{border-color:rgba(127,227,255,.45);color:#eaf8ff;background:rgba(127,227,255,.1)}
.dswmc-indexlist{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:5px}
.dswmc-indexlist::-webkit-scrollbar{width:3px}
.dswmc-indexlist::-webkit-scrollbar-thumb{background:rgba(120,180,255,.18)}
.dswmc-idxrow{display:flex;align-items:center;gap:7px;width:100%;text-align:left;border:0;background:transparent;color:#7c98b8;font:inherit;padding:5px 7px;border-radius:6px;cursor:pointer;transition:background .14s,color .14s}
.dswmc-idxrow:hover{background:rgba(120,180,255,.09);color:#dcebfb}
.dswmc-idxrow.on{background:linear-gradient(90deg,rgba(127,227,255,.17),rgba(127,227,255,.02));color:#f2fbff}
.dswmc-idxdot{width:4px;height:4px;border-radius:50%;flex:0 0 auto;box-shadow:0 0 8px currentColor}
.dswmc-idxd{flex:0 0 auto;font-size:8.5px;letter-spacing:.02em;color:#4a6484;font-variant-numeric:tabular-nums}
.dswmc-idxt{flex:1 1 auto;min-width:0;font-size:11.5px;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dswmc-idxw{flex:0 0 auto;width:18px;height:2px;border-radius:2px;background:rgba(120,180,255,.14);position:relative;overflow:hidden}
.dswmc-idxw b{position:absolute;top:0;bottom:0;left:0;border-radius:2px}
.dswmc-idxempty{padding:16px 10px;font-size:11px;line-height:1.9;color:#3f5878;text-align:center;letter-spacing:.04em}
.dswmc-suggest{bottom:96px;left:18px;max-width:min(340px,40vw);display:flex;flex-direction:column;gap:6px;padding:9px 11px;border:1px solid rgba(127,227,255,.22);border-radius:10px;background:rgba(8,14,24,.84);backdrop-filter:blur(10px)}
.dswmc-suggesthead{font-size:10.5px;letter-spacing:.06em;line-height:1.6;color:#8fb4d8;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dswmc-suggestlist{display:flex;flex-direction:column;gap:4px}
.dswmc-suggestbtn{display:flex;align-items:center;gap:8px;width:100%;border:1px solid rgba(120,180,255,.16);background:rgba(12,20,34,.6);color:#bcd6f0;font:inherit;font-size:11.5px;padding:5px 8px;border-radius:7px;cursor:pointer;text-align:left;transition:border-color .18s,color .18s,background .18s}
.dswmc-suggestbtn:hover{border-color:rgba(127,227,255,.5);color:#eaf8ff;background:rgba(16,26,44,.85)}
.dswmc-suggesttag{flex:0 0 auto;font-size:9.5px;letter-spacing:.02em;color:#6f9ac0;max-width:88px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dswmc-suggestname{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* 详情改成半透明浮层后：底部这几件只让开一点，别把画面又挤上去 */
.dswmc-stage[data-panel="on"] .dswmc-chips{bottom:calc(min(40%,300px) + 22px)}
.dswmc-stage[data-panel="on"] .dswmc-toast{bottom:calc(min(40%,300px) + 22px)}
.dswmc-stage[data-panel="on"] .dswmc-index{bottom:calc(min(40%,300px) + 30px)}
.dswmc-stage[data-panel="on"] .dswmc-suggest{bottom:calc(min(40%,300px) + 22px)}
/* 卡片是横长的：正文限宽，元信息一行排开 */
.dswmc-panel .dswmc-meta{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}
.dswmc-panel .dswmc-pnote{max-width:100%;font-size:12px;line-height:1.62;margin:0 0 6px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.dswmc-panel .dswmc-pnote.open{display:block;-webkit-line-clamp:unset;max-height:38vh;overflow:auto}
.dswmc-more{border:0;background:transparent;color:#6f9ac0;font:inherit;font-size:11px;letter-spacing:.06em;padding:0 0 6px;cursor:pointer;transition:color .18s}
.dswmc-more:hover{color:#cfeaff}
/* 展开时卡片才临时变高，其余时候矮一点，星盘露得多 */
.dswmc-panel.grow{max-height:min(62%,470px)}
.dswmc-stage[data-panel="grow"] .dswmc-chips{bottom:calc(min(62%,470px) + 22px)}
.dswmc-stage[data-panel="grow"] .dswmc-toast{bottom:calc(min(62%,470px) + 22px)}
.dswmc-stage[data-panel="grow"] .dswmc-index{bottom:calc(min(62%,470px) + 30px)}
.dswmc-stage[data-panel="grow"] .dswmc-suggest{bottom:calc(min(62%,470px) + 22px)}
.dswmc-panel .dswmc-tags{max-width:100%}
.dswmc-panel .dswmc-pfoot{margin-top:8px;border-top:0;padding-top:6px;justify-content:flex-end}
.dswmc-panel .dswmc-links{padding-top:8px;margin-bottom:8px;max-height:88px;overflow:auto}
.dswmc-panel .dswmc-links h4{margin:0 0 5px}
.dswmc-panel .dswmc-lrow .dswmc-step{padding:3px 0}
.dswmc-panel .dswmc-field{margin-bottom:8px}
.dswmc-panel .dswmc-field textarea{min-height:56px}
.dswmc-toast{position:absolute;left:50%;bottom:96px;transform:translateX(-50%);z-index:18;padding:6px 14px;border-radius:99px;border:1px solid rgba(127,227,255,.24);background:rgba(8,16,28,.88);color:#cfe9ff;font-size:10.5px;letter-spacing:.1em;pointer-events:none;transition:opacity .3s,transform .3s}
/* ═══════════════ v11: grouped toolbar / look popover / stats filters ═══════════════ */
.dswmc-stats .dswmc-statbtn{border:0;background:transparent;font:inherit;color:inherit;letter-spacing:inherit;padding:1px 5px;margin:0 1px;border-radius:5px;cursor:pointer;transition:background .16s,color .16s;white-space:nowrap}
.dswmc-stats .dswmc-statbtn:hover{color:#dceeff;background:rgba(120,180,255,.08)}
.dswmc-stats .dswmc-statbtn.on{color:#eaf8ff;background:rgba(127,227,255,.13);box-shadow:inset 0 0 0 1px rgba(127,227,255,.26)}
.dswmc-tools{max-width:calc(100% - 32px);flex-wrap:wrap;justify-content:flex-end;row-gap:5px}
.dswmc-toolgroup{display:flex;align-items:center;gap:1px;padding:3px;border:1px solid rgba(120,180,255,.13);border-radius:9px;background:rgba(9,16,28,.55);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:0 8px 22px rgba(1,4,10,.22)}
.dswmc-toolgroup .dswmc-abtn{border:0;background:transparent;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;padding:5px 9px;border-radius:6px;letter-spacing:.03em;color:#8faac9;font-size:11px}
.dswmc-toolgroup .dswmc-abtn:hover{background:rgba(120,180,255,.1);color:#eaf8ff;box-shadow:none}
.dswmc-toolgroup .dswmc-abtn.on{color:#eaf8ff;background:rgba(110,190,255,.13);box-shadow:inset 0 0 0 1px rgba(127,227,255,.22)}
.dswmc-toolgroup .dswmc-abtn.accent{color:#ffd6a8}
.dswmc-tn{font-size:9.5px;opacity:.6;margin-left:4px;letter-spacing:0;font-variant-numeric:tabular-nums}
.dswmc-lookmask{position:absolute;inset:0;z-index:17;background:transparent}
.dswmc-lookpop{position:absolute;top:98px;right:18px;z-index:18;width:264px;padding:12px 13px 10px;border:1px solid rgba(120,180,255,.16);border-radius:11px;background:linear-gradient(200deg,rgba(9,16,29,.94),rgba(4,8,15,.97));backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 18px 44px rgba(1,4,10,.55)}
.dswmc-lookhead{display:flex;align-items:baseline;gap:7px;margin-bottom:8px;font-size:10px;letter-spacing:.22em;color:#a9c8e8}
.dswmc-lookhead small{font-size:8px;color:#4f6b8c;letter-spacing:.04em}
.dswmc-lookrow{display:flex;align-items:center;gap:9px;padding:6px 0;border-top:1px solid rgba(120,180,255,.07)}
.dswmc-lookrow>label{flex:0 0 40px;font-size:10px;letter-spacing:.08em;color:#6f8dad}
.dswmc-seg{flex:1;display:flex;gap:3px}
.dswmc-seg button{flex:1;border:1px solid rgba(120,180,255,.12);background:transparent;color:#6f8dad;font:inherit;font-size:10px;letter-spacing:.03em;padding:4px 0;border-radius:5px;cursor:pointer}
.dswmc-seg button:hover{color:#cfeaff;border-color:rgba(127,227,255,.3)}
.dswmc-seg button.on{color:#eaf8ff;background:rgba(127,227,255,.11);border-color:rgba(127,227,255,.3)}
.dswmc-lookfoot{margin-top:6px;padding-top:8px;border-top:1px solid rgba(120,180,255,.07);font-size:9px;color:#4f6b8c;letter-spacing:.02em}

/* ═══════════════ v11: mode hint / recall drawer ═══════════════ */
.dswmc-modehint{position:absolute;left:18px;top:60px;z-index:7;display:flex;align-items:center;gap:7px;padding:6px 10px;border-radius:8px;border:1px solid rgba(127,227,255,.2);background:rgba(7,13,24,.62);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-size:10px;letter-spacing:.05em;color:#8fb3d6;white-space:nowrap;pointer-events:none;max-width:min(360px,calc(100% - 580px));overflow:hidden;text-overflow:ellipsis}
.dswmc-modehint b{color:#eaf8ff;font-weight:500}
.dswmc-modehint small{font-size:9px;color:#6f8dad;margin-left:2px}
.dswmc-modehint .mk{width:6px;height:6px;background:#7fe3ff;transform:rotate(45deg);box-shadow:0 0 9px #7fe3ff;flex:0 0 auto}
.dswmc-modehint.warm{border-color:rgba(255,196,110,.24);color:#c9b08d}
.dswmc-modehint.warm .mk{background:#ffbe7a;box-shadow:0 0 9px #ffbe7a}
.dswmc-recall{position:absolute;top:98px;right:14px;bottom:104px;width:318px;z-index:8;display:flex;flex-direction:column;overflow:hidden;border:1px solid rgba(120,180,255,.14);border-radius:11px;background:linear-gradient(200deg,rgba(9,16,29,.88),rgba(5,9,17,.95));backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 18px 44px rgba(2,5,12,.5);opacity:0;transform:translateX(116%);pointer-events:none;transition:transform .38s cubic-bezier(.22,.9,.28,1),opacity .3s}
.dswmc-recall.on{opacity:1;transform:translateX(0);pointer-events:auto}
.dswmc-rhead{flex:0 0 auto;padding:12px 14px 8px;border-bottom:1px solid rgba(120,180,255,.08);display:flex;align-items:center;gap:7px}
.dswmc-rhead h3{margin:0;font-size:11px;font-weight:500;letter-spacing:.3em;color:#d4e8fb;display:flex;align-items:center;gap:7px}
.dswmc-rhead h3 small{font-size:8px;letter-spacing:.16em;color:#3f5878;font-weight:400}
.dswmc-rlive{margin-left:auto;display:inline-flex;align-items:center;gap:5px;font-size:8.5px;letter-spacing:.18em;color:#7fe3ff}
.dswmc-rlive i{width:5px;height:5px;border-radius:50%;background:#7fe3ff;box-shadow:0 0 8px #7fe3ff}
.dswmc-rhint{padding:9px 14px 0;font-size:10px;line-height:1.8;color:#617e9f}
.dswmc-rquery{margin:9px 11px 4px;padding:9px 11px;border:1px solid rgba(120,180,255,.13);border-radius:8px;background:rgba(10,19,33,.5)}
.dswmc-rquery span{display:block;font-size:8.5px;letter-spacing:.2em;color:#4f6b8c;margin-bottom:4px}
.dswmc-rquery p{margin:0;font-size:11px;line-height:1.7;color:#c6ddf3;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}
.dswmc-rsec{display:flex;align-items:center;padding:9px 14px 3px;font-size:9.5px;letter-spacing:.1em;color:#6d8cae}
.dswmc-rsec em{font-style:normal;color:#9fe3ff;margin-left:4px}
.dswmc-rsort{margin-left:auto;font-size:8.5px;color:#4a6482;letter-spacing:.02em}
.dswmc-rlist{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:2px 8px 4px}
.dswmc-rlist::-webkit-scrollbar{width:3px}
.dswmc-rlist::-webkit-scrollbar-thumb{background:rgba(120,180,255,.18)}
.dswmc-rrow{display:flex;gap:8px;width:100%;text-align:left;border:1px solid transparent;background:transparent;border-radius:8px;padding:8px 8px 7px;color:#8ca8c7;font:inherit;cursor:pointer;transition:background .16s,border-color .16s}
.dswmc-rrow:hover{background:rgba(120,180,255,.06)}
.dswmc-rrow.on{background:rgba(127,227,255,.075);border-color:rgba(127,227,255,.18)}
.dswmc-rdot{width:6px;height:6px;border-radius:50%;box-shadow:0 0 8px currentColor;flex:0 0 auto;margin-top:4px}
.dswmc-rmain{flex:1;min-width:0}
.dswmc-rtop{display:flex;align-items:baseline;gap:6px}
.dswmc-rtop b{flex:1;min-width:0;font-size:11px;font-weight:500;color:#e7f4ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dswmc-rscore{font-size:10px;color:#bfe9ff;font-variant-numeric:tabular-nums}
.dswmc-rmeta{display:flex;align-items:center;gap:5px;margin-top:3px;font-size:9px;color:#6684a5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dswmc-rwhy{flex:0 0 auto;padding:0 4px;border-radius:3px;border:1px solid currentColor;font-size:8px;letter-spacing:.05em}
.dswmc-rwhy.match{color:#8be8ff}
.dswmc-rwhy.spread{color:#ffcf95}
.dswmc-rwhy.both{color:#c7b3ff}
.dswmc-rnote{display:-webkit-box;margin:4px 0 0;font-size:9.5px;line-height:1.65;color:#7f9dbf;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dswmc-rbar{display:block;height:2px;border-radius:2px;margin-top:6px;background:rgba(120,180,255,.1);overflow:hidden}
.dswmc-rbar i{display:block;height:100%;border-radius:2px}
.dswmc-rfoot{flex:0 0 auto;padding:5px 14px 8px;font-size:9px;color:#4f6c8d;display:flex;justify-content:space-between;gap:8px;letter-spacing:.02em}
.dswmc-rhist{flex:0 0 auto;border-top:1px solid rgba(120,180,255,.08);padding:8px 8px;max-height:190px;overflow:auto}
.dswmc-rhist h4{margin:0 5px 4px;font-size:9px;font-weight:400;letter-spacing:.16em;color:#567290;display:flex;align-items:center;gap:5px}
.dswmc-rhist h4 em{font-style:normal;color:#3f5878;letter-spacing:.02em}
.dswmc-rhist h4 button{margin-left:auto;border:0;background:transparent;color:#4f6b8c;font:inherit;font-size:9px;letter-spacing:.04em;cursor:pointer;padding:0 2px}
.dswmc-rhist h4 button:hover{color:#9fe3ff}
.dswmc-hrow{display:flex;align-items:center;gap:7px;width:100%;border:0;background:transparent;border-radius:5px;padding:4px 6px;color:#7794b4;font:inherit;font-size:9.5px;text-align:left;cursor:pointer}
.dswmc-hrow:hover{background:rgba(120,180,255,.06);color:#cfe6fb}
.dswmc-hrow.on{background:rgba(120,180,255,.06);color:#b4d0ec}
.dswmc-hrow .dswmc-ht{flex:0 0 auto;font-size:8.5px;color:#557190;font-variant-numeric:tabular-nums}
.dswmc-hrow .dswmc-hq{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dswmc-hrow .dswmc-hn{flex:0 0 auto;font-size:8.5px;color:#7fe3ff}
.dswmc-rempty{padding:14px 10px;font-size:10px;line-height:1.8;color:#4f6b8c;text-align:center}

/* ═══════════════ v11: constellations / tidy drawers ═══════════════ */
.dswmc-index{top:98px}
.dswmc-index.wide{width:296px}
.dswmc-drow{display:flex;align-items:center;gap:8px}
.dswmc-dcount{margin-left:auto;font-size:9px;letter-spacing:.03em;color:#6f8dad;font-variant-numeric:tabular-nums;white-space:nowrap}
.dswmc-drawerscroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:6px 6px 8px}
.dswmc-drawerscroll::-webkit-scrollbar{width:3px}
.dswmc-drawerscroll::-webkit-scrollbar-thumb{background:rgba(120,180,255,.18)}
.dswmc-drawerhint{margin:0;padding:9px 11px 0;font-size:9.5px;line-height:1.75;color:#567392;letter-spacing:.02em}
.dswmc-drawerfoot{flex:0 0 auto;border-top:1px solid rgba(120,180,255,.08);padding:8px 12px;font-size:9px;color:#506a8a;line-height:1.7;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dswmc-crow{display:flex;align-items:center;gap:8px;width:100%;text-align:left;border:1px solid transparent;background:transparent;border-radius:8px;padding:7px 7px;color:#8ca8c7;font:inherit;cursor:pointer;transition:background .14s,border-color .14s,color .14s}
.dswmc-crow:hover{background:rgba(120,180,255,.06);color:#dcebfb}
.dswmc-crow.on{background:linear-gradient(90deg,rgba(127,227,255,.10),rgba(127,227,255,.015));border-color:rgba(127,227,255,.17);color:#eaf7ff}
.dswmc-cglyph{width:24px;height:24px;flex:0 0 auto}
.dswmc-cname{flex:1;min-width:0}
.dswmc-cname b{display:block;font-size:11.5px;font-weight:500;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dswmc-cname small{display:block;margin-top:2px;font-size:9px;color:#5d7a9c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dswmc-crow.on .dswmc-cname small{color:#7d99b9}
.dswmc-cnum{flex:0 0 auto;font-size:9.5px;color:#6f8dad;font-variant-numeric:tabular-nums}
.dswmc-crow.on .dswmc-cnum{color:#9fe3ff}
.dswmc-cfocus{flex:0 0 auto;margin:6px 10px 0;padding:10px 11px;border-radius:9px;border:1px solid rgba(120,180,255,.11);background:rgba(120,180,255,.035)}
.dswmc-csep{margin:8px 6px 4px;padding-top:8px;border-top:1px solid rgba(120,180,255,.08);font-size:9px;letter-spacing:.18em;color:#567290}
.dswmc-cfocus h4{margin:0 0 5px;font-size:11.5px;font-weight:500;color:#eaf7ff;display:flex;align-items:center;gap:6px;letter-spacing:.02em}
.dswmc-cfocus h4 em{font-style:normal;font-size:9px;color:#6f8dad;margin-left:auto;font-weight:400}
.dswmc-cfocus p{margin:0 0 7px;font-size:10px;line-height:1.8;color:#7f9bb9}
.dswmc-ctags{display:flex;flex-wrap:wrap;gap:4px}
.dswmc-ctags span{font-size:9px;color:#6f8dad;padding:2px 5px;border:1px solid rgba(120,180,255,.13);border-radius:4px}
.dswmc-cbtns{display:flex;gap:6px;margin-top:8px}
.dswmc-cbtn{border:1px solid rgba(120,180,255,.2);background:rgba(120,180,255,.05);color:#a9c8e8;font:inherit;font-size:10px;letter-spacing:.05em;padding:5px 9px;border-radius:6px;cursor:pointer;white-space:nowrap}
.dswmc-cbtn:hover{border-color:rgba(127,227,255,.45);color:#eaf8ff;background:rgba(127,227,255,.1)}
.dswmc-cbtn.primary{border-color:rgba(127,227,255,.4);color:#d9f5ff;background:rgba(127,227,255,.12)}
.dswmc-cbtn.small{padding:4px 7px;font-size:9.5px}
.dswmc-crename{display:flex;gap:5px;margin-top:8px}
.dswmc-crename input{flex:1;min-width:0;border:1px solid rgba(127,227,255,.35);border-radius:5px;background:rgba(6,12,22,.8);color:#dcebfb;font:inherit;font-size:10.5px;padding:5px 7px;outline:none}
.dswmc-cmembers{margin-top:10px;padding:9px 11px 7px;border-radius:9px;border:1px solid rgba(120,180,255,.08);background:rgba(5,10,20,.3)}
.dswmc-cmhead{display:flex;align-items:center;font-size:9px;letter-spacing:.18em;color:#5d7a9c;margin-bottom:5px}
.dswmc-cmhead em{margin-left:auto;font-style:normal;color:#6f8dad;letter-spacing:0}
.dswmc-cmrow{display:flex;align-items:center;gap:6px;width:100%;border:0;background:transparent;padding:4px 0;color:#9db8d6;font:inherit;font-size:10.5px;text-align:left;cursor:pointer}
.dswmc-cmrow:hover{color:#eaf8ff}
.dswmc-cmrow i{width:4px;height:4px;border-radius:50%;flex:0 0 auto}
.dswmc-cmrow .dswmc-cmd{flex:0 0 auto;font-size:9px;color:#56718f;font-variant-numeric:tabular-nums}
.dswmc-cmrow .dswmc-cmt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dswmc-cmmore{margin-top:4px;font-size:9px;color:#4d6885}
.dswmc-ttabs{display:flex;gap:3px;padding:8px 10px 0}
.dswmc-ttab{flex:1;text-align:center;border:1px solid transparent;background:transparent;color:#6f8dad;font:inherit;font-size:10px;letter-spacing:.05em;padding:5px 2px;border-radius:6px;cursor:pointer;white-space:nowrap}
.dswmc-ttab em{font-style:normal;margin-left:3px;opacity:.62;font-size:8.5px}
.dswmc-ttab:hover{color:#cfeaff}
.dswmc-ttab.on{color:#eaf8ff;background:rgba(127,227,255,.09);border-color:rgba(127,227,255,.2)}
.dswmc-tsummary{padding:8px 12px 0;font-size:9.5px;line-height:1.75;color:#5f7c9c}
.dswmc-tcard{border:1px solid rgba(120,180,255,.10);border-radius:9px;padding:9px 10px 8px;background:rgba(120,180,255,.03);margin-bottom:7px}
.dswmc-tcard.merge{border-color:rgba(255,196,110,.18);background:rgba(255,196,110,.03)}
.dswmc-tchead{display:flex;align-items:center;gap:6px;margin-bottom:6px}
.dswmc-ttype{flex:0 0 auto;font-size:8px;letter-spacing:.1em;padding:1px 5px;border-radius:3px;border:1px solid currentColor;color:#ffcf95}
.dswmc-ttype.link{color:#8be8ff}
.dswmc-tsim{font-size:9px;color:#6f8dad;letter-spacing:.02em}
.dswmc-tnum{margin-left:auto;font-size:8.5px;color:#4d6788;font-variant-numeric:tabular-nums}
.dswmc-tline{font-size:10px;line-height:1.7;color:#9ab5d3;padding:4px 7px;border-left:2px solid rgba(120,180,255,.15);background:rgba(5,10,20,.32);border-radius:0 4px 4px 0;margin-bottom:5px}
.dswmc-tline i{display:block;font-style:normal;font-size:8px;letter-spacing:.05em;color:#557190;margin-bottom:1px}
.dswmc-tsugg{margin-top:5px;font-size:9.5px;line-height:1.75;color:#c6dcf2}
.dswmc-tsugg span{display:inline-block;font-size:8px;letter-spacing:.12em;color:#ffcf95;margin-right:4px}
.dswmc-tbtns{display:flex;gap:5px;margin-top:7px;flex-wrap:wrap}
.dswmc-tbtn{border:1px solid rgba(120,180,255,.18);background:rgba(120,180,255,.05);color:#a9c8e8;font:inherit;font-size:9.5px;letter-spacing:.05em;padding:4px 9px;border-radius:5px;cursor:pointer;white-space:nowrap}
.dswmc-tbtn:hover{border-color:rgba(127,227,255,.44);color:#eaf8ff}
.dswmc-tbtn.primary{border-color:rgba(127,227,255,.4);color:#d9f5ff;background:rgba(127,227,255,.12)}
.dswmc-tbtn.warm{border-color:rgba(255,196,110,.36);color:#ffe0b6;background:rgba(255,196,110,.07)}
.dswmc-tbtn.ghost{border-color:transparent;background:transparent;color:#5f7b9b}
.dswmc-tbtn:disabled{opacity:.45;cursor:default}
.dswmc-tedit{width:100%;box-sizing:border-box;margin-top:6px;border:1px solid rgba(127,227,255,.3);border-radius:5px;background:rgba(6,12,22,.8);color:#dcebfb;font:inherit;font-size:10px;line-height:1.7;padding:6px 7px;outline:none;resize:vertical;min-height:70px}
.dswmc-tempty{padding:16px 8px;font-size:10px;line-height:1.8;color:#4f6b8c;text-align:center}
.dswmc-tsleeprow{display:flex;align-items:center;gap:7px;padding:6px 2px;border-bottom:1px solid rgba(120,180,255,.06)}
.dswmc-tsleeprow .dswmc-tsname{flex:1;min-width:0;font-size:10px;color:#93aecb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.dswmc-tsleeprow .dswmc-tsmeta{flex:0 0 auto;font-size:8.5px;color:#56718f;font-variant-numeric:tabular-nums}
.dswmc-tpolicy{margin-top:2px;padding:9px 10px;border:1px dashed rgba(120,180,255,.12);border-radius:9px;font-size:9.5px;line-height:1.8;color:#5f7c9c}
.dswmc-tpolicy b{display:block;font-weight:500;color:#82a2c2;letter-spacing:.08em;font-size:9px;margin-bottom:3px}
.dswmc-tfootrow{display:flex;align-items:center;gap:6px;width:100%}
.dswmc-tfootrow .dswmc-tbtn{margin-left:auto}

/* ═══════════════ v11: decay card & recall-aware layout ═══════════════ */
.dswmc-health{position:absolute;right:16px;bottom:88px;width:252px;z-index:9;border:1px solid rgba(120,180,255,.16);border-radius:10px;background:linear-gradient(200deg,rgba(9,16,29,.9),rgba(4,8,15,.95));backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);padding:10px 12px;box-shadow:0 18px 44px rgba(1,4,10,.52);transition:bottom .3s}
.dswmc-health .dswmc-hh{display:flex;align-items:center;gap:6px;margin-bottom:4px;font-size:10.5px;color:#eaf8ff}
.dswmc-health .dswmc-hh .dot{width:5px;height:5px;border-radius:50%;box-shadow:0 0 8px currentColor;flex:0 0 auto}
.dswmc-health .dswmc-hh b{flex:1;min-width:0;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dswmc-health .dswmc-hh .tag{font-size:8.5px;color:#7fe3ff;letter-spacing:.08em;flex:0 0 auto}
.dswmc-health svg{display:block;width:100%;height:52px;overflow:visible}
.dswmc-health .dswmc-hmeta{display:flex;justify-content:space-between;gap:6px;font-size:8.5px;color:#6f8dad;margin-top:2px;font-variant-numeric:tabular-nums}
.dswmc-health .dswmc-hmeta .now{color:#ffcf95}
.dswmc-health .dswmc-hact{display:flex;gap:5px;margin-top:7px}
.dswmc-health .dswmc-hact .dswmc-tbtn{flex:1;text-align:center;padding:4px 2px;font-size:9px}
.dswmc-stage[data-panel="on"] .dswmc-health{bottom:calc(min(40%,300px) + 36px)}
.dswmc-stage[data-panel="grow"] .dswmc-health{bottom:calc(min(62%,470px) + 36px)}
.dswmc-stage.has-recall .dswmc-health{right:344px}
.dswmc-stage.has-recall .dswmc-panel{left:calc(50% - 150px);width:clamp(280px,calc(100% - 360px),600px)}
.dswmc-stage.has-recall.has-left .dswmc-panel{left:calc(50% - 28px);width:clamp(260px,calc(100% - 650px),600px)}
.dswmc-stage.has-recall .dswmc-toast{left:calc(50% - 170px)}
.dswmc-stage.has-recall.has-left .dswmc-toast{left:calc(50% - 28px)}
.dswmc-stage.has-recall .dswmc-chips{left:0;right:340px;transform:none}
.dswmc-stage.has-recall.has-left .dswmc-chips{left:310px;right:340px;padding-left:0}
@media (max-width:860px){
  .dswmc-head{height:46px;padding:0 12px;gap:8px}
  .dswmc-stats{display:none}
  .dswmc-chips{display:none}
  .dswmc-index{width:196px;left:10px;bottom:96px}
    .dswmc-panel{padding:14px 16px 16px}
}
`;

    /* ═══════════════════════════════════════════════════════════
       Canvas engine
       ═══════════════════════════════════════════════════════════ */

    function makeSprite(color) {
      const S = 192;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d');
      const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      grd.addColorStop(0, hexA(color, 1));
      grd.addColorStop(.12, hexA(color, .9));
      grd.addColorStop(.3, hexA(color, .34));
      grd.addColorStop(.58, hexA(color, .09));
      grd.addColorStop(1, hexA(color, 0));
      g.fillStyle = grd;
      g.fillRect(0, 0, S, S);
      return c;
    }

    function createEngine(canvas, stage, hooks, data) {
      const g = canvas.getContext('2d', { alpha: true });
      if (!g) return null;

      const WX0 = 60;
      const WX1 = 1010;
      const SPR = {};
      for (const k in KIND) SPR[k] = makeSprite(KIND[k].c);

      /** 尘点贴图：白核 + 一圈柔光。画几千颗时比 arc 便宜得多，也不会糊成方块。 */
      const DOT = (() => {
        const S = 32;
        const c = document.createElement('canvas');
        c.width = c.height = S;
        const g2 = c.getContext('2d');
        const grd = g2.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
        grd.addColorStop(0, 'rgba(255,255,255,1)');
        grd.addColorStop(.45, 'rgba(255,255,255,.95)');
        grd.addColorStop(.72, 'rgba(205,226,255,.16)');
        grd.addColorStop(1, 'rgba(150,185,255,0)');
        g2.fillStyle = grd;
        g2.fillRect(0, 0, S, S);
        return c;
      })();

      /** 球坐标相机：绕目标环绕，透视投影。 */
      const cam = { yaw: -.44, pitch: .62, dist: 1150, tx: (WX0 + WX1) / 2, ty: 0, tz: 0, fov: 900 };
      /** 相机三角函数缓存：每帧 2.7 万尘点都各算一遍 sin/cos 是最大的 CPU 热点。 */
      const camTrig = { yaw: NaN, pitch: NaN, cy: 1, sy: 0, cp: 1, sp: 0 };

      /* 视野边界：贴到一颗星上读它，也能退到远处看完整片星空。
         以前 dist 被锁在 320~3200、pitch 只能 ±(-.35..1.45)，所以怎么看都像站在同一个位置。 */
      const DIST_MIN = 150;
      const DIST_MAX = 6000;
      const PITCH_MIN = -1.35;
      const PITCH_MAX = 1.35;
      /** 相机目标位姿：非空时每帧缓动逼近；一动手就丢掉（手永远优先）。 */
      let camGoal = null;

      let W = 1;
      let H = 1;
      let dpr = 1;
      let time = 0;
      let last = 0;
      let raf = 0;
      let alive = true;
      let introT = 0;
      let started = false;
      /** 面板被切走 / 最小化时暂停渲染，别在后台白烧 CPU。 */
      let visible = true;
      let pageHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      let visibilityObserver = null;
      const onVisibilityChange = () => {
        pageHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
        if (!pageHidden) last = 0;
      };

      let specs = [];
      let linkSpecs = [];
      let nodes = [];
      let links = [];
      /** 时间链：时间相邻的两条记忆之间的短线，串成顺着旋臂走的那条脉络。 */
      let timeChain = [];
      let byId = new Map();
      /** 星尘：不是记忆，是"体"。几千个细点把记忆体填成一团球状星团。 */
      let dust = [];
      let domain = computeDomain(data.nodes);

      let cursor = domain.hi;
      let prevCursor = domain.hi;
      let playing = false;
      let playT = 0;

      let hover = null;
      let sel = null;
      /** 选中那一条 + 它直接连着的那些，其余星在聚焦时压暗，好让"这一条"看得清。 */
      let selBag = new Set();
      /** 悬停那一条 + 它的邻居：悬停时只把别人减淡，不让它们消失。 */
      let hoverBag = new Set();
      let filterQ = '';
      let hiddenKinds = new Set();
      let pathIds = new Set();
      let pathEdges = new Set();

      const sparks = [];
      const ripples = [];
      const flashes = [];
      let shooters = [];
      let nextShot = 4000;

      let drag = null;
      let orbit = null;
      let panning = null;
      let linking = null;
      let moved = 0;
      let lastPt = null;
      let pointers = new Map();
      let pinch = null;

      /* 摄像头：真手控制（相机画面 → 手形 / 移动）。
         手在画面里移动 → 星图跟手平移；张开 / 握紧 → 拉近 / 推远。
         这些状态只在摄像头开着时存在，关掉立刻清空。 */
      let flickVX = 0;
      let flickVY = 0;
      /* hover 命中不用每个 mousemove 都算，攒到下一帧算一次。 */
      let pointerAt = null;
      let pointerDirty = false;
      /** 最后一次操作的时间：没人动的时候银河会自己慢慢转。 */
      let lastInput = 0;

      /* ---------- 3D 几何 ---------- */

      function xOf(t) {
        const p = clamp((t - domain.lo) / (domain.hi - domain.lo), 0, 1);
        return WX0 + p * (WX1 - WX0);
      }

      function tOfX(x) {
        const p = clamp((x - WX0) / (WX1 - WX0), 0, 1);
        return domain.lo + p * (domain.hi - domain.lo);
      }

      function hashUnit(id, salt) {
        let h = 2166136261 ^ (salt || 0);
        for (let i = 0; i < id.length; i++) {
          h ^= id.charCodeAt(i);
          h = Math.imul(h, 16777619);
        }
        return ((h >>> 0) % 10000) / 10000;
      }

      /** 取小数部分：配黄金比例序列用，让任意数量的星都铺得均匀。 */
      function frac(v) {
        return v - Math.floor(v);
      }

      /** 平滑阶跃：羽化、过渡都用它，避免出现硬边界。 */
      function smoothstep(a, b, x) {
        const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
        return t * t * (3 - 2 * t);
      }

      /** 透视图：世界坐标 → 屏幕坐标 + 深度缩放。 */
      function project(px, py, pz) {
        const x = px - cam.tx;
        const y = py - cam.ty;
        const z = pz - cam.tz;
        if (camTrig.yaw !== cam.yaw || camTrig.pitch !== cam.pitch) {
          camTrig.yaw = cam.yaw;
          camTrig.pitch = cam.pitch;
          camTrig.cy = Math.cos(cam.yaw);
          camTrig.sy = Math.sin(cam.yaw);
          camTrig.cp = Math.cos(cam.pitch);
          camTrig.sp = Math.sin(cam.pitch);
        }
        const cy = camTrig.cy;
        const sy = camTrig.sy;
        const x1 = x * cy - z * sy;
        const z1 = x * sy + z * cy;
        const cp = camTrig.cp;
        const sp = camTrig.sp;
        const y1 = y * cp - z1 * sp;
        const z2 = y * sp + z1 * cp;
        const depth = Math.max(140, z2 + cam.dist);
        const s = cam.fov / depth;
        return { x: W / 2 + x1 * s, y: H / 2 + y1 * s, s: s, depth: depth };
      }

      /** 只给拖拽用：屏幕位移 → 世界时间轴位移。 */
      function screenDxToWorld(dx, scale) {
        const cy = Math.cos(cam.yaw);
        return dx / Math.max(.12, Math.abs(cy) * scale);
      }

      function anchorOf(list) {
        const groups = new Map();
        for (const s of list) {
          const key = String(s.t || '');
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(s);
        }
        const out = [];
        for (const [key, group] of groups) {
          const base = xOf(day(key));
          const n = group.length;
          const step = n > 1 ? Math.min(26, Math.max(16, 200 / n)) : 0;
          group.forEach((s, i) => out.push({ id: s.id, x: base + (i - (n - 1) / 2) * step }));
        }
        out.sort((a, b) => a.x - b.x || (a.id < b.id ? -1 : 1));
        const MIN = 26;
        let drift = 0;
        for (let i = 1; i < out.length; i++) {
          const need = out[i - 1].x + MIN;
          if (out[i].x < need) {
            drift += need - out[i].x;
            out[i].x = need;
          }
        }
        if (drift > 0) {
          const back = drift / out.length;
          for (const it of out) it.x -= back;
        }
        const map = new Map();
        for (const it of out) map.set(it.id, it.x);
        return map;
      }

      /**
       * 记忆体的形状：沿时间是一根长轴，垂直于时间的截面是一个圆。
       * 半径按椭球剖面收放（两端收、中间鼓），所以整体像一团有体积的脑，而不是一条线。
       */
      const BODY_R = 520;

      /** 选中一条时，把它的直接联想装进一个集合：聚焦时其余星压暗，这一条才看得清。 */
      function markSel(n) {
        selBag = new Set();
        if (!n) return;
        selBag.add(n.id);
        // 联想线两端
        for (const L of links) {
          if (L.a === n) selBag.add(L.b.id);
          else if (L.b === n) selBag.add(L.a.id);
        }
        // 时间脉络上紧挨着的两条（同一条臂里的前后记忆）
        for (const L of timeChain) {
          if (L.a === n) selBag.add(L.b.id);
          else if (L.b === n) selBag.add(L.a.id);
        }
      }

      function buildWorld(prevPos) {
        byId.clear();
        // 多旋臂盘：一类记忆一条臂，臂内按时间从核心往外（最早在中心，最新在外沿）。
        // 每臂内部按名次等距铺开，再叠一层黄金比例交错，所以"某几天写得特别多"也不会挤成一坨。
        // 半径用 R0..R1 的等距 + 交错抖动；冷星额外往外推一点，视觉上自己落灰。
        const R0 = 150;
        const R1 = 1010;
        // 六条旋臂（间距 2π/6 = 60°）。扭角收在半圈左右，否则又会卷成蚊香。
        const TWIST = Math.PI * .55;
        const ARM_STEP = (Math.PI * 2) / 6;
        // 七类归到六条臂上：偏好与约定合成一条（它们都是"说好的事"），其余各占一条
        const KIND_ARM = { fact: 0, pref: 1, commit: 1, event: 2, mind: 3, scar: 4, now: 5 };
        // 类别只在颜色和一个很小的径向微偏移上体现，不再各给角度子扇区（否则同一臂上会互相撞）
        const KIND_SUB = { fact: 0, pref: -.26, commit: .26, now: .46, mind: 0, event: -.24, scar: .24 };
        const armKey = (kind) => (typeof KIND_ARM[kind] === 'number' ? KIND_ARM[kind] : 2);
        const armBase = (kind) => armKey(kind) * ARM_STEP;
        const ordered = specs.slice().sort((a, b) => (day(a.t) - day(b.t)) || (a.id < b.id ? -1 : 1));
        // 每条主臂一个"桶"：桶内按时间等距铺开，某几天写得特别多也不会挤在同一圈。
        const armIds = new Map();
        for (const spec of ordered) {
          const k = armKey(spec.kind);
          if (!armIds.has(k)) armIds.set(k, []);
          armIds.get(k).push(spec.id);
        }
        const rank = new Map();
        const armSize = new Map();
        for (const [kind, ids] of armIds) {
          armSize.set(kind, ids.length);
          ids.forEach((id, i) => rank.set(id, i));
        }
        nodes = specs.map((spec) => {
          const t = day(spec.t);
          const old = prevPos && prevPos.get(spec.id);
          const total = Math.max(1, armSize.get(armKey(spec.kind)) || 1);
          const idx = rank.has(spec.id) ? rank.get(spec.id) : 0;
          // u: 0 = 本臂最早（贴核心），1 = 本臂最新（外沿）
          const u = clamp((idx + .5) / total, 0, 1);
          const arm = armBase(spec.kind);
          // 臂内用黄金比例序列铺角度，桶内任意星数都不会叠；径向只做小幅错开
          const spread = frac(idx * 0.6180339887);
          const spread2 = frac(idx * 0.4142135624);
          const jit = (spread - .5) * .44;
          const r = R0 + u * (R1 - R0) + (spread2 - .5) * 20 + (KIND_SUB[spec.kind] || 0) * 16 + (spec.cold ? 62 : 0);
          const a = arm + u * TWIST + jit;
          const tx = Math.cos(a) * r;
          const tz = Math.sin(a) * r;
          // 盘面厚度：越重越贴盘面，越靠中心越厚
          const ty = (hashUnit(spec.id, 9) - .5) * (30 * (1 - u * .55) + 8) * (1.3 - spec.w * .55);
          const n = {
            id: spec.id, t: t, ts: spec.t, kind: spec.kind, w: spec.w,
            title: spec.title, quote: spec.quote, note: spec.note, tags: spec.tags,
            tx: tx, ty: ty, tz: tz,
            x: old ? old.x : tx,
            y: old ? old.y : ty,
            z: old ? old.z : tz,
            vx: 0, vy: 0, vz: 0,
            ph: Math.random() * Math.PI * 2,
            live: false, hidden: false, match: true,
            uses: Number(spec.uses) || 0,
            cold: !!spec.cold,
            iso: !!spec.iso,
            hitsToday: !!spec.hitsToday,
            lastUsedAt: Number(spec.lastUsedAt) || 0,
            hitAt: 0,
          };
          byId.set(n.id, n);
          return n;
        });
        links = linkSpecs.map((l) => ({ a: byId.get(l.a), b: byId.get(l.b), s: l.s })).filter((l) => l.a && l.b);
        // 时间链：只在同一条臂内部串相邻的法记忆，跨臂乱连会把盘面织成蜘蛛网
        timeChain = [];
        const byKindOrder = new Map();
        for (const spec of ordered) {
          if (!byKindOrder.has(spec.kind)) byKindOrder.set(spec.kind, []);
          byKindOrder.get(spec.kind).push(spec);
        }
        for (const list of byKindOrder.values()) {
          for (let i = 1; i < list.length; i++) {
            const pa = byId.get(list[i - 1].id);
            const pb = byId.get(list[i].id);
            if (pa && pb) timeChain.push({ a: pa, b: pb });
          }
        }

        // 标签重合的弱连线：不写库，只画。星星点点的网状结构全靠它，
        // 不然 87 颗星里 51 颗是孤岛，看着就是一盘散沙。
        const tagIndex = new Map();
        for (const n of nodes) {
          for (const tag of n.tags || []) {
            if (!tagIndex.has(tag)) tagIndex.set(tag, []);
            tagIndex.get(tag).push(n);
          }
        }
        weakLinks = [];
        for (const list of tagIndex.values()) {
          if (list.length < 2 || list.length > 12) continue;
          for (let i = 0; i < list.length && weakLinks.length < 240; i++) {
            for (let j = i + 1; j < list.length && weakLinks.length < 240; j++) {
              if (list[i].kind === list[j].kind && list.length > 8) continue; // 同臂已经由时间链连了
              weakLinks.push({ a: list[i], b: list[j], s: clamp(.12 + list.length * .03, .1, .5) });
            }
          }
          if (weakLinks.length >= 240) break;
        }
        // 刷新数据时节点对象会整批重建：把 sel / hover 重新指到新对象上，
        // 否则按对象身份比较的连线/邻居集合会全部失配（选中高亮丢失、旧节点重影）。
        sel = sel ? (byId.get(sel.id) || null) : null;
        hover = hover ? (byId.get(hover.id) || null) : null;
        hoverBag = new Set();
        if (hover) {
          hoverBag.add(hover.id);
          for (const L of links) {
            if (L.a === hover) hoverBag.add(L.b.id);
            else if (L.b === hover) hoverBag.add(L.a.id);
          }
        }
        markSel(sel);
        buildDust();
        applyFilter();
        if (constellation) updateConstellationEdges();
      }

      /**
       * 星尘：极坐标双旋臂，越靠核心越密，向外扭成两条臂；
       * 再加一团高密度的核，中心自然过曝——不画任何圆盘。
       */
      function buildDust() {
        dust = [];
        if (!nodes.length) return;
        const cols = ['#ffffff', '#e6f0ff', '#d2e4ff', '#c2d0ff', '#f0e9ff'];
        const R0 = 95;
        const R1 = 1040;
        const TWIST = Math.PI * .55;
        // 六条臂的尘量按该臂的星数配（带一个下限 0.07，免得只有 1 颗星的那条臂干掉）：
        // 臂脊亮度也有主次，但差距不再像两臂时那么极端。
        const ARM_STEP = (Math.PI * 2) / 6;
        const ARM_LAYOUT = [
          { base: 0 * ARM_STEP, weight: .355, width: 1, ridge: 1.45 },
          { base: 1 * ARM_STEP, weight: .128, width: 1.15, ridge: 1.15 },
          { base: 2 * ARM_STEP, weight: .134, width: 1.1, ridge: 1.2 },
          { base: 3 * ARM_STEP, weight: .188, width: 1, ridge: 1.4 },
          { base: 4 * ARM_STEP, weight: .122, width: 1.15, ridge: 1.15 },
          { base: 5 * ARM_STEP, weight: .073, width: 1.25, ridge: 1.05 },
        ];
        // ── 第一层：一整层连续的晕 ────────────────────────────────────────
        // 从核心一直铺到 2.6R，密度按同一个幂律往下走，**没有任何截止半径**。
        // 这是"圆边"的根治法：盘和背景之间不再有分界线，因为根本没有"盘内/盘外"两批点。
        const HALO = 7000;
        for (let i = 0; i < HALO; i++) {
          const rn = Math.pow(Math.random(), .62);
          const r = R1 * 2.6 * rn + (Math.random() - .5) * 60;
          const ang = Math.random() * Math.PI * 2;
          const fade = Math.pow(1 - Math.min(1, r / (R1 * 2.6)), .65);
          dust.push({
            x: Math.cos(ang) * r,
            y: (Math.random() - .5) * (26 + 40 * (1 - rn)),
            z: Math.sin(ang) * r,
            r: .3 + Math.random() * .62,
            c: cols[(Math.random() * cols.length) | 0],
            a: .52 * fade * (.6 + .4 * Math.random()),
            h: 1,
            g: 1,
            ph: Math.random() * Math.PI * 2,
          });
        }

        // ── 第二层：旋臂，叠在晕上面 ──────────────────────────────────────
        // 只在 1.05R 以内出臂；外缘用长羽化（0.72→1.06）融进晕里，不留"扫帚头"。
        let guard = 0;
        while (guard < 11000) {
          guard++;
          const rNorm = Math.pow(Math.random(), .62);
          const r = 22 + rNorm * (R1 * 1.05 - 22) + (Math.random() - .5) * 46;
          const edge = 1 - smoothstep(.64, 1.02, rNorm);
          let pick = Math.random();
          let armSpec = ARM_LAYOUT[0];
          for (const candidate of ARM_LAYOUT) {
            if (pick < candidate.weight) {
              armSpec = candidate;
              break;
            }
            pick -= candidate.weight;
          }
          const gauss = (Math.random() + Math.random() + Math.random() - 1.5) * 0.85;
          // 臂宽放宽一档（σ .14+.26u）：臂自己往两侧铺，臂间的缝就不是一条黑带，
          // 也不至于宽到把六条臂糊成盘（2σ ≈ 0.85 × 60° 间距）。
          const sigma = (.14 + rNorm * .26) * ARM_STEP * armSpec.width;
          const ang = armSpec.base + rNorm * TWIST + gauss * sigma;
          const ridge = Math.abs(gauss) < .5 ? armSpec.ridge : 1;
          dust.push({
            x: Math.cos(ang) * r,
            y: (Math.random() - .5) * (54 * (1 - rNorm * .5) + 8),
            z: Math.sin(ang) * r,
            r: .32 + Math.random() * .95,
            c: cols[(Math.random() * cols.length) | 0],
            a: (.46 + .52 * (1 - rNorm * .55)) * (.6 + .4 * Math.random()) * ridge * edge,
            h: 0,
            ph: Math.random() * Math.PI * 2,
          });
        }

        // ── 第二点五层：缝里的尘 ────────────────────────────────────────
        // 专门填"臂与臂之间"：任意方位、亮度只有臂的 1/4，向外平滑淡出（.6→1.1），
        // 不给自己留截止半径——所以不会又画出一圈圆边。
        const GAP = 5000;
        for (let i = 0; i < GAP; i++) {
          const rn = Math.pow(Math.random(), .62);
          const r = 22 + rn * (R1 * 1.08 - 22);
          // 淡出区间拉到 1.15：盘缘那一段由它和臂的延续一起接住，落差更平
          if (Math.random() > 1 - smoothstep(.6, 1.15, rn)) continue;
          const ang = Math.random() * Math.PI * 2;
          dust.push({
            x: Math.cos(ang) * r,
            y: (Math.random() - .5) * (46 * (1 - rn * .5) + 8),
            z: Math.sin(ang) * r,
            r: .3 + Math.random() * .56,
            c: cols[(Math.random() * cols.length) | 0],
            a: .28 * (.6 + .4 * Math.random()),
            h: 1,
            g: 1,
            ph: Math.random() * Math.PI * 2,
          });
        }

        // ── 第三层：臂的延续 ────────────────────────────────────────────
        // 每条臂从 1.0R 顺着同一旋向继续甩到 ~2.15R，越远越淡。
        // 这一层是"圆边"最后一块补丁：臂在盘缘处不再断掉，而是稀稀地化进晕里。
        const CONT = 4000;
        for (let i = 0; i < CONT; i++) {
          let pick = Math.random();
          let armSpec = ARM_LAYOUT[0];
          for (const candidate of ARM_LAYOUT) {
            if (pick < candidate.weight) {
              armSpec = candidate;
              break;
            }
            pick -= candidate.weight;
          }
          const t = Math.random();
          // 从 0.95R 就接上，一直甩到 2.15R；外段亮一点，盘缘才不会突然暗下去
          const r = R1 * (.95 + t * 1.2) + (Math.random() - .5) * 70;
          const ang = armSpec.base + TWIST * (1 + t * .85) + (Math.random() - .5) * (.1 + t * .6);
          const fade = Math.pow(1 - t, 1.5);
          dust.push({
            x: Math.cos(ang) * r,
            y: (Math.random() - .5) * (22 + 30 * t),
            z: Math.sin(ang) * r,
            r: .3 + Math.random() * .58,
            c: cols[(Math.random() * cols.length) | 0],
            a: .54 * fade * (.6 + .4 * Math.random()),
            h: 0,
            g: 1,
            ph: Math.random() * Math.PI * 2,
          });
        }

        // 只剩一小撮最亮的核点在正中心；其余亮度全部交给上面那条连续的密度曲线，
        // 这样从核心到外缘是平滑过渡，不会出现"密→疏"突然换挡的一圈边界。
        for (let i = 0; i < 320; i++) {
          const rr = Math.pow(Math.random(), 1.15);
          const ang = Math.random() * Math.PI * 2;
          dust.push({
            x: Math.cos(ang) * rr * 62,
            y: (Math.random() - .5) * 26 * (1 - rr * .4),
            z: Math.sin(ang) * rr * 62,
            r: .35 + Math.random() * .55,
            c: '#ffffff',
            a: .45 + Math.random() * .4,
            ph: Math.random() * Math.PI * 2,
          });
        }
        // 同色聚在一起，drawDust 每帧只需切换几次 fillStyle 而不是几万次
        dust.sort((a, b) => (a.c < b.c ? -1 : a.c > b.c ? 1 : 0));
      }

      /** 中心的小亮核：半径很小、衰减很快，看起来是过曝的星团核心，不是一圈雾。 */
      function drawCore() {
        if (!nodes.length) return;
        const c = project(0, 0, 0);
        const r = Math.max(30, 78 * clamp(cam.fov / cam.dist, .3, 2.2));
        const grd = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
        grd.addColorStop(0, 'rgba(255,255,255,.5)');
        grd.addColorStop(.28, 'rgba(235,244,255,.24)');
        grd.addColorStop(.62, 'rgba(150,190,255,.06)');
        grd.addColorStop(1, 'rgba(90,130,220,0)');
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = grd;
        g.beginPath();
        if (g.ellipse) g.ellipse(c.x, c.y, r, r * .55, 0, 0, 6.2832);
        else g.arc(c.x, c.y, r, 0, 6.2832);
        g.fill();
        g.globalCompositeOperation = 'source-over';
      }

      let dustTwinkleAt = -1e9;

      function drawDust() {
        if (!dust.length) return;
        const zoomK = cam.dist / cam.fov;
        const tx = cam.tx, ty = cam.ty, tz = cam.tz;
        if (camTrig.yaw !== cam.yaw || camTrig.pitch !== cam.pitch) {
          camTrig.yaw = cam.yaw;
          camTrig.pitch = cam.pitch;
          camTrig.cy = Math.cos(cam.yaw);
          camTrig.sy = Math.sin(cam.yaw);
          camTrig.cp = Math.cos(cam.pitch);
          camTrig.sp = Math.sin(cam.pitch);
        }
        const cy = camTrig.cy, sy = camTrig.sy, cp = camTrig.cp, sp = camTrig.sp;
        const halfW = W / 2, halfH = H / 2, fov = cam.fov, cdist = cam.dist;
        const twGlobal = .82 + .18 * Math.sin(time * .00055);
        // 尘点闪烁比星慢得多：每 ~8 帧更新一次就够，省掉每帧 2.7 万次 sin
        const refreshTw = time - dustTwinkleAt > 130;
        if (refreshTw) dustTwinkleAt = time;
        g.globalCompositeOperation = 'lighter';
        let lastColor = '';
        for (let i = 0; i < dust.length; i++) {
          const d = dust[i];
          if (refreshTw) d.tw = .82 + .18 * Math.sin(time * .00055 + d.ph);
          // 直接内联投影：不创建每帧 2.7 万个临时对象，也不重复算 sin/cos
          const x = d.x - tx;
          const y = d.y - ty;
          const z = d.z - tz;
          const x1 = x * cy - z * sy;
          const z1 = x * sy + z * cy;
          const y1 = y * cp - z1 * sp;
          const depth = Math.max(140, y * sp + z1 * cp + cdist);
          const s = fov / depth;
          const sx = halfW + x1 * s;
          const sy2 = halfH + y1 * s;
          if (sx < -12 || sx > W + 12 || sy2 < -12 || sy2 > H + 12) continue;
          // 单点尺寸/坐标取整：要硬像素点（他 v8.3 就定过），否则密集处会糊成软边毛边。
          const sz = Math.max(1, Math.min(2, Math.round(d.r * clamp(s * zoomK, .5, 2.4) * 1.6)));
          const tw = refreshTw ? d.tw : (d.tw != null ? d.tw : twGlobal);
          const depthFade = clamp(1.55 - depth / 2600, .16, 1);
          let alpha = d.a * tw * depthFade * dustGain;
          if (d.h) alpha *= hazeK;
          if (d.g) alpha *= gapK;
          g.globalAlpha = alpha;
          if (d.c !== lastColor) {
            g.fillStyle = d.c;
            lastColor = d.c;
          }
          g.fillRect(Math.round(sx - sz * .5), Math.round(sy2 - sz * .5), sz, sz);
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
      }

      function applyFilter() {
        const q = filterQ.trim().toLowerCase();
        for (const n of nodes) {
          let match = true;
          if (q) {
            const hay = (n.title + ' ' + n.quote + ' ' + n.note + ' ' + (n.tags || []).join(' ')).toLowerCase();
            match = hay.indexOf(q) >= 0;
          }
          n.hidden = hiddenKinds.has(n.kind);
          n.match = match;
        }
      }

      /** 只解时间轴：x 拉回日期，y / z 松弛。 */
      function physics() {
        const n = nodes;
        for (let i = 0; i < n.length; i++) {
          const a = n[i];
          for (let j = i + 1; j < n.length; j++) {
            const b = n[j];
            const dx = (b.x - a.x) * .5;
            const dy = b.y - a.y;
            const dz = (b.z - a.z) * .5;
            const d2 = dx * dx + dy * dy + dz * dz + 80;
            if (d2 > 22500) continue;
            const d = Math.sqrt(d2);
            const f = 2400 / d2;
            a.vx -= (dx / d) * f;
            a.vy -= (dy / d) * f;
            b.vx += (dx / d) * f;
            b.vy += (dy / d) * f;
          }
        }
        for (const L of links) {
          const a = L.a;
          const b = L.b;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dz = b.z - a.z;
          const d = Math.hypot(dx, dy, dz) || 1;
          const rest = 90 + (1 - L.s) * 160;
          const f = (d - rest) * .0018 * L.s;
          a.vx += (dx / d) * f;
          a.vy += (dy / d) * f;
          b.vx -= (dx / d) * f;
          b.vy -= (dy / d) * f;
        }
        for (const a of nodes) {
          // 三个方向都弹回各自的锚点：x 是日期，y/z 是截面圆上的位置
          a.vx += (a.tx - a.x) * .05;
          a.vy += (a.ty - a.y) * .045;
          a.vz += (a.tz - a.z) * .045;
          a.vx *= .86;
          a.vy *= .86;
          a.vz *= .86;
          a.x += a.vx;
          a.y += a.vy;
          a.z += a.vz;
        }
      }

      /* ---------- 背景 ---------- */

      function buildBg() {
        const bgc = document.createElement('canvas');
        bgc.width = Math.max(1, Math.round(W));
        bgc.height = Math.max(1, Math.round(H));
        const b = bgc.getContext('2d');

        // 底色只做上下渐变：原来用径向渐变，等于在画面正中画了个大圆，四角一圈都看得见。
        const base = b.createLinearGradient(0, 0, 0, H);
        base.addColorStop(0, '#080e1a');
        base.addColorStop(.42, '#050912');
        base.addColorStop(1, '#02050b');
        b.fillStyle = base;
        b.fillRect(0, 0, W, H);

        const neb = [
          [.30, .34, .40, '#1e4b7a', .11],
          [.70, .28, .34, '#3a2a6b', .10],
          [.56, .72, .40, '#123d5c', .08],
          [.14, .76, .28, '#5a3a24', .06],
        ];
        b.globalCompositeOperation = 'lighter';
        for (const [px, py, pr, col, al] of neb) {
          const r = Math.max(W, H) * pr;
          const ng = b.createRadialGradient(W * px, H * py, 0, W * px, H * py, r);
          ng.addColorStop(0, hexA(col, al));
          ng.addColorStop(.5, hexA(col, al * .3));
          ng.addColorStop(1, hexA(col, 0));
          b.fillStyle = ng;
          b.beginPath();
          b.arc(W * px, H * py, r, 0, Math.PI * 2);
          b.fill();
        }
        b.globalCompositeOperation = 'source-over';


        // 只柔化四条边：圆形渐隐会留下一圈看得见的边界，所以不做径向遮罩
        const fade = Math.max(40, Math.round(Math.min(W, H) * .14));
        const edges = [
          [0, 0, fade, H, 0, 0, fade, 0],
          [W - fade, 0, fade, H, W, 0, W - fade, 0],
          [0, 0, W, fade, 0, 0, 0, fade],
          [0, H - fade, W, fade, 0, H, 0, H - fade],
        ];
        b.globalCompositeOperation = 'destination-out';
        for (const [x, y, w, h, x0, y0, x1, y1] of edges) {
          const grd = b.createLinearGradient(x0, y0, x1, y1);
          grd.addColorStop(0, 'rgba(0,0,0,1)');
          grd.addColorStop(1, 'rgba(0,0,0,0)');
          b.fillStyle = grd;
          b.fillRect(x, y, Math.max(1, w), Math.max(1, h));
        }
        b.globalCompositeOperation = 'source-over';
        return bgc;
      }

      let bgLayer = null;

      function makeStars(count, rmin, rmax, amin, amax) {
        const out = [];
        for (let i = 0; i < count; i++) {
          out.push({
            x: Math.random() * W, y: Math.random() * H,
            r: lerp(rmin, rmax, Math.random()),
            a: lerp(amin, amax, Math.random()),
            p: .03 + Math.random() * .35,
            s: .4 + Math.random() * 1.6,
            ph: Math.random() * Math.PI * 2,
          });
        }
        return out;
      }

      let starsFar = [];
      let starsNear = [];
      let starsDeep = [];

      function buildStarField() {
        starsDeep = makeStars(Math.round((W * H) / 16000), .3, .6, .05, .18);
        starsFar = makeStars(Math.round((W * H) / 11000), .35, .8, .07, .26);
        starsNear = makeStars(Math.round((W * H) / 30000), .6, 1.4, .16, .45);
      }

      /* ---------- 绘制 ---------- */

      function drawBase() {
        g.clearRect(0, 0, W, H);
        if (bgLayer) g.drawImage(bgLayer, 0, 0, W, H);

        g.globalCompositeOperation = 'lighter';
        const paint = (arr, k, drift) => {
          for (const s of arr) {
            const x = mod(s.x - cam.yaw * 260 * s.p * k + drift, W + 20) - 10;
            const y = mod(s.y - cam.pitch * 160 * s.p * k, H + 20) - 10;
            const tw = .55 + .45 * Math.sin(time * .001 * s.s + s.ph);
            g.globalAlpha = s.a * tw;
            g.fillStyle = '#cfe4ff';
            g.beginPath();
            g.arc(x, y, s.r, 0, 6.2832);
            g.fill();
          }
        };
        paint(starsDeep, .3, 0);
        paint(starsFar, .6, 0);
        paint(starsNear, 1.1, 0);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
      }

      function drawShooters() {
        if (time > nextShot) {
          nextShot = time + 6000 + Math.random() * 9000;
          const fromLeft = Math.random() > .4;
          shooters.push({
            x: fromLeft ? -40 : W + 40,
            y: Math.random() * H * .5,
            vx: (fromLeft ? 1 : -1) * (W * .45 + Math.random() * W * .3),
            vy: H * .14 + Math.random() * H * .1,
            t0: time,
            life: 900 + Math.random() * 500,
          });
        }
        g.globalCompositeOperation = 'lighter';
        for (let i = shooters.length - 1; i >= 0; i--) {
          const s = shooters[i];
          const age = (time - s.t0) / s.life;
          if (age >= 1) {
            shooters.splice(i, 1);
            continue;
          }
          const k = age * s.life / 1000;
          const x = s.x + s.vx * k;
          const y = s.y + s.vy * k;
          const a = Math.sin(age * Math.PI) * .8;
          const len = 40 + Math.random() * 8;
          const h = Math.hypot(s.vx, s.vy) || 1;
          const dx = s.vx / h;
          const dy = s.vy / h;
          const grad = g.createLinearGradient(x, y, x - dx * len, y - dy * len);
          grad.addColorStop(0, 'rgba(220,245,255,' + a + ')');
          grad.addColorStop(1, 'rgba(120,190,255,0)');
          g.strokeStyle = grad;
          g.lineWidth = 1.3;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - dx * len, y - dy * len);
          g.stroke();
        }
        g.globalCompositeOperation = 'source-over';
      }

      /** 时间轴：3D 里的一条发光脊线，两端渐隐。 */
      function drawAxis() {
        const a = project(WX0 - 160, 0, 0);
        const b = project(WX1 + 160, 0, 0);
        const grad = g.createLinearGradient(a.x, a.y, b.x, b.y);
        grad.addColorStop(0, 'rgba(120,190,255,0)');
        grad.addColorStop(.22, 'rgba(120,190,255,.5)');
        grad.addColorStop(.78, 'rgba(120,190,255,.5)');
        grad.addColorStop(1, 'rgba(120,190,255,0)');
        g.strokeStyle = grad;
        g.lineWidth = 1;
        g.beginPath();
        const steps = 24;
        for (let i = 0; i <= steps; i++) {
          const t = WX0 - 160 + ((WX1 - WX0 + 320) * i) / steps;
          const p = project(t, Math.sin(t * .004 + time * .0002) * 10, 0);
          if (i === 0) g.moveTo(p.x, p.y);
          else g.lineTo(p.x, p.y);
        }
        g.stroke();
      }

      /** 沿时间轴打月份刻度：让这片星空有坐标感，像一张档案图而不是一团散点。 */
      function drawTicks() {
        if (!nodes.length) return;
        const start = new Date(domain.lo);
        let yy = start.getUTCFullYear();
        let mm = start.getUTCMonth();
        const y0 = -BODY_R * .16;
        g.font = '400 10px "PingFang SC","Microsoft YaHei",sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'top';
        for (let i = 0; i < 14; i++) {
          const t = Date.UTC(yy, mm, 1);
          if (t >= domain.lo && t <= domain.hi) {
            const p = project(xOf(t), y0, 0);
            g.strokeStyle = 'rgba(126,190,255,.26)';
            g.lineWidth = 1;
            g.beginPath();
            g.moveTo(p.x, p.y - 7);
            g.lineTo(p.x, p.y + 7);
            g.stroke();
            g.fillStyle = 'rgba(126,170,215,.55)';
            g.fillText(mm + 1 + '月', p.x, p.y + 11);
          }
          mm++;
          if (mm > 11) {
            mm = 0;
            yy++;
          }
          if (Date.UTC(yy, mm, 1) > domain.hi) break;
        }
      }

      /** 顺着旋臂走的那条时间脉络：一条淡光合成的线，把相邻的两个时间点接起来。 */
      function drawTimeChain() {
        if (timeChain.length < 1) return;
        // 平时就把整条时间脉络淡淡画出来（不再只在选中时才出现）；
        // 选中时把与它相邻的两段提亮。
        g.globalCompositeOperation = 'lighter';
        for (const L of timeChain) {
          if (L.a.hidden || L.b.hidden) continue;
          const near = sel && (L.a === sel || L.b === sel);
          if (emphasis && !emphasis.has(L.a.id) && !emphasis.has(L.b.id)) continue;
          const pa = project(L.a.x, L.a.y, L.a.z);
          const pb = project(L.b.x, L.b.y, L.b.z);
          g.strokeStyle = near ? 'rgba(190,230,255,.42)' : 'rgba(150,205,255,.055)';
          g.lineWidth = near ? 1.4 : .8;
          g.beginPath();
          g.moveTo(pa.x, pa.y);
          g.lineTo(pb.x, pb.y);
          g.stroke();
        }
        g.globalCompositeOperation = 'source-over';
      }

      function drawLinks() {
        // 没选中任何星时也把真实连线淡淡画出来：否则 17 条连线平时根本看不见，
        // 整张图就只剩一堆互相无关的点。
        const anySel = !!sel;
        for (const L of links) {
          if (anySel && L.a !== sel && L.b !== sel) continue;
          const a = L.a;
          const b = L.b;
          if (a.hidden && b.hidden) continue;
          const live = a.t <= cursor && b.t <= cursor;
          const focus = (sel && (sel === a || sel === b)) || pathIds.has(a.id) || pathIds.has(b.id);
          const onPath = pathEdges.has(a.id + '|' + b.id) || pathEdges.has(b.id + '|' + a.id);
          const dim = a.hidden || b.hidden || (!a.match && filterQ.trim() !== '') || (!b.match && filterQ.trim() !== '');
          const ghosted = !!emphasis && !emphasis.has(a.id) && !emphasis.has(b.id);
          const pa = project(a.x, a.y, a.z);
          const pb = project(b.x, b.y, b.z);

          let alpha = (live ? .12 + L.s * .24 : .02) * (focus ? 2.2 : 1);
          alpha *= clamp(1.5 - (pa.depth + pb.depth) / 4600, .25, 1);
          if (!anySel) alpha *= .45;
          if (onPath) alpha = .8;
          if (dim) alpha *= .2;
          if (ghosted) alpha *= .18;
          if (sel && !focus && !onPath) alpha *= .45;

          const col = onPath ? '255,198,110' : a.kind === 'scar' || b.kind === 'scar' ? '255,107,129' : '120,190,255';

          // 直线 + 双层描边：先画一层宽而淡的晕，再叠一根细亮线，像星座图里的连线
          g.globalCompositeOperation = 'lighter';
          g.beginPath();
          g.moveTo(pa.x, pa.y);
          g.lineTo(pb.x, pb.y);
          g.strokeStyle = 'rgba(' + col + ',' + alpha * .32 + ')';
          g.lineWidth = onPath ? 3.4 : focus ? 2.6 : 1.8;
          g.stroke();
          g.beginPath();
          g.moveTo(pa.x, pa.y);
          g.lineTo(pb.x, pb.y);
          g.strokeStyle = 'rgba(' + col + ',' + alpha + ')';
          g.lineWidth = onPath ? 1.5 : focus ? 1 : .7;
          g.stroke();
          g.globalCompositeOperation = 'source-over';

          if (live && L.s > .42) {
            const tt = (time * .00016 + a.ph) % 1;
            const px = pa.x + (pb.x - pa.x) * tt;
            const py = pa.y + (pb.y - pa.y) * tt;
            g.globalCompositeOperation = 'lighter';
            g.globalAlpha = (focus ? .85 : .28) * (dim ? .2 : 1);
            g.fillStyle = 'rgb(' + col + ')';
            g.beginPath();
            g.arc(px, py, onPath ? 2 : 1.4, 0, 6.2832);
            g.fill();
            g.globalAlpha = 1;
            g.globalCompositeOperation = 'source-over';
          }
        }
      }

      /**
       * 一条从 (x,y) 朝 ang 方向射出、越远越淡的光针。
       * 用来替代"圆环"做高亮：星该有的语言是光和尖，不是描边。
       */
      function ray(x, y, ang, len, width, color, alpha) {
        const x2 = x + Math.cos(ang) * len;
        const y2 = y + Math.sin(ang) * len;
        const grd = g.createLinearGradient(x, y, x2, y2);
        grd.addColorStop(0, hexA(color, alpha));
        grd.addColorStop(.55, hexA(color, alpha * .45));
        grd.addColorStop(1, hexA(color, 0));
        g.strokeStyle = grd;
        g.lineWidth = width;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x2, y2);
        g.stroke();
      }

      /**
       * 星光闪烁。之前的毛病是：抖动频率放在 0.35~0.7Hz（每 1.4~2.9s 起伏一次），
       * 于是"每一颗星都在持续抖"——那才是看着快的原因，不是爆闪。
       * 现在：
       * ① 抖动换成 0.03~0.06Hz 的极慢起伏（20~35 秒一个周期），只让画面"活着"，不闪；
       * ② 爆闪仍然偶发（分钟一次量级），包络用 sin² 平滑进出，不再像开关一样啪一下；
       * ③ 越重的星振幅略大；冷星几乎完全静止。
       */
      function twinkleOf(n, t) {
        const cold = !!n.cold;
        const amp = cold ? .015 + n.w * .015 : .03 + n.w * .06;
        const f1 = .00018 + (Math.abs(n.ph) % .00011); // 周期 ≈ 23~35s
        const f2 = .00029 + (Math.abs(n.ph * .7) % .00013); // 周期 ≈ 15~28s
        const jitter = (Math.sin(t * f1 + n.ph) * .62 + Math.sin(t * f2 + n.ph * 2.7) * .38) * amp;
        // 时隙 2.4~4.2s：同一颗星要等好几秒才有一次"抽签"
        const slotMs = 2400 + (Math.abs(n.ph) * 260) % 1800;
        const slot = Math.floor(t / slotMs + Math.abs(n.ph) * 10);
        if (n.twSlot !== slot) {
          n.twSlot = slot;
          n.twRoll = hashUnit(n.id + '|' + slot, 7);
        }
        const roll = n.twRoll == null ? hashUnit(n.id + '|' + slot, 7) : n.twRoll;
        // 更苛刻的触发：重星约 25~40 秒闪一次，轻星更少；冷星基本不闪
        const threshold = cold ? .9985 : .978 - n.w * .012;
        let spark = 0;
        if (roll > threshold) {
          const frac = (t / slotMs) % 1;
          // sin² 平滑窗口：慢慢亮、慢慢收，不会"啪"地跳一下
          const w = Math.sin(Math.PI * Math.min(1, Math.max(0, (frac - .12) / .76)));
          spark = w * w * .9;
        }
        return { k: 1 + jitter + spark * .2, spark, amp };
      }

      function spike(x, y, r, kind, a) {
        const gr = r * 6.2;
        g.drawImage(SPR[kind], x - gr, y - gr, gr * 2, gr * 2);
        g.save();
        g.translate(x, y);
        g.scale(4, 1);
        g.globalAlpha = a * .1;
        g.drawImage(SPR[kind], -gr, -gr, gr * 2, gr * 2);
        g.restore();
        g.save();
        g.translate(x, y);
        g.scale(1, 4);
        g.globalAlpha = a * .065;
        g.drawImage(SPR[kind], -gr, -gr, gr * 2, gr * 2);
        g.restore();
      }

      /** 标签重合的弱连线：一层很淡的网，把"同一主题"这件事画出来。 */
      function drawWeakLinks() {
        if (!weakLinks.length) return;
        g.globalCompositeOperation = 'lighter';
        for (const L of weakLinks) {
          const a = L.a;
          const b = L.b;
          if (a.hidden || b.hidden) continue;
          if (sel && (sel === a || sel === b)) continue;
          if (emphasis && !emphasis.has(a.id) && !emphasis.has(b.id)) continue;
          if (filterQ.trim() !== '' && (!a.match || !b.match)) continue;
          const pa = project(a.x, a.y, a.z);
          const pb = project(b.x, b.y, b.z);
          let alpha = .045 + L.s * .12;
          alpha *= clamp(1.45 - (pa.depth + pb.depth) / 5200, .18, 1);
          g.strokeStyle = 'rgba(126,178,255,' + alpha + ')';
          g.lineWidth = .55;
          g.beginPath();
          g.moveTo(pa.x, pa.y);
          g.lineTo(pb.x, pb.y);
          g.stroke();
        }
        g.globalCompositeOperation = 'source-over';
      }

      function drawNodes() {
        // 选中的那颗星抽出来最后画：否则它会被前面更近的星盖住，怎么点都看不清自己在看哪一条。
        const order = nodes
          .filter((n) => !n.hidden && n !== sel)
          .map((n) => ({ n: n, p: project(n.x, n.y, n.z) }))
          .sort((a, b) => b.p.depth - a.p.depth);
        if (sel && !sel.hidden) order.push({ n: sel, p: project(sel.x, sel.y, sel.z) });

        for (const item of order) {
          const n = item.n;
          const p = item.p;
          const k = KIND[n.kind];
          const live = n.t <= cursor;
          const isSel = n === sel;
          const isHov = n === hover;
          // 与选中星直接相连的星：一起亮起来，这样"它跟谁有关"一眼看到
          const isNear = !!(sel && n !== sel && selBag.has(n.id));
          const isFocus = focusGlow.has(n.id);
          const isClusterStar = !!(constellation && constellation.idSet && constellation.idSet.has(n.id));
          const onPath = pathIds.has(n.id);
          const dimmed = filterQ.trim() !== '' && !n.match;
          // 刚被想起的星：hot 从 1 衰减到 0，画两圈扩散的光环
          const hot = n.hitAt ? Math.max(0, 1 - (time - n.hitAt) / 2600) : 0;
          const ghosted = !!emphasis && !emphasis.has(n.id) && !isSel && !isHov && !isNear;

          // 星星自己的闪烁（抖动 + 偶发爆闪），见 twinkleOf
          const tw = twinkleOf(n, time);
          const scale = clamp(p.s * (cam.dist / cam.fov), .45, 2.6);
          // 悬停的那颗放大一点，靠"亮起来"抢注意力，而不是把别人按黑；邻居也放大一档
          const hovK = isHov ? 1.35 : isSel ? 1.15 : isNear ? 1.22 : 1;
          const r = Math.max(1.2, (1.6 + n.w * 2.6) * (live ? 1 : .55) * tw.k * scale * hovK) * (n.cold && !isNear ? .84 : 1);
          const fog = clamp(1.85 - p.depth / 1700, .3, 1);

          let a = (live ? .16 + n.w * .2 : .06) * fog;
          if (isHov || isSel) a = 1;
          if (n.cold) a *= isNear ? .9 : .58;
          if (dimmed) a *= .16;
          if (ghosted) a *= .1;
          if (sel && !selBag.has(n.id) && !isHov) a *= .4;
          if (hover && !hoverBag.has(n.id) && !isSel) a *= .5;
          // 邻居整体提亮：不是把别人压黑，而是把"有关的那几颗"点亮
          if (isNear) a = Math.min(1, a * 2.4);
          if (isFocus) a = Math.min(1, a * 2.05 + .22);
          if (isClusterStar) a = Math.min(1, a * 1.75 + .18);
          // 爆闪时亮度跟着抬；正在被读的星（选中/邻居）只留一点，别在眼前乱跳
          a *= 1 + tw.spark * (isSel || isNear || isHov ? .1 : .5);

          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = a * .34;
          spike(p.x, p.y, r, n.kind, a);

          /* 爆闪的那一下：重的星会短暂长出短星芒（真星亮起来时光刺才出来） */
          if (!dimmed && !isSel && !isHov && tw.spark > .45 && n.w >= .55) {
            g.globalCompositeOperation = 'lighter';
            const kk = KIND[n.kind];
            const sLen = r * (3.2 + n.w * 3.4) * (0.6 + tw.spark);
            for (let i = 0; i < 4; i++) {
              ray(p.x, p.y, i * Math.PI * .5, sLen, Math.max(.7, r * .16), kk.c, tw.spark * .5);
            }
            g.globalCompositeOperation = 'source-over';
            g.globalAlpha = a;
          }

          /* 重星带十字星芒：几颗亮星把整片星空的骨架撑起来，不再是一堆等大的小点。 */
          if (live && (isHov || isSel) && !dimmed) {
            const k = KIND[n.kind];
            const arm = r * (7 + n.w * 6) * (isHov || isSel ? 1.5 : 1);
            const hx = g.createLinearGradient(p.x - arm, p.y, p.x + arm, p.y);
            hx.addColorStop(0, hexA(k.c, 0));
            hx.addColorStop(.5, hexA(k.c, .5 * fog * a));
            hx.addColorStop(1, hexA(k.c, 0));
            g.strokeStyle = hx;
            g.lineWidth = Math.max(.8, r * .17);
            g.beginPath();
            g.moveTo(p.x - arm, p.y);
            g.lineTo(p.x + arm, p.y);
            g.stroke();
            const vy = g.createLinearGradient(p.x, p.y - arm, p.x, p.y + arm);
            vy.addColorStop(0, hexA(k.c, 0));
            vy.addColorStop(.5, hexA(k.c, .4 * fog * a));
            vy.addColorStop(1, hexA(k.c, 0));
            g.strokeStyle = vy;
            g.beginPath();
            g.moveTo(p.x, p.y - arm);
            g.lineTo(p.x, p.y + arm);
            g.stroke();
          }

          g.globalAlpha = a;
          g.fillStyle = live ? ((n.cold && !isNear) ? 'rgba(150,174,208,.72)' : '#ffffff') : 'rgba(140,170,210,.55)';
          g.beginPath();
          g.arc(p.x, p.y, Math.max(.6, r * .5), 0, 6.2832);
          g.fill();

          /* 刚被想起：四条向外扩散的光针（不再用一圈圈圆环），越散越淡。 */
          if (hot > 0) {
            const kk = KIND[n.kind];
            g.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 4; i++) {
              const ang0 = Math.PI * .25 + i * Math.PI * .5;
              ray(p.x, p.y, ang0, r * 4 + (1 - hot) * 26, 1.1, kk.c, hot * .7);
            }
            g.globalCompositeOperation = 'source-over';
          }


          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1;

          /* 刻痕（scar）：不用圆环——四道 45° 常驻暗针，缓慢伸缩，
             读作"留下来的那道痕"，而不是"被框住的一颗星"。 */
          if (n.kind === 'scar' && live) {
            const pulse = .86 + .14 * Math.sin(time * .0008 + n.ph);
            const sLen = r * (3.2 + n.w * 1.6) * pulse;
            g.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 4; i++) {
              ray(p.x, p.y, Math.PI * .25 + i * Math.PI * .5, sLen, .85, '#ff6b81', .34 * fog * pulse);
            }
            g.globalCompositeOperation = 'source-over';
            g.globalAlpha = 1;
          }

          /* 时间脉络上的前一颗/后一颗：两条斜向短光针，不画圆环 */
          if (onPath && !isSel) {
            g.globalCompositeOperation = 'lighter';
            ray(p.x, p.y, Math.PI * .25, r * 3.6, .9, '#ffd08a', .5);
            ray(p.x, p.y, Math.PI * 1.25, r * 3.6, .9, '#ffd08a', .5);
            g.globalCompositeOperation = 'source-over';
          }

          /* 与选中星相连的邻居：朝"选中星"方向射出一束光针，光往选中的那颗汇聚 */
          if (isNear && !dimmed && !ghosted) {
            const sp = project(sel.x, sel.y, sel.z);
            const toSel = Math.atan2(sp.y - p.y, sp.x - p.x);
            g.globalCompositeOperation = 'lighter';
            ray(p.x, p.y, toSel, r * 9, 1.1, k.c, .62);
            ray(p.x, p.y, toSel + Math.PI, r * 2.4, .8, k.c, .3);
            ray(p.x, p.y, toSel + Math.PI * .5, r * 2.2, .7, k.c, .22);
            ray(p.x, p.y, toSel - Math.PI * .5, r * 2.2, .7, k.c, .22);
            g.globalCompositeOperation = 'source-over';
          }

          /* 回想 / 整理里被点亮的星：四向光针，比选中弱一档、比普通星强一档 */
          if (isFocus && !isSel && !isHov && !dimmed && !ghosted) {
            g.globalCompositeOperation = 'lighter';
            ray(p.x, p.y, 0, r * 7.2, Math.max(.8, r * .16), k.c, .42 * a);
            ray(p.x, p.y, Math.PI, r * 7.2, Math.max(.8, r * .16), k.c, .28 * a);
            ray(p.x, p.y, Math.PI * .5, r * 5.6, Math.max(.8, r * .15), k.c, .3 * a);
            ray(p.x, p.y, -Math.PI * .5, r * 5.6, Math.max(.8, r * .15), k.c, .3 * a);
            g.globalCompositeOperation = 'source-over';
          }

          /* 选中星：没有圆环——一层无边界柔光 + 加长的十字星芒 + 两条 45° 短针 */
          if (isSel) {
            const glowR = r * (9 + Math.sin(time * .0011) * .7);
            const gd = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR);
            gd.addColorStop(0, hexA(k.c, .30));
            gd.addColorStop(.25, hexA(k.c, .12));
            gd.addColorStop(.6, hexA(k.c, .03));
            gd.addColorStop(1, hexA(k.c, 0));
            g.globalCompositeOperation = 'lighter';
            g.fillStyle = gd;
            g.beginPath();
            g.arc(p.x, p.y, glowR, 0, 6.2832);
            g.fill();
            const arm = r * (11 + n.w * 7);
            ray(p.x, p.y, 0, arm, Math.max(1, r * .22), '#ffffff', .75);
            ray(p.x, p.y, Math.PI, arm, Math.max(1, r * .22), k.c, .6);
            ray(p.x, p.y, Math.PI * .5, arm * .86, Math.max(1, r * .2), '#ffffff', .55);
            ray(p.x, p.y, Math.PI * 1.5, arm * .86, Math.max(1, r * .2), k.c, .45);
            ray(p.x, p.y, Math.PI * .25, r * 3.4, .9, k.c, .5);
            ray(p.x, p.y, Math.PI * 1.25, r * 3.4, .9, k.c, .5);
            g.globalCompositeOperation = 'source-over';
          }

          /* 搜索命中：两对短光针（横向 + 纵向），同样是"光"而不是圆环 */
          if (!dimmed && filterQ.trim() !== '' && n.match) {
            g.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 4; i++) {
              ray(p.x, p.y, i * Math.PI * .5, r * 4.2, .9, '#ffd696', .5);
            }
            g.globalCompositeOperation = 'source-over';
          }

          const zoomed = cam.dist < 900;
          const showLabel = live && !dimmed && (
            isSel || isHov || isNear || (isFocus && n.w >= .78) || (zoomed && n.w >= .8 && !n.cold) || (filterQ.trim() !== '' && n.match)
          );
          if (showLabel) {
            const fs = Math.max(8, (isHov || isSel ? 11.5 : (isNear || isFocus) ? 10.5 : 9) * clamp(scale, .8, 1.3));
            g.font = (isHov || isSel || isNear || isFocus ? '500 ' : '400 ') + fs + 'px "PingFang SC","Microsoft YaHei",sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'top';
            g.fillStyle = isSel ? '#ffffff'
              : isHov ? hexA(k.c, .95)
              : (isNear || isFocus) ? hexA(k.c, .88)
              : 'rgba(150,180,215,' + (.55 * fog) + ')';
            g.fillText(n.title, p.x, p.y + r * 2.2 + 7);
          }
        }
      }

      function drawSparks() {
        if (!sparks.length) return;
        g.globalCompositeOperation = 'lighter';
        for (let i = sparks.length - 1; i >= 0; i--) {
          const p = sparks[i];
          const age = (time - p.t0) / p.life;
          if (age >= 1) {
            sparks.splice(i, 1);
            continue;
          }
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= .97;
          p.vy *= .97;
          const sp = project(p.x, p.y, p.z);
          g.globalAlpha = (1 - age) * .9;
          g.fillStyle = p.color;
          g.beginPath();
          g.arc(sp.x, sp.y, Math.max(.5, p.r * (1 - age * .6) * sp.s), 0, 6.2832);
          g.fill();
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
      }

      function drawRipples() {
        if (!ripples.length) return;
        g.globalCompositeOperation = 'lighter';
        for (let i = ripples.length - 1; i >= 0; i--) {
          const r = ripples[i];
          const age = (time - r.t0) / r.life;
          if (age >= 1) {
            ripples.splice(i, 1);
            continue;
          }
          const sp = project(r.x, r.y, r.z);
          // 涟漪也改成四条扩散光针（不再画圆）
          const len = (10 + age * 70) * sp.s;
          const al = (1 - age) * .5;
          for (let k2 = 0; k2 < 4; k2++) {
            ray(sp.x, sp.y, k2 * Math.PI * .5, len, 1.2, r.color, al);
          }
        }
        g.globalCompositeOperation = 'source-over';
      }

      function drawFlashes() {
        if (!flashes.length) return;
        g.globalCompositeOperation = 'lighter';
        for (let i = flashes.length - 1; i >= 0; i--) {
          const f = flashes[i];
          const age = (time - f.t0) / 1100;
          if (age >= 1) {
            flashes.splice(i, 1);
            continue;
          }
          const sp = project(f.x, f.y, f.z);
          const r = (8 + age * 42) * sp.s;
          g.strokeStyle = hexA(f.color, (1 - age) * .8);
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(sp.x, sp.y, r, 0, 6.2832);
          g.stroke();
        }
        g.globalCompositeOperation = 'source-over';
      }

      function drawLinking() {
        const from = linking.from;
        const pa = project(from.x, from.y, from.z);
        const pb = project(linking.wx, linking.wy, linking.wz);
        g.beginPath();
        g.moveTo(pa.x, pa.y);
        g.lineTo(pb.x, pb.y);
        g.setLineDash([5, 5]);
        g.strokeStyle = 'rgba(255,214,150,.75)';
        g.lineWidth = 1.2;
        g.stroke();
        g.setLineDash([]);
        if (linking.target) {
          const pt = project(linking.target.x, linking.target.y, linking.target.z);
          // 连线的目标提示：十字准星（四道短针），不是圆圈
          for (let k2 = 0; k2 < 4; k2++) {
            ray(pt.x, pt.y, k2 * Math.PI * .5, 16, 1.4, '#ffd696', .85);
          }
        }
      }

      /* 原来这里画一团以体心为圆心的大柔光（半径随缩放变），在星空周围留下一圈看得见的圆形光晕。
         体积感交给星本身的疏密去表达，不再画圆盘。 */

      /** 星图内部的圆形轮廓：沿长轴切三片横截面圆环，把"截面是圆的"直接描出来。 */
      function drawShells() {
        if (!nodes.length) return;
        let minX = Infinity;
        let maxX = -Infinity;
        for (const n of nodes) {
          if (n.x < minX) minX = n.x;
          if (n.x > maxX) maxX = n.x;
        }
        const span = Math.max(1, maxX - minX);
        const slices = [.18, .5, .82];
        g.globalCompositeOperation = 'lighter';
        for (let s = 0; s < slices.length; s++) {
          const u = slices[s];
          const x = minX + span * u;
          const prof = Math.sqrt(Math.max(0.02, 1 - Math.pow((u - .5) * 2, 2) * .55));
          const R = BODY_R * prof;
          const alpha = s === 1 ? .11 : .065;
          g.beginPath();
          for (let i = 0; i <= 56; i++) {
            const a = (i / 56) * Math.PI * 2;
            // 盘是扁的：z 是盘宽，y 只有一点厚度，所以截面画成压扁的椭圆
            const p = project(x, Math.cos(a) * R * .075, Math.sin(a) * R);
            if (i === 0) g.moveTo(p.x, p.y);
            else g.lineTo(p.x, p.y);
          }
          g.strokeStyle = 'rgba(126,190,255,' + alpha + ')';
          g.lineWidth = 1;
          g.stroke();
        }
        g.globalCompositeOperation = 'source-over';
      }

      /**
       * 盘面辉光：真实星系照片 = 一层平滑的指数盘底光 + 旋臂叠在上面。
       * 只有星尘点时，点与点之间在屏幕上还是"空"的（雾点才 0.2~0.6px，肉眼几乎看不见），
       * 所以这里先铺一层（按俯角压扁的）径向渐变，把盘面整体抬亮，
       * 旋臂再叠上去——臂间的"空"是灰蓝的雾，不是黑洞。
       */
      function drawDiscGlow() {
        if (!nodes.length) return;
        const c = project(0, 0, 0);
        const edge = project(Math.max(400, 1010), 0, 0);
        const rad = Math.max(90, Math.hypot(edge.x - c.x, edge.y - c.y));
        // 俯角越小，盘在屏幕上越扁：用 |sin(pitch)| 当纵向压缩比
        const squash = clamp(Math.abs(Math.sin(cam.pitch)), .3, 1);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.translate(c.x, c.y);
        g.scale(1, squash);
        const grd = g.createRadialGradient(0, 0, 0, 0, 0, rad * 1.3);
        // 只是"空气感"，不是一块圆晕：峰值 .045，且一直淡到 1.3R 才收，
        // 免得盘缘被它画出一圈看得见的边。
        grd.addColorStop(0, 'rgba(168,205,255,.045)');
        grd.addColorStop(.35, 'rgba(132,175,240,.03)');
        grd.addColorStop(.65, 'rgba(96,138,205,.018)');
        grd.addColorStop(.85, 'rgba(70,104,168,.008)');
        grd.addColorStop(1, 'rgba(56,86,146,0)');
        g.fillStyle = grd;
        g.globalAlpha = clamp(glowK, 0, 2.4);
        g.beginPath();
        g.arc(0, 0, rad * 1.3, 0, 6.2832);
        g.fill();
        g.globalAlpha = 1;
        g.restore();
        g.globalCompositeOperation = 'source-over';
      }

      function draw() {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.globalAlpha = 1;
        drawBase();
        drawDiscGlow();
        drawDust();
        drawShooters();
        drawTimeChain();
        drawWeakLinks();
        drawLinks();
        drawOverlays();
        drawNodes();
        drawSparks();
        drawRipples();
        drawFlashes();
        if (linking) drawLinking();
      }

      /* ---------- 循环 ---------- */

      function syncCursor() {
        const p = clamp((cursor - domain.lo) / (domain.hi - domain.lo), 0, 1);
        hooks.cursor(Math.round(p * 1000), fmt(cursor));
      }

      function ignite(t0, t1) {
        for (const n of nodes) {
          if (n.t > t0 && n.t <= t1) {
            flashes.push({ x: n.x, y: n.y, z: n.z, t0: time, kind: n.kind, color: KIND[n.kind].c });
            for (let i = 0; i < 7; i++) {
              const ang = Math.random() * Math.PI * 2;
              const sp = .6 + Math.random() * 1.6;
              sparks.push({
                x: n.x, y: n.y, z: n.z,
                vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
                r: 1 + Math.random() * 1.4,
                life: 700 + Math.random() * 700,
                t0: time,
                color: KIND[n.kind].c,
              });
            }
          }
        }
      }

      function frame(ts) {
        if (!alive) return;
        if (!visible || pageHidden) {
          last = ts;
          raf = requestAnimationFrame(frame);
          return;
        }
        const dt = Math.min(60, ts - last || 16);
        last = ts;
        time += dt;

        if (playing) {
          playT += dt;
          const p = clamp(playT / 6000, 0, 1);
          prevCursor = cursor;
          cursor = domain.lo + (domain.hi - domain.lo) * p;
          ignite(prevCursor, cursor);
          if (ts - (frame.pub || 0) > 80) {
            frame.pub = ts;
            syncCursor();
          }
          if (p >= 1) {
            playing = false;
            hooks.play(false);
            syncCursor();
          }
        }

        for (const n of nodes) n.live = n.t <= cursor;

        physics();

        /* 自动镜头：把相机缓到目标位姿。用指数缓动，所以点得再快也不会抽搐。 */
        if (camGoal) {
          const k = 1 - Math.exp(-dt / 130);
          cam.tx += (camGoal.tx - cam.tx) * k;
          cam.ty += (camGoal.ty - cam.ty) * k;
          cam.tz += (camGoal.tz - cam.tz) * k;
          cam.dist += (camGoal.dist - cam.dist) * k;
          cam.yaw += (camGoal.yaw - cam.yaw) * k;
          cam.pitch += (camGoal.pitch - cam.pitch) * k;
          const settled =
            Math.abs(camGoal.tx - cam.tx) < .4 &&
            Math.abs(camGoal.ty - cam.ty) < .4 &&
            Math.abs(camGoal.tz - cam.tz) < .4 &&
            Math.abs(camGoal.dist - cam.dist) < .6 &&
            Math.abs(camGoal.yaw - cam.yaw) < .001 &&
            Math.abs(camGoal.pitch - cam.pitch) < .001;
          if (settled) {
            cam.tx = camGoal.tx;
            cam.ty = camGoal.ty;
            cam.tz = camGoal.tz;
            cam.dist = camGoal.dist;
            cam.yaw = camGoal.yaw;
            cam.pitch = camGoal.pitch;
            camGoal = null;
          }
        }

        /* 键盘平移：按住就滑，松手带一点惯性收尾。速度随观察距离走，远看时一屏能挪得更远。 */
        {
          const wantX = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
          const wantY = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
          const tvx = wantX * cam.dist * .62;
          const tvy = wantY * cam.dist * .62;
          const kv = 1 - Math.exp(-dt / 80);
          panVX += (tvx - panVX) * kv;
          panVY += (tvy - panVY) * kv;
          if (Math.abs(panVX) > .05 || Math.abs(panVY) > .05) {
            camGoal = null;
            cam.tx = clamp(cam.tx + (panVX * dt) / 1000, -2100, 2100);
            cam.ty = clamp(cam.ty + (panVY * dt) / 1000, -950, 950);
            cam.tz = clamp(cam.tz, -950, 950);
          } else if (panVX !== 0 || panVY !== 0) {
            panVX = 0;
            panVY = 0;
          }
        }

        /* 甩动惯性：只在还在滑的时候推进，速度衰减到 1.5 就归零，之后一点开销都没有。 */
        if (!panning && (flickVX !== 0 || flickVY !== 0)) {
          const damp = Math.exp(-dt / 280);
          cam.tx = clamp(cam.tx + (flickVX * dt) / 1000, -2100, 2100);
          cam.ty = clamp(cam.ty + (flickVY * dt) / 1000, -950, 950);
          flickVX *= damp;
          flickVY *= damp;
          if (Math.abs(flickVX) < 1.5 && Math.abs(flickVY) < 1.5) {
            flickVX = 0;
            flickVY = 0;
          }
        }

        /* 没人碰的时候，银河绕自己的中心慢慢自转。
           但**选中某条记忆时不转**——他要读下面的解释，镜头自己转会把那颗星带跑。
           目标点先缓回原点再转，否则平移过之后会绕着屏幕外的某个点打转。 */
        if (!drag && !orbit && !panning && !linking && !sel && time - lastInput > 2200) {
          camGoal = null;
          const back = Math.min(1, dt / 900);
          cam.tx += (0 - cam.tx) * back;
          cam.ty += (0 - cam.ty) * back;
          cam.tz += (0 - cam.tz) * back;
          cam.yaw += dt * 0.000045;
        }

        /* hover 命中：一帧最多算一次，且只在指针真的动过之后。 */
        if (pointerDirty) {
          pointerDirty = false;
          if (!drag && !orbit && !panning && !linking && pointerAt) {
            setHover(nearest(pointerAt.x, pointerAt.y));
          }
        }

        if (started) introT = Math.min(1, introT + dt / 1300);
        g.globalAlpha = introT;
        draw();
        g.globalAlpha = 1;
        raf = requestAnimationFrame(frame);
      }

      /* ---------- 命中 ---------- */

      function nearest(sx, sy) {
        let best = null;
        let bd = Infinity;
        for (const n of nodes) {
          if (n.hidden) continue;
          const p = project(n.x, n.y, n.z);
          const d = Math.hypot(p.x - sx, p.y - sy);
          const rr = Math.max(14, (6 + n.w * 7) * p.s);
          if (d < rr && d < bd) {
            bd = d;
            best = n;
          }
        }
        return best;
      }

      /** 当前过滤条件下真正看得见的记忆，按时间排好——逐条走的就是这一串。 */
      function visibleList() {
        return nodes
          .filter((n) => !n.hidden && n.match)
          .sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      }

      /* ---------- 手势 ---------- */

      /* 键盘平移：按住 ← → 或 A D，整片星空左右滑；W S 上下滑。
         想看右边那一段记忆，不必先精确拖住空白再横着拖一段距离。 */
      const held = new Set();
      let panVX = 0;
      let panVY = 0;

      function isTypingEl(el) {
        if (!el || !el.tagName) return false;
        const tag = el.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
      }

      function keyDir(k) {
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') return 'left';
        if (k === 'ArrowRight' || k === 'd' || k === 'D') return 'right';
        if (k === 'w' || k === 'W') return 'up';
        if (k === 's' || k === 'S') return 'down';
        return null;
      }

      function onKeyHold(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (isTypingEl(document.activeElement)) return;
        const dir = keyDir(e.key);
        if (!dir) return;
        e.preventDefault();
        if (!held.has(dir)) {
          // 点一下也给一次短滑：不必按住才看得见反应。
          const sign = dir === 'right' || dir === 'down' ? 1 : -1;
          if (dir === 'left' || dir === 'right') panVX += sign * cam.dist * .55;
          else panVY += sign * cam.dist * .55;
        }
        held.add(dir);
      }

      function onKeyRelease(e) {
        const dir = keyDir(e.key);
        if (dir) held.delete(dir);
      }

      function releaseHeld() {
        held.clear();
      }

      function pointOf(e) {
        const rect = canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
      }

      function setHover(n) {
        if (hover === n) return;
        hover = n;
        hoverBag = new Set();
        if (n) {
          hoverBag.add(n.id);
          for (const L of links) {
            if (L.a === n) hoverBag.add(L.b.id);
            else if (L.b === n) hoverBag.add(L.a.id);
          }
        }
        canvas.style.cursor = n ? 'pointer' : 'grab';
        hooks.hover(n ? n.id : null);
      }

      function onDown(e) {
        camGoal = null;
        lastInput = time; /* 手一碰，自动镜头立刻交还控制权 */
        canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
        const p = pointOf(e);
        pointers.set(e.pointerId, p);
        moved = 0;
        lastPt = p;

        // 双指：进入捏合
        if (pointers.size === 2) {
          const pts = Array.from(pointers.values());
          const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          pinch = { d: d || 1, dist: cam.dist, ang: ang, yaw: cam.yaw };
          drag = null;
          orbit = null;
          return;
        }

        const n = nearest(p.x, p.y);
        if (n && e.shiftKey) {
          linking = { from: n, wx: p.x, wy: p.y, wz: 0, target: null };
          return;
        }
        // 鼠标优先：左键拖空白 = 整片星空跟着手左右/上下走（像拖地图）；
        // 右键或 Shift+拖空白 = 绕着星空转；中键 / Alt 也是平移。
        if (e.altKey || e.button === 1) {
          panning = { sx: p.x, sy: p.y, tx: cam.tx, ty: cam.ty, tz: cam.tz, samples: [] };
          canvas.style.cursor = 'move';
          return;
        }
        if (e.button === 2 || (e.shiftKey && !n)) {
          orbit = { sx: p.x, sy: p.y, yaw: cam.yaw, pitch: cam.pitch };
          canvas.style.cursor = 'grabbing';
          return;
        }
        if (n) {
          drag = { n: n, sx: p.x, sy: p.y };
          canvas.style.cursor = 'grabbing';
          return;
        }
        panning = { sx: p.x, sy: p.y, tx: cam.tx, ty: cam.ty, tz: cam.tz, samples: [] };
        canvas.style.cursor = 'grabbing';
      }

      function onMove(e) {
        const p = pointOf(e);
        if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
        if (lastPt) moved += Math.hypot(p.x - lastPt.x, p.y - lastPt.y);

        // 捏合缩放 + 旋转
        if (pinch && pointers.size >= 2) {
          const pts = Array.from(pointers.values());
          const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
          const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          cam.dist = clamp(pinch.dist * (pinch.d / d), DIST_MIN, DIST_MAX);
          cam.yaw = pinch.yaw + (ang - pinch.ang);
          lastPt = p;
          return;
        }

        if (linking) {
          const rect = canvas.getBoundingClientRect();
          linking.wx = p.x;
          linking.wy = p.y;
          linking.target = nearest(p.x, p.y);
          void rect;
          lastPt = p;
          return;
        }

        if (drag) {
          const dx = p.x - drag.sx;
          const { s } = project(drag.n.x, drag.n.y, drag.n.z);
          const wx = screenDxToWorld(dx, s);
          drag.n.tx = clamp(drag.n.tx + wx, WX0 - 300, WX1 + 300);
          drag.n.x = drag.n.tx;
          drag.sx = p.x;
          drag.sy = p.y;
          hooks.tipAt(p.x, p.y);
          lastPt = p;
          return;
        }

        if (panning) {
          const k = cam.dist / cam.fov;
          // 星空跟着手走：往哪边拖，内容就往哪边去——左右和上下同一个方向。
          cam.tx = clamp(panning.tx - (p.x - panning.sx) * k, -2100, 2100);
          cam.ty = clamp(panning.ty - (p.y - panning.sy) * k, -950, 950);
          if (panning.samples) {
            panning.samples.push({ t: time, x: cam.tx, y: cam.ty });
            if (panning.samples.length > 8) panning.samples.shift();
          }
          lastPt = p;
          return;
        }

        if (orbit) {
          cam.yaw = orbit.yaw + (p.x - orbit.sx) * .006;
          cam.pitch = clamp(orbit.pitch + (p.y - orbit.sy) * .005, PITCH_MIN, PITCH_MAX);
          lastPt = p;
          return;
        }

        // hover 命中攒到下一帧算一次，不跟着每个 pointermove 走一遍全部星。
        pointerAt = p;
        pointerDirty = true;
        hooks.tipAt(p.x, p.y);
        lastPt = p;
      }

      function endPointer(e) {
        pointers.delete(e.pointerId);
        if (pointers.size < 2) pinch = null;
        if (pinch && pointers.size >= 2) return;

        const p = pointOf(e);
        if (linking) {
          const target = nearest(p.x, p.y);
          if (target && target !== linking.from) {
            hooks.link(linking.from.id, target.id);
            ripples.push({ x: target.x, y: target.y, z: target.z, t0: time, life: 700, color: '#ffd08a' });
          }
          linking = null;
        } else if (drag && moved < 6) {
          open(drag.n.id);
        } else if (!drag && !orbit && moved < 6) {
          /* 单击空白 = 取消选中：卡片收起、星回归常态、连线和时间链隐去。
             相机不动、镜头不跳，点完可以直接点下一颗星。
             （空白双击不再新建记忆，见 onDblClick。） */
          if (hooks.blank) hooks.blank();
          api.close();
        }

        /* 甩动：松手前还在快速移动，就给它一点惯性继续滑；慢下来就停。 */
        if (panning) {
          const s = panning.samples || [];
          if (s.length >= 3) {
            const a = s[0];
            const b = s[s.length - 1];
            const dur = Math.max(1, b.t - a.t);
            if (dur < 140 && time - b.t < 90) {
              const vx = ((b.x - a.x) / dur) * 1000;
              const vy = ((b.y - a.y) / dur) * 1000;
              if (Math.hypot(vx, vy) > 140) {
                flickVX = vx * .5;
                flickVY = vy * .5;
              }
            }
          }
        }

        drag = null;
        orbit = null;
        panning = null;
        canvas.style.cursor = hover ? 'pointer' : 'grab';
        lastPt = null;
      }

      function onLeave() {
        setHover(null);
        drag = null;
        orbit = null;
        panning = null;
        linking = null;
        pointerAt = null;
        pointerDirty = false;
        flickVX = 0;
        flickVY = 0;
        lastPt = null;
        pointers.clear();
        pinch = null;
      }

      function onWheel(e) {
        e.preventDefault();
        camGoal = null;
        lastInput = time;
        // 触控板双指横扫 / Shift+滚轮：整片星空左右平移
        if (!e.ctrlKey && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) {
          const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
          cam.tx = clamp(cam.tx + dx * (cam.dist / cam.fov), -2100, 2100);
          return;
        }
        // 触控板捏合会带 ctrlKey，同样是缩放
        const k = e.ctrlKey ? .012 : .0016;
        cam.dist = clamp(cam.dist * Math.exp(e.deltaY * k), DIST_MIN, DIST_MAX);
      }

      function onDblClick(e) {
        const p = pointOf(e);
        const n = nearest(p.x, p.y);
        if (!n) return; // 空白双击不再新建记忆：手抖一下就会多出一颗星，看着像"选中被取消"
        open(n.id);
      }

      function onContextMenu(e) {
        // 右键是"挪视野"，别叫出系统菜单
        e.preventDefault();
      }

      /* ---------- 相机 ---------- */

      /** 读懂一颗星需要多近：视口越小贴得越近，但别近到丢掉上下文。 */
      function readableDist() {
        return clamp(Math.min(W, H) * 1.02, 260, 900);
      }

      /**
       * 把一颗星摆到可见区正中，并给定观察距离。
       * 相机是绕目标点环绕的，所以目标点落在星上，星就一定在画面里——不管当前转到哪个角度。
       * 详情卡是半透明的浮层（压在盘面上，不挤占画面），所以**不再为它平移相机**，
       * 点星时星盘不会整体上移/左移。
       */
      function aimAt(n, dist, opts) {
        if (!n) return;
        flickVX = 0;
        flickVY = 0;
        const d = clamp(dist || readableDist(), DIST_MIN, DIST_MAX);
        camGoal = {
          tx: n.x,
          ty: n.y,
          tz: n.z,
          dist: d,
          yaw: opts && typeof opts.yaw === 'number' ? opts.yaw : cam.yaw,
          pitch: opts && typeof opts.pitch === 'number' ? opts.pitch : cam.pitch,
        };
      }

      /** 把整座星系框进画面。 */
      function homeView() {
        flickVX = 0;
        flickVY = 0;
        const d = clamp(1520 * (1550 / Math.max(900, W)), DIST_MIN, DIST_MAX);
        camGoal = { tx: 0, ty: 0, tz: 0, dist: d, yaw: -.44, pitch: .62 };
      }

      /** 贴到一颗星上看（Enter / 双击列表行时会用到）。 */
      function zoomTo(n) {
        if (n) aimAt(n, clamp(readableDist() * .72, DIST_MIN, DIST_MAX));
      }

      function resize() {
        const w = Math.max(320, Math.round(stage.clientWidth || 0));
        const ht = Math.max(260, Math.round(stage.clientHeight || 0));
        const ndpr = Math.min(window.devicePixelRatio || 1, 2);
        const bw = Math.round(w * ndpr);
        const bh = Math.round(ht * ndpr);
        if (w === W && ht === H && ndpr === dpr && canvas.width === bw && canvas.height === bh && bgLayer) return;
        dpr = ndpr;
        W = w;
        H = ht;
        canvas.width = bw;
        canvas.height = bh;
        bgLayer = buildBg();
        buildStarField();
      }

      /* ---------- API ---------- */

      function open(id) {
        const n = byId.get(id);
        if (!n) return;
        sel = n;
        markSel(n);
        if (n.t > cursor) {
          cursor = n.t;
          prevCursor = cursor;
          syncCursor();
        }
        // 拉近到能读这颗星的距离；已经在近处就别再怼上去，只平移。
        aimAt(n, Math.min(cam.dist, readableDist()));
        hooks.select(id);
      }

      /* 上一轮每颗星的 uses：用来发现"这一步有谁被想起过"，被想起的星会亮一下。 */
      const prevUses = new Map();
      /* 孤岛视图：只把这一撮星留亮，其余压暗。null 表示不压。 */
      let emphasis = null;
      /* 标签重合的自动弱连线（只在画面上，不写进记忆库）。 */
      let weakLinks = [];
      /* 盘面浓度：盘面辉光与细尘的亮度倍数（面板上有「浓/中/淡」三档）。 */
      let hazeK = 1;
      let glowK = 1;
      /* 臂间填充倍数：只作用于"缝里的尘/晕/延续"那几层（面板上「臂间 淡/中/浓」）。 */
      let gapK = 1;
      /* 尘点整体增益：只影响"尘"的亮度，不动星、不动结构（面板「尘点 柔/中/实」）。 */
      let dustGain = 1;

      /* ---------- 新叠加层：星座链 / 回想弧 / 整理建议弧 ---------- */

      let focusGlow = new Set();
      let constellation = null;
      let recall = null;
      let recallAt = -1e9;
      let lastRecallKey = '';
      let tidyArcs = [];

      function updateConstellationEdges() {
        if (!constellation) return;
        const ids = constellation.ids.filter((id) => byId.has(id));
        constellation.ids = ids;
        constellation.idSet = new Set(ids);
        if (ids.length < 2) {
          constellation.edges = [];
          return;
        }
        const inTree = new Set([ids[0]]);
        const edges = [];
        while (inTree.size < ids.length) {
          let best = null;
          let bd = Infinity;
          for (const id of inTree) {
            const a = byId.get(id);
            for (const oid of ids) {
              if (inTree.has(oid)) continue;
              const b = byId.get(oid);
              const dx = a.x - b.x;
              const dy = a.y - b.y;
              const dz = a.z - b.z;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 < bd) {
                bd = d2;
                best = [id, oid];
              }
            }
          }
          if (!best) break;
          inTree.add(best[1]);
          edges.push(best);
        }
        constellation.edges = edges;
      }

      function overlayCurve(pa, pb, bend) {
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const len = Math.hypot(dx, dy) || 1;
        const k = bend == null ? 0.14 : bend;
        return {
          ax: pa.x, ay: pa.y,
          cx: (pa.x + pb.x) / 2 - (dy / len) * len * k,
          cy: (pa.y + pb.y) / 2 + (dx / len) * len * k,
          bx: pb.x, by: pb.y,
        };
      }

      function overlayPoint(q, t) {
        const u = 1 - t;
        return {
          x: u * u * q.ax + 2 * u * t * q.cx + t * t * q.bx,
          y: u * u * q.ay + 2 * u * t * q.cy + t * t * q.by,
        };
      }

      function overlayPath(q) {
        g.beginPath();
        g.moveTo(q.ax, q.ay);
        g.quadraticCurveTo(q.cx, q.cy, q.bx, q.by);
      }

      /** 星座/回想/整理光点的柔光贴图缓存：避免每帧每条弧线都新建径向渐变。 */
      const GLOW_SPR = new Map();
      for (const k in KIND) GLOW_SPR.set(KIND[k].c.toLowerCase(), SPR[k]);
      function glowSprite(color) {
        const key = String(color || '#7fe3ff').toLowerCase();
        let spr = GLOW_SPR.get(key);
        if (!spr) {
          spr = makeSprite(key);
          GLOW_SPR.set(key, spr);
        }
        return spr;
      }

      function overlayDot(x, y, r, color, alpha) {
        const spr = glowSprite(color);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = Math.min(1, alpha * 1.1);
        g.drawImage(spr, x - r, y - r, r * 2, r * 2);
        g.restore();
      }

      function drawOverlayArc(q, color, alpha, width, dash, phase) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.lineCap = 'round';
        g.setLineDash(dash || []);
        g.strokeStyle = hexA(color, alpha * 0.24);
        g.lineWidth = Math.max(2, width * 3.4);
        overlayPath(q);
        g.stroke();
        g.strokeStyle = hexA(color, Math.min(0.92, alpha));
        g.lineWidth = width;
        overlayPath(q);
        g.stroke();
        g.restore();
        if (!dash) {
          const t = (((time * 0.00009 + (phase || 0)) % 1) + 1) % 1;
          const pt = overlayPoint(q, t);
          overlayDot(pt.x, pt.y, 7, color, 0.5);
        }
      }

      function overlayPill(x, y, text, color, alpha) {
        if (!text) return;
        g.save();
        g.globalCompositeOperation = 'source-over';
        g.font = '10px "PingFang SC","Microsoft YaHei",sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const w = g.measureText(String(text)).width + 12;
        const h = 17;
        const rx = x - w / 2;
        const ry = y - h / 2;
        g.beginPath();
        if (g.roundRect) g.roundRect(rx, ry, w, h, 4);
        else g.rect(rx, ry, w, h);
        g.fillStyle = 'rgba(5,10,19,' + (0.72 * alpha) + ')';
        g.fill();
        g.strokeStyle = hexA(color, 0.36 * alpha);
        g.lineWidth = 1;
        g.stroke();
        g.fillStyle = hexA(color, Math.min(1, 0.92 * alpha));
        g.fillText(String(text), x, y + 0.5);
        g.restore();
      }

      function drawOverlays() {
        if (!constellation && !recall && (!tidyArcs || !tidyArcs.length)) return;
        if (constellation && constellation.edges && constellation.edges.length) {
          const color = constellation.color || '#7fe3ff';
          for (let i = 0; i < constellation.edges.length; i++) {
            const e = constellation.edges[i];
            const a = byId.get(e[0]);
            const b = byId.get(e[1]);
            if (!a || !b || a.hidden || b.hidden) continue;
            const q = overlayCurve(project(a.x, a.y, a.z), project(b.x, b.y, b.z), 0.12);
            drawOverlayArc(q, color, 0.5, 1.2, null, i * 0.23);
          }
          if (constellation.label) {
            let lx = 0, ly = 0, ln = 0, lyMin = Infinity;
            for (const id of constellation.ids) {
              const n = byId.get(id);
              if (!n || n.hidden) continue;
              const p = project(n.x, n.y, n.z);
              lx += p.x; ly += p.y; ln += 1;
              if (p.y < lyMin) lyMin = p.y;
            }
            if (ln) overlayPill(lx / ln, (ly / ln > lyMin + 30 ? lyMin - 18 : ly / ln - 24), constellation.label, color, 0.92);
          }
        }
        if (recall && recall.entries && recall.entries.length) {
          const hub = byId.get(recall.hubId);
          if (hub) {
            const maxScore = recall.maxScore || 1;
            const sinceStart = time - recallAt;
            const boost = sinceStart < 2600 ? 1 + (1 - clamp(sinceStart / 2600, 0, 1)) * 0.65 : 1;
            for (let i = 0; i < recall.entries.length; i++) {
              const entry = recall.entries[i];
              if (entry.id === recall.hubId) continue;
              const n = byId.get(entry.id);
              if (!n) continue;
              const norm = clamp(entry.score / maxScore, 0.05, 1);
              const sign = i % 2 ? 1 : -1;
              const q = overlayCurve(
                project(hub.x, hub.y, hub.z),
                project(n.x, n.y, n.z),
                0.12 + sign * 0.05
              );
              const color = (KIND[n.kind] || KIND.fact).c;
              drawOverlayArc(q, color, Math.min(1, (0.36 + 0.42 * norm) * boost), 1.0 + norm * 0.7, null, i * 0.29);
              const glowPt = overlayPoint(q, 0.64);
              overlayDot(glowPt.x, glowPt.y, 8 + norm * 4, color, Math.min(1, 0.55 * boost));
              if (entry.short) {
                const mp = overlayPoint(q, 0.5);
                overlayPill(mp.x, mp.y - 10, entry.short, color, 0.95);
              }
            }
          }
        }
        if (tidyArcs && tidyArcs.length) {
          for (let i = 0; i < tidyArcs.length; i++) {
            const arc = tidyArcs[i];
            const a = byId.get(arc.a);
            const b = byId.get(arc.b);
            if (!a || !b) continue;
            const q = overlayCurve(project(a.x, a.y, a.z), project(b.x, b.y, b.z), arc.bend == null ? 0.14 : arc.bend);
            drawOverlayArc(q, arc.color || '#ffcf95', arc.alpha || 0.5, arc.width || 1.1, arc.dash || [4, 4], i * 0.3);
            if (arc.label) {
              const mp = overlayPoint(q, arc.t == null ? 0.5 : arc.t);
              overlayPill(mp.x, mp.y - 10, arc.label, arc.color || '#ffcf95', 0.95);
            }
          }
        }
      }

      const api = {
        setData(next, opts) {
          const prevPos = new Map(nodes.map((n) => [n.id, { x: n.x, y: n.y, z: n.z }]));
          specs = next.nodes.slice();
          linkSpecs = next.links.slice();
          const before = new Set(byId.keys());
          domain = computeDomain(specs);
          buildWorld(opts && opts.keepPositions === false ? null : prevPos);
          for (const n of nodes) {
            const prev = prevUses.get(n.id);
            if (prev != null && n.uses > prev) {
              n.hitAt = time;
              flashes.push({ x: n.x, y: n.y, z: n.z, t0: time, kind: n.kind, color: KIND[n.kind].c });
              for (let i = 0; i < 5; i++) {
                const ang = Math.random() * Math.PI * 2;
                const sp = .5 + Math.random() * 1.3;
                sparks.push({
                  x: n.x, y: n.y, z: n.z,
                  vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
                  r: 1 + Math.random() * 1.2,
                  life: 620 + Math.random() * 620,
                  t0: time,
                  color: KIND[n.kind].c,
                });
              }
            }
            prevUses.set(n.id, n.uses);
          }
          for (const n of nodes) {
            if (!before.has(n.id)) flashes.push({ x: n.x, y: n.y, z: n.z, t0: time, kind: n.kind, color: KIND[n.kind].c });
          }
          if (cursor > domain.hi) cursor = domain.hi;
          if (cursor < domain.lo) cursor = domain.lo;
          prevCursor = cursor;
          syncCursor();
        },
        patch(id, patch) {
          const n = byId.get(id);
          if (n) Object.assign(n, patch);
          applyFilter();
        },
        setFilter(q, kinds) {
          filterQ = q || '';
          hiddenKinds = kinds || new Set();
          applyFilter();
        },
        /** 孤岛视图：传一组 id 就只让它们亮着，传 null 恢复正常。 */
        setEmphasis(ids) {
          emphasis = ids ? new Set(ids) : null;
        },
        /** 点亮一组星（回想命中的、整理建议两端等）——多一层柔光与十字星芒。 */
        setFocusGlow(ids) {
          focusGlow = new Set(ids || []);
        },
        /** 星座链：成员之间按最小生成树画弧线，光珠沿弧慢走。 */
        setConstellation(ids, color, label) {
          if (!ids || !ids.length) {
            constellation = null;
            return;
          }
          constellation = { ids: ids.slice(), idSet: new Set(ids), label: String(label || ''), color: color || '#7fe3ff', edges: [] };
          updateConstellationEdges();
        },
        /** 回想叠加：从主星到被点亮星的弧线 + 得分小标签。 */
        setRecall(spec) {
          if (!spec) {
            recall = null;
            lastRecallKey = '';
            return;
          }
          const entries = (spec.entries || [])
            .filter((e) => e && byId.has(e.id))
            .map((e) => ({ id: e.id, score: Number(e.score) || 0, why: e.why || 'match', short: e.short || '' }));
          if (!entries.length) {
            recall = null;
            lastRecallKey = '';
            return;
          }
          const hubId = spec.hubId && byId.has(spec.hubId) ? spec.hubId : entries[0].id;
          const maxScore = Math.max.apply(null, entries.map((e) => e.score)) || 1;
          recall = { key: spec.key || '', hubId: hubId, entries: entries, maxScore: maxScore };
          if (recall.key && recall.key !== lastRecallKey) {
            lastRecallKey = recall.key;
            recallAt = time;
            for (const e of entries) {
              const n = byId.get(e.id);
              if (!n) continue;
              n.hitAt = time;
              flashes.push({ x: n.x, y: n.y, z: n.z, t0: time, kind: n.kind, color: KIND[n.kind].c });
            }
          }
        },
        /** 整理建议弧：虚线 + 小标签，只画不写。 */
        setTidyArcs(list) {
          tidyArcs = Array.isArray(list) ? list.slice() : [];
        },
        /** 盘面浓度：同时缩放盘面辉光与薄雾（0.5 很淡 ~ 2 很浓）。 */
        setDensity(v) {
          const k = clamp(Number(v) || 1.35, 0, 2.5);
          hazeK = k;
          glowK = k;
        },
        /** 臂间填充：只缩放"缝里的尘/晕/延续"，不动旋臂本身。 */
        setGapFill(v) {
          gapK = clamp(Number(v) || 1, 0, 3);
        },
        /** 尘点整体增益：确定"实"还是"柔"（0.5~1.6）。 */
        setDustGain(v) {
          dustGain = clamp(Number(v) || 1, 0, 2);
        },
        setPath(ids) {
          pathIds = new Set(ids || []);
          pathEdges = new Set();
          for (let i = 0; i < (ids || []).length - 1; i++) {
            pathEdges.add(ids[i] + '|' + ids[i + 1]);
            pathEdges.add(ids[i + 1] + '|' + ids[i]);
          }
        },
        getDomain() {
          return { lo: domain.lo, hi: domain.hi };
        },
        open: open,
        close() {
          sel = null;
          selBag = new Set();
          hooks.select(null);
        },
        fit() {
          homeView();
        },
        start() {
          started = true;
        },
        focus(id) {
          const n = byId.get(id);
          if (n) zoomTo(n);
        },
        focusMany(ids) {
          const list = (ids || []).map((id) => byId.get(id)).filter(Boolean);
          if (!list.length) return;
          let cx = 0, cy = 0, cz = 0;
          for (const n of list) { cx += n.x; cy += n.y; cz += n.z; }
          cx /= list.length; cy /= list.length; cz /= list.length;
          let radius = 60;
          for (const n of list) radius = Math.max(radius, Math.hypot(n.x - cx, n.y - cy, n.z - cz));
          const d = clamp((radius * 1.9 * cam.fov) / Math.max(220, Math.min(W, H) * 0.62), DIST_MIN, DIST_MAX);
          flickVX = 0;
          flickVY = 0;
          lastInput = time;
          camGoal = { tx: cx, ty: cy, tz: cz, dist: d, yaw: cam.yaw, pitch: cam.pitch };
        },
        resetView() {
          homeView();
        },
        togglePlay() {
          if (playing) {
            playing = false;
            hooks.play(false);
            return;
          }
          cursor = domain.lo;
          prevCursor = domain.lo;
          playT = 0;
          playing = true;
          hooks.play(true);
          syncCursor();
        },
        setPct(p) {
          if (playing) {
            playing = false;
            hooks.play(false);
          }
          cursor = domain.lo + (domain.hi - domain.lo) * clamp(p, 0, 1);
          prevCursor = cursor;
          syncCursor();
        },
        createAtCursor() {
          hooks.create(isoOf(cursor));
        },
        nudge(dir) {
          const list = visibleList();
          if (!list.length) return;
          let i = sel ? list.indexOf(sel) : -1;
          if (i < 0) i = dir > 0 ? -1 : list.length;
          const next = list[(((i + dir) % list.length) + list.length) % list.length];
          if (next) open(next.id);
        },
        zoomBy(factor) {
          camGoal = null;
          cam.dist = clamp(cam.dist * factor, DIST_MIN, DIST_MAX);
        },
        look(id) {
          const n = byId.get(id);
          if (n) aimAt(n, Math.min(cam.dist, readableDist()));
        },
        dispose() {
          alive = false;
          cancelAnimationFrame(raf);
          if (visibilityObserver) {
            visibilityObserver.disconnect();
            visibilityObserver = null;
          }
          document.removeEventListener('visibilitychange', onVisibilityChange);
          ro.disconnect();
          canvas.removeEventListener('pointerdown', onDown);
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerup', endPointer);
          canvas.removeEventListener('pointercancel', endPointer);
          canvas.removeEventListener('pointerleave', onLeave);
          canvas.removeEventListener('wheel', onWheel);
          canvas.removeEventListener('dblclick', onDblClick);
          canvas.removeEventListener('contextmenu', onContextMenu);
          window.removeEventListener('keydown', onKeyHold);
          window.removeEventListener('keyup', onKeyRelease);
          window.removeEventListener('blur', releaseHeld);
        },
      };

      const ro = new ResizeObserver(() => resize());
      ro.observe(stage);

      if (typeof IntersectionObserver === 'function') {
        visibilityObserver = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (entry.target === stage) visible = entry.isIntersecting && entry.intersectionRatio > 0.01;
          }
        }, { threshold: [0, 0.02] });
        visibilityObserver.observe(stage);
      }
      document.addEventListener('visibilitychange', onVisibilityChange);

      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', endPointer);
      canvas.addEventListener('pointercancel', endPointer);
      canvas.addEventListener('pointerleave', onLeave);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      canvas.addEventListener('dblclick', onDblClick);
      canvas.addEventListener('contextmenu', onContextMenu);
      window.addEventListener('keydown', onKeyHold);
      window.addEventListener('keyup', onKeyRelease);
      window.addEventListener('blur', releaseHeld);

      resize();
      buildWorld(null);
      for (let i = 0; i < 240; i++) physics();
      homeView();
      if (hooks.startNow()) started = true;
      syncCursor();
      raf = requestAnimationFrame(frame);

      return api;
    }

    /* ═══════════════════════════════════════════════════════════
       Sidebar icon
       ═══════════════════════════════════════════════════════════ */

    function ConstellationIcon(props) {
      const size = (props && props.size) || 20;
      const active = !!(props && props.active);
      const line = (k, x1, y1, x2, y2) =>
        h('line', {
          key: k, x1: x1, y1: y1, x2: x2, y2: y2,
          stroke: 'currentColor', strokeWidth: 1.15, strokeLinecap: 'round', opacity: .5,
        });
      const dot = (k, cx, cy, r) => h('circle', { key: k, cx: cx, cy: cy, r: r, fill: 'currentColor' });
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size,
        'aria-hidden': true, focusable: 'false',
        style: { display: 'block', opacity: active ? 1 : .8 },
      },
        h('g', null,
          line('l1', 4, 16.5, 9.5, 10),
          line('l2', 9.5, 10, 15, 14),
          line('l3', 15, 14, 20.5, 7),
          line('l4', 9.5, 10, 14.5, 4.8),
          dot('d1', 4, 16.5, 1.55),
          dot('d2', 9.5, 10, 1.95),
          dot('d3', 15, 14, 1.7),
          dot('d4', 20.5, 7, 1.35),
          dot('d5', 14.5, 4.8, 1.15)
        )
      );
    }

    /* ═══════════════════════════════════════════════════════════
       Panel
       ═══════════════════════════════════════════════════════════ */

    let introSeen = false;

    function makePanel(ctx, t) {
      function MemoryConstellationPanel() {
        const [, bumpLocale] = React.useReducer((x) => x + 1, 0);
        React.useEffect(() => ctx.locale.subscribe(bumpLocale), []);

        const [data, setData] = React.useState(() => demoData());
        const [conn, setConn] = React.useState({ state: 'loading', error: '', stats: null });
        const [selId, setSelId] = React.useState(null);
        /* 正文默认折三行，点了「展开」才放长——卡片平时矮，星盘露得多。 */
        const [noteOpen, setNoteOpen] = React.useState(false);
        /* 详情卡可以随时收起：收起时**不清掉选中的星**，它的连线和时间链继续亮着，
           方便专门看某颗星跟谁连着。 */
        const [cardOpen, setCardOpen] = React.useState(true);
        const [hoverId, setHoverId] = React.useState(null);
        const [cursor, setCursor] = React.useState({ pct: 1000, label: fmt(Date.UTC(2026, 11, 11)) });
        const [playing, setPlaying] = React.useState(false);
        const [query, setQuery] = React.useState('');
        const [offKinds, setOffKinds] = React.useState(() => new Set());
        const [draft, setDraft] = React.useState(null);
        const [editing, setEditing] = React.useState(false);
        const [help, setHelp] = React.useState(false);
        const [leftDrawer, setLeftDrawer] = React.useState(() => {
          try {
            const saved = window.localStorage.getItem(LEFT_KEY);
            if (saved === 'index' || saved === 'clusters' || saved === 'tidy' || saved === 'off') {
              return saved === 'off' ? null : saved;
            }
            return window.localStorage.getItem(INDEX_KEY) !== 'off' ? 'index' : null;
          } catch (err) {
            return 'index';
          }
        });
        const indexOn = leftDrawer === 'index';
        const [recallOn, setRecallOn] = React.useState(() => {
          try {
            return window.localStorage.getItem(RECALL_KEY) === 'on';
          } catch (err) {
            return false;
          }
        });
        const [lookOpen, setLookOpen] = React.useState(false);
        const [clusters, setClusters] = React.useState([]);
        const [clusterId, setClusterId] = React.useState(undefined);
        const [clusterRename, setClusterRename] = React.useState(null);
        const [filterMode, setFilterMode] = React.useState(null);
        const [recalls, setRecalls] = React.useState([]);
        const [recallPickId, setRecallPickId] = React.useState(null);
        const [tidy, setTidy] = React.useState(null);
        const [tidyTab, setTidyTab] = React.useState('merge');
        const [tidySkip, setTidySkip] = React.useState(() => new Set());
        const [tidyEdit, setTidyEdit] = React.useState(null);
        const [intro, setIntro] = React.useState(!introSeen);
        const [toast, setToast] = React.useState(null);

        const stageRef = React.useRef(null);
        const canvasRef = React.useRef(null);
        const tipRef = React.useRef(null);
        const searchRef = React.useRef(null);
        const apiRef = React.useRef(null);
        const dataRef = React.useRef(data);
        const histRef = React.useRef([]);
        const mounted = React.useRef(false);
        const appliedRef = React.useRef(null);
        const connRef = React.useRef('loading');
        const recallSeqRef = React.useRef(0);
        const clusterIdRef = React.useRef(undefined);
        const filterModeRef = React.useRef(null);

        dataRef.current = data;
        connRef.current = conn.state;
        clusterIdRef.current = clusterId;
        filterModeRef.current = filterMode;

        const notify = React.useCallback((msg) => {
          setToast({ msg: msg, id: Date.now() });
        }, []);

        React.useEffect(() => {
          if (!toast) return undefined;
          const timer = setTimeout(() => setToast(null), 2400);
          return () => clearTimeout(timer);
        }, [toast]);

        const commit = React.useCallback((next, keepPositions) => {
          setData(next);
          dataRef.current = next;
          appliedRef.current = next;
          if (apiRef.current) apiRef.current.setData(next, { keepPositions: keepPositions !== false });
        }, []);

        const refresh = React.useCallback(async () => {
          try {
            const payload = await apiState();
            const next = specsFrom(payload);
            setData(next);
            dataRef.current = next;
            appliedRef.current = next;
            if (apiRef.current) apiRef.current.setData(next, { keepPositions: true });
            setConn({ state: 'ok', error: '', stats: payload.stats || null });
            setClusters(Array.isArray(payload.clusters) ? payload.clusters : []);
            return next;
          } catch (err) {
            setConn({ state: 'down', error: String(err && err.message ? err.message : err), stats: null });
            return null;
          }
        }, []);

        const mutate = React.useCallback(
          async (action, body) => {
            try {
              const payload = await apiPost(action, body);
              await refresh();
              return payload;
            } catch (err) {
              notify(String(err && err.message ? err.message : err));
              return null;
            }
          },
          [notify, refresh]
        );

        const refreshTidy = React.useCallback(async () => {
          try {
            const payload = await apiTidy();
            if (payload && payload.ok) {
              setTidy(payload);
              return payload;
            }
          } catch (err) {
            /* tidy 只是建议；宿主暂时连不上时保留上一次结果 */
          }
          return null;
        }, []);

        React.useEffect(() => {
          if (leftDrawer === 'tidy') refreshTidy();
        }, [leftDrawer, data, refreshTidy]);

        React.useEffect(() => {
          if (!clusters.length) {
            if (clusterId && clusterId !== undefined) setClusterId(null);
            return;
          }
          if (clusterId === undefined) {
            setClusterId(clusters[0].id);
          } else if (clusterId && !clusters.some((c) => c.id === clusterId)) {
            setClusterId(null);
          }
        }, [clusters, clusterId]);

        /* v11 第一次拿到星座后自动把「星座」抽屉打开一次：不覆盖已开着的抽屉，之后尊重用户自己的开关。 */
        React.useEffect(() => {
          if (!clusters.length) return;
          try {
            if (window.localStorage.getItem(CLUSTER_INTRO_KEY)) return;
            window.localStorage.setItem(CLUSTER_INTRO_KEY, '1');
            setLeftDrawer((prev) => {
              if (prev) return prev;
              try { window.localStorage.setItem(LEFT_KEY, 'clusters'); } catch (err) { /* ignore */ }
              return 'clusters';
            });
          } catch (err) {
            /* localStorage unavailable: still open it in this session */
            setLeftDrawer((prev) => (prev ? prev : 'clusters'));
          }
        }, [clusters.length]);

        React.useEffect(() => {
          setClusterRename(null);
        }, [clusterId, leftDrawer]);

        /* ---------- 回想：面板开着时轻量轮询，新事件才触发动画 ---------- */

        React.useEffect(() => {
          if (!recallOn) return undefined;
          let stopped = false;
          let timer = null;
          const schedule = (ms) => {
            if (!stopped) timer = setTimeout(tick, ms);
          };
          async function tick() {
            const stageEl = stageRef.current;
            if (document.visibilityState === 'hidden' || !stageEl || stageEl.offsetParent === null || stageEl.clientWidth < 2) {
              schedule(2000);
              return;
            }
            try {
              const since = recallSeqRef.current;
              const payload = await apiRecalls(since);
              if (stopped) return;
              if (payload && payload.ok) {
                const lastSeq = Number(payload.seq) || 0;
                if (lastSeq < recallSeqRef.current) {
                  recallSeqRef.current = 0;
                  schedule(0);
                  return;
                }
                if (Array.isArray(payload.events) && payload.events.length) {
                  recallSeqRef.current = Math.max(recallSeqRef.current, lastSeq);
                  setRecalls((prev) => {
                    const map = new Map(prev.map((e) => [e.id, e]));
                    for (const ev of payload.events) map.set(ev.id, ev);
                    return Array.from(map.values())
                      .sort((a, b) => (Number(a.seq) || 0) - (Number(b.seq) || 0))
                      .slice(-30);
                  });
                  setRecallPickId(null);
                }
              }
            } catch (err) {
              /* 宿主暂时连不上时安静重试 */
            }
            schedule(2000);
          }
          tick();
          return () => {
            stopped = true;
            clearTimeout(timer);
          };
        }, [recallOn]);

        React.useEffect(() => {
          refresh();
        }, [refresh]);

        /* ---------- engine ---------- */

        React.useEffect(() => {
          const canvas = canvasRef.current;
          const stage = stageRef.current;
          if (!canvas || !stage) return undefined;
          const engine = createEngine(canvas, stage, {
            cursor(pct, label) {
              setCursor((c) => (c.pct === pct && c.label === label ? c : { pct: pct, label: label }));
            },
            play(v) {
              setPlaying((p) => (p === v ? p : v));
            },
            hover(id) {
              setHoverId((cur) => (cur === id ? cur : id));
            },
            select(id) {
              /* 点中一颗星就把卡片展开——它是"这次要看这条"的自然回应。
                 看完想腾出画面，点空白取消选中即可，卡片会一起收起。 */
              if (id) setCardOpen(true);
              setSelId((cur) => (cur === id ? cur : id));
              setEditing(false);
              setDraft(null);
            },
            blank() {
              /* 点空白：如果是星座聚焦或统计筛选状态，就取消它并回到整个银河；
                 普通点空白仍只清选中星，镜头不动（保留 v10.18 的手感）。 */
              const hadCluster = !!clusterIdRef.current;
              const hadFilter = !!filterModeRef.current;
              if (hadCluster) setClusterId(null);
              if (hadFilter) setFilterMode(null);
              if ((hadCluster || hadFilter) && apiRef.current) apiRef.current.fit();
            },
            link(a, b) {
              const current = dataRef.current;
              if (current.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) {
                notify(t('toast.linked'));
                return;
              }
              if (connRef.current !== 'ok') {
                notify(t('offline.readonly'));
                return;
              }
              mutate('link', { a: a, b: b, strength: 0.5 }).then((r) => {
                if (r) notify(t('toast.linked'));
              });
            },
            create(iso) {
              if (connRef.current !== 'ok') {
                notify(t('offline.readonly'));
                return;
              }
              mutate('write', {
                text: t('new.title'),
                kind: 'event',
                weight: 0.5,
                tags: [],
                createdAt: day(iso),
              }).then((r) => {
                if (!r || !r.memory) return;
                const spec = toSpec(r.memory);
                if (apiRef.current) apiRef.current.open(spec.id);
                setEditing(true);
                setDraft({
                  id: spec.id,
                  t: spec.t,
                  kind: spec.kind,
                  w: spec.w,
                  text: spec.note,
                  tagsText: spec.tags.join(', '),
                  pinned: spec.pinned,
                });
                notify(t('toast.created'));
              });
            },
            tipAt(x, y) {
              const el = tipRef.current;
              if (!el) return;
              el.style.left = x + 'px';
              el.style.top = y + 'px';
            },
            startNow() {
              return introSeen;
            },
          }, dataRef.current);
          if (!engine) return undefined;
          apiRef.current = engine;
          if (introSeen) engine.start();
          return () => {
            apiRef.current = null;
            engine.dispose();
          };
        }, [commit, notify, t, mutate]);

        /* ---------- data → engine ---------- */

        React.useEffect(() => {
          if (!mounted.current) {
            mounted.current = true;
            return;
          }
          if (appliedRef.current === data) {
            appliedRef.current = null;
            return;
          }
          if (apiRef.current) apiRef.current.setData(data, { keepPositions: true });
        }, [data]);

        React.useEffect(() => {
          if (apiRef.current) apiRef.current.setFilter(query, offKinds);
        }, [query, offKinds]);

        /* ---------- derived ---------- */

        const spec = selId ? data.nodes.find((n) => n.id === selId) || null : null;
        const longNote = !!(spec && String(spec.note || '').length > 90);
        const noteOpenNow = noteOpen && longNote;

        /* 换一颗星就收起正文——否则上一颗的「展开」状态会带到下一颗。
           卡片本身开/关的状态跟着你的选择走：你收起了它，就一直是收起的。 */
        React.useEffect(() => {
          setNoteOpen(false);
        }, [selId]);
        const hoverSpec = hoverId ? data.nodes.find((n) => n.id === hoverId) || null : null;

        const chain = React.useMemo(() => {
          if (!selId || !hoverId || selId === hoverId) return [];
          const path = findPath(data.links, selId, hoverId);
          return path || [];
        }, [data.links, selId, hoverId]);

        React.useEffect(() => {
          if (apiRef.current) apiRef.current.setPath(chain);
        }, [chain]);

        const related = spec
          ? data.links
              .filter((l) => l.a === spec.id || l.b === spec.id)
              .map((l) => ({ id: l.a === spec.id ? l.b : l.a, s: l.s }))
              .map((r) => ({ node: data.nodes.find((n) => n.id === r.id), s: r.s }))
              .filter((r) => r.node)
              .sort((a, b) => b.s - a.s)
          : [];

        const counts = React.useMemo(() => {
          const map = {};
          for (const k of KIND_ORDER) map[k] = 0;
          for (const n of data.nodes) map[n.kind] = (map[n.kind] || 0) + 1;
          return map;
        }, [data.nodes]);

        const span = React.useMemo(() => {
          const d = computeDomain(data.nodes);
          return fmt(d.lo) + ' — ' + fmt(d.hi);
        }, [data.nodes]);

        /** 逐条索引：当前过滤条件下看得见的每一条记忆，按时间排好。 */
        const idxRows = React.useMemo(() => {
          const q = query.trim().toLowerCase();
          const linked = new Set();
          if (filterMode === 'iso') {
            for (const l of data.links) {
              linked.add(l.a);
              linked.add(l.b);
            }
          }
          return data.nodes
            .filter((n) => !offKinds.has(n.kind))
            .filter((n) => (
              filterMode === 'iso' ? !linked.has(n.id)
                : filterMode === 'cold' ? !!n.cold
                  : filterMode === 'today' ? !!n.hitsToday
                    : true
            ))
            .filter((n) => !q || (n.title + ' ' + n.note + ' ' + (n.tags || []).join(' ')).toLowerCase().indexOf(q) >= 0)
            .slice()
            .sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
        }, [data.nodes, data.links, query, offKinds, filterMode]);

        const idxPos = selId ? idxRows.findIndex((n) => n.id === selId) : -1;

        /* ---------- 利用度：孤岛 / 冷星 / 今日命中 / 补连线建议 ---------- */

        const isoMode = filterMode === 'iso';

        const [density, setDensity] = React.useState(() => {
          try {
            const raw = Number(window.localStorage.getItem(DENSITY_KEY));
            if (DENSITY_STEPS.indexOf(raw) >= 0) return raw;
          } catch (err) {
            /* 隐私模式下 localStorage 会抛，忽略 */
          }
          return 1;
        });

        React.useEffect(() => {
          if (apiRef.current && apiRef.current.setDensity) apiRef.current.setDensity(density);
          try {
            window.localStorage.setItem(DENSITY_KEY, String(density));
          } catch (err) {
            /* 存不了就算了，画面上已经生效 */
          }
        }, [density]);

        const [gapFx, setGapFx] = React.useState(() => {
          try {
            const raw = Number(window.localStorage.getItem(GAP_KEY));
            if (GAP_STEPS.indexOf(raw) >= 0) return raw;
          } catch (err) {
            /* 隐私模式下 localStorage 会抛，忽略 */
          }
          return 1.8;
        });

        React.useEffect(() => {
          if (apiRef.current && apiRef.current.setGapFill) apiRef.current.setGapFill(gapFx);
          try {
            window.localStorage.setItem(GAP_KEY, String(gapFx));
          } catch (err) {
            /* 同上 */
          }
        }, [gapFx]);

        const [dustFx, setDustFx] = React.useState(() => {
          try {
            const raw = Number(window.localStorage.getItem(DUST_KEY));
            if (DUST_STEPS.indexOf(raw) >= 0) return raw;
          } catch (err) {
            /* 隐私模式下 localStorage 会抛，忽略 */
          }
          return 1;
        });

        React.useEffect(() => {
          if (apiRef.current && apiRef.current.setDustGain) apiRef.current.setDustGain(dustFx);
          try {
            window.localStorage.setItem(DUST_KEY, String(dustFx));
          } catch (err) {
            /* 同上 */
          }
        }, [dustFx]);

        const degMap = React.useMemo(() => {
          const map = new Map();
          for (const l of data.links) {
            map.set(l.a, (map.get(l.a) || 0) + 1);
            map.set(l.b, (map.get(l.b) || 0) + 1);
          }
          return map;
        }, [data.links]);

        const isoNodes = React.useMemo(() => data.nodes.filter((n) => !degMap.get(n.id)), [data.nodes, degMap]);
        const isoIds = React.useMemo(() => new Set(isoNodes.map((n) => n.id)), [isoNodes]);
        const coldNodes = React.useMemo(() => data.nodes.filter((n) => n.cold), [data.nodes]);
        const todayHits = React.useMemo(() => data.nodes.filter((n) => n.hitsToday), [data.nodes]);

        const nodeById = React.useMemo(() => new Map(data.nodes.map((n) => [n.id, n])), [data.nodes]);
        const activeCluster = React.useMemo(
          () => (clusterId ? (clusters.find((c) => c.id === clusterId) || null) : null),
          [clusters, clusterId]
        );
        /* 星座层：在「星座」抽屉或什么都没开的默认视图里显示当前星座；
           切到索引 / 整理时让位，避免互相打架。 */
        const clusterLayer = React.useMemo(() => {
          if (!activeCluster) return null;
          if (leftDrawer && leftDrawer !== 'clusters') return null;
          return activeCluster;
        }, [leftDrawer, activeCluster]);

        const currentRecall = React.useMemo(() => {
          if (!recallOn || !recalls.length) return null;
          if (recallPickId) return recalls.find((e) => e.id === recallPickId) || recalls[recalls.length - 1];
          return recalls[recalls.length - 1];
        }, [recallOn, recalls, recallPickId]);

        const recallEngineEntries = React.useMemo(() => {
          if (!currentRecall) return null;
          const hits = (Array.isArray(currentRecall.hits) ? currentRecall.hits : [])
            .filter((h) => h && nodeById.has(h.id))
            .slice()
            .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
          if (!hits.length) return null;
          return {
            key: currentRecall.id,
            hubId: hits[0].id,
            entries: hits.map((h) => {
              const s = Number(h.score) || 0;
              const short = currentRecall.source === 'tool'
                ? s.toFixed(2) + ' · 工具'
                : s.toFixed(2) + (h.why === 'spread' ? ' · 扩' : h.why === 'match+spread' ? ' · 中+扩' : ' · 中');
              return { id: h.id, score: s, why: h.why, short: short };
            }),
          };
        }, [currentRecall, nodeById]);

        const clusterFocusIds = React.useMemo(() => {
          if (leftDrawer !== 'clusters' || !activeCluster) return null;
          const ids = (activeCluster.members || []).filter((id) => nodeById.has(id));
          return ids.length ? new Set(ids) : null;
        }, [leftDrawer, activeCluster, nodeById]);

        const modeIds = React.useMemo(() => {
          if (filterMode === 'iso') return isoIds;
          if (filterMode === 'cold') return new Set(coldNodes.map((n) => n.id));
          if (filterMode === 'today') return new Set(todayHits.map((n) => n.id));
          return null;
        }, [filterMode, isoIds, coldNodes, todayHits]);

        const emphasisIds = React.useMemo(() => {
          const sets = [];
          if (modeIds) sets.push(modeIds);
          if (clusterFocusIds) sets.push(clusterFocusIds);
          if (recallEngineEntries) sets.push(new Set(recallEngineEntries.entries.map((e) => e.id)));
          if (!sets.length) return null;
          const out = new Set();
          for (const s of sets) for (const id of s) out.add(id);
          return out;
        }, [modeIds, clusterFocusIds, recallEngineEntries]);

        const tidyVisible = React.useMemo(() => {
          if (!tidy) return { merge: [], link: [], sleep: [] };
          return {
            merge: (tidy.merge || []).filter((c) => c && !tidySkip.has(c.id)),
            link: (tidy.link || []).filter((c) => c && !tidySkip.has(c.id)),
            sleep: (tidy.sleep || []).filter((c) => c && !tidySkip.has(c.id)),
          };
        }, [tidy, tidySkip]);

        const glowIds = React.useMemo(() => {
          const out = new Set();
          if (recallEngineEntries) for (const e of recallEngineEntries.entries) out.add(e.id);
          if (leftDrawer === 'tidy') {
            for (const c of tidyVisible.merge.slice(0, 3)) { out.add(c.keepId); out.add(c.dropId); }
            for (const c of tidyVisible.link.slice(0, 3)) { out.add(c.a); out.add(c.b); }
          }
          return out;
        }, [recallEngineEntries, leftDrawer, tidyVisible]);

        const tidyArcsForEngine = React.useMemo(() => {
          if (leftDrawer !== 'tidy') return [];
          const list = [];
          for (const c of tidyVisible.merge.slice(0, 3)) {
            if (!nodeById.has(c.keepId) || !nodeById.has(c.dropId)) continue;
            list.push({
              a: c.keepId, b: c.dropId, color: '#ffcf95', dash: [4, 4], alpha: 0.52, width: 1.05,
              bend: 0.2, label: t('tidy.mergeBtn') + ' ' + Number(c.score || 0).toFixed(2), t: 0.5,
            });
          }
          for (const c of tidyVisible.link.slice(0, 3)) {
            if (!nodeById.has(c.a) || !nodeById.has(c.b)) continue;
            list.push({
              a: c.a, b: c.b, color: '#7fe3ff', dash: [3, 4], alpha: 0.36, width: 0.95,
              bend: 0.14, label: t('tidy.linkBtn') + ' ' + Number(c.score || 0).toFixed(2), t: 0.5,
            });
          }
          return list;
        }, [leftDrawer, tidyVisible, nodeById, t]);

        React.useEffect(() => {
          if (apiRef.current && apiRef.current.setEmphasis) apiRef.current.setEmphasis(emphasisIds);
        }, [emphasisIds]);

        React.useEffect(() => {
          if (apiRef.current && apiRef.current.setFocusGlow) apiRef.current.setFocusGlow(glowIds);
        }, [glowIds]);

        React.useEffect(() => {
          if (!apiRef.current || !apiRef.current.setConstellation) return;
          if (clusterLayer) {
            apiRef.current.setConstellation(clusterLayer.members || [], (KIND[clusterLayer.kind] || KIND.fact).c, clusterLayer.name);
          } else {
            apiRef.current.setConstellation(null);
          }
        }, [clusterLayer]);

        React.useEffect(() => {
          if (apiRef.current && apiRef.current.setRecall) apiRef.current.setRecall(recallEngineEntries);
        }, [recallEngineEntries]);

        React.useEffect(() => {
          if (apiRef.current && apiRef.current.setTidyArcs) apiRef.current.setTidyArcs(tidyArcsForEngine);
        }, [tidyArcsForEngine]);

        /** 给选中的孤星找 3 个最该连过去的邻居：标签重合优先，同类次之，时间近的再加一点。 */
        const suggestions = React.useMemo(() => {
          if (!spec) return [];
          const mine = new Set(spec.tags || []);
          if (!mine.size) return [];
          return data.nodes
            .filter((n) => n.id !== spec.id)
            .map((n) => {
              const shared = (n.tags || []).filter((tag) => mine.has(tag));
              let score = shared.length * 3;
              if (n.kind === spec.kind) score += 1;
              score += 1 / (1 + Math.abs(day(n.t) - day(spec.t)) / DAY / 3);
              if (!degMap.get(n.id)) score += .8;
              return { node: n, shared: shared, score: score };
            })
            .filter((r) => r.shared.length)
            .sort((a, b) => b.score - a.score)
            .slice(0, 3);
        }, [spec, data.nodes, degMap]);

        const linkSuggestion = (row) => {
          if (!spec) return;
          if (connRef.current !== 'ok') {
            notify(t('offline.readonly'));
            return;
          }
          if (data.links.some((l) => (l.a === spec.id && l.b === row.node.id) || (l.a === row.node.id && l.b === spec.id))) {
            notify(t('toast.linked'));
            return;
          }
          mutate('link', { a: spec.id, b: row.node.id, strength: 0.5 }).then((r) => {
            if (r) notify(t('toast.linked'));
          });
        };


        /** 选中项自己滚到列表可见处，不然逐条走几步就看不到了。 */
        React.useEffect(() => {
          if (!indexOn || !selId) return;
          const root = stageRef.current;
          if (!root) return;
          const el = root.querySelector('[data-mid="' + selId + '"]');
          if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
        }, [selId, indexOn]);

        /* ---------- actions ---------- */

        const toggleKind = (k) => {
          setOffKinds((prev) => {
            const next = new Set(prev);
            if (next.has(k)) next.delete(k);
            else next.add(k);
            return next;
          });
        };

        const toggleLeft = (name) => {
          setLookOpen(false);
          setLeftDrawer((prev) => {
            const next = prev === name ? null : name;
            try {
              window.localStorage.setItem(LEFT_KEY, next || 'off');
            } catch (err) {
              /* 存不住就只在这一轮里记着 */
            }
            return next;
          });
          setTidyEdit(null);
        };
        const toggleIndex = () => toggleLeft('index');
        const toggleRecall = () => {
          setLookOpen(false);
          setRecallOn((prev) => {
            const next = !prev;
            try {
              window.localStorage.setItem(RECALL_KEY, next ? 'on' : 'off');
            } catch (err) {
              /* 同上 */
            }
            return next;
          });
        };
        const toggleFilterMode = (mode) => setFilterMode((cur) => (cur === mode ? null : mode));

        const saveClusterRename = () => {
          if (!activeCluster || !clusterRename || !String(clusterRename).trim()) return;
          if (connRef.current !== 'ok') {
            notify(t('offline.readonly'));
            return;
          }
          apiPost('clusters', { action: 'rename', id: activeCluster.id, name: String(clusterRename).trim().slice(0, 40) })
            .then((r) => {
              if (!r) return;
              if (Array.isArray(r.clusters)) setClusters(r.clusters);
              setClusterRename(null);
              notify(t('clusters.renamed'));
            })
            .catch((err) => notify(String(err && err.message ? err.message : err)));
        };

        const clearRecalls = () => {
          apiPost('recall-clear', {})
            .then((r) => {
              if (!r) return;
              recallSeqRef.current = Number(r.seq) || 0;
              setRecalls([]);
              setRecallPickId(null);
              notify(t('recall.cleared'));
            })
            .catch((err) => notify(String(err && err.message ? err.message : err)));
        };

        const skipTidy = (id) => {
          setTidySkip((prev) => {
            const next = new Set(prev);
            next.add(id);
            return next;
          });
        };

        const tidyLink = (c) => {
          if (connRef.current !== 'ok') {
            notify(t('offline.readonly'));
            return;
          }
          mutate('link', { a: c.a, b: c.b, strength: 0.6 }).then((r) => {
            if (r) notify(t('toast.linked'));
          });
        };

        const tidyMerge = (c, text) => {
          if (connRef.current !== 'ok') {
            notify(t('offline.readonly'));
            return;
          }
          mutate('merge', { keepId: c.keepId, dropId: c.dropId, text: text == null ? c.suggestedText : text }).then((r) => {
            if (!r) return;
            setTidyEdit(null);
            if (selId === c.dropId) {
              setSelId(null);
              if (apiRef.current) apiRef.current.close();
            }
            notify(t('tidy.merged'));
          });
        };

        const undoMerge = () => {
          if (connRef.current !== 'ok') {
            notify(t('offline.readonly'));
            return;
          }
          apiPost('undo-merge', {})
            .then((r) => {
              if (!r) return;
              notify(t('tidy.undone'));
              refresh();
            })
            .catch((err) => {
              notify(String(err && err.message ? err.message : err));
              refreshTidy();
            });
        };

        const setNodePinned = (node, pinned) => {
          if (!node) return;
          if (connRef.current !== 'ok') {
            notify(t('offline.readonly'));
            return;
          }
          mutate('write', { id: node.id, text: node.note, pinned: pinned }).then((r) => {
            if (r) notify(pinned ? t('tidy.pinned') : t('toast.saved'));
          });
        };

        const weakenNode = (node, amount) => {
          if (!node) return;
          if (connRef.current !== 'ok') {
            notify(t('offline.readonly'));
            return;
          }
          const next = clamp((Number(node.w) || 0.5) + (amount == null ? -0.15 : amount), 0.05, 1);
          mutate('write', { id: node.id, text: node.note, weight: next }).then((r) => {
            if (r) notify(t('tidy.weakened'));
          });
        };

        const startEdit = () => {
          if (!spec) return;
          setDraft({
            id: spec.id,
            t: spec.t,
            kind: spec.kind,
            w: spec.w,
            text: spec.note,
            tagsText: (spec.tags || []).join(', '),
            pinned: spec.pinned,
          });
          setEditing(true);
        };

        const saveEdit = () => {
          if (!draft) return;
          if (connRef.current !== 'ok') {
            notify(t('offline.readonly'));
            return;
          }
          const tags = String(draft.tagsText || '')
            .split(/[,，\s]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 10);
          mutate('write', {
            id: draft.id,
            text: String(draft.text || '').slice(0, 2000) || t('new.title'),
            kind: KIND[draft.kind] ? draft.kind : 'event',
            weight: clamp(Number(draft.w) || .5, .05, 1),
            tags: tags,
            pinned: draft.pinned === true,
            createdAt: day(draft.t),
          }).then((r) => {
            if (!r) return;
            setEditing(false);
            setDraft(null);
            notify(t('toast.saved'));
          });
        };

        const removeSelected = () => {
          if (!spec) return;
          if (connRef.current !== 'ok') {
            notify(t('offline.readonly'));
            return;
          }
          mutate('delete', { id: spec.id }).then((r) => {
            if (!r) return;
            setSelId(null);
            setEditing(false);
            setDraft(null);
            if (apiRef.current) apiRef.current.close();
            notify(t('toast.deleted'));
          });
        };

        const unlink = (otherId) => {
          if (!spec) return;
          mutate('unlink', { a: spec.id, b: otherId });
        };

        const doExport = () => {
          try {
            const blob = new Blob([JSON.stringify({ version: 1, nodes: data.nodes, links: data.links }, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'memory-constellation.json';
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            notify(t('toast.exported'));
          } catch (err) {
            notify(String(err && err.message ? err.message : err));
          }
        };

        const doImport = () => {
          try {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json,application/json';
            input.onchange = () => {
              const file = input.files && input.files[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                try {
                  const parsed = JSON.parse(String(reader.result));
                  if (!parsed || !Array.isArray(parsed.nodes)) throw new Error('bad file');
                  const memories = parsed.nodes.map((n) => ({
                    id: String(n.id || ''),
                    text: String(n.note || n.title || ''),
                    kind: KIND[n.kind] ? n.kind : 'event',
                    weight: clamp(Number(n.w) || .5, .05, 1),
                    tags: Array.isArray(n.tags) ? n.tags : [],
                    createdAt: day(n.t) || Date.now(),
                    links: (parsed.links || [])
                      .filter((l) => l && (l.a === n.id || l.b === n.id))
                      .map((l) => ({ to: l.a === n.id ? l.b : l.a, s: clamp(Number(l.s) || .5, .05, 1) })),
                  }));
                  mutate('replace', { memories: memories }).then((r) => {
                    if (!r) return;
                    setSelId(null);
                    setEditing(false);
                    notify(t('toast.imported'));
                  });
                } catch (err2) {
                  notify(String(err2 && err2.message ? err2.message : err2));
                }
              };
              reader.readAsText(file);
            };
            input.click();
          } catch (err) {
            notify(String(err && err.message ? err.message : err));
          }
        };

        const doSeed = () => {
          mutate('seed', {}).then((r) => {
            if (!r) return;
            notify(t('toast.seeded') + ' +' + (r.added || 0));
          });
        };

        const doReset = () => {
          setSelId(null);
          setEditing(false);
          if (apiRef.current) apiRef.current.close();
          refresh();
          notify(t('toast.refreshed'));
        };

        const enter = () => {
          introSeen = true;
          setIntro(false);
          if (apiRef.current) apiRef.current.start();
        };

        /* ---------- keyboard ---------- */

        const onKeyDown = (e) => {
          const tag = e.target && e.target.tagName;
          const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
          if (e.isComposing) return;
          if (typing) {
            if (e.key === 'Escape') {
              e.target.blur();
              e.stopPropagation();
            }
            return;
          }
          if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
            e.preventDefault();
            refresh();
            return;
          }
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (e.key === 'Escape') {
            if (editing) {
              setEditing(false);
              setDraft(null);
            } else if (cardOpen && selId) {
              // 先只收卡片，选中的星和它的连线留着
              setCardOpen(false);
            } else if (apiRef.current) {
              apiRef.current.close();
            }
            e.stopPropagation();
          } else if (e.key === 'ArrowDown' || e.key === 'j' || e.key === 'J') {
            e.preventDefault();
            if (apiRef.current) apiRef.current.nudge(1);
          } else if (e.key === 'ArrowUp' || e.key === 'k' || e.key === 'K') {
            e.preventDefault();
            if (apiRef.current) apiRef.current.nudge(-1);
          } else if (e.key === 'i' || e.key === 'I') {
            e.preventDefault();
            toggleIndex();
          } else if (e.key === 'c' || e.key === 'C') {
            e.preventDefault();
            toggleLeft('clusters');
          } else if (e.key === 't' || e.key === 'T') {
            e.preventDefault();
            toggleLeft('tidy');
          } else if (e.key === 'v' || e.key === 'V') {
            e.preventDefault();
            toggleRecall();
          } else if (e.key === '+' || e.key === '=') {
            e.preventDefault();
            if (apiRef.current) apiRef.current.zoomBy(.82);
          } else if (e.key === '-' || e.key === '_') {
            e.preventDefault();
            if (apiRef.current) apiRef.current.zoomBy(1.22);
          } else if (e.key === 'Enter') {
            if (selId && apiRef.current) apiRef.current.focus(selId);
          } else if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            removeSelected();
          } else if (e.key === 'f' || e.key === 'F') {
            if (apiRef.current) apiRef.current.fit();
          } else if (e.key === 'r' || e.key === 'R') {
            if (apiRef.current) apiRef.current.togglePlay();
          } else if (e.key === 'n' || e.key === 'N') {
            if (apiRef.current) apiRef.current.createAtCursor();
          } else if (e.key === '/') {
            e.preventDefault();
            if (searchRef.current) searchRef.current.focus();
          } else if (e.key === '?') {
            setHelp(true);
          }
        };

        /* ---------- render helpers ---------- */

        const kindName = (k) => t('kind.' + k);

        const hoverCard = hoverSpec
          ? h('div', { className: 'dswmc-hover on', ref: tipRef },
              h('div', { className: 'dswmc-hrow', style: { color: KIND[hoverSpec.kind].c } },
                h('i', { style: { background: KIND[hoverSpec.kind].c } }),
                fmt(day(hoverSpec.t)),
                h('span', { style: { opacity: .7 } }, '·'),
                kindName(hoverSpec.kind)
              ),
              h('b', null, hoverSpec.title),
              hoverSpec.quote ? h('p', null, '「' + hoverSpec.quote + '」') : h('p', null, hoverSpec.note)
            )
          : h('div', { className: 'dswmc-hover', ref: tipRef });

        const chainBlock = chain.length > 1 && hoverSpec
          ? h('div', { className: 'dswmc-chain' },
              h('h4', null, t('detail.chain') + ' → ' + hoverSpec.title),
              chain.map((id, i) => {
                const n = data.nodes.find((x) => x.id === id);
                if (!n) return null;
                return h('button', {
                  key: id + i,
                  className: 'dswmc-step',
                  onClick() {
                    if (apiRef.current) apiRef.current.open(id);
                  },
                }, h('i', null, String(i + 1).padStart(2, '0')), n.title);
              })
            )
          : null;

        const detailBody = editing && draft
          ? h('div', null,
              h('div', { className: 'dswmc-field' },
                h('label', null, t('detail.text')),
                h('textarea', {
                  rows: 4, value: draft.text,
                  onChange(e) { setDraft(Object.assign({}, draft, { text: e.target.value })); },
                })
              ),
              h('div', { className: 'dswmc-field' },
                h('label', null, t('detail.date')),
                h('input', {
                  type: 'date', value: draft.t,
                  onChange(e) { setDraft(Object.assign({}, draft, { t: e.target.value })); },
                })
              ),
              h('div', { className: 'dswmc-field' },
                h('label', null, t('detail.kind')),
                h('div', { className: 'dswmc-kinds' },
                  KIND_ORDER.map((k) => h('button', {
                    key: k,
                    className: 'dswmc-kbtn' + (draft.kind === k ? ' on' : ''),
                    style: draft.kind === k ? { borderColor: KIND[k].c, color: KIND[k].c } : null,
                    onClick() { setDraft(Object.assign({}, draft, { kind: k })); },
                  }, kindName(k)))
                )
              ),
              h('div', { className: 'dswmc-field' },
                h('label', null, t('detail.weight') + ' ' + Math.round((draft.w || .5) * 100) + '%'),
                h('input', {
                  type: 'range', min: 0.05, max: 1, step: 0.01, value: draft.w,
                  onChange(e) { setDraft(Object.assign({}, draft, { w: Number(e.target.value) })); },
                })
              ),
              h('div', { className: 'dswmc-field' },
                h('label', null, t('detail.tags')),
                h('input', {
                  type: 'text', value: draft.tagsText,
                  placeholder: 'tag, tag, tag',
                  onChange(e) { setDraft(Object.assign({}, draft, { tagsText: e.target.value })); },
                })
              ),
              h('div', { className: 'dswmc-field' },
                h('label', { className: 'dswmc-check' },
                  h('input', {
                    type: 'checkbox', checked: draft.pinned === true,
                    onChange(e) { setDraft(Object.assign({}, draft, { pinned: e.target.checked })); },
                  }),
                  t('detail.pin')
                )
              ),
              h('div', { className: 'dswmc-pfoot' },
                h('button', {
                  className: 'dswmc-pbtn primary',
                  onClick: saveEdit,
                }, t('detail.save')),
                h('button', {
                  className: 'dswmc-pbtn',
                  onClick() { setEditing(false); setDraft(null); },
                }, t('detail.cancel'))
              )
            )
          : spec
            ? h('div', null,
                h('div', { className: 'dswmc-meta' },
                  h('span', { className: 'dswmc-badge', style: { color: KIND[spec.kind].c } }, kindName(spec.kind)),
                  h('span', { className: 'dswmc-pdate' },
                    fmt(day(spec.t)),
                    spec.uses ? ' · ' + t('detail.uses') + ' ' + spec.uses : '',
                    spec.pinned ? ' · ' + t('detail.pinned') : ''
                  )
                ),
                h('p', { className: 'dswmc-pnote' + (noteOpenNow ? ' open' : '') }, spec.note),
                longNote
                  ? h('button', {
                      className: 'dswmc-more',
                      onClick() { setNoteOpen((v) => !v); },
                    }, noteOpenNow ? t('detail.less') : t('detail.more'))
                  : null,
                spec.tags && spec.tags.length
                  ? h('div', { className: 'dswmc-tags' }, spec.tags.map((tag) => h('span', { key: tag }, tag)))
                  : null,
                chainBlock,
                related.length
                  ? h('div', { className: 'dswmc-links' },
                      h('h4', null, t('detail.connected')),
                      related.map((r) => h('div', { key: r.node.id, className: 'dswmc-lrow' },
                        h('button', {
                          className: 'dswmc-step',
                          onClick() {
                            if (apiRef.current) apiRef.current.open(r.node.id);
                          },
                        }, h('i', null, '·'), r.node.title),
                        h('span', { className: 'dswmc-bar' }, h('b', { style: { width: Math.round(r.s * 100) + '%' } })),
                        h('button', {
                          className: 'dswmc-unlink',
                          title: t('detail.unlink'),
                          onClick() { unlink(r.node.id); },
                        }, '✕')
                      ))
                    )
                  : null,
                h('div', { className: 'dswmc-pfoot' },
                  h('button', { className: 'dswmc-pbtn', onClick: startEdit }, t('detail.edit')),
                  h('button', { className: 'dswmc-pbtn danger', onClick: removeSelected }, t('detail.delete'))
                )
              )
            : null;

        const helpCard = h('div', { className: 'dswmc-help' + (help ? '' : ' gone') },
          h('div', { className: 'dswmc-helpcard' },
            h('h2', null, t('help.title')),
            h('ol', null,
              ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9', 'k10', 'k11'].map((k) => h('li', { key: k }, t('help.' + k)))
            ),
            h('div', { className: 'dswmc-hdata' },
              h('span', null, t('help.data')),
              h('button', { onClick: doSeed }, t('help.seed')),
              h('button', { onClick: doExport }, t('help.export')),
              h('button', { onClick: doImport }, t('help.import')),
              h('button', { onClick: doReset }, t('help.reset')),
              h('button', { className: 'dswmc-closehelp', onClick() { setHelp(false); } }, t('help.close'))
            )
          )
        );

        const banner = conn.state === 'ok'
          ? null
          : h('div', { className: 'dswmc-banner' + (conn.state === 'down' ? ' bad' : '') },
              conn.state === 'loading'
                ? t('conn.loading')
                : t('offline.banner') + (conn.error ? ' · ' + conn.error : '')
            );

        /* ---------- 渲染前的派生块：左侧抽屉 / 回想抽屉 / 衰减卡 / 模式提示 ---------- */

        const clockOf = (ms) => {
          const d = new Date(Number(ms) || Date.now());
          return String(d.getHours()).padStart(2, '0') + ':' +
            String(d.getMinutes()).padStart(2, '0') + ':' +
            String(d.getSeconds()).padStart(2, '0');
        };

        const clusterGlyph = (color) => h('svg', { className: 'dswmc-cglyph', viewBox: '0 0 24 24', fill: 'none' },
          h('path', { d: 'M4 18L9 7l10 5M9 7l6 11', stroke: color, strokeWidth: .8, opacity: .5 }),
          h('circle', { cx: 4, cy: 18, r: 1.5, fill: color }),
          h('circle', { cx: 9, cy: 7, r: 1.8, fill: color }),
          h('circle', { cx: 19, cy: 12, r: 1.4, fill: color }),
          h('circle', { cx: 15, cy: 18, r: 1.3, fill: color })
        );

        let leftBody = null;
        if (leftDrawer === 'index') {
          leftBody = h(React.Fragment, null,
            h('div', { className: 'dswmc-indexhead' },
              h('h3', null,
                t('index.title'),
                h('small', null, t('index.sub')),
                h('em', null, idxPos >= 0 ? (idxPos + 1) + '/' + idxRows.length : idxRows.length + ' ' + t('index.count'))
              ),
              h('div', { className: 'dswmc-idxnav' },
                h('button', {
                  title: t('action.prev') + ' · ↑',
                  onClick() { if (apiRef.current) apiRef.current.nudge(-1); },
                }, '◀ ' + t('action.prev')),
                h('button', {
                  title: t('action.next') + ' · ↓',
                  onClick() { if (apiRef.current) apiRef.current.nudge(1); },
                }, t('action.next') + ' ▶')
              ),
              h('p', { className: 'dswmc-indexhint' }, t('index.hint'))
            ),
            h('div', { className: 'dswmc-indexlist' },
              idxRows.length
                ? idxRows.map((n) => h('button', {
                    key: n.id,
                    'data-mid': n.id,
                    className: 'dswmc-idxrow' + (n.id === selId ? ' on' : ''),
                    title: fmt(day(n.t)) + ' · ' + kindName(n.kind) + ' · ' + Math.round(n.w * 100) + '%',
                    onClick() { if (apiRef.current) apiRef.current.open(n.id); },
                  },
                    h('i', { className: 'dswmc-idxdot', style: { background: KIND[n.kind].c, color: KIND[n.kind].c } }),
                    h('span', { className: 'dswmc-idxd' }, fmt(day(n.t)).slice(5)),
                    h('span', { className: 'dswmc-idxt' }, n.title),
                    h('span', { className: 'dswmc-idxw' },
                      h('b', { style: { width: Math.round(n.w * 100) + '%', background: KIND[n.kind].c } })
                    )
                  ))
                : h('div', { className: 'dswmc-idxempty' }, t('index.empty'))
            )
          );
        } else if (leftDrawer === 'clusters') {
          const rows = clusters.map((c) => {
            const accent = (KIND[c.kind] || KIND.fact).c;
            return h('button', {
              key: c.id,
              className: 'dswmc-crow' + (activeCluster && activeCluster.id === c.id ? ' on' : ''),
              onClick() { setClusterId(c.id); },
            },
              clusterGlyph(accent),
              h('span', { className: 'dswmc-cname' },
                h('b', null, c.name),
                h('small', null, c.count + ' ' + t('clusters.stars') + ' · ' + t('clusters.countAt') + fmt(c.lastAt || Date.now()).slice(5))
              ),
              h('span', { className: 'dswmc-cnum' }, c.count)
            );
          });
          let detail = null;
          let detailCard = null;
          let detailMembers = null;
          if (activeCluster) {
            const c = activeCluster;
            const members = (c.members || []).map((id) => nodeById.get(id)).filter(Boolean);
            const preview = members.slice(0, 4);
            detailCard = h('div', { className: 'dswmc-cfocus' },
                h('h4', null, c.name, h('em', null, c.count + ' ' + t('clusters.stars'))),
                h('p', null, c.blurb || ''),
                c.tags && c.tags.length
                  ? h('div', { className: 'dswmc-ctags' }, c.tags.map((tg) => h('span', { key: tg }, '#' + tg)))
                  : null,
                clusterRename != null
                  ? h('div', { className: 'dswmc-crename' },
                      h('input', {
                        type: 'text', value: clusterRename, maxLength: 40,
                        placeholder: t('clusters.namePlaceholder'), autoFocus: true,
                        onChange(e) { setClusterRename(e.target.value); },
                        onKeyDown(e) {
                          if (e.nativeEvent && (e.nativeEvent.isComposing || e.keyCode === 229)) return;
                          if (e.key === 'Enter') saveClusterRename();
                          else if (e.key === 'Escape') setClusterRename(null);
                        },
                      }),
                      h('button', { className: 'dswmc-cbtn primary small', onClick: saveClusterRename }, t('clusters.save')),
                      h('button', { className: 'dswmc-cbtn small', onClick() { setClusterRename(null); } }, t('clusters.cancel'))
                    )
                  : h('div', { className: 'dswmc-cbtns' },
                      h('button', { className: 'dswmc-cbtn primary', onClick() { if (apiRef.current && apiRef.current.focusMany && activeCluster) apiRef.current.focusMany(activeCluster.members || []); } }, t('clusters.focus')),
                      h('button', { className: 'dswmc-cbtn', onClick() { setClusterRename(c.name); } }, t('clusters.rename')),
                      h('button', { className: 'dswmc-cbtn', title: t('clusters.hint'), onClick() { setClusterId(null); if (apiRef.current) apiRef.current.fit(); } }, t('clusters.allSky'))
                    )
              );
            detailMembers = preview.length
              ? h('div', { className: 'dswmc-cmembers' },
                  h('div', { className: 'dswmc-cmhead' }, t('clusters.members'), h('em', null, c.count + ' ' + t('clusters.stars'))),
                  preview.map((n) => h('button', {
                    key: n.id, className: 'dswmc-cmrow',
                    onClick() { if (apiRef.current) apiRef.current.open(n.id); },
                  },
                    h('i', { style: { background: KIND[n.kind].c, color: KIND[n.kind].c } }),
                    h('span', { className: 'dswmc-cmd' }, fmt(day(n.t)).slice(5)),
                    h('span', { className: 'dswmc-cmt' }, n.title)
                  )),
                  members.length > preview.length
                    ? h('div', { className: 'dswmc-cmmore' }, t('clusters.moreBefore') + (members.length - preview.length) + t('clusters.moreAfter'))
                    : null
                )
              : null;
            detail = detailMembers;
          }
          leftBody = h(React.Fragment, null,
            h('div', { className: 'dswmc-indexhead' },
              h('div', { className: 'dswmc-drow' },
                h('h3', null, t('clusters.title'), h('small', null, t('clusters.sub'))),
                h('span', { className: 'dswmc-dcount' }, clusters.length + ' ' + t('clusters.groups') + ' · ' + data.nodes.length + ' ' + t('clusters.stars'))
              )
            ),
            h('p', { className: 'dswmc-drawerhint' }, t('clusters.hint')),
            detailCard,
            h('div', { className: 'dswmc-drawerscroll' },
              detail,
              rows.length ? h('div', { className: 'dswmc-csep' }, t('clusters.all')) : null,
              rows.length ? rows : h('div', { className: 'dswmc-tempty' }, t('clusters.empty'))
            )
          );
        } else if (leftDrawer === 'tidy') {
          const tabCounts = { merge: tidyVisible.merge.length, link: tidyVisible.link.length, sleep: tidyVisible.sleep.length };
          const tabs = ['merge', 'link', 'sleep'].map((k) => h('button', {
            key: k,
            className: 'dswmc-ttab' + (tidyTab === k ? ' on' : ''),
            onClick() { setTidyTab(k); },
          }, t('tidy.' + k), h('em', null, tabCounts[k])));

          const renderMergeCard = (c, idx) => {
            const na = nodeById.get(c.keepId);
            const nb = nodeById.get(c.dropId);
            if (!na || !nb) return null;
            const editing = !!(tidyEdit && tidyEdit.id === c.id);
            return h('div', { key: c.id, className: 'dswmc-tcard merge' },
              h('div', { className: 'dswmc-tchead' },
                h('span', { className: 'dswmc-ttype' }, t('tidy.merge')),
                h('span', { className: 'dswmc-tsim' }, t('tidy.similar') + ' ' + Number(c.score || 0).toFixed(2)),
                h('span', { className: 'dswmc-tnum' }, '#' + (idx + 1))
              ),
              h('div', { className: 'dswmc-tline' }, h('i', null, fmt(day(na.t)).slice(5) + ' · ' + kindName(na.kind)), na.note),
              h('div', { className: 'dswmc-tline' }, h('i', null, fmt(day(nb.t)).slice(5) + ' · ' + kindName(nb.kind)), nb.note),
              h('div', { className: 'dswmc-tsugg' }, h('span', null, t('tidy.suggest')), c.suggestedText || ''),
              editing
                ? h(React.Fragment, null,
                    h('textarea', {
                      className: 'dswmc-tedit', rows: 4, value: tidyEdit.text,
                      onChange(e) { setTidyEdit({ id: c.id, text: e.target.value }); },
                    }),
                    h('div', { className: 'dswmc-tbtns' },
                      h('button', { className: 'dswmc-tbtn primary', onClick() { tidyMerge(c, tidyEdit.text); } }, t('tidy.saveMerge')),
                      h('button', { className: 'dswmc-tbtn', onClick() { setTidyEdit(null); } }, t('tidy.cancel'))
                    )
                  )
                : h('div', { className: 'dswmc-tbtns' },
                    h('button', { className: 'dswmc-tbtn primary', onClick() { tidyMerge(c); } }, t('tidy.mergeBtn')),
                    h('button', { className: 'dswmc-tbtn', onClick() { setTidyEdit({ id: c.id, text: c.suggestedText || '' }); } }, t('tidy.editBtn')),
                    h('button', { className: 'dswmc-tbtn ghost', onClick() { skipTidy(c.id); } }, t('tidy.skipBtn'))
                  )
            );
          };

          const renderLinkCard = (c, idx) => {
            const na = nodeById.get(c.a);
            const nb = nodeById.get(c.b);
            if (!na || !nb) return null;
            return h('div', { key: c.id, className: 'dswmc-tcard' },
              h('div', { className: 'dswmc-tchead' },
                h('span', { className: 'dswmc-ttype link' }, t('tidy.link')),
                h('span', { className: 'dswmc-tsim' }, t('tidy.similar') + ' ' + Number(c.score || 0).toFixed(2)),
                h('span', { className: 'dswmc-tnum' }, '#' + (idx + 1))
              ),
              h('div', { className: 'dswmc-tline' }, h('i', null, fmt(day(na.t)).slice(5) + ' · ' + kindName(na.kind)), na.note),
              h('div', { className: 'dswmc-tline' }, h('i', null, fmt(day(nb.t)).slice(5) + ' · ' + kindName(nb.kind)), nb.note),
              h('div', { className: 'dswmc-tsugg' }, h('span', null, t('tidy.shared')), (c.sharedTags || []).map((tg) => '#' + tg).join(' ')),
              h('div', { className: 'dswmc-tbtns' },
                h('button', { className: 'dswmc-tbtn primary', onClick() { tidyLink(c); } }, t('tidy.linkBtn')),
                h('button', { className: 'dswmc-tbtn ghost', onClick() { skipTidy(c.id); } }, t('tidy.skipBtn'))
              )
            );
          };

          const renderSleepRow = (s) => {
            const n = nodeById.get(s.id);
            if (!n) return null;
            const days = n.lastUsedAt ? Math.max(0, Math.round((Date.now() - n.lastUsedAt) / DAY)) : null;
            return h('div', { key: s.id, className: 'dswmc-tsleeprow' },
              h('span', { className: 'dswmc-tsname', onClick() { if (apiRef.current) apiRef.current.open(n.id); } }, n.title),
              h('span', { className: 'dswmc-tsmeta' }, (days != null ? t('tidy.daysAgoBefore') + days + t('tidy.daysAgoAfter') : t('tidy.neverUsed')) + ' · w' + n.w.toFixed(2)),
              h('button', { className: 'dswmc-tbtn', onClick() { weakenNode(n, -0.1); } }, t('tidy.weaken')),
              h('button', { className: 'dswmc-tbtn warm', onClick() { setNodePinned(n, true); } }, t('tidy.pin'))
            );
          };

          const policy = h('div', { className: 'dswmc-tpolicy' },
            h('b', null, t('tidy.policyTitle')),
            t('tidy.policy')
          );
          let tabBody;
          if (!tidy) {
            tabBody = h('div', { className: 'dswmc-tempty' }, t('tidy.loading'));
          } else if (tidyTab === 'merge') {
            tabBody = h(React.Fragment, null,
              tidyVisible.merge.length
                ? tidyVisible.merge.map(renderMergeCard)
                : h('div', { className: 'dswmc-tempty' }, t('tidy.noMerge')),
              policy
            );
          } else if (tidyTab === 'link') {
            tabBody = h(React.Fragment, null,
              tidyVisible.link.length
                ? tidyVisible.link.map(renderLinkCard)
                : h('div', { className: 'dswmc-tempty' }, t('tidy.noLink')),
              policy
            );
          } else {
            tabBody = h(React.Fragment, null,
              h('p', { className: 'dswmc-drawerhint', style: { padding: '2px 4px 8px' } }, t('tidy.sleepHint')),
              tidyVisible.sleep.length
                ? tidyVisible.sleep.map(renderSleepRow)
                : h('div', { className: 'dswmc-tempty' }, t('tidy.sleepEmpty')),
              policy
            );
          }
          leftBody = h(React.Fragment, null,
            h('div', { className: 'dswmc-indexhead' },
              h('div', { className: 'dswmc-drow' },
                h('h3', null, t('tidy.title'), h('small', null, t('tidy.sub'))),
                h('span', { className: 'dswmc-dcount' }, (tidy ? (tidyVisible.merge.length + tidyVisible.link.length + tidyVisible.sleep.length) : 0) + ' ' + t('tidy.suggestions'))
              )
            ),
            h('div', { className: 'dswmc-ttabs' }, tabs),
            h('div', { className: 'dswmc-tsummary' }, t('tidy.summary')),
            h('div', { className: 'dswmc-drawerscroll' }, tabBody),
            h('div', { className: 'dswmc-drawerfoot' },
              t('tidy.footer'),
              tidy && tidy.undo && tidy.undo.available
                ? h('button', { className: 'dswmc-tbtn', style: { marginLeft: 'auto' }, onClick: undoMerge }, t('tidy.undo'))
                : null
            )
          );
        }

        const leftPanel = h('div', {
          className: 'dswmc-index' + (leftDrawer ? ' on' : '') + (leftDrawer && leftDrawer !== 'index' ? ' wide' : ''),
          'aria-hidden': leftDrawer ? 'false' : 'true',
        }, leftBody);

        /* ---------- 回想抽屉 ---------- */

        const recallHits = currentRecall && Array.isArray(currentRecall.hits) ? currentRecall.hits : [];
        const recallMax = recallHits.reduce((m, hit) => Math.max(m, Number(hit.score) || 0), 0) || 1;
        const recallRows = recallHits.map((hit, idx) => {
          const n = nodeById.get(hit.id);
          const color = n ? KIND[n.kind].c : '#9fb9d6';
          const score = Number(hit.score) || 0;
          const whyCls = hit.why === 'spread' ? 'spread' : hit.why === 'match+spread' ? 'both' : 'match';
          const whyKey = whyCls === 'spread' ? 'recall.spread' : whyCls === 'both' ? 'recall.both' : 'recall.direct';
          const bits = [];
          if (Array.isArray(hit.matched) && hit.matched.length) bits.push(t('recall.match') + ' ' + hit.matched.slice(0, 3).join(' / '));
          if (hit.via) {
            const viaNode = nodeById.get(hit.via);
            bits.push(t('recall.via') + '「' + (viaNode ? viaNode.title : hit.via) + '」');
          }
          const frac = Math.max(.06, Math.min(1, score / recallMax));
          return h('button', {
            key: hit.id,
            className: 'dswmc-rrow' + (idx === 0 || selId === hit.id ? ' on' : ''),
            onClick() { if (n && apiRef.current) apiRef.current.open(n.id); },
          },
            h('span', { className: 'dswmc-rdot', style: { color: color, background: color } }),
            h('span', { className: 'dswmc-rmain' },
              h('span', { className: 'dswmc-rtop' },
                h('b', null, n ? n.title : hit.id),
                h('span', { className: 'dswmc-rscore' }, score.toFixed(2))
              ),
              h('span', { className: 'dswmc-rmeta' },
                h('span', { className: 'dswmc-rwhy ' + whyCls }, t(whyKey)),
                h('span', null, bits.join(' · '))
              ),
              n ? h('span', { className: 'dswmc-rnote' }, n.note) : null,
              h('span', { className: 'dswmc-rbar' },
                h('i', { style: { width: Math.round(frac * 100) + '%', background: 'linear-gradient(90deg,' + hexA(color, .35) + ',' + hexA(color, .9) + ')' } })
              )
            )
          );
        });
        const recallNear = currentRecall && Array.isArray(currentRecall.near) ? currentRecall.near : [];
        const recallFootLeft = currentRecall
          ? (recallNear.length
              ? t('recall.nearBefore') + recallNear.length + t('recall.nearMid') + recallNear.map((x) => Number(x.score || 0).toFixed(2)).join(' / ') + t('recall.nearAfter')
              : (currentRecall.source === 'tool' ? t('recall.tool') : t('recall.auto')))
          : '';
        const historyRows = recalls.slice().reverse().slice(0, 8).map((ev) => h('button', {
          key: ev.id,
          className: 'dswmc-hrow' + (currentRecall && ev.id === currentRecall.id ? ' on' : ''),
          onClick() { setRecallPickId(ev.id); },
        },
          h('span', { className: 'dswmc-ht' }, clockOf(ev.at).slice(0, 5)),
          h('span', { className: 'dswmc-hq' }, ev.query || '—'),
          h('span', { className: 'dswmc-hn' }, (ev.hits ? ev.hits.length : 0) + ' ' + t('recall.unit'))
        ));

        let recallBody = null;
        if (recallOn) {
          if (!currentRecall) {
            recallBody = h(React.Fragment, null,
              h('div', { className: 'dswmc-rempty' }, t('recall.empty')),
              recalls.length
                ? h('div', { className: 'dswmc-rhist' },
                    h('h4', null, t('recall.history'), h('em', null, t('recall.localOnly'))),
                    historyRows
                  )
                : null
            );
          } else {
            recallBody = h(React.Fragment, null,
              h('div', { className: 'dswmc-rquery' },
                h('span', null, t('recall.query')),
                h('p', null, '\u201c' + (currentRecall.query || '') + '\u201d')
              ),
              h('div', { className: 'dswmc-rsec' },
                t('recall.hits'), h('em', null, recallHits.length + ' ' + t('recall.unit')),
                h('span', { className: 'dswmc-rsort' }, t('recall.sort'))
              ),
              h('div', { className: 'dswmc-rlist' },
                recallHits.length
                  ? recallRows
                  : h('div', { className: 'dswmc-rempty' }, t('recall.emptyHits'))
              ),
              h('div', { className: 'dswmc-rfoot' },
                h('span', null, recallFootLeft),
                h('span', null, (Number(currentRecall.ms) || 0) + ' ms')
              ),
              h('div', { className: 'dswmc-rhist' },
                h('h4', null,
                  t('recall.history'), h('em', null, t('recall.localOnly')),
                  h('button', { onClick: clearRecalls }, t('recall.clear'))
                ),
                historyRows
              )
            );
          }
        }
        const recallDrawer = h('aside', {
          className: 'dswmc-recall' + (recallOn ? ' on' : ''),
          'aria-hidden': recallOn ? 'false' : 'true',
        },
          h('div', { className: 'dswmc-rhead' },
            h('h3', null, t('recall.title'), h('small', null, t('recall.sub'))),
            h('span', { className: 'dswmc-rlive' }, h('i'), t('recall.live'))
          ),
          h('div', { className: 'dswmc-rhint' }, t('recall.hint')),
          recallBody
        );

        /* ---------- 衰减卡（整理模式 + 选中星） ---------- */

        let healthCard = null;
        if (leftDrawer === 'tidy' && spec) {
          const color = KIND[spec.kind].c;
          const hl = HALF_LIFE[spec.kind] || 180;
          const w0 = Number(spec.w) || .5;
          const pinned = spec.pinned === true;
          const anchor = Number(spec.lastUsedAt) || day(spec.t) || Date.now();
          const ageDays = Math.max(0, (Date.now() - anchor) / DAY);
          const eff = pinned ? clamp(w0, 0, 1) : clamp(w0 * Math.pow(0.5, ageDays / hl), 0, 1);
          const CW = 228, CH = 50, PML = 6, PMR = 6, PMT = 6, PMB = 8;
          const span = Math.max(hl, ageDays * 1.1 || hl);
          const px = (d) => PML + (d / span) * (CW - PML - PMR);
          const py = (w) => CH - PMB - clamp(w, 0, 1) * (CH - PMT - PMB);
          let line = '';
          for (let i = 0; i <= 24; i++) {
            const d = (span * i) / 24;
            const w = pinned ? w0 : w0 * Math.pow(0.5, d / hl);
            line += (i ? ' L ' : 'M ') + px(d).toFixed(1) + ' ' + py(w).toFixed(1);
          }
          const area = line + ' L ' + px(span).toFixed(1) + ' ' + (CH - PMB) + ' L ' + px(0).toFixed(1) + ' ' + (CH - PMB) + ' Z';
          const todayX = px(ageDays);
          const todayY = py(eff);
          healthCard = h('div', { className: 'dswmc-health' },
            h('div', { className: 'dswmc-hh' },
              h('span', { className: 'dot', style: { background: color, color: color } }),
              h('b', null, spec.title),
              h('span', { className: 'tag' }, kindName(spec.kind) + ' · ' + (spec.pinned ? t('health.pinnedTag') : t('health.notPinned')))
            ),
            h('svg', { viewBox: '0 0 228 50', preserveAspectRatio: 'none' },
              h('defs', null,
                h('linearGradient', { id: 'mcDecayGrad', x1: '0', y1: '0', x2: '0', y2: '1' },
                  h('stop', { offset: '0', stopColor: color, stopOpacity: '.26' }),
                  h('stop', { offset: '1', stopColor: color, stopOpacity: '0' })
                )
              ),
              h('line', { x1: 0, y1: CH - PMB, x2: CW, y2: CH - PMB, stroke: 'rgba(120,180,255,.12)', strokeWidth: 1 }),
              h('path', { d: area, fill: 'url(#mcDecayGrad)' }),
              h('path', { d: line, fill: 'none', stroke: color, strokeWidth: 1.2, opacity: .9 }),
              h('line', { x1: todayX, y1: PMT - 2, x2: todayX, y2: CH - PMB, stroke: 'rgba(255,196,110,.42)', strokeDasharray: '2 3', strokeWidth: 1 }),
              h('circle', { cx: todayX, cy: todayY, r: 4.2, fill: color, opacity: .18 }),
              h('circle', { cx: todayX, cy: todayY, r: 2, fill: '#eafcff' })
            ),
            h('div', { className: 'dswmc-hmeta' },
              h('span', null, t('health.halfLife') + ' ' + hl + ' ' + t('health.days')),
              h('span', { className: 'now' }, t('health.today') + ' · ' + eff.toFixed(2)),
              h('span', null, pinned ? t('health.noDecay') : ('+' + hl + ' ' + t('health.days') + ' → ' + (eff * 0.5).toFixed(2)))
            ),
            h('div', { className: 'dswmc-hact' },
              h('button', { className: 'dswmc-tbtn warm', onClick() { setNodePinned(spec, !spec.pinned); } }, spec.pinned ? t('health.unpin') : t('health.pin')),
              h('button', { className: 'dswmc-tbtn', disabled: spec.pinned, onClick() { weakenNode(spec, -0.15); } }, t('health.weaken')),
              h('button', { className: 'dswmc-tbtn', onClick() { setCardOpen(true); } }, t('health.open'))
            )
          );
        }

        /* ---------- 模式提示条 ---------- */

        let modeHint = null;
        if (recallOn && currentRecall) {
          modeHint = h('div', { className: 'dswmc-modehint' },
            h('span', { className: 'mk' }),
            h('b', null, t('mode.recall')),
            h('span', null, recallHits.length + ' ' + t('mode.recallLit')),
            h('small', null, (Number(currentRecall.ms) || 0) + ' ms · ' + clockOf(currentRecall.at))
          );
        } else if (leftDrawer === 'clusters' && activeCluster) {
          modeHint = h('div', { className: 'dswmc-modehint' },
            h('span', { className: 'mk' }),
            h('span', null, t('mode.cluster')),
            h('b', null, activeCluster.name),
            h('small', null, activeCluster.count + ' ' + t('clusters.stars'))
          );
        } else if (leftDrawer === 'clusters' && !activeCluster) {
          modeHint = h('div', { className: 'dswmc-modehint' },
            h('span', { className: 'mk' }),
            h('span', null, t('clusters.allSky'))
          );
        } else if (leftDrawer === 'tidy') {
          modeHint = h('div', { className: 'dswmc-modehint warm' },
            h('span', { className: 'mk' }),
            h('b', null, t('mode.tidy')),
            h('span', null, t('mode.tidyHint')),
            h('small', null, t('mode.tidyHint2'))
          );
        }

        const lookRow = (label, steps, cur, setter, labels) => h('div', { className: 'dswmc-lookrow' },
          h('label', null, label),
          h('div', { className: 'dswmc-seg' },
            steps.map((v, i) => h('button', {
              key: String(v),
              className: cur === v ? 'on' : '',
              onClick() { setter(v); },
            }, labels[i]))
          )
        );
        const lookPop = lookOpen
          ? h('div', { className: 'dswmc-lookpop' },
              h('div', { className: 'dswmc-lookhead' }, t('look.title'), h('small', null, 'LOOK')),
              lookRow(t('look.density'), DENSITY_STEPS, density, setDensity, [t('density.low'), t('density.mid'), t('density.high')]),
              lookRow(t('look.gap'), GAP_STEPS, gapFx, setGapFx, [t('density.low'), t('density.mid'), t('density.high')]),
              lookRow(t('look.dust'), DUST_STEPS, dustFx, setDustFx, [t('dust.soft'), t('dust.mid'), t('dust.hard')]),
              h('div', { className: 'dswmc-lookfoot' }, t('look.note'))
            )
          : null;

        const stageClass = 'dswmc-stage' +
          (recallOn ? ' has-recall' : '') +
          (leftDrawer ? ' has-left' : '');

        return h(React.Fragment, null,
          h('style', { key: 'mc-css' }, CSS),
          h('div', { className: 'dswmc-root', key: 'mc-root' },
            h('div', { className: 'dswmc-head' },
              h('span', { className: 'dswmc-title' }, t('panel.title')),
              h('span', { className: 'dswmc-build' }, BUILD),
              h('span', { className: 'dswmc-stats' },
                data.nodes.length + ' ' + t('unit.stars') + ' · ' + data.links.length + ' ' + t('unit.links') + ' · ' + span + ' · ',
                h('button', {
                  className: 'dswmc-statbtn' + (filterMode === 'today' ? ' on' : ''),
                  title: t('filter.hint'),
                  onClick() { toggleFilterMode('today'); },
                }, t('use.today') + ' ' + todayHits.length),
                ' · ',
                h('button', {
                  className: 'dswmc-statbtn' + (filterMode === 'cold' ? ' on' : ''),
                  title: t('filter.hint'),
                  onClick() { toggleFilterMode('cold'); },
                }, t('use.cold') + ' ' + coldNodes.length),
                ' · ',
                h('button', {
                  className: 'dswmc-statbtn' + (filterMode === 'iso' ? ' on' : ''),
                  title: t('filter.hint'),
                  onClick() { toggleFilterMode('iso'); },
                }, t('use.iso') + ' ' + isoNodes.length)
              ),
              h('div', { className: 'dswmc-search' },
                h('input', {
                  ref: searchRef,
                  type: 'text',
                  value: query,
                  placeholder: t('search.placeholder'),
                  onChange(e) { setQuery(e.target.value); },
                  onKeyDown(e) {
                    if (e.key === 'Escape') {
                      setQuery('');
                      e.currentTarget.blur();
                    }
                  },
                }),
                query
                  ? h('button', {
                      className: 'dswmc-kbd',
                      style: { cursor: 'pointer', background: 'transparent' },
                      onClick() { setQuery(''); },
                    }, '✕')
                  : h('span', { className: 'dswmc-kbd' }, '/')
              ),
              h('button', {
                className: 'dswmc-hbtn',
                title: t('action.help'),
                'aria-label': t('action.help'),
                onClick() { setHelp(true); },
              }, '?')
            ),
            banner,
            h('div', {
              className: stageClass,
              ref: stageRef,
              tabIndex: 0,
              'data-panel': spec && cardOpen ? (noteOpenNow ? 'grow' : 'on') : 'off',
              onKeyDown: onKeyDown,
            },
              h('canvas', { className: 'dswmc-canvas', ref: canvasRef }),

              conn.state === 'ok' && data.nodes.length === 0
                ? h('div', { className: 'dswmc-empty' },
                    h('h3', null, t('empty.title')),
                    h('p', null, t('empty.hint')),
                    h('button', { onClick: doSeed }, t('help.seed'))
                  )
                : null,

              h('div', { className: 'dswmc-hud dswmc-tools' },
                h('div', { className: 'dswmc-toolgroup' },
                  h('button', {
                    className: 'dswmc-abtn' + (indexOn ? ' on' : ''),
                    title: t('action.index'),
                    onClick: toggleIndex,
                  }, t('tool.index')),
                  h('button', {
                    className: 'dswmc-abtn' + (leftDrawer === 'clusters' ? ' on' : ''),
                    title: t('clusters.hint'),
                    onClick() { toggleLeft('clusters'); },
                  }, t('tool.clusters')),
                  h('button', {
                    className: 'dswmc-abtn accent' + (leftDrawer === 'tidy' ? ' on' : ''),
                    title: t('tidy.summary'),
                    onClick() { toggleLeft('tidy'); },
                  }, t('tool.tidy')),
                  h('button', {
                    className: 'dswmc-abtn' + (filterMode === 'iso' ? ' on' : ''),
                    title: t('use.isoHint'),
                    onClick() { toggleFilterMode('iso'); },
                  }, t('tool.iso'), h('span', { className: 'dswmc-tn' }, isoNodes.length))
                ),
                h('div', { className: 'dswmc-toolgroup' },
                  h('button', {
                    className: 'dswmc-abtn' + (recallOn ? ' on' : ''),
                    title: t('recall.toggleTitle'),
                    onClick: toggleRecall,
                  }, t('tool.recall')),
                  h('button', {
                    className: 'dswmc-abtn' + (spec && cardOpen ? ' on' : ''),
                    title: t('detailToggle.hint'),
                    style: spec ? null : { opacity: .45 },
                    onClick() {
                      if (!selId) {
                        notify(t('detailToggle.pick'));
                        return;
                      }
                      setCardOpen((v) => !v);
                    },
                  }, t('tool.detail')),
                  h('button', {
                    className: 'dswmc-abtn' + (lookOpen ? ' on' : ''),
                    title: t('look.note'),
                    onClick() { setLookOpen((v) => !v); },
                  }, t('tool.look'))
                ),
                h('div', { className: 'dswmc-toolgroup' },
                  h('button', {
                    className: 'dswmc-abtn' + (playing ? ' on' : ''),
                    onClick() { if (apiRef.current) apiRef.current.togglePlay(); },
                  }, playing ? t('tool.pause') : t('tool.replay')),
                  h('button', {
                    className: 'dswmc-abtn',
                    onClick() {
                      if (!apiRef.current) return;
                      apiRef.current.createAtCursor();
                    },
                  }, t('tool.new')),
                  h('button', {
                    className: 'dswmc-abtn',
                    onClick() { if (apiRef.current) apiRef.current.fit(); },
                  }, t('tool.fit')),
                  h('button', {
                    className: 'dswmc-abtn',
                    title: t('action.zoomIn'),
                    onClick() { if (apiRef.current) apiRef.current.zoomBy(.82); },
                  }, t('action.zoomIn')),
                  h('button', {
                    className: 'dswmc-abtn',
                    title: t('action.zoomOut'),
                    onClick() { if (apiRef.current) apiRef.current.zoomBy(1.22); },
                  }, t('action.zoomOut'))
                )
              ),
              lookOpen ? h('div', { className: 'dswmc-lookmask', onClick() { setLookOpen(false); } }) : null,
              lookPop,
              modeHint,

              h('div', { className: 'dswmc-hud dswmc-chips' },
                KIND_ORDER.map((k) => h('button', {
                  key: k,
                  className: 'dswmc-chip' + (offKinds.has(k) ? ' off' : ''),
                  style: { color: KIND[k].c },
                  title: kindName(k),
                  onClick() { toggleKind(k); },
                },
                  h('span', { className: 'dswmc-dot', style: { background: KIND[k].c } }),
                  kindName(k),
                  h('span', { className: 'dswmc-cnt' }, counts[k] || 0)
                ))
              ),

              isoMode && spec && !degMap.get(spec.id) && suggestions.length
                ? h('div', { className: 'dswmc-hud dswmc-suggest' },
                    h('div', { className: 'dswmc-suggesthead' }, t('use.linkHint') + ' ' + spec.title),
                    h('div', { className: 'dswmc-suggestlist' },
                      suggestions.map((row) => h('button', {
                        key: row.node.id,
                        className: 'dswmc-suggestbtn',
                        title: row.shared.join(' / '),
                        onClick() { linkSuggestion(row); },
                      },
                        h('span', { className: 'dswmc-suggesttag' }, row.shared.slice(0, 2).join('·')),
                        h('span', { className: 'dswmc-suggestname' }, row.node.title)
                      ))
                    )
                  )
                : null,

              leftPanel,
              recallDrawer,
              healthCard,

              hoverCard,

              h('aside', { className: 'dswmc-panel' + (spec && cardOpen ? ' on' : '') + (spec && cardOpen && noteOpenNow ? ' grow' : '') },
                h('button', {
                  className: 'dswmc-close',
                  'aria-label': t('detail.close'),
                  onClick() { setCardOpen(false); },
                }, '✕'),
                detailBody
              ),

              toast ? h('div', { className: 'dswmc-toast', key: toast.id }, toast.msg) : null,

              h('div', { className: 'dswmc-intro' + (intro ? '' : ' gone') },
                h('div', { className: 'dswmc-card' },
                  h('h2', null, t('intro.title')),
                  h('div', { className: 'dswmc-isub' }, t('intro.sub')),
                  h('p', null, t('intro.l1'), h('br'), t('intro.l2'), h('br'), t('intro.l3')),
                  h('button', { onClick: enter }, t('intro.enter'))
                )
              ),

              helpCard
            )
          )
        );
      }

      return MemoryConstellationPanel;
    }

    /* ═══════════════════════════════════════════════════════════
       Plugin
       ═══════════════════════════════════════════════════════════ */

    function registerText(ctx) {
      const disposers = [];
      const pairs = [['zh-CN', ZH], ['zh', ZH], ['en', EN]];
      for (const [locale, dict] of pairs) {
        try {
          disposers.push(ctx.locale.register(NS, locale, dict));
        } catch (err) {
          /* keep the existing owner of that (ns, locale) pair */
        }
      }
      ctx.effect(() => () => {
        for (const dispose of disposers) dispose();
      });
      const translate = ctx.locale.bind(NS);
      return (key) => translate(key);
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const t = registerText(ctx);
        const Panel = makePanel(ctx, t);

        ctx.slots.inject('main', () =>
          ctx.slots.register({ name: 'main', key: PANEL_ID }, Panel)
        );

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: PANEL_ID, order: 5, label: () => t('label') },
            ConstellationIcon
          )
        );
      },
    };
  },
});

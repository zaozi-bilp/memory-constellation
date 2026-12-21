/**
 * Memory Constellation — Host half.
 *
 * 这一半才是"记忆"，不是画。它做四件事，对应四个目的：
 *
 *  1. 存得下：一个可编辑、可设权重、可连线、可遗忘的记忆库（JSON，落在本机）。
 *  2. 想得起：每步用「关键词重叠 + 权重 + 遗忘曲线 + 一跳激活扩散」算激活度，
 *     把命中的记忆注入到这一步的提示词里——跨会话、跨窗口都成立，不用重述背景。
 *  3. 管得住：memory_write / memory_recall / memory_forget / memory_link / memory_status
 *     五个工具，模型和人都能改同一份数据（一个操作两个调用者）。
 *  4. 看得见：把同一份库通过 /memory-constellation/* 暴露给星图面板。
 *
 * 衰减：每类有半衰期，pinned 不衰减；被召回一次就 lastUsedAt 刷新 + uses++，
 * 于是"越用越重要、闲聊慢慢淡出"是算出来的，不是写死的。
 */
import { promises as fsp } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

const PLUGIN_ID = 'memory-constellation';
const SECTION_ORDER = 4400;
const CONTEXT_ORDER = 4400;
const DAY = 86400000;

const KIND_LABEL = { fact: '事实', pref: '偏好', commit: '约定', event: '事件', mind: '念头', scar: '刻痕', now: '现在' };
const KIND_KEYS = ['fact', 'pref', 'commit', 'event', 'mind', 'scar', 'now'];

/** 每类的记忆半衰期（天）。scar 近乎不衰减，event 淡得最快；念头不钉住就忘得快。 */
const HALF_LIFE = { fact: 180, pref: 365, commit: 120, event: 60, mind: 45, scar: 3650, now: 30 };

const STOP = new Set([
  'the', 'and', 'for', 'you', 'are', 'this', 'that', 'with', 'have', 'was', 'not', 'but', 'all',
  '我们', '你们', '他们', '这个', '那个', '什么', '怎么', '可以', '一个', '就是', '不是', '还是',
  '然后', '因为', '所以', '但是', '如果', '现在', '已经', '没有', '这些', '那些', '自己', '时候',
]);

/** 单字停用，只挡虚词；"猫""茶""码"这类实字要留。 */
const STOP_CHARS = new Set([
  '的', '了', '是', '在', '和', '有', '就', '不', '也', '都', '这', '那', '个', '吗', '呢', '吧',
  '啊', '呀', '哦', '要', '会', '很', '把', '被', '给', '让', '我', '你', '他', '她', '它', '们',
  '说', '做', '看', '过', '还', '又', '再', '太', '更', '最', '而', '且', '或', '与', '之', '其',
]);

/* ═══════════════════════════════════════════════════════════
   基础
   ═══════════════════════════════════════════════════════════ */

function dshHome() {
  return process.env.DSH_HOME || process.env.DSH_PROFILE_DIR || path.join(os.homedir(), '.dsh');
}

function pluginDataDir() {
  return path.join(dshHome(), 'plugins', PLUGIN_ID);
}

function storeFile() {
  return path.join(pluginDataDir(), 'memories.json');
}

function recallsFile() {
  return path.join(pluginDataDir(), 'recalls.json');
}

function clustersFile() {
  return path.join(pluginDataDir(), 'clusters.json');
}

function mergesFile() {
  return path.join(pluginDataDir(), 'merges.json');
}

function nowMs() {
  return Date.now();
}

function newId() {
  return 'm' + nowMs().toString(36) + crypto.randomBytes(3).toString('hex');
}

function clamp(v, a, b) {
  const n = Number(v);
  if (!isFinite(n)) return a;
  return n < a ? a : n > b ? b : n;
}

function isoDay(ms) {
  const d = new Date(ms);
  return (
    d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

function normalize(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function tokenize(text) {
  const s = String(text || '').toLowerCase();
  const out = new Set();
  const latin = s.match(/[a-z0-9_@.+#-]{2,}/g) || [];
  for (const w of latin) {
    if (w.length < 3 && !/^[0-9]+$/.test(w)) continue;
    out.add(w);
  }
  const cjkRuns = s.replace(/[^\u4e00-\u9fff]+/g, ' ').split(/\s+/).filter(Boolean);
  for (const run of cjkRuns) {
    if (run.length === 1) out.add(run);
    for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2));
    for (let i = 0; i + 2 < run.length; i += 2) out.add(run.slice(i, i + 4));
  }
  for (const w of Array.from(out)) {
    if (!w) {
      out.delete(w);
      continue;
    }
    const latin = /^[a-z0-9_@.+#-]+$/.test(w);
    if (latin) {
      if (w.length < 3 && !/^[0-9]+$/.test(w)) out.delete(w);
      continue;
    }
    if (STOP.has(w) || STOP_CHARS.has(w)) out.delete(w);
  }
  return out;
}

function decayFactor(memory, at) {
  if (memory.pinned) return 1;
  const hl = (HALF_LIFE[memory.kind] || 180) * DAY;
  const anchor = memory.lastUsedAt || memory.createdAt || at;
  const age = Math.max(0, at - anchor);
  return Math.pow(0.5, age / hl);
}

/* ═══════════════════════════════════════════════════════════
   记忆库
   ═══════════════════════════════════════════════════════════ */

function createStore(log) {
  const file = storeFile();
  let state = { version: 1, memories: [] };
  let ready = null;
  let writing = Promise.resolve();

  function sanitizeLink(link) {
    if (!link || typeof link !== 'object') return null;
    if (typeof link.to !== 'string') return null;
    return { to: link.to, s: clamp(link.s == null ? 0.5 : link.s, 0.05, 1) };
  }

  function sanitizeMemory(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    const kind = KIND_KEYS.indexOf(raw.kind) >= 0 ? raw.kind : 'event';
    const links = Array.isArray(raw.links) ? raw.links.map(sanitizeLink).filter(Boolean) : [];
    const created = Number(raw.createdAt) || nowMs();
    return {
      id: String(raw.id),
      text: normalize(raw.text).slice(0, 2000),
      kind: kind,
      tags: Array.isArray(raw.tags) ? raw.tags.map((t) => normalize(t).slice(0, 24)).filter(Boolean).slice(0, 10) : [],
      weight: clamp(raw.weight == null ? 0.5 : raw.weight, 0.05, 1),
      pinned: raw.pinned === true,
      createdAt: created,
      updatedAt: Number(raw.updatedAt) || created,
      lastUsedAt: Number(raw.lastUsedAt) || 0,
      uses: Number(raw.uses) || 0,
      source: raw.source && typeof raw.source === 'object' ? raw.source : null,
      links: links,
    };
  }

  async function ensureLoaded() {
    if (ready) return ready;
    ready = (async () => {
      try {
        const raw = await fsp.readFile(file, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.memories)) {
          state = { version: 1, memories: parsed.memories.map(sanitizeMemory).filter(Boolean) };
        }
      } catch (err) {
        if (err && err.code !== 'ENOENT') log('read failed: ' + String(err && err.message ? err.message : err));
      }
    })();
    return ready;
  }

  function persist() {
    const snapshot = JSON.stringify(state, null, 2);
    writing = writing.then(async () => {
      try {
        await fsp.mkdir(path.dirname(file), { recursive: true });
        const tmp = file + '.tmp';
        await fsp.writeFile(tmp, snapshot, 'utf8');
        await fsp.rename(tmp, file);
      } catch (err) {
        log('write failed: ' + String(err && err.message ? err.message : err));
      }
    });
    return writing;
  }

  async function list() {
    await ensureLoaded();
    return state.memories.map((m) => ({ ...m, links: m.links.map((l) => ({ ...l })) }));
  }

  async function find(id) {
    await ensureLoaded();
    return state.memories.find((m) => m.id === id) || null;
  }

  function stripDuplicates(memory) {
    const seen = new Set();
    memory.links = memory.links.filter((l) => {
      if (l.to === memory.id || seen.has(l.to)) return false;
      seen.add(l.to);
      return true;
    });
  }

  async function write(input) {
    await ensureLoaded();
    const text = normalize(input && input.text).slice(0, 2000);
    if (!text) throw new Error('text is required');
    const at = nowMs();
    let target = null;

    if (input && input.id) target = state.memories.find((m) => m.id === input.id) || null;
    if (!target) {
      const key = text.toLowerCase();
      target = state.memories.find((m) => m.text.toLowerCase() === key) || null;
    }

    if (target) {
      target.text = text;
      if (input && KIND_KEYS.indexOf(input.kind) >= 0) target.kind = input.kind;
      if (input && Array.isArray(input.tags)) {
        target.tags = input.tags.map((t) => normalize(t).slice(0, 24)).filter(Boolean).slice(0, 10);
      }
      if (input && input.weight != null) target.weight = clamp(input.weight, 0.05, 1);
      if (input && typeof input.pinned === 'boolean') target.pinned = input.pinned;
      if (input && Number.isFinite(Number(input.createdAt)) && Number(input.createdAt) > 0) {
        target.createdAt = Number(input.createdAt);
      }
      target.updatedAt = at;
      if (input && input.source) target.source = input.source;
      stripDuplicates(target);
      await persist();
      return target;
    }

    const memory = sanitizeMemory({
      id: newId(),
      text: text,
      kind: input && input.kind,
      tags: input && input.tags,
      weight: input && input.weight,
      pinned: input && input.pinned === true,
      createdAt: input && Number.isFinite(Number(input.createdAt)) && Number(input.createdAt) > 0 ? Number(input.createdAt) : at,
      updatedAt: at,
      lastUsedAt: 0,
      uses: 0,
      source: input && input.source,
      links: [],
    });
    state.memories.push(memory);
    await persist();
    return memory;
  }

  async function remove(id) {
    await ensureLoaded();
    const before = state.memories.length;
    state.memories = state.memories.filter((m) => m.id !== id);
    if (state.memories.length === before) return false;
    for (const m of state.memories) m.links = m.links.filter((l) => l.to !== id);
    await persist();
    return true;
  }

  async function link(a, b, strength) {
    await ensureLoaded();
    if (!a || !b || a === b) return false;
    const ma = state.memories.find((m) => m.id === a);
    const mb = state.memories.find((m) => m.id === b);
    if (!ma || !mb) return false;
    const s = clamp(strength == null ? 0.5 : strength, 0.05, 1);
    ma.links = ma.links.filter((l) => l.to !== b);
    mb.links = mb.links.filter((l) => l.to !== a);
    ma.links.push({ to: b, s: s });
    mb.links.push({ to: a, s: s });
    ma.updatedAt = nowMs();
    await persist();
    return true;
  }

  async function unlink(a, b) {
    await ensureLoaded();
    let hit = false;
    for (const m of state.memories) {
      if (m.id !== a && m.id !== b) continue;
      const other = m.id === a ? b : a;
      const before = m.links.length;
      m.links = m.links.filter((l) => l.to !== other);
      if (m.links.length !== before) hit = true;
    }
    if (hit) await persist();
    return hit;
  }

  async function touch(ids) {
    await ensureLoaded();
    if (!ids || !ids.length) return;
    const at = nowMs();
    let changed = false;
    for (const id of ids) {
      const m = state.memories.find((x) => x.id === id);
      if (!m) continue;
      m.uses = (m.uses || 0) + 1;
      m.lastUsedAt = at;
      changed = true;
    }
    if (changed) await persist();
  }

  async function replaceAll(input) {
    await ensureLoaded();
    const memories = (Array.isArray(input) ? input : []).map(sanitizeMemory).filter(Boolean);
    state = { version: 1, memories: memories };
    const alive = new Set(memories.map((m) => m.id));
    for (const m of state.memories) m.links = m.links.filter((l) => alive.has(l.to));
    await persist();
    return state.memories.length;
  }

  function stats(memories) {
    const byKind = {};
    for (const k of KIND_KEYS) byKind[k] = 0;
    let links = 0;
    let weighted = 0;
    for (const m of memories) {
      byKind[m.kind] = (byKind[m.kind] || 0) + 1;
      links += m.links.length;
      weighted += m.weight;
    }
    const times = memories.map((m) => m.createdAt).filter((n) => isFinite(n));
    return {
      count: memories.length,
      links: Math.round(links / 2),
      byKind: byKind,
      avgWeight: memories.length ? Math.round((weighted / memories.length) * 100) / 100 : 0,
      first: times.length ? Math.min.apply(null, times) : 0,
      last: times.length ? Math.max.apply(null, times) : 0,
      file: file,
    };
  }

  return {
    file, list, find, write, remove, link, unlink, touch, replaceAll, stats, persist,
  };
}

/* ═══════════════════════════════════════════════════════════
   激活扩散：从输入里点亮相关的记忆
   ═══════════════════════════════════════════════════════════ */

function activateRanked(memories, query, limit) {
  const at = nowMs();
  const tokens = tokenize(query);
  const max = limit && limit > 0 ? limit : 6;
  const scored = new Map();

  for (const m of memories) {
    let overlap = 0;
    const matched = [];
    const hay = (m.text + ' ' + m.tags.join(' ')).toLowerCase();
    for (const t of tokens) {
      if (hay.indexOf(t) >= 0) {
        overlap += 1 + Math.min(1, (t.length - 2) * 0.25);
        if (matched.length < 6 && matched.indexOf(t) < 0) matched.push(t);
      }
    }
    if (!overlap) continue;
    const base = (overlap / Math.sqrt(tokens.size + 1)) * (0.35 + 0.65 * m.weight) * decayFactor(m, at);
    scored.set(m.id, { memory: m, score: base, why: 'match', matched: matched, via: null });
  }

  // 一跳扩散：被点亮的记忆会把邻居带亮，强度按连线权重打折
  const byId = new Map(memories.map((m) => [m.id, m]));
  for (const entry of Array.from(scored.values())) {
    for (const l of entry.memory.links) {
      const nb = byId.get(l.to);
      if (!nb) continue;
      const add = entry.score * l.s * 0.45 * (0.4 + 0.6 * nb.weight) * decayFactor(nb, at);
      if (add <= 0) continue;
      const cur = scored.get(nb.id);
      if (cur) {
        cur.score += add;
        if (cur.why === 'match') cur.why = 'match+spread';
        if (!cur.via) cur.via = entry.memory.id;
      } else {
        scored.set(nb.id, { memory: nb, score: add, why: 'spread', matched: [], via: entry.memory.id });
      }
    }
  }

  const all = Array.from(scored.values()).filter((e) => e.score > 0);
  if (!all.length) return { hits: [], near: [], total: 0 };
  all.sort((a, b) => b.score - a.score);
  const floor = all[0].score * 0.18;
  const hits = all.filter((e) => e.score >= floor).slice(0, max);
  const hitIds = new Set(hits.map((e) => e.memory.id));
  const rest = all.filter((e) => !hitIds.has(e.memory.id));
  const below = rest.filter((e) => e.score < floor);
  const near = (below.length ? below : rest).slice(0, 3).map((e) => ({
    id: e.memory.id, score: e.score, why: e.why, matched: e.matched, via: e.via,
  }));
  return { hits: hits, near: near, total: all.length };
}

function activate(memories, query, limit) {
  return activateRanked(memories, query, limit).hits;
}

function renderRecall(entries) {
  if (!entries || !entries.length) return '';
  const lines = entries.map((e) => {
    const m = e.memory;
    const bits = [
      KIND_LABEL[m.kind] || m.kind,
      'w' + m.weight.toFixed(2),
      '用' + (m.uses || 0),
      isoDay(m.createdAt).slice(5),
    ];
    if (m.pinned) bits.push('钉住');
    if (m.tags.length) bits.push('#' + m.tags.join('/'));
    return '- [' + bits.join('|') + '] ' + m.text;
  });
  return [
    '## 长期记忆（跨会话自动激活）',
    '下面是这次输入激活出的历史记忆，按相关度排序；它们是过去对话的沉淀，可能不完整或过时，需要核对时用 memory_recall / memory_search。',
    lines.join('\n'),
  ].join('\n');
}

const MEMORY_RULE = [
  '## 记忆纪律',
  '你有一个跨会话的长期记忆库（memory_*）。它是你和这个人之间唯一不会随窗口关闭而消失的东西。',
  '- 当得知值得长期保留的东西——稳定的事实、偏好、约定、重要事件、他明确要求你记住的话——调用 memory_write 写进去，一条一句话，别写成日记。',
  '- 寒暄、临时状态、一次性的计算过程不要写。',
  '- 说话或做事前如果觉得"我好像应该知道关于他的某件事"，用 memory_recall 查一次，而不是猜。',
  '- 重要且不该淡忘的东西用 pinned:true；不重要的给低 weight，让它自己衰减掉。',
  '- 引用了哪条记忆就在回答里说清是记忆，别把记错的东西当成事实。',
].join('\n');

/* ═══════════════════════════════════════════════════════════
   回想日志 / 星座 / 整理：都只读记忆库，不污染 memories.json
   ═══════════════════════════════════════════════════════════ */

function fnv1a(str) {
  let h = 2166136261;
  const s = String(str == null ? '' : str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function memoriesSignature(memories) {
  let h = 2166136261;
  const eat = (v) => {
    const s = String(v == null ? '' : v);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= 0x1f; h = Math.imul(h, 16777619);
  };
  for (const m of memories) {
    eat(m.id); eat(m.kind); eat(m.updatedAt); eat(m.weight);
    eat((m.tags || []).join(',')); eat((m.text || '').length);
  }
  return (h >>> 0).toString(36);
}

/** 整库内容签名：用于判断“合并之后是否又有别的改动”，避免撤销覆盖新数据。 */
function fullMemoriesSignature(memories) {
  return fnv1a(JSON.stringify(memories));
}

function stripNoise(text) {
  return String(text || '').toLowerCase()
    .replace(/v?\d+(?:\.\d+)+/g, ' ')
    .replace(/\d{4}-\d{1,2}-\d{1,2}/g, ' ')
    .replace(/\d+/g, ' ');
}

/** 本地聚类：TF-IDF + 球形 k-means（固定随机种子），返回不带人工改名的星座。 */
function computeBaseClusters(memories) {
  const n = memories.length;
  if (!n) return [];
  const docs = memories.map((m) => {
    const tf = new Map();
    const add = (t, w) => { if (!t) return; tf.set(t, (tf.get(t) || 0) + w); };
    for (const t of tokenize(m.text)) add(t, 1);
    for (const tag of m.tags || []) {
      for (const t of tokenize(tag)) add(t, 3);
      add('tag:' + tag, 3.2);
    }
    return tf;
  });
  const df = new Map();
  for (const d of docs) for (const t of d.keys()) df.set(t, (df.get(t) || 0) + 1);
  const vecs = docs.map((tf) => {
    const v = new Map();
    let norm = 0;
    for (const [t, f] of tf) {
      const idf = Math.log((n + 1) / ((df.get(t) || 1) + 1)) + 1;
      const w = f * idf;
      v.set(t, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const t of Array.from(v.keys())) v.set(t, v.get(t) / norm);
    return v;
  });
  const cos = (a, b) => {
    let s = 0;
    const [x, y] = a.size < b.size ? [a, b] : [b, a];
    for (const [t, w] of x) { const q = y.get(t); if (q) s += w * q; }
    return s;
  };
  let seed = 20261215;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const k = clamp(Math.round(Math.sqrt(n / 0.73)), 1, Math.min(13, n));
  const centers = [new Map(vecs[0])];
  const picked = new Set([0]);
  while (centers.length < k) {
    const dist = vecs.map((v, i) => {
      if (picked.has(i)) return 0;
      const best = Math.max.apply(null, centers.map((c) => cos(v, c)));
      // 单位向量的平方欧氏距离 ∝ 1 - cos；k-means++ 要按“离已有中心最远”抽样
      return Math.max(0, 1 - best);
    });
    let total = 0;
    for (const d of dist) total += d * d;
    if (total <= 1e-12) break;
    let r = rnd() * total;
    let bi = -1;
    for (let i = 0; i < n; i++) {
      r -= dist[i] * dist[i];
      if (r <= 0) { bi = i; break; }
    }
    if (bi < 0 || picked.has(bi)) bi = dist.findIndex((d, i) => d > 0 && !picked.has(i));
    if (bi < 0) break;
    picked.add(bi);
    centers.push(new Map(vecs[bi]));
  }
  const kk = centers.length;
  const assign = new Array(n).fill(-1);
  for (let it = 0; it < 25; it++) {
    let changed = false;
    const sums = Array.from({ length: kk }, () => new Map());
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bs = -Infinity;
      for (let c = 0; c < kk; c++) {
        const s = cos(vecs[i], centers[c]);
        if (s > bs) { bs = s; best = c; }
      }
      if (assign[i] !== best) { assign[i] = best; changed = true; }
      for (const [t, w] of vecs[i]) sums[best].set(t, (sums[best].get(t) || 0) + w);
    }
    for (let c = 0; c < kk; c++) {
      const s = sums[c];
      let norm = 0;
      for (const w of s.values()) norm += w * w;
      norm = Math.sqrt(norm) || 1;
      for (const t of Array.from(s.keys())) s.set(t, s.get(t) / norm);
      centers[c] = s;
    }
    if (!changed) break;
  }
  const groups = Array.from({ length: kk }, () => []);
  for (let i = 0; i < n; i++) if (assign[i] >= 0) groups[assign[i]].push(memories[i]);
  const allTagCounts = new Map();
  for (const m of memories) for (const t of m.tags || []) allTagCounts.set(t, (allTagCounts.get(t) || 0) + 1);
  const isNoiseTag = (t) => /^v?\d+(?:\.\d+)+/i.test(t) || /^\d{4}[-/]\d{1,2}/.test(t);
  const usedIds = new Set();
  const usedNames = new Map();
  const out = [];
  for (const group of groups) {
    if (group.length < (n >= 30 ? 3 : 2)) continue;
    const localTags = new Map();
    const kindCounts = {};
    for (const m of group) {
      for (const t of m.tags || []) localTags.set(t, (localTags.get(t) || 0) + 1);
      kindCounts[m.kind] = (kindCounts[m.kind] || 0) + 1;
    }
    const kind = Object.keys(kindCounts).sort((a, b) => (kindCounts[b] - kindCounts[a]) || (KIND_KEYS.indexOf(a) - KIND_KEYS.indexOf(b)))[0] || 'event';
    const label = KIND_LABEL[kind] || kind;
    const tags = Array.from(localTags.entries())
      .filter(([t]) => t && !isNoiseTag(t))
      .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]));
    const primary = tags.find(([, c]) => c >= 2 && c >= group.length * 0.5);
    let autoName;
    if (primary) {
      const rest = tags
        .filter(([t, c]) => t !== primary[0] && c >= 2)
        .sort((a, b) => (b[1] / (allTagCounts.get(b[0]) || 1)) - (a[1] / (allTagCounts.get(a[0]) || 1)) || (b[1] - a[1]) || a[0].localeCompare(b[0]));
      autoName = primary[0] + ' · ' + (rest[0] ? rest[0][0] : label);
    } else if (tags.length >= 2 && tags[0][1] >= 2) {
      autoName = tags[0][0] + ' · ' + tags[1][0];
    } else if (tags.length) {
      autoName = label + ' · ' + tags[0][0];
    } else {
      autoName = label + ' · 未命名';
    }
    if (usedNames.has(autoName)) {
      const n = usedNames.get(autoName) + 1;
      usedNames.set(autoName, n);
      autoName = autoName + ' · ' + n;
    } else {
      usedNames.set(autoName, 1);
    }
    const lastAt = group.reduce((mx, m) => Math.max(mx, m.updatedAt || m.createdAt || 0), 0) || nowMs();
    const topTags = tags.slice(0, 4).map(([t]) => t);
    const blurb = topTags.length
      ? '围绕 ' + topTags.map((t) => '#' + t).join(' ') + ' 的 ' + group.length + ' 条记忆，最近更新 ' + isoDay(lastAt) + '。'
      : '由 ' + group.length + ' 条相近的记忆聚成，最近更新 ' + isoDay(lastAt) + '。';
    const memberKey = group.slice().map((m) => m.id).sort().join('|');
    let id = 'c' + fnv1a(memberKey).toString(36).slice(0, 8);
    let suffix = 2;
    while (usedIds.has(id)) {
      id = 'c' + fnv1a(memberKey + '#' + suffix).toString(36).slice(0, 8);
      suffix += 1;
    }
    usedIds.add(id);
    const members = group.slice()
      .sort((a, b) => ((b.weight || 0) - (a.weight || 0)) || ((b.createdAt || 0) - (a.createdAt || 0)))
      .map((m) => m.id);
    out.push({ id: id, name: autoName, autoName: autoName, blurb: blurb, kind: kind, count: group.length, tags: topTags, members: members, lastAt: lastAt });
  }
  out.sort((a, b) => (b.count - a.count) || a.name.localeCompare(b.name));
  return out;
}

function applyClusterOverrides(clusters, overrides) {
  const names = overrides && overrides.names && typeof overrides.names === 'object' ? overrides.names : {};
  const entries = Object.keys(names)
    .filter((k) => names[k] && typeof names[k] === 'object')
    .map((k) => ({ id: k, ov: names[k] }));
  const byId = new Map(entries.map((e) => [e.id, e]));
  const used = new Set();
  const put = (c, ov) => Object.assign({}, c, {
    name: normalize(ov.name).slice(0, 40) || c.name,
    blurb: normalize(ov.blurb).slice(0, 200) || c.blurb,
    renamed: true,
  });
  return clusters.map((c) => {
    const direct = byId.get(c.id);
    if (direct) {
      used.add(direct.id);
      return put(c, direct.ov);
    }
    // 簇 id 基于成员集合；成员小幅变化导致 id 变了，就按成员重叠把旧改名迁过来
    const cur = new Set(c.members || []);
    let best = null;
    let bestScore = 0;
    for (const e of entries) {
      if (used.has(e.id) || !Array.isArray(e.ov.members) || !e.ov.members.length) continue;
      let hit = 0;
      for (const id of e.ov.members) if (cur.has(id)) hit += 1;
      const denom = Math.max(1, Math.min(cur.size, e.ov.members.length));
      const score = hit / denom;
      if (score > bestScore) { bestScore = score; best = e; }
    }
    if (best && bestScore >= 0.5) {
      used.add(best.id);
      return put(c, best.ov);
    }
    return c;
  });
}

function setDice(a, b) {
  if (!a || !b || !a.size || !b.size) return 0;
  let n = 0;
  const [x, y] = a.size < b.size ? [a, b] : [b, a];
  for (const t of x) if (y.has(t)) n += 1;
  return (2 * n) / (a.size + b.size);
}

function setJaccard(a, b) {
  if (!a || !b || !a.size || !b.size) return 0;
  let n = 0;
  const [x, y] = a.size < b.size ? [a, b] : [b, a];
  for (const t of x) if (y.has(t)) n += 1;
  return n / (a.size + b.size - n);
}

function buildMergedText(keep, drop) {
  const kt = normalize(keep.text);
  const dt = normalize(drop.text);
  if (!dt) return kt.slice(0, 2000);
  if (!kt) return dt.slice(0, 2000);
  if (kt.includes(dt)) return kt.slice(0, 2000);
  if (dt.includes(kt)) return dt.slice(0, 2000);
  return (kt + ' 另记（' + isoDay(drop.createdAt).slice(5) + '）：' + dt).slice(0, 2000);
}

function pickMergeKeep(a, b) {
  const ua = Number(a.updatedAt) || 0;
  const ub = Number(b.updatedAt) || 0;
  if (ua !== ub) return ua > ub ? a : b;
  const wa = Number(a.weight) || 0;
  const wb = Number(b.weight) || 0;
  if (wa !== wb) return wa > wb ? a : b;
  return String(a.text || '').length >= String(b.text || '').length ? a : b;
}

function computeTidy(memories, undo) {
  const now = nowMs();
  const toks = new Map(memories.map((m) => [m.id, tokenize(stripNoise(m.text))]));
  const tags = new Map(memories.map((m) => [m.id, new Set(m.tags || [])]));
  const linked = new Set();
  for (const m of memories) {
    for (const l of m.links || []) {
      if (!l || !l.to) continue;
      linked.add(m.id < l.to ? m.id + '|' + l.to : l.to + '|' + m.id);
    }
  }
  const merges = [];
  const links = [];
  for (let i = 0; i < memories.length; i++) {
    const a = memories[i];
    for (let j = i + 1; j < memories.length; j++) {
      const b = memories[j];
      const key = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
      const isLinked = linked.has(key);
      const td = setDice(toks.get(a.id), toks.get(b.id));
      const tg = setJaccard(tags.get(a.id), tags.get(b.id));
      const sameKind = a.kind === b.kind ? 1 : 0;
      const score = clamp(0.6 * td + 0.25 * tg + 0.15 * sameKind, 0, 1);
      const mergeEligible = !a.pinned && !b.pinned && a.kind !== 'now' && b.kind !== 'now';
      const isMerge = mergeEligible && td >= 0.25 && tg >= 0.25;
      if (isMerge) {
        const keep = pickMergeKeep(a, b);
        const drop = keep === a ? b : a;
        const shared = Array.from(tags.get(a.id)).filter((t) => tags.get(b.id).has(t));
        merges.push({
          id: 'merge:' + keep.id + ':' + drop.id,
          keepId: keep.id,
          dropId: drop.id,
          a: keep.id,
          b: drop.id,
          score: Math.round(score * 100) / 100,
          textSim: Math.round(td * 100) / 100,
          tagSim: Math.round(tg * 100) / 100,
          sharedTags: shared.slice(0, 4),
          suggestedText: buildMergedText(keep, drop),
        });
      } else if (!isLinked) {
        const shared = Array.from(tags.get(a.id)).filter((t) => tags.get(b.id).has(t));
        const lscore = 0.45 * tg + 0.45 * td + 0.10 * Math.min(3, shared.length);
        if ((shared.length >= 1 || td >= 0.22) && lscore >= 0.2) {
          links.push({
            id: 'link:' + a.id + ':' + b.id,
            a: a.id,
            b: b.id,
            score: Math.round(lscore * 100) / 100,
            textSim: Math.round(td * 100) / 100,
            tagSim: Math.round(tg * 100) / 100,
            sharedTags: shared.slice(0, 4),
          });
        }
      }
    }
  }
  merges.sort((x, y) => y.score - x.score || y.textSim - x.textSim);
  links.sort((x, y) => y.score - x.score || y.textSim - x.textSim);
  const sleep = [];
  for (const m of memories) {
    if (m.pinned || m.kind === 'now') continue;
    const last = m.lastUsedAt || 0;
    const stale = last ? now - last > 30 * DAY : now - (m.createdAt || now) > 30 * DAY;
    const uses = m.uses || 0;
    if (!(stale || uses === 0 || ((m.weight || 0) <= 0.6 && uses <= 1))) continue;
    sleep.push({
      id: m.id,
      kind: m.kind,
      decay: Math.round(decayFactor(m, now) * 1000) / 1000,
      weight: m.weight,
      uses: uses,
      lastUsedAt: last,
      createdAt: m.createdAt || 0,
    });
  }
  sleep.sort((x, y) => x.decay - y.decay || x.uses - y.uses || x.createdAt - y.createdAt);
  return {
    ok: true,
    generatedAt: now,
    merge: merges.slice(0, 6),
    link: links.slice(0, 6),
    sleep: sleep.slice(0, 15),
    undo: undo || { available: false },
  };
}

function createRecallLog(log) {
  const file = recallsFile();
  const MAX = 40;
  let state = { version: 1, seq: 0, events: [] };
  let ready = null;
  let writing = Promise.resolve();
  async function ensureLoaded() {
    if (ready) return ready;
    ready = (async () => {
      try {
        const raw = await fsp.readFile(file, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          state.seq = Number(parsed.seq) || 0;
          state.events = Array.isArray(parsed.events)
            ? parsed.events.filter((e) => e && typeof e === 'object' && Number.isFinite(Number(e.seq))).slice(-MAX)
            : [];
          const last = state.events.length ? Number(state.events[state.events.length - 1].seq) || 0 : 0;
          if (state.seq < last) state.seq = last;
        }
      } catch (err) {
        if (err && err.code !== 'ENOENT') log('recall log read failed: ' + String(err && err.message ? err.message : err));
      }
    })();
    return ready;
  }
  function persist() {
    const snapshot = JSON.stringify(state, null, 2);
    writing = writing.then(async () => {
      try {
        await fsp.mkdir(path.dirname(file), { recursive: true });
        const tmp = file + '.tmp';
        await fsp.writeFile(tmp, snapshot, 'utf8');
        await fsp.rename(tmp, file);
      } catch (err) {
        log('recall log write failed: ' + String(err && err.message ? err.message : err));
      }
    });
    return writing;
  }
  function cleanHit(h) {
    const x = h || {};
    return {
      id: String(x.id || ''),
      score: Math.round((Number(x.score) || 0) * 1000) / 1000,
      why: x.why || 'match',
      matched: Array.isArray(x.matched) ? x.matched.map(String).slice(0, 6) : [],
      via: x.via ? String(x.via) : null,
    };
  }
  async function add(input) {
    await ensureLoaded();
    const inp = input || {};
    state.seq += 1;
    const ev = {
      id: 'r' + state.seq,
      seq: state.seq,
      at: Number(inp.at) || nowMs(),
      query: normalize(inp.query).slice(0, 300),
      source: inp.source === 'tool' ? 'tool' : 'auto',
      ms: Math.max(0, Math.round(Number(inp.ms) || 0)),
      hits: (Array.isArray(inp.hits) ? inp.hits : []).filter((h) => h && h.id).slice(0, 12).map(cleanHit),
      near: (Array.isArray(inp.near) ? inp.near : []).filter((h) => h && h.id).slice(0, 4).map(cleanHit),
    };
    state.events.push(ev);
    if (state.events.length > MAX) state.events = state.events.slice(-MAX);
    await persist();
    return ev;
  }
  async function since(seq) {
    await ensureLoaded();
    const s = Number(seq) || 0;
    const events = state.events.filter((e) => Number(e.seq) > s);
    return { ok: true, seq: state.seq, events: events.slice(-20) };
  }
  async function clear() {
    await ensureLoaded();
    state.events = [];
    await persist();
    return { ok: true, seq: state.seq };
  }
  return { file: file, add: add, since: since, clear: clear, ensureLoaded: ensureLoaded };
}

function createMergeJournal(log) {
  const file = mergesFile();
  const MAX = 3;
  let state = { version: 1, undo: [] };
  let ready = null;
  let writing = Promise.resolve();
  async function ensureLoaded() {
    if (ready) return ready;
    ready = (async () => {
      try {
        const raw = await fsp.readFile(file, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.undo)) state.undo = parsed.undo.filter((e) => e && Array.isArray(e.before)).slice(-MAX);
      } catch (err) {
        if (err && err.code !== 'ENOENT') log('merge journal read failed: ' + String(err && err.message ? err.message : err));
      }
    })();
    return ready;
  }
  function persist() {
    const snapshot = JSON.stringify(state);
    writing = writing.then(async () => {
      try {
        await fsp.mkdir(path.dirname(file), { recursive: true });
        const tmp = file + '.tmp';
        await fsp.writeFile(tmp, snapshot, 'utf8');
        await fsp.rename(tmp, file);
      } catch (err) {
        log('merge journal write failed: ' + String(err && err.message ? err.message : err));
      }
    });
    return writing;
  }
  return {
    file: file,
    async peek() {
      await ensureLoaded();
      const e = state.undo[state.undo.length - 1];
      return e ? Object.assign({}, e) : null;
    },
    async listUndo() {
      await ensureLoaded();
      return state.undo.map((e) => ({ id: e.id, at: e.at, keepId: e.keepId, dropId: e.dropId, count: Array.isArray(e.before) ? e.before.length : 0 }));
    },
    async push(entry) {
      await ensureLoaded();
      state.undo.push(entry);
      if (state.undo.length > MAX) state.undo = state.undo.slice(-MAX);
      await persist();
      return entry;
    },
    async pop() {
      await ensureLoaded();
      const e = state.undo.pop();
      if (e) await persist();
      return e || null;
    },
  };
}

/* ═══════════════════════════════════════════════════════════
   HTTP：给星图面板
   ═══════════════════════════════════════════════════════════ */

function headerOf(req, name) {
  const v = req.headers ? req.headers[name] : '';
  if (Array.isArray(v)) return v.join(',');
  return typeof v === 'string' ? v : '';
}

function sameOrigin(req) {
  const site = headerOf(req, 'sec-fetch-site').toLowerCase();
  if (site === 'cross-site') return false;
  const origin = headerOf(req, 'origin').trim();
  if (origin === 'null') return false;
  if (!origin) return true;
  let originHost = '';
  try {
    originHost = new URL(origin).host;
  } catch (err) {
    return false;
  }
  const host = headerOf(req, 'host').trim();
  return !!host && originHost.toLowerCase() === host.toLowerCase();
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > (limit || 1024 * 1024)) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(new Error('invalid json'));
      }
    });
    req.on('error', reject);
  });
}

/* ═══════════════════════════════════════════════════════════
   插件
   ═══════════════════════════════════════════════════════════ */

export const inject = ['systemPrompt', 'tools'];

export function apply(ctx, config) {
  const cfg = config || {};
  const injectEnabled = cfg.inject !== false;
  const maxInject = clamp(cfg.maxInject == null ? 6 : cfg.maxInject, 0, 16);
  const log = (msg) => {
    try {
      if (ctx.logger && typeof ctx.logger.info === 'function') ctx.logger.info('[memory] ' + msg);
      else console.log('[memory-constellation] ' + msg);
    } catch (err) {
      /* logging must never break a step */
    }
  };

  const store = createStore(log);
  const recallLog = createRecallLog(log);
  const mergeJournal = createMergeJournal(log);
  const logRecall = cfg.recallLog !== false;

  /* ---------- 星座：本地聚类 + 可在 clusters.json 里改名 ---------- */

  let clusterOverrides = { version: 1, names: {} };
  let clusterOverridesReady = null;
  let clusterOverridesWriting = Promise.resolve();
  let clusterCache = { sig: '', clusters: null };

  function ensureClusterOverrides() {
    if (clusterOverridesReady) return clusterOverridesReady;
    clusterOverridesReady = (async () => {
      try {
        const raw = await fsp.readFile(clustersFile(), 'utf8');
        const parsed = JSON.parse(raw);
        const names = {};
        if (parsed && parsed.names && typeof parsed.names === 'object') {
          for (const id of Object.keys(parsed.names)) {
            const ov = parsed.names[id];
            if (!ov || typeof ov !== 'object') continue;
            names[id] = {
              name: normalize(ov.name).slice(0, 40),
              blurb: normalize(ov.blurb).slice(0, 200),
              members: Array.isArray(ov.members) ? ov.members.map(String).slice(0, 300) : [],
            };
          }
        }
        clusterOverrides = { version: 1, names: names };
      } catch (err) {
        if (err && err.code !== 'ENOENT') log('cluster overrides read failed: ' + String(err && err.message ? err.message : err));
      }
    })();
    return clusterOverridesReady;
  }

  function saveClusterOverrides() {
    const snapshot = JSON.stringify(clusterOverrides, null, 2);
    clusterOverridesWriting = clusterOverridesWriting.then(async () => {
      try {
        await fsp.mkdir(pluginDataDir(), { recursive: true });
        const tmp = clustersFile() + '.tmp';
        await fsp.writeFile(tmp, snapshot, 'utf8');
        await fsp.rename(tmp, clustersFile());
      } catch (err) {
        log('cluster overrides write failed: ' + String(err && err.message ? err.message : err));
      }
    });
    return clusterOverridesWriting;
  }

  async function getClusters() {
    await ensureClusterOverrides();
    const memories = await store.list();
    const sig = memoriesSignature(memories);
    if (!clusterCache.clusters || clusterCache.sig !== sig) {
      clusterCache = { sig: sig, clusters: computeBaseClusters(memories) };
    }
    return applyClusterOverrides(clusterCache.clusters, clusterOverrides);
  }

  /* ---------- 整理：只算建议；合并才写库，且留备份与撤销 ---------- */

  async function buildTidyPayload() {
    const memories = await store.list();
    const last = await mergeJournal.peek();
    let undo = { available: false };
    if (last && last.afterSig && fullMemoriesSignature(memories) === last.afterSig) {
      const undoList = await mergeJournal.listUndo();
      undo = { available: true, lastAt: last.at, remaining: undoList.length };
    }
    return computeTidy(memories, undo);
  }

  async function mergeMemories(keepId, dropId, text) {
    const all = await store.list();
    const keep = all.find((m) => m.id === keepId);
    const drop = all.find((m) => m.id === dropId);
    if (!keep || !drop || keepId === dropId) throw new Error('两条记忆都要存在，且不能是同一条');
    if (keep.kind === 'now' || drop.kind === 'now') throw new Error('“现在”类记忆不参与合并');
    const mergedText = normalize(text).slice(0, 2000) || normalize(keep.text).slice(0, 2000);
    if (!mergedText) throw new Error('合并后的正文为空');
    const at = nowMs();
    const next = all
      .map((m) => Object.assign({}, m, { tags: (m.tags || []).slice(), links: (m.links || []).map((l) => ({ to: l.to, s: l.s })) }))
      .filter((m) => m.id !== dropId);
    const k = next.find((m) => m.id === keepId);
    k.text = mergedText;
    k.updatedAt = at;
    k.uses = (keep.uses || 0) + (drop.uses || 0);
    k.lastUsedAt = Math.max(keep.lastUsedAt || 0, drop.lastUsedAt || 0);
    k.weight = Math.max(keep.weight, drop.weight);
    k.pinned = !!(keep.pinned || drop.pinned);
    k.tags = Array.from(new Set((keep.tags || []).concat(drop.tags || []).map((t) => normalize(t)).filter(Boolean))).slice(0, 10);

    const linkMap = new Map();
    for (const l of (keep.links || []).concat(drop.links || [])) {
      if (!l || !l.to || l.to === keepId || l.to === dropId) continue;
      if (!next.some((m) => m.id === l.to)) continue;
      linkMap.set(l.to, Math.max(linkMap.get(l.to) || 0, clamp(l.s == null ? 0.5 : l.s, 0.05, 1)));
    }
    k.links = Array.from(linkMap.entries()).map(([to, s]) => ({ to: to, s: s }));
    for (const m of next) {
      if (m.id === keepId) continue;
      const map = new Map((m.links || []).map((l) => [l.to, l.s]));
      map.delete(dropId);
      map.delete(keepId);
      if (linkMap.has(m.id)) map.set(keepId, Math.max(linkMap.get(m.id), map.get(keepId) || 0));
      m.links = Array.from(map.entries())
        .filter(([to]) => to !== dropId && to !== m.id && next.some((x) => x.id === to))
        .map(([to, s]) => ({ to: to, s: clamp(s == null ? 0.5 : s, 0.05, 1) }));
    }

    const stamp = new Date(at).toISOString().replace(/[:.]/g, '-');
    const backup = store.file + '.bak-merge-' + stamp;
    try {
      await fsp.copyFile(store.file, backup);
    } catch (err) {
      if (!(err && err.code === 'ENOENT')) log('merge backup failed: ' + String(err && err.message ? err.message : err));
    }
    await store.replaceAll(next);
    const afterList = await store.list();
    const undoEntry = {
      id: 'u' + at.toString(36),
      at: at,
      keepId: keepId,
      dropId: dropId,
      before: all,
      afterSig: fullMemoriesSignature(afterList),
    };
    await mergeJournal.push(undoEntry);
    log('merged ' + dropId + ' -> ' + keepId);
    return { ok: true, keepId: keepId, dropId: dropId, mergedId: keepId, count: next.length, undoId: undoEntry.id };
  }

  async function undoLastMerge() {
    const entry = await mergeJournal.pop();
    if (!entry || !Array.isArray(entry.before)) {
      const err = new Error('没有可撤销的合并');
      err.code = 'NO_UNDO';
      throw err;
    }
    const current = await store.list();
    if (!entry.afterSig || fullMemoriesSignature(current) !== entry.afterSig) {
      await mergeJournal.push(entry);
      const err = new Error('合并之后记忆又有改动，已停止自动撤销');
      err.code = 'STALE_UNDO';
      throw err;
    }
    try {
      await store.replaceAll(entry.before);
    } catch (err) {
      await mergeJournal.push(entry);
      throw err;
    }
    log('undo merge ' + entry.id);
    return { ok: true, restored: entry.before.length, keepId: entry.keepId, dropId: entry.dropId };
  }

  /** agentId → { ids, text, at } */
  const recallByAgent = new Map();
  const agentDisposers = new Map();

  function lastUserText(messages) {
    if (!Array.isArray(messages) || !messages.length) return '';
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (!m || m.role !== 'user') continue;
      const content = m.content;
      if (typeof content === 'string') return content;
      if (Array.isArray(content)) {
        const parts = content
          .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
          .map((b) => b.text);
        if (parts.length) return parts.join('\n');
      }
    }
    return '';
  }

  async function refreshRecall(agentId, query) {
    let entry = { ids: [], text: '', at: nowMs() };
    let hitsOut = [];
    let nearOut = [];
    const started = nowMs();
    try {
      if (injectEnabled && maxInject > 0 && query) {
        const memories = await store.list();
        if (memories.length) {
          const ranked = activateRanked(memories, query, maxInject);
          const hits = ranked.hits;
          hitsOut = hits.map((h) => ({ id: h.memory.id, score: h.score, why: h.why, matched: h.matched, via: h.via }));
          nearOut = ranked.near;
          if (hits.length) {
            entry = { ids: hits.map((h) => h.memory.id), text: renderRecall(hits), at: nowMs() };
          }
        }
      }
    } catch (err) {
      log('recall failed: ' + String(err && err.message ? err.message : err));
    }
    recallByAgent.set(agentId, entry);
    if (entry.ids.length) store.touch(entry.ids).catch(() => {});
    if (logRecall && injectEnabled && maxInject > 0 && query) {
      recallLog.add({
        query: query,
        source: 'auto',
        ms: nowMs() - started,
        at: entry.at,
        hits: hitsOut,
        near: nearOut,
      }).catch(() => {});
    }
    return entry;
  }

  /* ---------- 提示词 ---------- */

  if (ctx.systemPrompt) {
    try {
      ctx.effect(() =>
        ctx.systemPrompt.section({
          name: PLUGIN_ID + '-rule',
          order: SECTION_ORDER,
          text: MEMORY_RULE,
        })
      );
    } catch (err) {
      log('section failed: ' + String(err && err.message ? err.message : err));
    }
  }

  /* ---------- 每个 agent 的激活态 ---------- */

  function installAgent(agent) {
    if (!agent || !agent.ctx || agentDisposers.has(agent.id)) return;
    const id = agent.id;
    try {
      const dispose = agent.ctx.effect(() => {
        const offs = [];

        if (ctx.systemPrompt) {
          offs.push(agent.ctx.systemPrompt.context({
            name: PLUGIN_ID + '-recall',
            order: CONTEXT_ORDER,
            text: () => {
              const entry = recallByAgent.get(id);
              return entry && entry.text ? entry.text : '';
            },
          }));
        }

        offs.push(agent.ctx.on('agent/pre-step', async (payload, next) => {
          try {
            const query = lastUserText(payload && payload.messages);
            if (query) await refreshRecall(id, query);
          } catch (err) {
            log('pre-step failed: ' + String(err && err.message ? err.message : err));
          }
          return next();
        }));

        return () => {
          for (const off of offs) {
            try {
              if (typeof off === 'function') off();
            } catch (err) {
              /* ignore */
            }
          }
        };
      });
      agentDisposers.set(id, dispose);
      ctx.effect(() => () => {
        try {
          if (typeof dispose === 'function') dispose();
        } catch (err) {
          /* ignore */
        }
        agentDisposers.delete(id);
        recallByAgent.delete(id);
      });
    } catch (err) {
      log('agent install failed: ' + String(err && err.message ? err.message : err));
    }
  }

  if (typeof ctx.on === 'function') {
    try {
      ctx.on('agent/created', (payload) => {
        const agent = payload && payload.agent ? payload.agent : payload;
        installAgent(agent);
      });
    } catch (err) {
      log('agent/created listener failed: ' + String(err && err.message ? err.message : err));
    }
    try {
      const existing = typeof ctx.get === 'function' ? ctx.get('agents') : undefined;
      if (existing && typeof existing.list === 'function') {
        for (const agent of existing.list()) installAgent(agent);
      }
    } catch (err) {
      log('existing agents unavailable: ' + String(err && err.message ? err.message : err));
    }
  }

  /* ---------- 工具 ---------- */

  const textOut = (value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }];

  if (ctx.tools) {
    const reg = (definition) => {
      try {
        ctx.tools.register(definition);
      } catch (err) {
        log('tool ' + definition.name + ' failed: ' + String(err && err.message ? err.message : err));
      }
    };
    reg({
      name: 'memory_write',
      description: '写入或更新一条长期记忆（跨会话保留）。只写值得长期记住的事实/偏好/约定/事件/念头/刻痕，一条一句话。相同内容会合并而不是重复。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['text'],
        properties: {
          text: { type: 'string', description: '这条记忆本身，一句话，第三人称陈述事实。' },
          kind: { type: 'string', enum: KIND_KEYS, description: 'fact=事实 pref=偏好 commit=约定 event=事件 mind=念头（我自己的思考、怀疑、判断） scar=刻痕 now=当下' },
          tags: { type: 'array', items: { type: 'string' }, description: '2-4 个关键词，方便以后激活。' },
          weight: { type: 'number', description: '0.05-1，重要程度；不填按 0.5。' },
          pinned: { type: 'boolean', description: 'true 表示永不衰减（家人信息、硬约定）。' },
          id: { type: 'string', description: '要改的具体记忆 id；省略则新建或按内容合并。' },
        },
      },
      output: {
        schema: { type: 'object', additionalProperties: false, properties: { text: { type: 'string' } } },
        render: (_a, value) => textOut(value && value.text),
      },
      async execute(args, exec) {
        const input = args && typeof args === 'object' ? args : {};
        const source = exec && exec.agent ? { sessionId: String(exec.agent.id), at: nowMs() } : null;
        try {
          const memory = await store.write({ ...input, source: source });
          return {
            text:
              (input.id ? '已更新 ' : '已记住 ') + memory.id + ' [' + (KIND_LABEL[memory.kind] || memory.kind) + '] ' + memory.text +
              (memory.pinned ? '（钉住）' : ''),
          };
        } catch (err) {
          return { text: 'ERROR: ' + String(err && err.message ? err.message : err) };
        }
      },
    });

    reg({
      name: 'memory_recall',
      description: '按当前话题检索长期记忆（关键词重叠 + 权重 + 遗忘曲线 + 一跳扩散）。不确定自己记得什么的时候先查再答，不要猜。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['query'],
        properties: {
          query: { type: 'string', description: '要检索的话题或问题。' },
          limit: { type: 'integer', description: '最多几条，默认 8。' },
        },
      },
      output: {
        schema: { type: 'object', additionalProperties: false, properties: { text: { type: 'string' } } },
        render: (_a, value) => textOut(value && value.text),
      },
      async execute(args) {
        const input = args && typeof args === 'object' ? args : {};
        const started = nowMs();
        try {
          const memories = await store.list();
          const query = String(input.query || '');
          const ranked = activateRanked(memories, query, clamp(input.limit == null ? 8 : input.limit, 1, 30));
          const hits = ranked.hits;
          if (logRecall && query) {
            recallLog.add({
              query: query,
              source: 'tool',
              ms: nowMs() - started,
              hits: hits.map((h) => ({ id: h.memory.id, score: h.score, why: h.why, matched: h.matched, via: h.via })),
              near: ranked.near,
            }).catch(() => {});
          }
          if (!hits.length) return { text: '没有命中任何记忆。' };
          await store.touch(hits.map((h) => h.memory.id));
          const lines = hits.map((h) => {
            const m = h.memory;
            return '- ' + m.id + ' [' + (KIND_LABEL[m.kind] || m.kind) + '|w' + m.weight.toFixed(2) + '|' + isoDay(m.createdAt) +
              '|score ' + h.score.toFixed(2) + '|' + h.why + '] ' + m.text;
          });
          return { text: '命中 ' + hits.length + ' 条：\n' + lines.join('\n') };
        } catch (err) {
          return { text: 'ERROR: ' + String(err && err.message ? err.message : err) };
        }
      },
    });

    reg({
      name: 'memory_forget',
      description: '改一条记忆的存续方式：delete 删掉、pin 钉住（不衰减）、unpin 取消钉住、weaken 降权加速淡忘、strengthen 提权。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'mode'],
        properties: {
          id: { type: 'string', description: '记忆 id。' },
          mode: { type: 'string', enum: ['delete', 'pin', 'unpin', 'weaken', 'strengthen'] },
        },
      },
      output: {
        schema: { type: 'object', additionalProperties: false, properties: { text: { type: 'string' } } },
        render: (_a, value) => textOut(value && value.text),
      },
      async execute(args) {
        const input = args && typeof args === 'object' ? args : {};
        try {
          const memory = await store.find(String(input.id || ''));
          if (!memory) return { text: 'ERROR: 没有这条记忆：' + input.id };
          if (input.mode === 'delete') {
            await store.remove(memory.id);
            return { text: '已删除 ' + memory.id + '：' + memory.text };
          }
          if (input.mode === 'pin') return { text: '已钉住 ' + (await store.write({ id: memory.id, text: memory.text, pinned: true })).id };
          if (input.mode === 'unpin') return { text: '已取消钉住 ' + (await store.write({ id: memory.id, text: memory.text, pinned: false })).id };
          const next = clamp(memory.weight + (input.mode === 'weaken' ? -0.2 : 0.2), 0.05, 1);
          const updated = await store.write({ id: memory.id, text: memory.text, weight: next });
          return { text: '权重 → ' + updated.weight.toFixed(2) + '：' + updated.text };
        } catch (err) {
          return { text: 'ERROR: ' + String(err && err.message ? err.message : err) };
        }
      },
    });

    reg({
      name: 'memory_link',
      description: '把两条记忆连起来（联想），或者断开。强度越高，激活扩散时越容易一起被想起来。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['a', 'b'],
        properties: {
          a: { type: 'string', description: '记忆 id。' },
          b: { type: 'string', description: '另一条记忆 id。' },
          strength: { type: 'number', description: '0.05-1，默认 0.5。' },
          remove: { type: 'boolean', description: 'true 表示断开这条连线。' },
        },
      },
      output: {
        schema: { type: 'object', additionalProperties: false, properties: { text: { type: 'string' } } },
        render: (_a, value) => textOut(value && value.text),
      },
      async execute(args) {
        const input = args && typeof args === 'object' ? args : {};
        try {
          const ok = input.remove
            ? await store.unlink(String(input.a || ''), String(input.b || ''))
            : await store.link(String(input.a || ''), String(input.b || ''), input.strength);
          return { text: ok ? (input.remove ? '已断开' : '已连上') : 'ERROR: 两条记忆都要存在，且不能是同一条' };
        } catch (err) {
          return { text: 'ERROR: ' + String(err && err.message ? err.message : err) };
        }
      },
    });

    reg({
      name: 'memory_status',
      description: '看记忆库的现状：条数、各类分布、连线数、文件位置，以及最近被激活过的记忆。',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      output: {
        schema: { type: 'object', additionalProperties: false, properties: { text: { type: 'string' } } },
        render: (_a, value) => textOut(value && value.text),
      },
      async execute() {
        try {
          const memories = await store.list();
          const s = store.stats(memories);
          const clusterList = await getClusters();
          const recent = memories
            .filter((m) => m.lastUsedAt)
            .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
            .slice(0, 8)
            .map((m) => '- ' + isoDay(m.lastUsedAt) + ' 用' + m.uses + ' [' + (KIND_LABEL[m.kind] || m.kind) + '] ' + m.text.slice(0, 60));
          const kinds = Object.keys(s.byKind).map((k) => (KIND_LABEL[k] || k) + ':' + s.byKind[k]).join(' · ');
          return {
            text: [
              '记忆星图 v11.0.0 · 星座 ' + clusterList.length + ' 组',
              '记忆 ' + s.count + ' 条 · 连线 ' + s.links + ' 条 · 平均权重 ' + s.avgWeight,
              kinds,
              '文件：' + s.file,
              recent.length ? '最近被想起的：\n' + recent.join('\n') : '还没有被激活过的记忆。',
            ].join('\n'),
          };
        } catch (err) {
          return { text: 'ERROR: ' + String(err && err.message ? err.message : err) };
        }
      },
    });
  }

  /* ---------- HTTP：星图面板的数据口 ---------- */

  ctx.inject(['webServer'], (host) => {
    host.effect(() => {
      const disposers = [];
      const beacon = path.join(dshHome(), 'plugins', PLUGIN_ID, 'route-ready.txt');
      fsp
        .mkdir(path.dirname(beacon), { recursive: true })
        .then(() => fsp.writeFile(beacon, new Date().toISOString() + '\n', 'utf8'))
        .catch(() => {});
      const route = (kind, p, handler) => {
        const d = host.webServer.register({
          kind: kind,
          path: p,
          handler: async (req, res) => {
            if (!sameOrigin(req)) {
              sendJson(res, 403, { ok: false, error: 'cross-origin blocked' });
              return;
            }
            try {
              await handler(req, res);
            } catch (err) {
              sendJson(res, 500, { ok: false, error: String(err && err.message ? err.message : err) });
            }
          },
        });
        if (typeof d === 'function') disposers.push(d);
      };

      const statePayload = async () => {
        const memories = await store.list();
        return { ok: true, kinds: KIND_KEYS, labels: KIND_LABEL, memories, stats: store.stats(memories), clusters: await getClusters() };
      };

      route('prefix', '/memory-constellation', async (req, res) => {
        const url = new URL(req.url || '/', 'http://local');
        const action = url.pathname.replace(/^\/memory-constellation\/?/, '').replace(/\/+$/, '');
        const method = (req.method || 'GET').toUpperCase();

        if (action === 'state' && method === 'GET') {
          sendJson(res, 200, await statePayload());
          return;
        }
        if (action === 'recalls' && method === 'GET') {
          const since = Number(url.searchParams.get('since') || 0) || 0;
          sendJson(res, 200, await recallLog.since(since));
          return;
        }
        if (action === 'tidy' && method === 'GET') {
          sendJson(res, 200, await buildTidyPayload());
          return;
        }
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'use POST' });
          return;
        }

        const body = await readBody(req);

        if (action === 'write') {
          const memory = await store.write(body || {});
          sendJson(res, 200, { ok: true, memory: memory });
          return;
        }
        if (action === 'delete') {
          const ok = await store.remove(String((body && body.id) || ''));
          sendJson(res, 200, { ok: ok });
          return;
        }
        if (action === 'link') {
          const ok = await store.link(String((body && body.a) || ''), String((body && body.b) || ''), body && body.strength);
          sendJson(res, 200, { ok: ok });
          return;
        }
        if (action === 'unlink') {
          const ok = await store.unlink(String((body && body.a) || ''), String((body && body.b) || ''));
          sendJson(res, 200, { ok: ok });
          return;
        }
        if (action === 'clusters') {
          await ensureClusterOverrides();
          const cbody = body || {};
          if (cbody.action === 'reset') {
            clusterOverrides = { version: 1, names: {} };
            await saveClusterOverrides();
            sendJson(res, 200, { ok: true });
            return;
          }
          if (cbody.action !== 'rename') {
            sendJson(res, 400, { ok: false, error: 'unknown cluster action' });
            return;
          }
          const cid = String(cbody.id || '');
          const list = await getClusters();
          const curCluster = list.find((c) => c.id === cid);
          if (!curCluster) {
            sendJson(res, 404, { ok: false, error: 'unknown cluster' });
            return;
          }
          const name = normalize(cbody.name).slice(0, 40);
          if (!name) {
            sendJson(res, 400, { ok: false, error: 'name is required' });
            return;
          }
          const prev = clusterOverrides.names[cid] || {};
          clusterOverrides.names[cid] = {
            name: name,
            blurb: cbody.blurb != null ? normalize(cbody.blurb).slice(0, 200) : (prev.blurb || ''),
            members: (curCluster.members || []).slice(0, 300),
          };
          await saveClusterOverrides();
          sendJson(res, 200, { ok: true, clusters: await getClusters() });
          return;
        }
        if (action === 'merge') {
          try {
            const result = await mergeMemories(
              String((body && body.keepId) || ''),
              String((body && body.dropId) || ''),
              body && body.text
            );
            sendJson(res, 200, result);
          } catch (err) {
            sendJson(res, 400, { ok: false, error: String(err && err.message ? err.message : err) });
          }
          return;
        }
        if (action === 'undo-merge') {
          try {
            const result = await undoLastMerge();
            sendJson(res, 200, result);
          } catch (err) {
            sendJson(res, 400, { ok: false, error: String(err && err.message ? err.message : err) });
          }
          return;
        }
        if (action === 'recall-clear') {
          sendJson(res, 200, await recallLog.clear());
          return;
        }
        if (action === 'replace') {
          const n = await store.replaceAll(body && body.memories);
          sendJson(res, 200, { ok: true, count: n });
          return;
        }
        if (action === 'seed') {
          const before = await store.list();
          const beforeIds = new Set(before.map((m) => m.id));
          // 每次都写一遍：write() 按文本合并，已存在的会被补齐历史日期
          for (const seed of SEED_MEMORIES) {
            await store.write({
              text: seed.text,
              kind: seed.kind,
              tags: seed.tags,
              weight: seed.weight,
              pinned: seed.pinned === true,
              createdAt: seed.createdAt,
            });
          }
          // 种子之间的连线：标签重合或同为刻痕就连，让第一眼就有结构
          const all = await store.list();
          const seeds = all.filter((m) => SEED_MEMORIES.some((s) => s.text === m.text));
          for (let i = 0; i < seeds.length; i++) {
            for (let j = i + 1; j < seeds.length; j++) {
              const a = SEED_MEMORIES.find((s) => s.text === seeds[i].text);
              const b = SEED_MEMORIES.find((s) => s.text === seeds[j].text);
              if (!a || !b) continue;
              const shared = a.tags.filter((t) => b.tags.indexOf(t) >= 0).length;
              const sameScar = a.kind === 'scar' && b.kind === 'scar';
              if (shared > 0 || sameScar) {
                await store.link(seeds[i].id, seeds[j].id, shared ? 0.7 : 0.5);
              }
            }
          }
          sendJson(res, 200, { ok: true, total: all.length, added: all.length - beforeIds.size });
          return;
        }
        sendJson(res, 404, { ok: false, error: 'unknown action: ' + action });
      });

      // 关键：插件卸载/重载时必须注销 HTTP 路由。以前没把清理函数交回 host.effect，
      // 多次重载后旧的 /memory-constellation/state 处理器还留在 webServer 上，
      // 面板就会拿到旧插件实例的数据（例如 clusters 缺失，星座永远 0 组）。
      return () => {
        for (const d of disposers.splice(0)) {
          try {
            if (typeof d === 'function') d();
          } catch (err) {
            log('route dispose failed: ' + String(err && err.message ? err.message : err));
          }
        }
      };
    });
  });

  /**
   * 补写队列：把 memories.pending.json 里的条目并进库里，导入后文件改名成 *.done。
   * 存在的理由：宿主把库放在内存里，每步都会把内存写回磁盘，外部直接改 memories.json 会被覆盖；
   * 所以"补写"要通过插件自己在加载时合并一次。
   */
  async function importPending() {
    const pending = path.join(path.dirname(storeFile()), 'memories.pending.json');
    let raw;
    try {
      raw = await fsp.readFile(pending, 'utf8');
    } catch (err) {
      if (err && err.code !== 'ENOENT') log('pending read failed: ' + String(err && err.message ? err.message : err));
      return 0;
    }
    try {
      const parsed = JSON.parse(raw);
      const items = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.memories) ? parsed.memories : [];
      const current = await store.list();
      const haveId = new Set(current.map((m) => m.id));
      const haveText = new Set(current.map((m) => m.text));
      const add = items.filter((m) => m && m.text && !haveId.has(m.id) && !haveText.has(String(m.text)));
      if (add.length) {
        await store.replaceAll(current.concat(add));
        log('pending imported: ' + add.length);
      } else {
        log('pending: nothing new');
      }
      await fsp.rename(pending, pending + '.done');
      return add.length;
    } catch (err) {
      log('pending import failed: ' + String(err && err.message ? err.message : err));
      return 0;
    }
  }

  importPending().catch(() => {});

  log('ready · store ' + storeFile() + ' · inject=' + injectEnabled + ' · maxInject=' + maxInject);
}

/** 供面板"导入示例"使用：一组通用的示例记忆，只用来让你看清星图长什么样，随时可删。 */
export const SEED_MEMORIES = [
  { id: 'seed-01', text: '示例·事实：我平时用 VS Code，终端是 PowerShell。', kind: 'fact', tags: ['示例', '工具'], weight: 0.6, createdAt: Date.UTC(2026, 0, 5) },
  { id: 'seed-02', text: '示例·偏好：回答先给结论，再补细节；能动手就别先开会。', kind: 'pref', tags: ['示例', '风格'], weight: 0.75, pinned: true, createdAt: Date.UTC(2026, 0, 6) },
  { id: 'seed-03', text: '示例·约定：周五下午不排会，留给收尾和复盘。', kind: 'commit', tags: ['示例', '节奏'], weight: 0.8, createdAt: Date.UTC(2026, 0, 8) },
  { id: 'seed-04', text: '示例·事件：把记忆库接进了聊天，第一次让它跨会话记住一件事。', kind: 'event', tags: ['示例', '里程碑'], weight: 0.55, createdAt: Date.UTC(2026, 0, 12) },
  { id: 'seed-05', text: '示例·念头：记得越多不一定越聪明，想得起来才算。', kind: 'mind', tags: ['示例', '设计'], weight: 0.5, createdAt: Date.UTC(2026, 0, 12) },
  { id: 'seed-06', text: '示例·刻痕：被指出一次错误之后，每次输出前都重读一遍。', kind: 'scar', tags: ['示例', '习惯'], weight: 0.85, createdAt: Date.UTC(2026, 0, 15) },
  { id: 'seed-07', text: '示例·事实：这个库默认存在本机 ~/.dsh/plugins/memory-constellation/memories.json。', kind: 'fact', tags: ['示例', '存储'], weight: 0.65, createdAt: Date.UTC(2026, 0, 16) },
];

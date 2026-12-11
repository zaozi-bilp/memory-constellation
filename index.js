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

function storeFile() {
  return path.join(dshHome(), 'plugins', PLUGIN_ID, 'memories.json');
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

function activate(memories, query, limit) {
  const at = nowMs();
  const tokens = tokenize(query);
  const max = limit && limit > 0 ? limit : 6;
  const scored = new Map();

  for (const m of memories) {
    let overlap = 0;
    const hay = (m.text + ' ' + m.tags.join(' ')).toLowerCase();
    for (const t of tokens) {
      if (hay.indexOf(t) >= 0) overlap += 1 + Math.min(1, (t.length - 2) * 0.25);
    }
    if (!overlap) continue;
    const base = (overlap / Math.sqrt(tokens.size + 1)) * (0.35 + 0.65 * m.weight) * decayFactor(m, at);
    scored.set(m.id, { memory: m, score: base, why: 'match' });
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
      } else {
        scored.set(nb.id, { memory: nb, score: add, why: 'spread' });
      }
    }
  }

  const all = Array.from(scored.values()).filter((e) => e.score > 0);
  if (!all.length) return [];
  all.sort((a, b) => b.score - a.score);
  const floor = all[0].score * 0.18;
  return all.filter((e) => e.score >= floor).slice(0, max);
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
    try {
      if (injectEnabled && maxInject > 0 && query) {
        const memories = await store.list();
        if (memories.length) {
          const hits = activate(memories, query, maxInject);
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
        try {
          const memories = await store.list();
          const hits = activate(memories, input.query || '', clamp(input.limit == null ? 8 : input.limit, 1, 30));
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
          const recent = memories
            .filter((m) => m.lastUsedAt)
            .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
            .slice(0, 8)
            .map((m) => '- ' + isoDay(m.lastUsedAt) + ' 用' + m.uses + ' [' + (KIND_LABEL[m.kind] || m.kind) + '] ' + m.text.slice(0, 60));
          const kinds = Object.keys(s.byKind).map((k) => (KIND_LABEL[k] || k) + ':' + s.byKind[k]).join(' · ');
          return {
            text: [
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
        return { ok: true, kinds: KIND_KEYS, labels: KIND_LABEL, memories, stats: store.stats(memories) };
      };

      route('prefix', '/memory-constellation', async (req, res) => {
        const url = new URL(req.url || '/', 'http://local');
        const action = url.pathname.replace(/^\/memory-constellation\/?/, '').replace(/\/+$/, '');
        const method = (req.method || 'GET').toUpperCase();

        if (action === 'state' && method === 'GET') {
          sendJson(res, 200, await statePayload());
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

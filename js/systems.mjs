/** 烬渊大陆 · 完整循环系统层（战斗/商店/休整/奖励/任务/行囊/结局）。
 * 纯逻辑、双端同构（Node >= 18 / 浏览器），零依赖。内容数值一律读 data/*.json 与 docs 裁定锚点。
 * 自测：node js/systems.mjs */
import { nextRandom, pickByStream, resolveCfg, transitionQuest, buildRiskPreview } from "../code/engine.mjs";

const RARITY_W = { 普通: 4, 稀有: 3, 史诗: 2, 传说: 1 }; // 稀有度权重文档无源（relay⑥）：冻结原值待老板批准入表，不自创新值
export const RARITY_ORDER = ["普通", "稀有", "史诗", "传说"];

/* ---------- 效果子句解释器：effect_skeleton → 可执行子句 ---------- */
const CLAUSES = [
  [/^抽([一二两三四五\d]+)张牌/, (m) => ({ kind: "draw", n: CN[m[1]] || +m[1] || 1 })],
  [/^(?:再|额外)抽一张牌/, () => ({ kind: "draw", n: 1 })],
  [/^弃一张牌/, () => ({ kind: "discard", n: 1 })],
  [/^摧毁一个友方机械/, () => ({ kind: "sacrifice_mech" })],
  [/^己方其他随从获得\+(\d+)生命/, (m) => ({ kind: "buff_others_h", h: +m[1] })],
  [/^召唤([一二两三\d]+)个(\d+)\/(\d+)「([^」]+)」/, (m) => ({ kind: "summon_n", n: CN[m[1]] || +m[1] || 1, a: +m[2], h: +m[3], name: m[4] })],
  [/^下回合开始己方英雄失(\d+)点生命/, (m) => ({ kind: "delayed_hp", n: +m[1] })],
  [/^下回合开始恢复(\d+)点生命/, (m) => ({ kind: "delayed_heal", n: +m[1] })],
  [/^把一个友方随从的关键词与数值复制给另一个友方随从/, () => ({ kind: "copy_stats" })],
  [/^复制对手一张法术（费用\+(\d+)）/, (m) => ({ kind: "copy_enemy_spell", n: +m[1] })],
  [/^使一个敌方法术改为作用于其施放者/, () => ({ kind: "reflect" })],
  [/^复制一张己方手牌中的随从牌/, () => ({ kind: "copy_hand" })],
  [/^复制品费用变为(\d+)/, (m) => ({ kind: "copy_cost", n: +m[1] })],
  [/^维护代价：若无友方机械/, () => ({ kind: "maintenance" })],
  [/^本效果改为己方英雄失(\d+)点生命/, (m) => ({ kind: "maint_cost", n: +m[1] })],
  [/^本回合己方幻兽攻击该目标时获得\+(\d+)攻击/, (m) => ({ kind: "mark_buff", n: +m[1] })],
  [/^若当前为第(\d+)回合及以后/, (m) => ({ kind: "turn_gate", n: +m[1] })],
  [/^每打出一张法术/, () => ({ kind: "spell_tax_hook" })],
  [/^使一个友方法术伤害\+(\d+)/, (m) => ({ kind: "spell_dmg", n: +m[1] })],
  [/^若本回合已献祭生命/, () => ({ kind: "sac_gate" })],
  [/^改为对所有敌方随从造成(\d+)点伤害/, (m) => ({ kind: "sac_dmg", n: +m[1] })],
  [/^本回合下一张控制牌费用减一/, () => ({ kind: "cost_next", type: "法术", n: 1 })],
  [/^(?:己方英雄)?获得(\d+)点护甲/, (m) => ({ kind: "armor", n: +m[1] })],
  [/^治疗己方英雄(\d+)点/, (m) => ({ kind: "heal_hero", n: +m[1] })],
  [/^己方英雄恢复(\d+)点生命/, (m) => ({ kind: "heal_hero", n: +m[1] })],
  [/^恢复(\d+)点生命/, (m) => ({ kind: "heal_hero", n: +m[1] })],
  [/^(?:使)?所有友方随从恢复(\d+)点生命/, (m) => ({ kind: "heal_all", n: +m[1] })],
  [/^使一个友方随从恢复(\d+)点生命/, (m) => ({ kind: "heal_minion", n: +m[1] })],
  [/^对一个敌方随从造成(\d+)点伤害/, (m) => ({ kind: "dmg_minion", n: +m[1] })],
  [/^对所有敌方随从造成(\d+)点伤害/, (m) => ({ kind: "dmg_all", n: +m[1] })],
  [/^对敌方英雄造成(\d+)点伤害/, (m) => ({ kind: "dmg_hero", n: +m[1] })],
  [/^使一个友方随从获得\+?(\d+)\/\+?(\d+)/, (m) => ({ kind: "buff", a: +m[1], h: +m[2] })],
  [/^使一个友方随从获得\+(\d+)攻击/, (m) => ({ kind: "buff", a: +m[1], h: 0 })],
  [/^每回合开始获得\+(\d+)\/\+(\d+)/, (m) => ({ kind: "buff_self", a: +m[1], h: +m[2] })],
  [/^己方其他幻兽获得\+(\d+)攻击/, (m) => ({ kind: "buff_race", race: "幻兽", a: +m[1], h: 0 })],
  [/^使所有友方随从获得\+(\d+)\/\+(\d+)/, (m) => ({ kind: "buff_all", a: +m[1], h: +m[2] })],
  [/^使一个友方随从获得(疾行|守卫|结界|潜行|连攻|吸血|剧毒|复生)/, (m) => ({ kind: "grant", kw: m[1] })],
  [/^使其本回合不能攻击/, () => ({ kind: "freeze" })],
  [/^使一个敌方随从本回合不能攻击/, () => ({ kind: "freeze" })],
  [/^(?:使)?所有敌方随从本回合不能攻击/, () => ({ kind: "freeze_all" })],
  [/^使一个敌方随从沉默/, () => ({ kind: "silence" })],
  [/^标记一个敌方随从/, () => ({ kind: "mark" })],
  [/^驱散(?:一个目标全部)?负面/, () => ({ kind: "dispel" })],
  [/^查看对手一张手牌/, () => ({ kind: "peek" })],
  [/^发现一张(幻兽|机械|人类|亚人|魔法生物)?牌?/, (m) => ({ kind: "discover", race: m[1] || null })],
  [/^本回合下一张(随从|法术)?牌?费用减(\d+)/, (m) => ({ kind: "cost_next", type: m[1] || null, n: +m[2] })],
  [/^本回合下一张随从牌费用减一/, () => ({ kind: "cost_next", type: "随从", n: 1 })],
  [/^过载(\d+)/, (m) => ({ kind: "overload", n: +m[1] })],
  [/^己方英雄失(\d+)点生命/, (m) => ({ kind: "hp_cost", n: +m[1] })],
  [/^己方英雄回合结束恢复(\d+)点生命/, (m) => ({ kind: "heal_hero_end", n: +m[1] })],
  [/^召唤一个(\d+)\/(\d+)的?零件/, (m) => ({ kind: "summon", a: +m[1], h: +m[2] })],
  [/^召唤一个(\d+)\/(\d+)「([^」]+)」/, (m) => ({ kind: "summon_n", n: 1, a: +m[1], h: +m[2], name: m[3] })],
  [/^随机一个友方随从获得\+(\d+)\/\+(\d+)/, (m) => ({ kind: "buff_random", a: +m[1], h: +m[2] })],
  [/^己方所有亚人随从获得\+(\d+)\/\+(\d+)/, (m) => ({ kind: "buff_race_all", race: "亚人", a: +m[1], h: +m[2] })],
  [/^所有友方亚人随从获得疾行与\+(\d+)攻击/, (m) => ({ kind: "grant_race_buff", race: "亚人", kw: "疾行", a: +m[1] })],
  [/^己方幻兽获得\+(\d+)生命/, (m) => ({ kind: "buff_race_h", race: "幻兽", h: +m[1] })],
  [/^修复一个友方机械(\d+)点生命/, (m) => ({ kind: "heal_race", race: "机械", n: +m[1] })],
  [/^使一个友方机械恢复(\d+)点生命/, (m) => ({ kind: "heal_race", race: "机械", n: +m[1] })],
  [/^使一个友方机械获得\+(\d+)\/\+(\d+)/, (m) => ({ kind: "buff_race_one", race: "机械", a: +m[1], h: +m[2] })],
  [/^使一个友方随从\+(\d+)生命/, (m) => ({ kind: "buff", a: 0, h: +m[1] })],
  [/^获得守卫/, () => ({ kind: "grant_self", kw: "守卫" })],
  [/^己方获得(\d+)点护甲/, (m) => ({ kind: "armor", n: +m[1] })],
  [/^额外获得(\d+)点护甲/, (m) => ({ kind: "armor", n: +m[1] })],
  [/^弃一张手牌/, () => ({ kind: "discard", n: 1 })],
  [/^本回合获得(\d+)点烬晶/, (m) => ({ kind: "crystal_gain", n: +m[1] })],
  [/^查看对手手牌/, () => ({ kind: "peek_all" })],
  [/^查看对手牌库顶一张牌/, () => ({ kind: "peek_deck" })],
  [/^弃掉其中费用最高的一张/, () => ({ kind: "discard_highest" })],
  [/^己方治疗量\+(\d+)/, (m) => ({ kind: "heal_bonus", n: +m[1] })],
  [/^维护代价：回合结束自身失(\d+)点生命/, (m) => ({ kind: "maint_self", n: +m[1] })],
];
const CN = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5 };
const SPECIAL = [
  [/^每回合限一次，付(\d+)点生命使一个友方随从获得守卫$/, (m) => ({ kind: "pay_grant", n: +m[1], kw: "守卫", once: true })],
  [/^查看对手一张手牌；若为随从，己方英雄获得(\d+)点护甲$/, (m) => ({ kind: "peek_armor", n: +m[1] })],
  [/^若本回合已打出三张牌，本牌不消耗烬晶$/, () => ({ kind: "free3" })],
  [/^本回合每打出一张牌，其费用减一（最多减(\d+)）$/, (m) => ({ kind: "discount_per_play", n: +m[1] })],
  [/^每当你恢复生命，抽一张牌（每回合一次）$/, () => ({ kind: "heal_draw_hook" })],
];
const COND = [
  [/^本回合已打出三张牌$/, () => ({ c: "played3" })],
  [/^场上已有三个及以上友方随从$/, () => ({ c: "board3" })],
  [/^场上有三个及以上友方亚人$/, () => ({ c: "race3", race: "亚人" })],
  [/^其满血$/, () => ({ c: "full" })],
  [/^其生命低于(\d+)$/, (m) => ({ c: "hp_below", n: +m[1] })],
  [/^己方英雄本回合未受伤$/, () => ({ c: "undamaged" })],
  [/^本回合无敌方法术$/, () => ({ c: "no_foe_spell" })],
  [/^本回合已献祭生命$/, () => ({ c: "sacrificed" })],
  [/^为随从$/, () => ({ c: "peek_minion" })],
  [/^为法术$/, () => ({ c: "peek_spell" })],
  [/^当前为第(\d+)回合及以后$/, (m) => ({ c: "turn_ge", n: +m[1] })],
];
export function evalCond(cond, s, target, b) {
  if (!cond) return true;
  const t = target && target.m;
  switch (cond.c) {
    case "played3": return s.played_this_turn >= 3;
    case "board3": return s.board.length >= 3;
    case "race3": return s.board.filter((m) => m.race === cond.race).length >= 3;
    case "full": return !!t && t.hp >= t.max_hp;
    case "hp_below": return !!t && t.hp < cond.n;
    case "undamaged": return !s.hero_damaged;
    case "no_foe_spell": return !b.foe_spell_played;
    case "sacrificed": return !!s.sacrificed;
    case "peek_minion": return b.peek_type === "随从";
    case "peek_spell": return b.peek_type === "法术";
    case "turn_ge": return b.turn >= cond.n;
    default: return false;
  }
}
const HOOKS = [
  [/^每当己方英雄恢复生命$/, "heal"],
  [/^此后每当你治疗$/, "heal"],
  [/^每当你恢复生命$/, "heal"],
  [/^每回合首次治疗时$/, "heal_first"],
  [/^每当你因效果弃牌$/, "discard"],
  [/^每当你发现一张牌$/, "discover"],
  [/^每当己方英雄受到伤害$/, "damaged"],
];
function matchPiece(p) {
  for (const [re, fn] of CLAUSES) { const m = re.exec(p); if (m) return fn(m); }
  return null;
}
export function parseEffect(text) {
  if (!text) return [];
  const out = [];
  for (let raw of String(text).split("；")) {
    raw = raw.trim().replace(/\s+/g, "");
    if (!raw || raw === "—") continue;
    let trigger = "play";
    const tm = /^(战吼|亡语|回合开始|回合结束|光环)[：:]/.exec(raw);
    if (tm) { trigger = { 战吼: "battlecry", 亡语: "deathrattle", 回合开始: "turn_start", 回合结束: "turn_end", 光环: "aura" }[tm[1]]; raw = raw.slice(tm[0].length); }
    let once = false;
    if (raw.startsWith("每回合限一次，")) { once = true; raw = raw.slice(7); }
    const sp = SPECIAL.find(([re]) => re.test(raw));
    if (sp) { out.push({ ...sp[1](sp[0].exec(raw)), trigger, once: once || undefined }); continue; }
    const pairs = [
      [/^若当前为第(\d+)回合及以后，额外抽一张牌$/, (m) => ({ kind: "draw", n: 1, cond: { c: "turn_ge", n: +m[1] } })],
      [/^若本回合已献祭生命，改为对所有敌方随从造成(\d+)点伤害$/, (m) => ({ kind: "dmg_all", n: +m[1], cond: { c: "sacrificed" } })],
      [/^维护代价：若无友方机械，本效果改为己方英雄失(\d+)点生命$/, (m) => ({ kind: "maintenance", n: +m[1] })],
      [/^复制一张己方手牌中的随从牌，复制品费用变为(\d+)$/, (m) => ({ kind: "copy_hand", n: +m[1] })],
      [/^从己方牌库顶展示一张牌，若为法术则加入手牌，否则放回$/, () => ({ kind: "reveal_top_spell" })],
      [/^若其满血则\+(\d+)攻击$/, (m) => ({ kind: "buff", a: +m[1], h: 0, cond: { c: "full" } })],
    ];
    const pr = pairs.find(([re]) => re.test(raw));
    if (pr) { out.push({ ...pr[1](pr[0].exec(raw)), trigger }); continue; }
    const pieces = raw.split(/[，,]|并(?=抽|使|获得|对|恢复|驱散)/).map((x) => x.trim()).filter(Boolean);
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      const hk = HOOKS.find(([re]) => re.test(p));
      if (hk && pieces[i + 1]) {
        const then = matchPiece(pieces[i + 1]) || { kind: "unparsed", text: pieces[i + 1] };
        out.push({ kind: "hook", on: hk[1], then, trigger, once: once || undefined });
        i++;
        continue;
      }
      if (p === "若下回合开始时它仍在场" && pieces[i + 1]) {
        const then = matchPiece(pieces[i + 1]);
        if (then) { out.push({ kind: "delayed_gate", then, trigger }); i++; continue; }
      }
      const gz = /^若(.+)则(.+)$/.exec(p);
      if (gz) {
        const cd = COND.find(([re]) => re.test(gz[1]));
        const then = matchPiece(gz[2]);
        if (cd && then) { out.push({ ...then, cond: cd[1](cd[0].exec(gz[1])), trigger }); continue; }
      }
      if (/^若/.test(p) && pieces[i + 1]) {
        const cd = COND.find(([re]) => re.test(p.slice(1)));
        const then = matchPiece(pieces[i + 1]);
        if (cd && then) { out.push({ ...then, cond: cd[1](cd[0].exec(p.slice(1))), trigger }); i++; continue; }
      }
      let hit = matchPiece(p);
      if (hit?.kind === "buff_self") hit.trigger = "turn_start";
      if (hit?.kind === "heal_hero_end") hit = { kind: "heal_hero", n: hit.n, trigger: "turn_end" };
      if (hit?.kind === "maint_self") hit = { kind: "hp_cost_self", n: hit.n, trigger: "turn_end" };
      out.push(hit ? { ...hit, trigger: hit.trigger || trigger, once: once || undefined } : { kind: "unparsed", text: p, trigger });
    }
  }
  return out;
}
export function effectCoverage(pack) {
  const core = pack.cards.cards.filter((c) => c.pool === "prototype_core");
  const ok = core.filter((c) => !parseEffect(c.effect_skeleton).some((x) => x.kind === "unparsed"));
  return { total: core.length, covered: ok.length, ratio: ok.length / core.length };
}

/* ---------- 战斗构建 ---------- */
function cardInst(pack, id, uid) {
  const c = pack.cards.cards.find((x) => x.card_id === id);
  if (!c) return null;
  return { uid, id, name: c.name, type: c.card_type, cost: c.cost, atk: c.attack || 0, hp: c.health || 0, max_hp: c.health || 0, race: c.race, rarity: c.rarity, keywords: [...(c.keywords || [])], clauses: parseEffect(c.effect_skeleton), text: c.effect_skeleton, flavor: c.flavor_text, attacks_left: 0, sick: true, barrier: false, reborn_used: false, upgraded: false };
}
function shuffled(state, pack, ids) {
  const pile = ids.map((id, i) => cardInst(pack, id, "u" + i + "-" + id)).filter(Boolean);
  for (let i = pile.length - 1; i > 0; i--) { const j = Math.floor(nextRandom(state, "battle_shuffle", pack.config) * (i + 1)); [pile[i], pile[j]] = [pile[j], pile[i]]; }
  return pile;
}
/* 真源缺口透明处理（relay 裁决②／24号§四.2）：开局牌组以 starting_points.starting_deck_card_ids 为准。
   上游 304 随从缺 attack/health、START-01 混 full-only 牌属 DSH 漏填。此处不做"静默"替卡：
   缺口牌以同牌型·同地区·最接近费用的 prototype 卡作"带标记的临时替身"，并写入 state.deck_gaps
   供 UI 显式展示「数据缺口·待DSH回填」，替身不耗 RNG 流、不虚构数值。纯原始牌组（半数为废牌）会
   阻断核心战斗体验，故保留带标记替身维持可玩，已登记看板待老板/DSH 裁定回填后移除。 */
function fnv(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function resolveDeck(ids, pack, regionId) {
  const byId = new Map(pack.cards.cards.map((c) => [c.card_id, c]));
  const usable = (c) => c && c.active_in?.includes("prototype") && (c.card_type !== "随从" || (c.attack != null && c.health != null));
  const pool = pack.cards.cards.filter(usable);
  const gaps = [];
  const out = ids.map((id, i) => {
    const c = byId.get(id);
    if (usable(c)) return id;
    const wantType = c?.card_type || "随从";
    const wantCost = c?.cost ?? 2;
    let cand = pool.filter((x) => x.card_type === wantType);
    if (!cand.length) cand = pool.filter((x) => x.card_type === "随从");
    const region = c?.region_id || regionId;
    const sameRegion = cand.filter((x) => x.region_id === region);
    if (sameRegion.length) cand = sameRegion;
    const dist = (x) => Math.abs((x.cost ?? 0) - wantCost);
    const minDist = Math.min(...cand.map(dist));
    const tier = cand.filter((x) => dist(x) === minDist);
    const pick = tier[fnv(id + ":" + i) % tier.length];
    if (pick && pick.card_id !== id) gaps.push({ original: id, original_name: c?.name || id, standin: pick.card_id, reason: !c ? "牌id缺失" : !c.active_in?.includes("prototype") ? "仅full版·原型未开放" : "随从缺attack/health" });
    return pick ? pick.card_id : id;
  });
  return { ids: out, gaps };
}
export function sanitizeDeck(ids, pack, regionId) { return resolveDeck(ids, pack, regionId).ids; }
export function deckGaps(ids, pack, regionId) { return resolveDeck(ids, pack, regionId).gaps; }
export function enemyForNode(pack, state, node) {
  const tier = node.node_type === "地区Boss" ? "boss" : node.node_type === "精英" ? "elite" : "normal";
  const e = pack.enemies.enemies.find((x) => x.region_id === state.region_id && (tier === "boss" ? x.tier === "地区Boss" : tier === "elite" ? x.tier === "地区精英" : x.tier === "普通")) ||
    pack.enemies.enemies.find((x) => x.region_id === state.region_id) || pack.enemies.enemies[0];
  return { ...e, tier };
}
export function buildBattle(state, pack, node) {
  const enemy = enemyForNode(pack, state, node);
  const d = pack.config.core_state_defaults;
  const force = pack.forces.forces.find((f) => f.region_id === state.region_id) || pack.forces.forces[0];
  const hero = pack.heroes.heroes.find((h) => h.force_id === force.force_id) || pack.heroes.heroes[0];
  // 敌方 hp band／牌组尺寸／随从数文档无源（relay⑥，13号 enemies_full 无此字段）：冻结原值，待老板批准入表，不自创新值。
  const hpBand = enemy.tier === "boss" ? [28, 36] : enemy.tier === "elite" ? [22, 28] : [16, 20];
  const ehp = hpBand[0] + Math.floor(nextRandom(state, "battle_shuffle", pack.config) * (hpBand[1] - hpBand[0] + 1));
  const proto = pack.cards.cards.filter((c) => c.active_in?.includes("prototype") && c.card_type !== "地标" && (c.card_type !== "随从" || (c.attack != null && c.health != null)));
  const pDeck = sanitizeDeck(state.deck, pack, state.region_id);
  const pById = new Map(pack.cards.cards.map((c) => [c.card_id, c]));
  const pMinions = pDeck.map((id) => pById.get(id)).filter((c) => c && c.card_type === "随从");
  const pMinionCosts = pMinions.map((c) => c.cost ?? 2);
  const pMax = pMinionCosts.length ? Math.max(...pMinionCosts) : 3;
  const tier = enemy.tier;
  const minionCap = Math.max(1, pMax + (tier === "boss" ? 0 : -1));
  const spellCap = Math.max(1, pMax + (tier === "boss" ? 0 : -1));
  const deckSize = tier === "boss" ? 12 : tier === "elite" ? 11 : 10;
  const targetMinions = tier === "boss" ? 7 : tier === "elite" ? 7 : 6;
  const regionCards = proto.filter((c) => c.region_id === state.region_id);
  const base = regionCards.length ? regionCards : proto;
  const wallOk = tier === "boss";
  const eMinions = base.filter((c) => c.card_type === "随从" && (c.cost ?? 0) <= minionCap && (wallOk || (c.health ?? 0) <= 3));
  const eSpells = base.filter((c) => c.card_type !== "随从" && (c.cost ?? 0) <= spellCap);
  const minionPool = eMinions.length ? eMinions : proto.filter((c) => c.card_type === "随从");
  const spellPool = eSpells.length ? eSpells : proto.filter((c) => c.card_type !== "随从");
  const eDeckIds = [];
  for (let i = 0; i < deckSize; i++) {
    const src = i < targetMinions ? minionPool : spellPool;
    const c = pickByStream(state, "battle_shuffle", src.length ? src : minionPool, pack.config);
    if (c) eDeckIds.push(c.card_id);
  }
  const mkSide = (heroObj, hp, deckIds, skill) => ({
    hero: { name: heroObj, hp, max_hp: hp, armor: 0, weapon: null },
    board: [], hand: [], deck_pile: shuffled(state, pack, deckIds), graveyard: [],
    crystal: 0, crystal_max: 0, overload_lock: 0, skill_used: false, skill,
    discounts: [], played_this_turn: 0, fatigue: 0, end_effects: [],
  });
  const covenant = pack.startingPoints.starting_points.find((s) => s.start_id === state.start_id);
  const pSkill = pack.heroes.heroes.find((h) => h.force_id === (covenant?.covenant_force_id || force.force_id)) || hero;
  const battle = {
    node_id: node.node_id, tier: enemy.tier, enemy, turn: 0, phase: 1, log: [], over: null,
    board_limit: d.board_limit ?? 7,
    env: buildRiskPreview(state, pack, node.node_id),
    sides: [
      mkSide("无名旅人", state.hero_hp, sanitizeDeck(state.deck, pack, state.region_id), { name: pSkill.base_skill.name, clauses: parseEffect(pSkill.base_skill.effect.replace(/^消耗\d+点热晶[：:]/, "")), upgraded: false }),
      mkSide(enemy.display_name || enemy.name, ehp, eDeckIds, { name: hero.base_skill.name, clauses: parseEffect(hero.base_skill.effect.replace(/^消耗\d+点热晶[：:]/, "")), upgraded: false }),
    ],
    pending_effects: [],
  };
  battle.sides[0].hand = battle.sides[0].deck_pile.splice(0, d.first_player_draw);
  battle.sides[1].hand = battle.sides[1].deck_pile.splice(0, d.second_player_draw);
  battle.sides[1].hand.push({ uid: "coin", id: "COIN", name: "预付热票", type: "法术", cost: 0, atk: 0, hp: 0, keywords: [], clauses: [{ kind: "crystal_gain", n: 1, trigger: "play" }], text: "本回合获得一点临时烬晶", rarity: "普通", attacks_left: 0, sick: true });
  for (const m of [...battle.sides[0].deck_pile, ...battle.sides[0].hand]) applyUpgrades(m, state);
  startTurn(battle, 0, state, pack);
  return battle;
}

/* ---------- 回合与子句结算 ---------- */
function log(b, msg) { b.log.push(`T${b.turn} ${msg}`); if (b.log.length > 240) b.log.shift(); }
function draw(b, si, n, state, pack) {
  const s = b.sides[si];
  for (let i = 0; i < n; i++) {
    if (!s.deck_pile.length) { s.fatigue++; s.hero.hp -= s.fatigue; s.hero_damaged = true; log(b, `${s.hero.name} 牌库抽空，疲劳 ${s.fatigue}`); continue; }
    if (s.hand.length >= pack.config.core_state_defaults.hand_limit) { const burn = s.deck_pile.shift(); s.graveyard.push(burn); log(b, `${s.hero.name} 手牌满，烧掉 ${burn.name}`); continue; }
    s.hand.push(s.deck_pile.shift());
  }
}
export function startTurn(b, si, state, pack) {
  const s = b.sides[si];
  if (si === 0) b.turn++;
  s.crystal_max = Math.min(pack.config.core_state_defaults.crystal_max, b.turn);
  s.crystal = Math.max(0, s.crystal_max - s.overload_lock);
  s.overload_lock = 0; s.skill_used = false; s.played_this_turn = 0; s.discounts = []; s.heal_draw_used = false; s.once_used = [];
  if (s.delayed_hp) { s.hero.hp -= s.delayed_hp; log(b, `${s.hero.name} 延迟代价 ${s.delayed_hp}`); s.delayed_hp = 0; }
  for (const dh of s.delayed_heals || []) { const m = s.board.find((x) => x.uid === dh.uid); if (m) m.hp = Math.min(m.max_hp, m.hp + dh.n); }
  s.delayed_heals = [];
  for (const dg of s.delayed_gates || []) { const m = s.board.find((x) => x.uid === dg.uid); if (m) resolveClause(b, si, dg.then, { side: si, m }, state, pack, m); }
  s.delayed_gates = [];
  s.hero_damaged = false;
  if (si === 0) b.foe_spell_played = false;
  for (const m of s.board) { m.attacks_left = m.keywords.includes("连攻") ? 2 : 1; m.sick = false; }
  draw(b, si, 1, state, pack);
  for (const m of s.board) for (const c of m.clauses) if (c.trigger === "turn_start") resolveClause(b, si, c, null, state, pack, m);
  if (si === 0 && b.env.region_env.includes("时刻表") && s.played_prev >= 3) { draw(b, si, 1, state, pack); s.discounts.push({ type: null, n: 1 }); }
  s.played_prev = 0;
  checkEnd(b, state, pack);
}
function spellBonus(s, src) { return src && src.type === "法术" ? (s.spell_dmg || 0) : 0; }
function healHero(s, n) { s.hero.hp = Math.min(s.hero.max_hp, s.hero.hp + n + (s.heal_bonus || 0)); }
function fireHooks(b, si, on, state, pack) {
  const s = b.sides[si];
  for (const h of s.hooks || []) {
    if (h.on !== on && !(on === "heal" && h.on === "heal_first")) continue;
    if (h.on === "heal_first") { (s.once_used ||= []); if (s.once_used.includes("heal_first")) continue; s.once_used.push("heal_first"); }
    resolveClause(b, si, h.then, null, state, pack, null);
  }
}
function damageMinion(b, si, m, n, src, state, pack) {
  if (m.barrier) { m.barrier = false; log(b, `${m.name} 结界抵挡一次伤害`); return; }
  m.hp -= n;
  if (src && src.keywords?.includes("吸血")) healHero(b.sides[si], n);
  if (src && src.keywords?.includes("剧毒") && n > 0) m.hp = 0;
  if (m.hp <= 0) killMinion(b, si, m, state, pack);
}
function killMinion(b, si, m, state, pack) {
  const s = b.sides[si];
  s.board = s.board.filter((x) => x !== m);
  s.graveyard.push(m);
  log(b, `${m.name} 离场`);
  for (const c of m.clauses) if (c.trigger === "deathrattle") resolveClause(b, si, c, null, state, pack, m);
  if (m.keywords.includes("复生") && !m.reborn_used) { m.reborn_used = true; m.hp = 1; m.sick = true; s.board.push(m); log(b, `${m.name} 复生`); }
}
export function resolveClause(b, si, c, target, state, pack, src) {
  const s = b.sides[si], foe = b.sides[1 - si];
  if (c.once) { (s.once_used ||= []); const key = c.kind + (c.kw || ""); if (s.once_used.includes(key)) return; s.once_used.push(key); }
  if (!evalCond(c.cond, s, target, b)) return;
  switch (c.kind) {
    case "draw": draw(b, si, c.n, state, pack); break;
    case "crystal_gain": s.crystal += c.n; break;
    case "armor": s.hero.armor += c.n; break;
    case "heal_hero": healHero(s, c.n); if (s.heal_draw && !s.heal_draw_used) { s.heal_draw_used = true; draw(b, si, 1, state, pack); } fireHooks(b, si, "heal", state, pack); break;
    case "heal_all": for (const m of s.board) m.hp = Math.min(m.max_hp, m.hp + c.n); fireHooks(b, si, "heal", state, pack); break;
    case "heal_minion": { const t = target && target.side === si ? target.m : s.board[0]; if (t) t.hp = Math.min(t.max_hp, t.hp + c.n); fireHooks(b, si, "heal", state, pack); break; }
    case "dmg_minion": { const t = target && target.side !== si ? target.m : foe.board[0]; if (t) damageMinion(b, 1 - si, t, c.n + spellBonus(s, src), src, state, pack); break; }
    case "dmg_all": for (const m of [...foe.board]) damageMinion(b, 1 - si, m, c.n + spellBonus(s, src), src, state, pack); break;
    case "dmg_hero": foe.hero.hp -= c.n + spellBonus(s, src); foe.hero_damaged = true; fireHooks(b, 1 - si, "damaged", state, pack); break;
    case "buff": { const t = target && target.side === si ? target.m : s.board[0]; if (t) { t.atk += c.a; t.hp += c.h; t.max_hp += c.h; } break; }
    case "buff_self": if (src) { src.atk += c.a; src.hp += c.h; src.max_hp += c.h; } break;
    case "silence": { const t = target && target.side !== si ? target.m : foe.board[0]; if (t) { t.keywords = []; t.clauses = []; t.barrier = false; } break; }
    case "mark": { const t = target && target.side !== si ? target.m : foe.board[0]; if (t) t.marked = true; break; }
    case "dispel": { const t = target ? target.m : s.board[0]; if (t) { t.marked = false; } break; }
    case "peek": b.peek = foe.hand[0] ? foe.hand[0].name : null; b.peek_type = foe.hand[0] ? foe.hand[0].type : null; break;
    case "heal_draw_hook": s.heal_draw = true; break;
    case "discard": for (let i = 0; i < c.n && s.hand.length; i++) s.graveyard.push(s.hand.pop()); fireHooks(b, si, "discard", state, pack); break;
    case "sacrifice_mech": { const t = s.board.find((m) => m.race === "机械"); if (t) killMinion(b, si, t, state, pack); break; }
    case "buff_others_h": for (const m of s.board) if (m !== src) { m.hp += c.h; m.max_hp += c.h; } break;
    case "summon_n": for (let i = 0; i < c.n && s.board.length < 7; i++) s.board.push({ uid: "tk" + b.turn + "-" + i + "-" + si, id: "TOKEN", name: c.name, type: "随从", cost: 1, atk: c.a, hp: c.h, max_hp: c.h, race: "人类", rarity: "普通", keywords: [], clauses: [], text: "", attacks_left: 0, sick: true }); break;
    case "delayed_hp": s.delayed_hp = (s.delayed_hp || 0) + c.n; break;
    case "pay_grant": { s.hero.hp -= c.n; s.sacrificed = true; const t = target && target.side === si ? target.m : s.board[0]; if (t && !t.keywords.includes(c.kw)) t.keywords.push(c.kw); break; }
    case "peek_armor": { const top = foe.hand[0]; b.peek = top ? top.name : null; b.peek_type = top ? top.type : null; if (top && top.type === "随从") s.hero.armor += c.n; break; }
    case "delayed_heal": { const t = target && target.side === si ? target.m : s.board[0]; if (t) (s.delayed_heals ||= []).push({ uid: t.uid, n: c.n }); break; }
    case "copy_stats": { const from = target && target.side === si ? target.m : s.board[0]; const to = s.board.find((m) => m !== from); if (from && to) { to.atk = from.atk; to.hp = from.hp; to.max_hp = from.max_hp; to.keywords = [...new Set([...to.keywords, ...from.keywords])]; } break; }
    case "copy_enemy_spell": { const sp = foe.hand.find((x) => x.type === "法术"); if (sp && s.hand.length < 10) { const cp = { ...sp, uid: "cp" + b.turn + si, cost: sp.cost + c.n, clauses: sp.clauses.map((x) => ({ ...x })) }; s.hand.push(cp); } break; }
    case "reflect": s.reflect = true; break;
    case "copy_hand": { const m = s.hand.find((x) => x.type === "随从"); if (m && s.hand.length < 10) s.hand.push({ ...m, uid: "ch" + b.turn + si, cost: c.n ?? 2, clauses: m.clauses.map((x) => ({ ...x })) }); break; }
    case "maintenance": if (!s.board.some((m) => m.race === "机械")) s.hero.hp -= c.n || 1; break;
    case "mark_buff": s.mark_buff = c.n; break;
    case "draw_gate": if (b.turn >= c.n) draw(b, si, 1, state, pack); break;
    case "spell_tax_hook": s.spell_tax = 1; break;
    case "spell_dmg": s.spell_dmg = (s.spell_dmg || 0) + c.n; break;
    case "sac_dmg": if (s.sacrificed) for (const m of [...foe.board]) damageMinion(b, 1 - si, m, c.n, src, state, pack); break;
    case "buff_random": { const t = s.board[Math.floor(nextRandom(state, "battle_shuffle", pack.config) * s.board.length)]; if (t) { t.atk += c.a; t.hp += c.h; t.max_hp += c.h; } break; }
    case "buff_race_all": for (const m of s.board) if (m.race === c.race) { m.atk += c.a; m.hp += c.h; m.max_hp += c.h; } break;
    case "buff_race_h": for (const m of s.board) if (m.race === c.race) { m.hp += c.h; m.max_hp += c.h; } break;
    case "grant_race_buff": for (const m of s.board) if (m.race === c.race) { if (!m.keywords.includes(c.kw)) m.keywords.push(c.kw); m.atk += c.a; } break;
    case "heal_race": { const t = s.board.find((m) => m.race === c.race); if (t) t.hp = Math.min(t.max_hp, t.hp + c.n); fireHooks(b, si, "heal", state, pack); break; }
    case "buff_race_one": { const t = s.board.find((m) => m.race === c.race); if (t) { t.atk += c.a; t.hp += c.h; t.max_hp += c.h; } break; }
    case "grant_self": if (src && !src.keywords.includes(c.kw)) src.keywords.push(c.kw); break;
    case "peek_all": b.peek = foe.hand.map((x) => x.name).join("、") || "（空）"; b.peek_type = foe.hand[0] ? foe.hand[0].type : null; break;
    case "peek_deck": b.peek = foe.deck_pile[0] ? foe.deck_pile[0].name : "（空）"; b.peek_type = foe.deck_pile[0] ? foe.deck_pile[0].type : null; break;
    case "discard_highest": { if (foe.hand.length) { const i2 = foe.hand.reduce((bi, x, i3, arr) => (x.cost > arr[bi].cost ? i3 : bi), 0); foe.graveyard.push(foe.hand.splice(i2, 1)[0]); } break; }
    case "reveal_top_spell": { const top = s.deck_pile[0]; if (top && top.type === "法术" && s.hand.length < 10) { s.hand.push(s.deck_pile.shift()); log(b, `展示 ${top.name} 并加入手牌`); } else if (top) log(b, `展示 ${top.name}，放回`); break; }
    case "heal_bonus": s.heal_bonus = (s.heal_bonus || 0) + c.n; break;
    case "hp_cost_self": if (src) { src.hp -= c.n; if (src.hp <= 0) killMinion(b, si, src, state, pack); } break;
    case "delayed_gate": { const uid = (target && target.m && target.m.uid) || (src && src.uid); if (uid) (s.delayed_gates ||= []).push({ uid, then: c.then }); break; }
    case "hook": (s.hooks ||= []).push(c); break;
    case "buff_all": for (const m of s.board) { m.atk += c.a; m.hp += c.h; m.max_hp += c.h; } break;
    case "buff_race": for (const m of s.board) if (m.race === c.race && m !== src) { m.atk += c.a; m.hp += c.h; m.max_hp += c.h; } break;
    case "grant": { const t = target && target.side === si ? target.m : s.board[0]; if (t && !t.keywords.includes(c.kw)) t.keywords.push(c.kw); if (c.kw === "结界" && t) t.barrier = true; break; }
    case "freeze": { const t = target && target.side !== si ? target.m : foe.board[0]; if (t) t.attacks_left = 0; break; }
    case "freeze_all": for (const m of foe.board) m.attacks_left = 0; break;
    case "cost_next": s.discounts.push({ type: c.type, n: c.n }); break;
    case "overload": s.overload_lock += c.n; break;
    case "hp_cost": s.hero.hp -= c.n; s.sacrificed = true; break;
    case "summon": if (s.board.length < pack.config.core_state_defaults.board_limit) s.board.push({ uid: "tok" + Math.floor(nextRandom(state, "battle_shuffle", pack.config) * 1e6), id: "TOKEN", name: "零件", type: "随从", cost: 1, atk: c.a, hp: c.h, max_hp: c.h, race: "机械", rarity: "普通", keywords: [], clauses: [], text: "", attacks_left: 0, sick: true }); break;
    case "discover": b.discover = { side: si, race: c.race }; fireHooks(b, si, "discover", state, pack); break;
    default: break;
  }
}
export function cardCost(b, si, card) {
  const s = b.sides[si];
  let cost = card.cost;
  const d = s.discounts.find((x) => !x.type || x.type === card.type);
  if (d) cost = Math.max(0, cost - d.n);
  for (const c of card.clauses || []) {
    if (c.kind === "free3" && s.played_this_turn >= 3) cost = 0;
    if (c.kind === "discount_per_play") cost = Math.max(0, cost - Math.min(c.n, s.played_this_turn));
  }
  return cost;
}
export function canPlay(b, si, idx) {
  const s = b.sides[si], card = s.hand[idx];
  if (!card) return { ok: false, why: "无此牌" };
  if (cardCost(b, si, card) > s.crystal) return { ok: false, why: "烬晶不足" };
  if (card.type === "随从" && s.board.length >= b_board_limit(b)) return { ok: false, why: "站场已满" };
  return { ok: true };
}
function b_board_limit(b) { return b.board_limit ?? 7; } // 11号§十一.1 站场上限 7，读 cfg.core_state_defaults.board_limit（buildBattle 注入）
export function playCard(b, si, idx, target, state, pack) {
  const chk = canPlay(b, si, idx);
  if (!chk.ok) return chk;
  const s = b.sides[si], card = s.hand[idx];
  const cost = cardCost(b, si, card);
  const di = s.discounts.findIndex((x) => !x.type || x.type === card.type);
  if (di >= 0 && cost < card.cost) s.discounts.splice(di, 1);
  s.crystal -= cost;
  s.hand.splice(idx, 1);
  s.played_this_turn++; s.played_prev = (s.played_prev || 0) + 1;
  log(b, `${s.hero.name} 打出 ${card.name}（${cost} 晶）`);
  if (card.type === "法术" && s.spell_tax) s.hero.hp -= s.spell_tax;
  if (card.type === "法术" && si === 1) b.foe_spell_played = true;
  const reflected = si === 1 && b.sides[0].reflect && card.type === "法术";
  if (reflected) { b.sides[0].reflect = false; log(b, "法术被反射回施放者"); }
  const rsi = reflected ? 0 : si;
  if (card.type === "随从") {
    card.sick = !(card.keywords.includes("疾行") || card.keywords.includes("冲锋"));
    card.attacks_left = card.sick ? 0 : (card.keywords.includes("连攻") ? 2 : 1);
    if (card.keywords.includes("结界")) card.barrier = true;
    s.board.push(card);
    for (const c of card.clauses) if (c.trigger === "battlecry" || c.trigger === "play") resolveClause(b, rsi, c, target, state, pack, card);
  } else if (card.type === "装备") {
    if (card.atk > 0) s.hero.weapon = { atk: card.atk, durability: card.hp || 2, name: card.name };
    else s.hero.armor += card.hp || 2;
    for (const c of card.clauses) if (c.trigger === "play") resolveClause(b, si, c, target, state, pack, card);
  } else if (card.type === "地标") {
    card.sick = true; card.attacks_left = 0;
    s.board.push(card);
    for (const c of card.clauses) if (c.trigger === "play" || c.trigger === "battlecry") resolveClause(b, si, c, target, state, pack, card);
  } else {
    for (const c of card.clauses) {
      if (c.trigger === "play" || c.trigger === "battlecry") resolveClause(b, rsi, c, target, state, pack, card);
      else if (c.trigger === "turn_end") s.end_effects.push(c);
    }
    s.graveyard.push(card);
  }
  checkPhase(b, state, pack);
  checkEnd(b, state, pack);
  return { ok: true };
}
export function canAttack(b, si, m) {
  if (m.type === "地标") return { ok: false, why: "地标不能攻击" };
  if (m.sick) return { ok: false, why: "当回合打出不能攻击" };
  if (m.attacks_left <= 0) return { ok: false, why: "本回合已攻击" };
  return { ok: true };
}
export function attackTargets(b, si) {
  const foe = b.sides[1 - si];
  const guards = foe.board.filter((m) => m.keywords.includes("守卫") && m.type !== "地标");
  const pool = guards.length ? guards : foe.board.filter((m) => !m.keywords.includes("潜行") || m.attacked_once);
  return { minions: pool, hero: guards.length === 0 };
}
export function doAttack(b, si, m, target, state, pack) {
  const chk = canAttack(b, si, m);
  if (!chk.ok) return chk;
  const foe = b.sides[1 - si];
  const tg = attackTargets(b, si);
  if (target === "hero" && !tg.hero) return { ok: false, why: "必须先攻击守卫" };
  if (target !== "hero" && !tg.minions.includes(target)) return { ok: false, why: "不可选目标" };
  m.attacks_left--; m.attacked_once = true;
  if (target !== "hero" && target.marked && b.sides[si].mark_buff) { m.atk += b.sides[si].mark_buff; b.sides[si].mark_buff = 0; }
  if (target === "hero") {
    const dmg = m.atk;
    if (foe.hero.armor > 0) { const ab = Math.min(foe.hero.armor, dmg); foe.hero.armor -= ab; foe.hero.hp -= dmg - ab; } else foe.hero.hp -= dmg;
    if (m.keywords.includes("吸血")) healHero(b.sides[si], dmg);
    foe.hero_damaged = true; fireHooks(b, 1 - si, "damaged", state, pack);
    log(b, `${m.name} 攻击 ${foe.hero.name} ${dmg}`);
    if (foe.hero.weapon) { m.hp -= foe.hero.weapon.atk; foe.hero.weapon.durability--; if (foe.hero.weapon.durability <= 0) foe.hero.weapon = null; if (m.hp <= 0) killMinion(b, si, m, state, pack); }
  } else {
    log(b, `${m.name} 攻击 ${target.name}`);
    damageMinion(b, 1 - si, target, m.atk, m, state, pack);
    if (target.hp > 0 || target.keywords.includes("复生")) damageMinion(b, si, m, target.atk, target, state, pack);
    else if (target.atk > 0) damageMinion(b, si, m, target.atk, target, state, pack);
  }
  checkPhase(b, state, pack);
  checkEnd(b, state, pack);
  return { ok: true };
}
export function useSkill(b, si, target, state, pack) {
  const s = b.sides[si];
  const cost = pack.config.core_state_defaults.hero_skill_cost;
  if (s.skill_used) return { ok: false, why: "本回合已发动" };
  if (s.crystal < cost) return { ok: false, why: "烬晶不足" };
  s.crystal -= cost; s.skill_used = true;
  log(b, `${s.hero.name} 发动技能「${s.skill.name}」`);
  for (const c of s.skill.clauses) resolveClause(b, si, c, target, state, pack, null);
  checkEnd(b, state, pack);
  return { ok: true };
}
function checkPhase(b, state, pack) {
  if (b.tier !== "boss" || b.phase !== 1) return;
  const e = b.sides[1];
  if (e.hero.hp <= e.hero.max_hp / 2) {
    b.phase = 2;
    const hero = pack.heroes.heroes.find((h) => h.force_id === (pack.forces.forces.find((f) => f.region_id === state.region_id) || {}).force_id);
    if (hero?.upgrade_skill) e.skill = { name: hero.upgrade_skill.name, clauses: parseEffect(hero.upgrade_skill.effect.replace(/^升级后[：:]/, "")), upgraded: true };
    for (let i = 0; i < 2; i++) {
      const c = pickByStream(state, "battle_shuffle", pack.cards.cards.filter((x) => x.region_id === state.region_id && x.cost <= 2 && x.card_type === "随从"), pack.config);
      if (c && e.board.length < 7) { const inst = cardInst(pack, c.card_id, "ph" + i); inst.sick = false; inst.attacks_left = 1; e.board.push(inst); }
    }
    log(b, `阶段转换 · ${e.hero.name} 换技能并召援军`);
  }
}
function checkEnd(b, state, pack) {
  if (b.over) return;
  if (b.sides[1].hero.hp <= 0) b.over = "win";
  else if (b.sides[0].hero.hp <= 0) b.over = "lose";
}
export function endTurn(b, state, pack) {
  if (b.over) return;
  const s = b.sides[0];
  while (s.hand.length > pack.config.core_state_defaults.hand_limit) s.graveyard.push(s.hand.pop());
  for (const m of s.board) for (const c of m.clauses) if (c.trigger === "turn_end") resolveClause(b, 0, c, null, state, pack, m);
  for (const c of s.end_effects) resolveClause(b, 0, c, null, state, pack, null);
  s.end_effects = [];
  enemyTurn(b, state, pack);
  if (!b.over) startTurn(b, 0, state, pack);
}
function enemyTurn(b, state, pack) {
  const si = 1, s = b.sides[si], foe = b.sides[0];
  startTurn(b, si, state, pack);
  if (b.over) return;
  let guard = 0;
  while (guard++ < 12) {
    const idx = s.hand.map((c, i) => ({ c, i })).filter((x) => canPlay(b, si, x.i).ok && x.c.type !== "地标")
      .sort((a, b2) => b2.c.cost - a.c.cost)[0];
    if (!idx) break;
    const tgt = idx.c.clauses.some((c) => ["dmg_minion", "freeze", "buff", "grant", "heal_minion"].includes(c.kind))
      ? (foe.board[0] ? { side: 0, m: foe.board[0] } : (s.board[0] ? { side: 1, m: s.board[0] } : null)) : null;
    playCard(b, si, idx.i, tgt, state, pack);
    if (b.over) return;
  }
  if (!s.skill_used && s.crystal >= pack.config.core_state_defaults.hero_skill_cost && s.skill.clauses.some((c) => ["draw", "armor", "heal_hero"].includes(c.kind))) useSkill(b, si, null, state, pack);
  for (const m of [...s.board]) {
    if (b.over) return;
    if (!canAttack(b, si, m).ok) continue;
    const tg = attackTargets(b, si);
    const killable = tg.minions.filter((t) => t.hp <= m.atk).sort((a, b2) => b2.atk - a.atk)[0];
    const threat = tg.minions.sort((a, b2) => b2.atk - a.atk)[0];
    if (killable) doAttack(b, si, m, killable, state, pack);
    else if (tg.hero && (s.board.length >= foe.board.length || !threat)) doAttack(b, si, m, "hero", state, pack);
    else if (threat && threat.atk >= 4) doAttack(b, si, m, threat, state, pack);
    else if (tg.hero) doAttack(b, si, m, "hero", state, pack);
  }
  while (s.hand.length > pack.config.core_state_defaults.hand_limit) s.graveyard.push(s.hand.pop());
  checkEnd(b, state, pack);
}

/* ---------- 战斗收束与奖励 ---------- */
export function settleBattle(state, pack, b) {
  // relay①／v2§9.8＋11号§三.7：先判胜负。热票/补给/三选一/声望仅"战斗胜利结算"；
  // 战败/投降零胜利收益（手记由调用层 finishRun 记录剩余生命+死因+跨局提示）。
  if (b.over !== "win") {
    state.hero_hp = Math.max(1, b.sides[0].hero.hp); // hp 钳制下限文档留白，暂保留 1，待老板裁决，不扩散
    return { tickets: 0, relic: null, rewardTier: b.tier, win: false };
  }
  const econ = pack.config.econ_profiles[pack.config.econ_profile] || pack.config.econ_profiles.A_v2;
  const range = econ.battle_income[b.tier] || econ.battle_income.normal;
  // 热票 roll 借用 reward_card_choice 流：11号§九明文五流无收入流，归属留白待老板；冻结现状不扩散，VSC 权威结算就位后改调。
  const tickets = range[0] + Math.floor(nextRandom(state, "reward_card_choice", pack.config) * (range[1] - range[0] + 1));
  state.heat_ticket += tickets;
  state.hero_hp = Math.max(1, b.sides[0].hero.hp); // hp 钳制下限文档留白，待老板裁决
  const out = { tickets, relic: null, rewardTier: b.tier, win: true };
  if (b.tier !== "normal") out.relic = pickByStream(state, "reward_card_choice", pack.relics.relics.filter((r) => !state.relics.includes(r.relic_id)), pack.config);
  return out;
}
export function rewardChoices(state, pack, tier) {
  const covenant = pack.startingPoints.starting_points.find((s) => s.start_id === state.start_id);
  const fid = covenant?.covenant_force_id;
  const pool = pack.cards.cards.filter((c) => c.active_in?.includes("prototype") && c.card_type !== "地标");
  const weight = (c) => {
    // 奖励稀有度倍率文档无源（relay⑥）：冻结原值，待老板批准入表（derived/battle_tuning_pending.json），不自创新值。
    let w = RARITY_W[c.rarity] || 1;
    if (tier === "elite" && RARITY_ORDER.indexOf(c.rarity) >= 1) w *= 2;
    if (tier === "boss") w = c.rarity === "传说" ? 8 : 1;
    if (c.force_id === fid) w *= 2;
    if (c.region_id === state.region_id) w *= 1.5;
    return w;
  };
  const picks = [];
  const bag = pool.filter((c) => !state.deck.includes(c.card_id) || c.copy_limit > 1);
  for (let i = 0; i < 3 && bag.length; i++) {
    const total = bag.reduce((s2, c) => s2 + weight(c), 0);
    let r = nextRandom(state, "reward_card_choice", pack.config) * total;
    let idx = 0;
    for (; idx < bag.length - 1; idx++) { r -= weight(bag[idx]); if (r <= 0) break; }
    picks.push(bag.splice(idx, 1)[0]);
  }
  return picks.map((c) => ({ card: c, hint: fitHint(state, pack, c) }));
}
export function fitHint(state, pack, c) {
  const costs = state.deck.map((id) => pack.cards.cards.find((x) => x.card_id === id)?.cost || 0);
  const hints = [];
  if (!costs.includes(c.cost)) hints.push(`补 ${c.cost} 费曲线`);
  const races = state.deck.map((id) => pack.cards.cards.find((x) => x.card_id === id)?.race);
  if (c.race && races.filter((r) => r === c.race).length >= 2) hints.push(`${c.race}联动`);
  if (c.keywords?.length) hints.push(c.keywords[0] + "体系");
  return hints.slice(0, 2).join(" · ") || "曲线均衡";
}
export function shopStock(state, pack) {
  const econ = pack.config.econ_profiles[pack.config.econ_profile] || pack.config.econ_profiles.A_v2;
  const rep = repTier(state, pack, covenantForce(state, pack));
  const disc = rep === "盟友" ? econ.reputation_discount.max : rep === "友善" ? econ.reputation_discount.min : 0;
  const pool = pack.cards.cards.filter((c) => c.active_in?.includes("prototype"));
  const cards = [];
  for (let i = 0; i < 5; i++) {
    const c = pickByStream(state, "shop_stock", pool, pack.config);
    if (c && !cards.some((x) => x.card.card_id === c.card_id)) cards.push({ card: c, price: Math.round(econ.card_prices[c.rarity] * (1 - disc)) });
  }
  const relics = [];
  for (let i = 0; i < 2; i++) {
    const r = pickByStream(state, "shop_stock", pack.relics.relics.filter((x) => !state.relics.includes(x.relic_id)), pack.config);
    if (r && !relics.some((x) => x.relic.relic_id === r.relic_id)) relics.push({ relic: r, price: Math.round(econ.relic_price * (1 - disc)) });
  }
  const deleteCost = econ.delete_base_cost + econ.delete_increment * (state.delete_count || 0);
  return { cards, relics, deleteCost, supplyPrice: econ.event_thresholds.tier_light, discount: disc };
}
export function covenantForce(state, pack) {
  return pack.startingPoints.starting_points.find((s) => s.start_id === state.start_id)?.covenant_force_id || "force-01";
}
export function repTier(state, pack, fid) {
  const v = state.reputation[fid] || 0;
  return (pack.config.reputation_tiers.find((t) => v >= t.min && v <= t.max) || {}).tier || "中立";
}
export function restHeal(state, pack) {
  // relay③／11号§三 L35 黑锚：上限=cfg.hero_hp+出发地 hero_hp_delta（START-03 为 25），恢复量=实际上限×rest_heal_ratio。
  const d = pack.config.core_state_defaults;
  const sp = pack.startingPoints.starting_points.find((s) => s.start_id === state.start_id);
  const cap = (d.hero_hp ?? 30) + (sp?.hero_hp_delta ?? 0);
  const amount = Math.round(cap * d.rest_heal_ratio);
  state.hero_hp = Math.min(cap, state.hero_hp + amount);
  return amount;
}
export function upgradeCard(state, pack, idx) {
  // relay④／11号§11.5：工坊升级每局限一次。
  if ((state.upgrade_used || 0) >= 1) return false;
  const id = state.deck[idx];
  const c = pack.cards.cards.find((x) => x.card_id === id);
  if (!c) return false;
  state.upgraded ||= {};
  state.upgraded[id] = (state.upgraded[id] || 0) + 1;
  state.upgrade_used = (state.upgrade_used || 0) + 1;
  return true;
}
export function applyUpgrades(inst, state) {
  const n = state.upgraded?.[inst.id] || 0;
  if (n > 0) { inst.atk += n; inst.hp += n; inst.max_hp += n; inst.upgraded = true; inst.name += "＋"; }
  return inst;
}

/* ---------- 任务 ---------- */
export function questBoard(state, pack) {
  const main = pack.quests.quests.filter((q) => q.act === state.act);
  const side = pack.quests.side_quests.filter((q) => (q.act === state.act || q.act === "1-3") && (!q.region_id || q.region_id === state.region_id));
  return [...main, ...side].map((q) => ({ ...q, status: state.quests[q.quest_id] || "未发现" }));
}
export function acceptQuest(state, pack, qid) { return transitionQuest(qid, "已接取", state, pack); }
export function progressQuests(state, pack, nodeId) {
  const done = [];
  for (const q of [...pack.quests.quests, ...pack.quests.side_quests]) {
    const st = state.quests[q.quest_id];
    if (st === "已接取" && q.map_node_ref === nodeId) { transitionQuest(q.quest_id, "进行中", state, pack); transitionQuest(q.quest_id, "待交付", state, pack); done.push(q); }
  }
  return done;
}
export function turnInQuest(state, pack, qid) {
  const q = [...pack.quests.quests, ...pack.quests.side_quests].find((x) => x.quest_id === qid);
  if (!q || state.quests[qid] !== "待交付") return null;
  transitionQuest(qid, "已完成", state, pack);
  const out = { tickets: 0, rep: 0, card: null };
  const rm = /声望[＋+](\d+)/.exec(q.reward || "");
  if (rm) { out.rep = +rm[1]; const fid = covenantForce(state, pack); state.reputation[fid] = (state.reputation[fid] || 0) + out.rep; }
  const cm = /卡「([^」]+)」/.exec(q.reward || "");
  if (cm) { const c = pack.cards.cards.find((x) => x.name === cm[1]); if (c) { out.card = c; state.deck.push(c.card_id); } }
  if (!rm && !cm) { out.tickets = pack.config.econ_profiles[pack.config.econ_profile].event_reward_medium; state.heat_ticket += out.tickets; }
  return out;
}

/* ---------- 结局与手记 ---------- */
/* relay⑤／11号§十二＋24号§一：结局正文归 DSH，代码不硬编码叙事；改读 branches.json（world_consequence/final_action）。
   第一阶段按 24号开关约定读 derived/runtime_features.json 的 enable_four_endings=false 过滤，且 branches.endings
   active_in=["full"]，原型档（prototype）自然不渲染结局界面/终局 Boss。真源 config 默认 true 不改。 */
export function endingOptions(pack, state, override = null, mode = "prototype") {
  const enable = override?.enable_four_endings ?? pack.config.features.enable_four_endings;
  if (!enable) return [];
  return (pack.branches?.endings || [])
    .filter((e) => (e.active_in || []).includes(mode))
    .map((e) => ({ id: e.ending_id, name: e.name, action: e.final_action, consequence: e.world_consequence }));
}
export function evaluateEnding(state, pack, choiceId, override = null, mode = "prototype") {
  const e = endingOptions(pack, state, override, mode).find((x) => x.id === choiceId);
  if (!e) return null;
  const questsDone = Object.values(state.quests).filter((s) => s === "已完成").length;
  return { ...e, questsDone, steps: state.steps || 0, seed: state.seed };
}
export function journalPush(record) {
  if (typeof localStorage === "undefined") return;
  const key = "jy_journal_v1";
  const list = JSON.parse(localStorage.getItem(key) || "[]");
  list.unshift(record);
  localStorage.setItem(key, JSON.stringify(list.slice(0, 60)));
}
export function journalRead() {
  if (typeof localStorage === "undefined") return [];
  return JSON.parse(localStorage.getItem("jy_journal_v1") || "[]");
}

/* ---------- 自测 ---------- */
const isMain = typeof process !== "undefined" && process.argv?.[1] && process.argv[1].endsWith("systems.mjs");
if (isMain) {
  const { loadPack } = await import("../code/data_loader.mjs");
  const pack = await loadPack();
  const assert = (c, l) => { if (!c) throw new Error("自测失败：" + l); console.log("PASS  " + l); };
  const cov = effectCoverage(pack);
  assert(cov.ratio >= 0.4, `核心卡效果覆盖率 ${(cov.ratio * 100).toFixed(0)}%（${cov.covered}/${cov.total}）`);
  const { createCoreState } = await import("../code/engine.mjs");
  const state = createCoreState(pack, "START-01", 7);
  state.region_id = "region-01"; state.start_id = "START-01";
  const map = pack.maps.maps[0];
  const bnode = map.nodes.find((n) => n.node_type === "地区Boss") || map.nodes[map.nodes.length - 1];
  const b = buildBattle(state, pack, bnode);
  assert(b.sides[0].hand.length === 4 && b.sides[1].hand.length === 5, "先手三张加回合抽一后手四张加预付热票");
  let turns = 0;
  while (!b.over && turns++ < 60) {
    for (let k = 0; k < 10; k++) {
      const i = b.sides[0].hand.findIndex((c, idx) => canPlay(b, 0, idx).ok);
      if (i < 0) break;
      const card = b.sides[0].hand[i];
      const tgt = card.clauses.some((c) => ["dmg_minion", "freeze", "silence", "mark"].includes(c.kind)) && b.sides[1].board[0] ? { side: 1, m: b.sides[1].board[0] } : (b.sides[0].board[0] ? { side: 0, m: b.sides[0].board[0] } : null);
      playCard(b, 0, i, tgt, state, pack);
    }
    if (!b.sides[0].skill_used) useSkill(b, 0, null, state, pack);
    for (const m of [...b.sides[0].board]) { if (canAttack(b, 0, m).ok) { const tg = attackTargets(b, 0); doAttack(b, 0, m, tg.minions[0] || "hero", state, pack); } }
    endTurn(b, state, pack);
  }
  assert(b.over != null, `模拟战斗收束（${turns} 回合，${b.over}）`);
  for (const seed of [11, 42]) {
    const s2 = createCoreState(pack, "START-02", seed);
    s2.region_id = "region-04"; s2.start_id = "START-02";
    const m2 = pack.maps.maps.find((m) => m.region_id === "region-04");
    const b2 = buildBattle(s2, pack, m2.nodes.find((n) => n.node_type === "精英") || m2.nodes[2]);
    let t2 = 0;
    while (!b2.over && t2++ < 60) {
      for (let k = 0; k < 10; k++) { const i = b2.sides[0].hand.findIndex((c, idx) => canPlay(b2, 0, idx).ok); if (i < 0) break; playCard(b2, 0, i, null, s2, pack); }
      for (const m of [...b2.sides[0].board]) { if (canAttack(b2, 0, m).ok) { const tg = attackTargets(b2, 0); doAttack(b2, 0, m, tg.minions[0] || "hero", s2, pack); } }
      endTurn(b2, s2, pack);
    }
    assert(b2.over != null, `多种子模拟收束 seed=${seed}（${t2} 回合）`);
  }
  const stWin = settleBattle(state, pack, { ...b, over: "win", tier: "boss" });
  assert(stWin.win && stWin.tickets >= 12, "胜局热票结算读经济剖面");
  const stLose = settleBattle(state, pack, { ...b, over: "lose", tier: "boss" });
  assert(!stLose.win && stLose.tickets === 0 && stLose.relic === null, "败局/投降零胜利收益（relay①）");
  const rc = rewardChoices(state, pack, "elite");
  assert(rc.length === 3 && rc.every((x) => x.hint), "精英三选一与适配提示");
  const shop = shopStock(state, pack);
  assert(shop.cards.length >= 3 && shop.deleteCost === 75, "商店货架与删卡锚点价");
  assert(restHeal(state, pack) === 9, "休整恢复 30% 锚点");
  const q = questBoard(state, pack)[0];
  assert(acceptQuest(state, pack, q.quest_id) && state.quests[q.quest_id] === "已接取", "任务接取七态");
  const eFull = evaluateEnding(state, pack, "E1", null, "full");
  assert(eFull && eFull.id === "E1", "结局正文读 branches（full 档）");
  assert(endingOptions(pack, state, null, "prototype").length === 0, "结局 active_in 过滤：原型档不渲染（relay⑤）");
  assert(endingOptions(pack, state, { enable_four_endings: false }, "full").length === 0, "derived 开关关闭四结局（relay⑤）");
  console.log("\nSYSTEMS SELF-TEST OK");
}
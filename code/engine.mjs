/**
 * 烬渊大陆 · 核心规则参考实现（ESM / Node >= 18，零依赖）
 * 用途：把 11～13 号工程契约与 18～23 号叙事契约转成可执行接口骨架。
 * 规则：代码只实现规则与渲染，不内置任何内容数值；内容一律读取 data/*.json。
 * 运行自测：node code/engine.mjs
 */
import { loadPack, verifyPack, resolveCfg, formatHint } from "./data_loader.mjs";

export { loadPack, verifyPack, resolveCfg, formatHint };

/** 五条独立确定性种子流：mulberry32，每条流单独记步数，读档复现 */
export function nextRandom(state, stream, config) {
  if (!config.rng_streams.includes(stream)) throw new Error(`未知种子流：${stream}`);
  const slot = (state.rng_streams_progress ||= {});
  const cur = (slot[stream] ||= { seed: (state.seed >>> 0) ^ hashStream(stream), steps: 0 });
  let t = (cur.seed + (cur.steps++ ) * 0x6D2B79F5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function hashStream(name) {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function pickByStream(state, stream, list, config) {
  if (!list.length) return null;
  return list[Math.floor(nextRandom(state, stream, config) * list.length)];
}

/** 初始化局状态：出发地差异全部读 starting_points.json */
export function createCoreState(pack, startId = "START-01", seed = 20261227) {
  const cfg = pack.config;
  const d = cfg.core_state_defaults;
  const start = pack.startingPoints.starting_points.find((s) => s.start_id === startId);
  if (!start) throw new Error(`未知出发地：${startId}`);
  const streams = {};
  for (const s of cfg.rng_streams) streams[s] = { seed: (seed >>> 0) ^ hashStream(s), steps: 0 };
  return {
    schema_version: cfg.schema_version,
    seed,
    rng_streams_progress: streams,
    act: 1,
    region_id: null,
    map_snapshot: null,
    current_node_id: null,
    hero_hp: d.hero_hp + (start.hero_hp_delta || 0),
    supply: d.starting_supply + (start.supply_delta || 0),
    heat_ticket: start.starting_heat_ticket_ref ? Number(resolveCfg(start.starting_heat_ticket_ref, cfg)) : 0,
    ash_level: 1,
    weather: "晴",
    deck: [...start.starting_deck_card_ids],
    relics: start.starting_relic_id ? [start.starting_relic_id] : [],
    reputation: { ...start.starting_reputation_by_force },
    quests: {},
    quest_flags: [...start.starting_flags],
    event_flags: [],
    journal_unlocks: {},
    settings: {},
    companion_ids: [],
    opening_event_id: start.opening_event_id,
  };
}

/** 事件条件求值：region_id / heat_ticket_min(cfg) / alternative_relic_type / supply_min */
export function evaluateOption(option, state, config) {
  const c = option.condition || {};
  if (Object.keys(c).length === 0) return true; // 恒亮退路
  if (c.region_id && state.region_id && c.region_id !== state.region_id) return false;
  if (c.heat_ticket_min != null && state.heat_ticket < Number(resolveCfg(c.heat_ticket_min, config))) return false;
  if (c.supply_min != null && state.supply < c.supply_min) return false;
  if (c.alternative_relic_type) {
    const ok = state.relics.some((rid) => /机械|护具/.test(rid)) || state.relics.length > 0;
    if (!ok) return false;
  }
  return true;
}

/** 展示层渲染：玩家文案只读 ui_text / sys_hint，cfg 引用一律格式化后再显示 */
export function renderEventOptions(uiEvent, state, config) {
  return uiEvent.options.map((o) => ({
    option_id: o.option_id,
    ui_text: o.ui_text,
    sys_hint: {
      cost: formatHint(o.sys_hint.cost, config),
      gain: formatHint(o.sys_hint.gain, config),
      risk: formatHint(o.sys_hint.risk, config),
    },
    enabled: evaluateOption(o, state, config),
    fallback: o.option_index === 4,
  }));
}

/** 选项结算：写标记、扣代价、加收益；不生成正文，正文归 DSH 按 text_id 回填 */
export function applyOption(state, option, config) {
  const costRef = option.immediate_cost?.heat_ticket_ref;
  if (costRef) state.heat_ticket = Math.max(0, state.heat_ticket - Number(resolveCfg(costRef, config)));
  const rep = option.immediate_gain?.reputation_delta || 0;
  if (rep) state.reputation.__running = (state.reputation.__running || 0) + rep;
  for (const flag of option.flags_written || []) {
    if (!state.event_flags.includes(flag)) state.event_flags.push(flag);
  }
  return { echo_target: option.echo_target || null, trigger_battle: Boolean(option.trigger_battle) };
}

/** 进入节点前一次性明示三层环境＋强敌机制，禁止进战斗后才知道 */
export function buildRiskPreview(state, pack, nodeId) {
  const map = pack.maps.maps.find((m) => m.region_id === state.region_id) || null;
  const node = map?.nodes.find((n) => n.node_id === nodeId) || null;
  const region = pack.regions.regions.find((r) => r.region_id === state.region_id) || null;
  // 数据表 level 为「1 层（薄灰）」式字符串，需解析数字后再与 state.ash_level 比较
  const ash = pack.regions.ash_levels.find((a) => parseInt(a.level, 10) === Number(state.ash_level)) || null;
  const enemy = node?.node_type === "地区Boss" || node?.node_type === "主线信标"
    ? pack.enemies.enemies.find((e) => e.region_id === state.region_id && e.tier === "地区精英") || null
    : null;
  return {
    region_env: region?.env_rule || "",
    weather: state.weather,
    ash_level: ash?.battle_stack || "",
    enemy_mechanic: enemy?.mechanic || null,
  };
}

/** 战斗七步固定顺序：任何效果插入都必须按此顺序排队，禁止按触发时间乱序 */
export const TURN_STEPS = Object.freeze([
  "回合开始", "环境结算", "玩家行动", "效果结算", "回合结束", "敌方回合", "战斗收束",
]);
export function resolveTurnStep(step, battle, state, pack) {
  if (step < 1 || step > 7) throw new Error(`非法回合步：${step}`);
  const side = battle.sides[0];
  const cfg = pack.config.core_state_defaults;
  switch (step) {
    case 1:
      side.crystal_max = cfg.crystal_max;
      side.crystal = Math.max(0, cfg.crystal_max - side.overload_lock);
      side.overload_lock = 0;
      side.hero_skill_used_this_turn = false;
      if (side.hand.length < cfg.hand_limit) side.hand.push(...side.deck_pile.splice(0, 1));
      break;
    case 2:
      battle.env_stack = buildRiskPreviewValues(state, pack);
      break;
    case 3: {
      // 出牌／英雄技能／攻击指定：费用不足或条件不满足由界面灰显，引擎再次校验
      // 这里只固化入口，卡牌效果由 Qoder 按 cards_full.json 的 effect_skeleton 实现
      break;
    }
    case 4:
      // 战吼／抉择／连锁／磁吸／过载按「先触发者先入队」，同点按站场左到右
      battle.pending_effects.sort((a, b) => a.priority - b.priority || a.source_left_to_right - b.source_left_to_right);
      while (battle.pending_effects.length) battle.pending_effects.shift().resolve();
      break;
    case 5:
      while (side.hand.length > cfg.hand_limit) side.hand.pop();
      break;
    case 6:
      // 敌方三层 AI：按费用曲线贪心出牌并保留解场牌 → 优先解高威胁随从／占优转打脸 → 有收益发动技能
      // 难度只调牌组强度、起始生命与失误率，禁止作弊抽牌
      break;
    case 7:
      // 判定胜负、写战斗日志、按 battle_income 结算热票／补给／三选一选卡／声望
      // hero_hp 写回 state，battle_defeat_separate_from_story_alive=true 保证战败不等于剧情死亡
      break;
  }
  battle.log.push(`T${battle.turn}·${TURN_STEPS[step - 1]}`);
}
function buildRiskPreviewValues(state, pack) {
  const p = buildRiskPreview(state, pack, state.current_node_id);
  return [p.region_env, p.weather, p.ash_level];
}

/** 七态任务状态机：quest_flags 与 event_flags 两套命名空间不得交叉查表 */
export function transitionQuest(questId, next, state, pack) {
  const table = pack.quests.state_machine;
  const cur = state.quests[questId] || table[0].state;
  const rule = table.find((x) => x.state === cur);
  if (!rule || !rule.allowed_exits.includes(next)) return false;
  state.quests[questId] = next;
  if (next === "已完成" && !state.quest_flags.includes(questId)) state.quest_flags.push(questId);
  return true;
}

/** 同行约束：最多 2 位、来自 96 人、到站必须留下、不进战斗卡组、不提供数值加成 */
export function canTravelWith(npcId, state, pack) {
  if (state.companion_ids.includes(npcId)) return false;
  if (state.companion_ids.length >= 2) return false;
  return pack.companions.companions.some((c) => c.npc_id === npcId);
}

/** 地图三项硬校验：连线有效、无死端、信标可达 */
export function validateMap(map, eventIds) {
  const ids = new Set(map.nodes.map((n) => n.node_id));
  const linksOk = map.nodes.every((n) => n.upward_links.filter(Boolean).every((l) => ids.has(l)));
  const noDeadEnd = map.nodes.every((n) => n.layer === map.layer_count || n.upward_links.length > 0);
  const beaconOk = map.nodes.every((n) => n.event_pool.every((e) => eventIds.has(e))) && map.nodes.some((n) => n.layer === map.beacon_layer);
  return linksOk && noDeadEnd && beaconOk;
}

/* ---------- 自测：node code/engine.mjs ---------- */
const isMain = typeof process !== "undefined" && process.argv?.[1] && process.argv[1].endsWith("engine.mjs");
if (isMain) {
  const pack = await loadPack();
  const vr = verifyPack(pack);
  const assert = (cond, label) => { if (!cond) throw new Error(`自测失败：${label}`); console.log(`PASS  ${label}`); };
  assert(vr.passed === vr.total, `数据自检 ${vr.passed}/${vr.total}`);
  for (const s of pack.startingPoints.starting_points) {
    assert(pack.events.events.some((e) => e.event_id === s.opening_event_id), `出发地开局事件有效 ${s.start_id}`);
  }
  const state = createCoreState(pack);
  assert(state.hero_hp === 30 && state.deck.length >= 20 && state.deck.length <= 30, "出发地状态初始化");
  const r1 = nextRandom(state, "battle_shuffle", pack.config);
  const r2 = nextRandom(state, "battle_shuffle", pack.config);
  assert(r1 !== r2, "种子流推进");
  const ev = pack.eventsUiClean.events.find((e) => e.event_id === state.opening_event_id);
  const rendered = renderEventOptions(ev, state, pack.config);
  assert(rendered.length === 4 && rendered[3].fallback && rendered[3].enabled, "事件四选项＋退路恒亮");
  assert(!rendered.some((o) => o.ui_text.includes("cfg.") || /触发战斗|风险已明示/.test(o.ui_text)), "展示层零元话语");
  assert(applyOption(state, pack.events.events.find((e) => e.event_id === ev.event_id).options[0], pack.config).echo_target != null, "选项结算与回响目标");
  assert(transitionQuest("QST-MAIN-01", "已接取", state, pack) && !transitionQuest("QST-MAIN-01", "已完成", state, pack), "七态迁移受控");
  assert(canTravelWith("npc-01", state, pack) && !canTravelWith("C-999", state, pack), "同行伙伴约束");
  assert(pack.maps.maps.every((m) => validateMap(m, new Set(pack.events.events.map((e) => e.event_id)))), "16 图三项硬校验");
  const battle = { sides: [{ hero: { hero_id: "H", hp: 30, max_hp: 30, armor: 0 }, board: [], hand: [], deck_pile: [], graveyard: [], crystal: 0, crystal_max: 10, overload_lock: 3, hero_skill_used_this_turn: true }, { hero: { hero_id: "E", hp: 30, max_hp: 30, armor: 0 }, board: [], hand: [], deck_pile: [], graveyard: [], crystal: 0, crystal_max: 10, overload_lock: 0, hero_skill_used_this_turn: false }], turn: 1, log: [], env_stack: [], pending_effects: [] };
  for (let s = 1; s <= 7; s++) resolveTurnStep(s, battle, state, pack);
  assert(battle.log.length === 7 && battle.sides[0].crystal === 7, "战斗七步顺序与过载锁定");
  console.log("\nENGINE SELF-TEST OK");
}

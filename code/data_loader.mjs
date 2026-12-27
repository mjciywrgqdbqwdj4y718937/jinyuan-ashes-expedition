/**
 * 烬渊大陆 · 类型化数据加载器与零依赖自检（Node >= 18；纯函数部分浏览器可用）
 * 用法：node code/data_loader.mjs [data目录]
 * 默认读取同级上级目录的 data/；返回非零退出码表示数据不满足工程契约。
 * 浏览器侧不调用 loadPack（改用 fetch），其余导出均为纯函数。
 */

/** 运行时加载映射：26 张设计表 + 1 张验收实测结果（非运行时） */
export const FILES = {
  config: "config_full.json",
  forces: "forces.json",
  regions: "regions.json",
  cities: "cities.json",
  npcs: "npcs_full.json",
  heroes: "heroes_full.json",
  cards: "cards_full.json",
  enemies: "enemies_full.json",
  relics: "relics_full.json",
  archetypes: "archetypes_full.json",
  maps: "region_maps_full.json",
  events: "events_full.json",
  tags: "tags_full.json",
  texts: "text_contract.json",
  quests: "quests_full.json",
  branches: "branches.json",
  factionRelations: "faction_relations.json",
  startingPoints: "starting_points.json",
  shop: "shop_full.json",
  expansionRoadmap: "expansion_roadmap.json",
  legacyIdMap: "legacy_id_map.json",
  narrativeStandards: "narrative_standards.json",
  npcsVoice: "npcs_voice.json",
  companions: "companions.json",
  eventsUiClean: "events_ui_clean.json",
  styleCalibration: "style_calibration.json",
  verificationResult: "verification_result.json",
};
const NON_RUNTIME = new Set(["verificationResult", "legacyIdMap", "styleCalibration"]);

export async function loadPack(dataDir) {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dir = dataDir || path.resolve(here, "..", "data");
  const pack = {};
  for (const [key, file] of Object.entries(FILES)) {
    const target = path.join(dir, file);
    if (!fs.existsSync(target)) throw new Error(`缺少数据表：${file}`);
    pack[key] = JSON.parse(fs.readFileSync(target, "utf8"));
  }
  return pack;
}

/** 展开 cfg.<path>：优先 active_profile_projection，再按 econ_profiles.<active> 逐级查找 */
export function resolveCfg(ref, config, depth = 0) {
  if (depth > 6) throw new Error(`cfg 引用循环：${ref}`);
  if (typeof ref !== "string" || !ref.startsWith("cfg.")) return ref;
  const normalized = ref.replace(/<active>/g, config.econ_profile);
  const parts = normalized.split(".").slice(1);
  const projection = config.active_profile_projection || {};
  let cursor;
  let rest;
  if (Object.prototype.hasOwnProperty.call(projection, parts[0])) {
    cursor = projection;
    rest = parts;
  } else if (parts[0] === "econ_profiles" && parts[1] === config.econ_profile) {
    cursor = config.econ_profiles?.[config.econ_profile];
    rest = parts.slice(2);
  } else {
    cursor = config;
    rest = parts;
  }
  for (const key of rest) {
    if (cursor == null || typeof cursor !== "object" || !(key in cursor)) {
      throw new Error(`不可解析的配置引用：${ref}`);
    }
    cursor = cursor[key];
  }
  if (typeof cursor === "string" && cursor.startsWith("cfg.")) {
    return resolveCfg(cursor, config, depth + 1);
  }
  return cursor;
}

export function formatHint(text, config) {
  if (typeof text !== "string") return text;
  return text.replace(/cfg\.[A-Za-z0-9_.<>\u4e00-\u9fff]+/g, (ref) => String(resolveCfg(ref, config)));
}

/** 与 Python 实测器对齐的工程侧关键断言 */
export function verifyPack(pack) {
  const checks = [];
  const add = (id, ok, detail = "") => checks.push({ id, ok: Boolean(ok), detail });
  const cfg = pack.config;
  const cards = pack.cards.cards;
  const cardsById = new Map(cards.map((card) => [card.card_id, card]));
  const events = pack.events.events;
  const npcs = pack.npcs.npcs;
  const maps = pack.maps.maps;
  const forces = pack.forces.forces;
  const regions = pack.regions.regions;
  const cities = pack.cities.cities;
  const tags = pack.tags.tags;
  const texts = pack.texts.texts;
  const quests = pack.quests;
  const uiEvents = pack.eventsUiClean.events;
  const voices = pack.npcsVoice.voices;
  const companions = pack.companions.companions;

  const CARD = new Set(cards.map((x) => x.card_id));
  const EVENT = new Set(events.map((x) => x.event_id));
  const NPC = new Set(npcs.map((x) => x.npc_id));
  const FORCE = new Set(forces.map((x) => x.force_id));
  const REGION = new Set(regions.map((x) => x.region_id));
  const CITY = new Set(cities.map((x) => x.city_id));
  const NODE = new Set(maps.flatMap((m) => m.nodes.map((n) => n.node_id)));
  const OPTION = new Set(events.flatMap((e) => e.options.map((o) => o.option_id)));
  const FLAG = new Set(tags.map((t) => t.flag));

  add("D-01 主键唯一·卡", CARD.size === cards.length);
  add("D-02 主键唯一·事件", EVENT.size === events.length);
  add("D-03 主键唯一·人物", NPC.size === npcs.length);
  add("D-04 外键·卡", cards.every((x) => (x.force_id == null || FORCE.has(x.force_id)) && (x.region_id == null || REGION.has(x.region_id))));
  add("D-05 外键·事件", events.every((x) => REGION.has(x.region_id) && (x.force_id == null || FORCE.has(x.force_id))));
  add("D-06 外键·地图节点", maps.flatMap((m) => m.nodes).every((n) => REGION.has(n.region_id) && n.event_pool.every((e) => EVENT.has(e)) && n.upward_links.filter(Boolean).every((l) => NODE.has(l))));
  add("D-07 外键·标记与正文", tags.every((t) => EVENT.has(t.event_id) && OPTION.has(t.option_id) && (t.reclaimed_by == null || EVENT.has(t.reclaimed_by))) && texts.every((t) => EVENT.has(t.event_id)));
  add("D-08 外键·任务", quests.quests.every((q) => NODE.has(q.map_node_ref) && EVENT.has(q.catchup_event_id)) && quests.side_quests.every((q) => q.region_id == null || REGION.has(q.region_id)));
  add("D-09 外键·出发地与强敌", pack.startingPoints.starting_points.every((s) => CITY.has(s.city_id) && EVENT.has(s.opening_event_id)) && pack.enemies.enemies.every((e) => e.region_id == null || REGION.has(e.region_id)));
  add("D-10 出发地机器可读字段", pack.startingPoints.starting_points.every((s) => {
    const ids = s.starting_deck_card_ids;
    const usable = ids.every((id) => {
      const card = cardsById.get(id);
      return card?.active_in?.includes("full") && (card.card_type !== "随从" || (Number.isFinite(card.attack) && Number.isFinite(card.health)));
    });
    return ids.length >= 20 && ids.length <= 30 && new Set(ids).size === ids.length && usable &&
      Object.keys(s.starting_reputation_by_force).every((f) => FORCE.has(f)) &&
      (s.starting_relic_id == null || pack.relics.relics.some((r) => r.relic_id === s.starting_relic_id));
  }));
  add("S-01 经济档默认 A_v2 且禁用预案不启用", cfg.econ_profile === "A_v2" && cfg.econ_profiles.B_canon.allowed_in_production === false);
  add("S-02 灰烬五层且不锁剧情", cfg.features.ash_level_max === 5 && cfg.features.ash_level_locks_story === false && pack.regions.ash_levels.length === 5);
  add("S-03 五条独立种子流", cfg.rng_streams.length === 5 && new Set(cfg.rng_streams).size === 5);
  add("S-04 cfg 引用全可解析", (() => {
    const refs = new Set();
    const scan = (node) => {
      if (typeof node === "string") { for (const m of node.matchAll(/cfg\.[A-Za-z0-9_.<>\u4e00-\u9fff]+/g)) refs.add(m[0]); }
      else if (Array.isArray(node)) node.forEach(scan);
      else if (node && typeof node === "object") Object.values(node).forEach(scan);
    };
    scan(pack.events); scan(pack.tags); scan(pack.shop); scan(pack.relics); scan(pack.cards);
    try { for (const r of refs) resolveCfg(r, cfg); return true; } catch { return false; }
  })());
  add("S-05 事件四选项＋恒亮退路", events.length === 240 && events.every((e) => e.options.length === 4 && e.options[3].condition && Object.keys(e.options[3].condition).length === 0 && e.options[3].text === "什么都不做，离开"));
  add("S-06 展示层零元话语与零 cfg 泄漏", uiEvents.length === 240 && uiEvents.every((e) => e.options.every((o) => !/cfg\.|触发战斗|风险已明示|热票按阈值|获得 1 张随机卡/.test(o.ui_text))));
  add("S-07 展示层与逻辑层选项一一对应", uiEvents.every((u) => { const e = events.find((x) => x.event_id === u.event_id); return e && e.options.length === u.options.length && e.options.every((o, i) => o.option_id === u.options[i].option_id); }));
  add("S-08 地图三项硬校验", maps.length === 16 && maps.reduce((s, m) => s + m.nodes.length, 0) === 448 && maps.every((m) => Object.values(m.validation).every(Boolean)));
  add("S-09 标记闭环与主动回响", tags.length === 720 && FLAG.size === 720 && tags.every((t) => t.intentional_open || EVENT.has(t.reclaimed_by)));
  add("S-10 七态任务机与 53 支线", quests.state_machine.length === 7 && quests.side_quests.length === 53);
  add("S-11 96 位人物声线与习惯动作唯一", voices.length === 96 && voices.every((v) => NPC.has(v.npc_id)) && new Set(voices.map((v) => v.habit_action)).size === 96);
  add("S-12 12 位伙伴来自既有 96 人", companions.length === 12 && companions.every((c) => NPC.has(c.npc_id)));
  add("S-13 14 关键词定义与种族标签分离", cards.every((c) => !c.keywords.includes("机械")));

  const failed = checks.filter((c) => !c.ok);
  return { total: checks.length, passed: checks.length - failed.length, failed, checks };
}

const isMain = typeof process !== "undefined" && process.argv?.[1] && (await import("node:path")).resolve(process.argv[1]) === (await import("node:url")).fileURLToPath(import.meta.url);
if (isMain) {
  const path = await import("node:path");
  const dirArg = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const dataDir = dirArg ? path.resolve(dirArg) : undefined;
  const mode = process.argv.includes("--hint") ? "hint" : "verify";
  const pack = await loadPack(dataDir);
  if (mode === "hint") {
    const sample = pack.eventsUiClean.events[0].options[0].sys_hint.cost;
    console.log(formatHint(sample, pack.config));
  } else {
    const result = verifyPack(pack);
    for (const c of result.checks) console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.id}`);
    console.log(`\n${result.passed}/${result.total} 断言通过`);
    if (result.failed.length) process.exitCode = 1;
  }
}

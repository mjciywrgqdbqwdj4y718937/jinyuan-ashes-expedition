/**
 * 烬渊大陆 · 完整版设计包 TypeScript 类型声明
 * 覆盖 data/ 下 27 个 JSON 与引擎核心状态。
 * 口径：code/ 只定义类型与规则，不内置任何内容数值；一切内容从 data/*.json 加载。
 * 配置引用：凡形如 `cfg.<path>` 的字符串，必须经 resolveCfg() 解析后进入运行时与界面。
 */

export type ConfigRef = `cfg.${string}`;
export type NumericOrRef = number | ConfigRef;
export type NameStatus = "canon" | "suggested_placeholder" | "title_only";
export type ActId = 1 | 2 | 3;
export type RngStreamName =
  | "map_generation"
  | "reward_card_choice"
  | "event_pool_draw"
  | "battle_shuffle"
  | "shop_stock";

/* ---------- 1. config_full.json ---------- */
export interface ActiveProfileProjection {
  card_prices: Record<string, NumericOrRef>;
  delete_base_cost: NumericOrRef;
  delete_increment: NumericOrRef;
  relic_price: NumericOrRef;
  battle_income: Record<string, NumericOrRef>;
  event_thresholds: Record<string, NumericOrRef>;
  event_reward_small: NumericOrRef;
  event_reward_medium: NumericOrRef;
  relic_discount: NumericOrRef;
  reputation_discount: NumericOrRef;
  _note?: string;
}
export interface EconProfile {
  allowed_in_production: boolean;
  [key: string]: unknown;
}
export interface Features {
  enable_extended_hero_skills: boolean;
  extended_hero_skill_source: string;
  enable_catchup_variant_events: boolean;
  enable_event_fallback_option: boolean;
  enable_risk_preview_by_reputation: boolean;
  enable_cross_run_journal: boolean;
  ash_level_max: 5;
  ash_level_locks_story: false;
  battle_defeat_separate_from_story_alive: true;
  max_reveal_layer: 5;
  max_active_act: 3;
  enable_alternate_starts: boolean;
  enable_expansion_batches: boolean;
  enable_city_quest_board: boolean;
  enable_faction_relations_prototype: boolean;
  enable_full_event_pool: boolean;
  enable_full_card_pool: boolean;
  enable_four_endings: boolean;
  enable_named_suggestions: boolean;
  act_reveal_cap: Record<"1" | "2" | "3", number>;
}
export interface CoreStateDefaults {
  hero_hp: number;
  hero_hp_black_anchor_penalty: number;
  starting_supply: number;
  supply_cost_normal: number;
  supply_cost_danger: number;
  supply_zero_damage_per_step: number;
  crystal_max: number;
  board_limit: number;
  hand_limit: number;
  first_player_draw: number;
  second_player_draw: number;
  hero_skill_cost: number;
  hero_skill_uses_per_turn: number;
  rest_heal_ratio: number;
  city_supply_refill_ratio: number;
}
export interface ConfigFull {
  schema_version: string;
  project: string;
  facts_source: Record<string, unknown>;
  econ_profile: "A_v2" | string;
  econ_profiles: Record<string, EconProfile>;
  config_ref_syntax: string;
  features: Features;
  name_status_policy: Record<NameStatus, string>;
  rng_streams: RngStreamName[];
  core_state_defaults: CoreStateDefaults;
  reputation_tiers: Array<{ tier: string; min: number; max: number }>;
  decisions: Array<{ id: string; status: string; detail: string }>;
  milestone: Record<string, unknown>;
  price_relative_reference: Record<string, unknown>;
  active_profile_projection: ActiveProfileProjection;
}

/* ---------- 2. 世界静态表 ---------- */
export interface Force {
  force_id: string;
  name: string;
  archetype: string;
  region_id: string | null;
  hero_skill_id: string;
  reputation: string;
  source: string;
}
export interface WeatherRule {
  name: "晴" | "雪" | "雾" | "灰烬雨" | "极光夜";
  region_bias: Record<string, number>;
  battle_effect: string;
  event_pool_effect: string;
  source: string;
}
export interface AshLevel {
  level: 1 | 2 | 3 | 4 | 5;
  unlock: string;
  battle_stack: string;
  event_stack: string;
  story_impact: string;
  source: string;
}
export interface Region {
  region_id: string;
  env_id: string;
  name: string;
  country_raw: string;
  country_id: string;
  env_rule: string;
  env_basis: string;
  env_source: string;
  weather_bias: Record<string, number>;
  light_id: string;
  palette_cold: string;
  palette_warm: string;
  art_keywords: string[];
  source: string;
}
export interface RegionsFile {
  regions: Region[];
  weather: WeatherRule[];
  ash_levels: AshLevel[];
  meta_note: string;
}
export interface City {
  city_id: string;
  name: string;
  affiliation: string;
  region_id: string;
  entry_check: string;
  spectacle: string;
  daily_life: string;
  fracture: string;
  afterglow: string;
  board_type: string;
  shop_specialty: string;
  active_in: string | null;
}
export interface CitiesFile {
  meta: { total: number; four_beat_rule: string };
  city_node_rules: Record<string, unknown>;
  cities: City[];
}
export interface Npc {
  npc_id: string;
  name: string;
  display_name?: string;
  name_status: NameStatus;
  canon_name: string | null;
  identity_title: string;
  force_id: string | null;
  region_id: string | null;
  source: string;
  active_in: string | null;
}
export interface HeroSkill {
  hero_id: string;
  force_id: string;
  force_name: string;
  base_skill: { name: string; effect: string };
  base_cost: number;
  upgrade_skill: { name: string; effect: string };
  uses_per_turn: number;
  source: string;
}
export interface StanceCard {
  force_id: string;
  name: string;
  protects: string;
  sacrifices: string;
  fears: string;
}
export interface FactionRelation {
  relation_id: string;
  force_a: string;
  force_b: string;
  default_status: string;
  contested_focus: string;
  cooperation_basis: string;
  change_condition: string;
  active_in: string | null;
}
export interface FactionRelationsFile {
  meta: Record<string, unknown>;
  stance_cards: StanceCard[];
  six_foci: Array<{ focus: string; contenders: string[]; power: string }>;
  four_powers: string[];
  reputation_tier_effects: Array<Record<string, unknown>>;
  relations: FactionRelation[];
  dark_threads: string[];
}
export interface StartingPoint {
  start_id: string;
  city_name: string;
  city_id: string;
  affiliation: string;
  situation: string;
  covenant_force_and_hero_skill: string;
  /** 设计说明文本（含中文牌名），不参与运行时加载 */
  starting_deck_10: string;
  /** 机器可读开局 10 张牌，全部指向 cards_full.json 的真实 card_id */
  starting_deck_card_ids: string[];
  starting_reputation: string;
  starting_reputation_by_force: Record<string, number>;
  starting_flags: string[];
  opening_event: string;
  opening_event_id: string;
  starting_relic: string;
  starting_relic_id: string | null;
  hp_supply_delta: string;
  hero_hp_delta: number;
  supply_delta: number;
  starting_heat_ticket_ref: ConfigRef | null;
  route_priority: string;
  variance_acceptance: string;
  active_in: string[];
}

/* ---------- 3. 卡牌 / 战斗表 ---------- */
export type Keyword =
  | "守卫" | "疾行" | "冲锋" | "潜行" | "结界" | "连攻" | "吸血"
  | "剧毒" | "亡语" | "战吼" | "光环" | "磁吸" | "过载" | "复生";
export type Race = "人类" | "亚人" | "机械" | "幻兽" | "魔法生物";
export type CardType = "随从" | "法术" | "装备" | "地标" | "任务";
export interface Card {
  card_id: string;
  name: string;
  force_id: string | null;
  region_id: string | null;
  race: Race | null;
  race_detail: string | null;
  card_type: CardType;
  cost: number;
  attack?: number | null;
  health?: number | null;
  keywords: Keyword[];
  keyword_params?: Record<string, number>;
  effect_skeleton: string;
  flavor_text: string;
  rarity: string;
  copy_limit: number;
  source: string;
  source_doc: string;
  art_template: string;
  art_spec: string;
  name_status: NameStatus;
  design_raw_name?: string;
  pool: string;
  active_in: string | null;
}
export interface Enemy {
  enemy_id: string;
  name: string;
  display_name: string;
  name_status: NameStatus;
  canon_name: string | null;
  tier: "地区精英" | "幕末Boss" | "终局Boss形态" | string;
  act: ActId;
  region_id: string | null;
  mechanic: string;
  setting_basis: string;
  source: string;
}
export interface Relic {
  relic_id: string;
  name: string;
  source: string;
  passive_effect: string;
  drawback: string;
  drop_from: string[];
  config_ref: ConfigRef | null;
}
export interface Archetype {
  archetype: string;
  forces: string[];
  core_card_count: number;
  core_cards: Array<{ card_id: string; [key: string]: unknown }>;
  sample_deck_30: Array<string | { card_id: string; [key: string]: unknown }>;
  deck_cost_curve: Record<string, number>;
  play_pattern: string;
  viability: string;
  verdict: string;
}
export interface ShopFile {
  shop_id: string;
  shelf_tiers: Array<{ tier: number; name: string; price_ref: ConfigRef; stock: string }>;
  price_refs: Record<string, ConfigRef | string>;
  heal_option: string;
  upgrade_option: string;
  supply_option: string;
  source_doc: string;
  meta: { tiers: number; economic_profile: string };
}

/* ---------- 4. 地图 / 事件 / 任务表 ---------- */
export type NodeType =
  | "城市" | "商店" | "奖励" | "主线信标" | "地区Boss" | "普通战斗" | "事件";
export interface MapNode {
  node_id: string;
  layer: number;
  slot: number;
  node_type: NodeType;
  region_id: string;
  event_pool: string[];
  upward_links: string[];
  is_terminal: boolean;
}
export interface RegionMap {
  region_id: string;
  layer_count: number;
  node_count: number;
  motif: string;
  weather_bias: Record<string, number>;
  env_rule: string;
  beacon_layer: number;
  boss_layer: number;
  validation: {
    all_links_valid: boolean;
    no_dead_end: boolean;
    beacon_reachable: boolean;
  };
  nodes: MapNode[];
}
export interface RegionMapsFile {
  meta: { maps: number; total_nodes: number };
  maps: RegionMap[];
}
export interface EventCondition {
  region_id?: string;
  heat_ticket_min?: NumericOrRef;
  alternative_relic_type?: string;
  supply_min?: number;
}
export interface EventOption {
  option_id: string;
  option_index: 1 | 2 | 3 | 4;
  text: string;
  condition: EventCondition;
  immediate_cost: { text: string; heat_ticket_ref?: ConfigRef };
  immediate_gain: { text: string; reputation_delta?: number };
  tradeoff_type: string;
  risk_note: string;
  flags_written: string[];
  trigger_battle: boolean;
  echo_target: string | null;
  structure_key?: string;
}
export interface GameEvent {
  event_id: string;
  title_direction: string;
  act: ActId;
  region_id: string;
  city: string;
  scene_day: string;
  anchors: string[];
  force_id: string | null;
  scarcity: string[];
  emotion: string;
  tradeoff_coverage: string;
  scene_skeleton: string;
  conflict_source: string;
  dsh_must_keep: string[];
  dsh_truth_boundary: string;
  options: EventOption[];
  fallback_option: "什么都不做，离开";
  echo_targets: string[];
  text_status: "skeleton_only" | "dsh_final";
  text_id: string;
  art_spec: string;
  source: string;
  self_score: number;
}
export interface UiOption extends Omit<EventOption, "text"> {
  ui_text: string;
  sys_hint: { cost: string; gain: string; risk: string };
}
export interface UiEvent extends Omit<GameEvent, "options"> {
  options: UiOption[];
  fallback_option: string;
  ui_scene_state?: string;
  ui_cost_display?: string;
  narrative_status?: string;
}
export interface EventTag {
  flag: string;
  event_id: string;
  option_id: string;
  reclaimed_by: string | null;
  intentional_open?: boolean;
}
export interface TextContractItem {
  text_id: string;
  event_id: string;
  status: "skeleton_only" | string;
  title_direction: string;
  scene_skeleton: string;
  dsh_must_keep: string[];
  word_limit: number;
  source: string;
}
export type QuestState =
  | "未发现" | "已接取" | "进行中" | "待交付" | "已完成" | "已失败" | "已放弃";
export interface MainQuest {
  quest_id: string;
  act: ActId;
  type: string;
  beacon_index: number;
  map_node_ref: string;
  title: string;
  missed_flag: string;
  catchup_event_id: string;
  flag_choices: string[];
}
export interface SideQuest {
  quest_id: string;
  title: string;
  type: string;
  act: ActId;
  region_id: string;
  goal: string;
  reward: string;
  state_machine: Record<string, unknown>;
  source: string;
}
export interface QuestsFull {
  meta: Record<string, unknown>;
  quests: MainQuest[];
  state_machine: Array<{
    state: QuestState;
    meaning: string;
    enter_condition: string;
    allowed_exits: QuestState[];
  }>;
  field_contract: Array<{ field: string; type: string; description: string }>;
  ui_rules: {
    pin_limit: number;
    main_always_pinned: boolean;
    abandon_requires_confirm: boolean;
    failure_no_stat_penalty: boolean;
    conflict_disclosed_on_board: boolean;
  };
  flag_namespace: {
    note: string;
    event_flags_table: string;
    quest_flags_owner: string;
  };
  side_quests: SideQuest[];
}
export interface BranchFile {
  meta: Record<string, unknown>;
  onion_layers: Array<{ layer: number; allowed_act: number; active_in: string | null; [key: string]: unknown }>;
  main_beacons: Array<{ beacon_id: string; act: ActId; region: string; title: string; node: string; catchup_variant: string | null; active_in: string | null }>;
  mysteries: Array<Record<string, unknown>>;
  endings: Array<{ ending_id: string; trigger_flags: string[]; final_boss_form: string; active_in: string | null; [key: string]: unknown }>;
  discipline: Record<string, unknown>;
}
export interface ExpansionRoadmapFile {
  meta: Record<string, unknown>;
  region_roadmap: Array<{ batch: number; order: number; region_id: string; act: ActId; city: string; active_in: string | null }>;
  archetype_validation: Array<Record<string, unknown>>;
  per_region_checklist: string[];
}
export interface LegacyIdMapFile {
  meta: Record<string, unknown>;
  event_map: Array<{ legacy_id: string; full_id: string; basis: string }>;
  elite_map: Array<{ legacy_id: string; full_id: string; basis: string }>;
  catchup_map: Array<{ quest_id: string; catchup_event_id: string; basis: string }>;
  node_map: Array<{ quest_id: string; map_node_ref: string }>;
  namespace_declaration: Record<string, unknown>;
}

/* ---------- 5. 叙事层表 ---------- */
export interface NpcVoice {
  npc_id: string;
  voice_archetype: string;
  speech_rhythm: string;
  signature_words: string[];
  forbidden_words: string[];
  habit_action: string;
  cares_most: string;
  wont_answer: string;
  closest_npc: string;
  day_night_shift: string;
  name: string;
  region_id: string;
  force_id: string;
}
export interface Companion {
  npc_id: string;
  name: string;
  act_join: ActId;
  join_region: string;
  join_scene: string;
  bond_trigger: string;
  travel_boundary: string;
  leads_main_beacon: string | null;
  leads_side_quests: string[];
  leads_chains: string[];
  companion_scene_hook: string;
  ending_stance: string;
}
export interface NarrativeStandardsFile {
  meta: Record<string, unknown>;
  four_games_mapping: Array<Record<string, unknown>>;
  ai_smell_rules: {
    hard_bans: string[];
    banned_player_phrases: string[];
    skeleton_patterns: string[];
    five_questions: string[];
    thresholds: Record<string, unknown>;
  };
  field_isolation: Record<string, unknown>;
  daily_layer: Array<{ region_id: string; anchor: string; readable: string; day_night: string; idle_chat: string }>;
  world_credibility_stress_test: Array<Record<string, unknown>>;
  act_themes: Array<Record<string, unknown>>;
  beacon_scenes: Array<Record<string, unknown>>;
  branch_rebuild: Record<string, unknown>;
  event_rewrite_contract: Record<string, unknown>;
  hidden_layer: Record<string, unknown>;
  journey_loop: Record<string, unknown>;
  companion_index: Array<Record<string, unknown>>;
}
export interface StyleCalibrationFile {
  meta: Record<string, unknown>;
  samples: Array<{ id: string; target: string; before: string; after: string; why_not_ai: string[] }>;
}

/* ---------- 6. 全部数据表集合 ---------- */
export interface DataPack {
  config: ConfigFull;
  forces: Force[];
  regions: RegionsFile;
  cities: CitiesFile["cities"];
  npcs: Npc[];
  heroes: HeroSkill[];
  cards: Card[];
  enemies: Enemy[];
  relics: Relic[];
  archetypes: Archetype[];
  maps: RegionMap[];
  events: GameEvent[];
  tags: EventTag[];
  texts: TextContractItem[];
  quests: QuestsFull;
  branches: BranchFile;
  factionRelations: FactionRelationsFile;
  startingPoints: StartingPoint[];
  shop: ShopFile;
  expansionRoadmap: ExpansionRoadmapFile;
  legacyIdMap: LegacyIdMapFile;
  narrativeStandards: NarrativeStandardsFile;
  npcsVoice: NpcVoice[];
  companions: Companion[];
  eventsUiClean: UiEvent[];
  styleCalibration: StyleCalibrationFile;
  verificationResult?: Record<string, unknown>;
}

/* ---------- 7. 运行时状态与引擎接口 ---------- */
export interface RngStreamState {
  seed: number;
  steps: number;
}
export interface CoreState {
  schema_version: string;
  seed: number;
  rng_streams_progress: Record<RngStreamName, RngStreamState>;
  act: ActId;
  region_id: string;
  map_snapshot: RegionMap | null;
  current_node_id: string | null;
  hero_hp: number;
  supply: number;
  heat_ticket: number;
  ash_level: 1 | 2 | 3 | 4 | 5;
  weather: string;
  deck: string[];
  relics: string[];
  reputation: Record<string, number>;
  quests: Record<string, QuestState>;
  quest_flags: string[];
  event_flags: string[];
  journal_unlocks: Record<string, unknown>;
  settings: Record<string, unknown>;
  companion_ids: string[];
  saved_at?: string;
}
export interface BattleSide {
  hero: { hero_id: string; hp: number; max_hp: number; armor: number };
  board: Array<{ card_id: string; attack: number; health: number; keywords: Keyword[]; summoned_turn: number }>;
  hand: string[];
  deck_pile: string[];
  graveyard: string[];
  crystal: number;
  crystal_max: number;
  overload_lock: number;
  hero_skill_used_this_turn: boolean;
}
export interface BattleState {
  sides: [BattleSide, BattleSide];
  turn: number;
  log: string[];
  env_stack: [string, string, string];
  pending_effects: Array<{ priority: number; source_left_to_right: number; resolve: () => void }>;
}
export interface RiskPreview {
  region_env: string;
  weather: string;
  ash_level: number;
  enemy_mechanic: string | null;
}
export interface RenderedOption {
  option_id: string;
  ui_text: string;
  sys_hint: { cost: string; gain: string; risk: string };
  enabled: boolean;
  fallback: boolean;
}
export interface EngineApi {
  /** 按 active_profile_projection 解析 cfg.<path>，不得写死绝对数值 */
  resolveCfg(ref: ConfigRef, config: ConfigFull): number;
  /** 把 sys_hint 中的 cfg.<path> 渲染为可读数值，禁止原样显示给玩家 */
  formatHint(text: string, config: ConfigFull): string;
  /** 取五条独立种子流之一，推进步数并保证读档复现 */
  nextRandom(state: CoreState, stream: RngStreamName): number;
  /** 事件条件求值：不满足灰显但不隐藏，第 4 项退路恒亮 */
  evaluateOption(option: EventOption, state: CoreState, config: ConfigFull): boolean;
  /** 渲染展示层：玩家文案只读 events_ui_clean，逻辑真源仍为 events_full */
  renderEventOptions(uiEvent: UiEvent, state: CoreState, config: ConfigFull): RenderedOption[];
  /** 进入节点前一次性明示地区环境／天气／灰烬／强敌机制 */
  buildRiskPreview(state: CoreState, pack: DataPack, nodeId: string): RiskPreview;
  /** 战斗七步结算入口：顺序由 turnStep 固定，禁止按触发时间乱序 */
  resolveTurnStep(step: 1 | 2 | 3 | 4 | 5 | 6 | 7, battle: BattleState, state: CoreState, pack: DataPack): void;
  /** 七态任务状态机迁移；quest_flags 与 event_flags 两套命名空间不得交叉 */
  transitionQuest(questId: string, next: QuestState, state: CoreState, pack: DataPack): boolean;
  /** 同行约束：最多 2 位、来自 96 人、到站留下、不进战斗卡组、不提供数值加成 */
  canTravelWith(npcId: string, state: CoreState, pack: DataPack): boolean;
  /** 地图三项硬校验 */
  validateMap(map: RegionMap, eventIds: Set<string>): boolean;
}

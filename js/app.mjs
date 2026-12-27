/**
 * 烬渊大陆 · 灰烬远征 网页原型主模块。
 * 规则一律走 code/engine.mjs 参考实现；内容一律读 data/*.json，本文件不内置数值。
 */
import {
  createCoreState, nextRandom, pickByStream,
  renderEventOptions, applyOption, buildRiskPreview,
  resolveCfg, formatHint, transitionQuest,
} from "../code/engine.mjs";
import {
  buildBattle, canPlay, playCard, canAttack, attackTargets, doAttack, useSkill, endTurn,
  settleBattle, rewardChoices, shopStock, restHeal, upgradeCard, fitHint,
  questBoard, acceptQuest, progressQuests, turnInQuest, covenantForce, repTier,
  evaluateEnding, endingOptions, journalPush, journalRead, effectCoverage, parseEffect, sanitizeDeck, deckGaps,
} from "./systems.mjs";
import { startParticles, initAudio, setMuted, isMuted, sfx } from "./fx.mjs";

const TABLES = {
  config: "config_full.json",
  forces: "forces.json",
  regions: "regions.json",
  cities: "cities.json",
  startingPoints: "starting_points.json",
  maps: "region_maps_full.json",
  expansionRoadmap: "expansion_roadmap.json",
  events: "events_full.json",
  eventsUiClean: "events_ui_clean.json",
  enemies: "enemies_full.json",
  relics: "relics_full.json",
  cards: "cards_full.json",
  heroes: "heroes_full.json",
  quests: "quests_full.json",
  npcs: "npcs_full.json",
};
const SAVE_KEY = "jinyuan_game2_save_v1";
const SAVE_VERSION = 1;
const MENU_BG = "assets/placeholders/scene_menu_keyvisual_placeholder.png";
const REGION_MAP_BG = { "region-01": "assets/placeholders/scene_region01_map_placeholder.png" };
const REGION_SCENE_BG = {
  "region-01": "assets/placeholders/scene_region01_scene_placeholder.png",
  "region-02": "assets/placeholders/scene_region02_scene_placeholder.png",
  "region-12": "assets/placeholders/scene_region12_scene_placeholder.png",
};

const NODE_META = {
  "城市": { icon: "node_城市.png", implemented: true },
  "商店": { icon: "node_商店.png", implemented: true },
  "奖励": { icon: "node_奖励.png", implemented: true },
  "主线信标": { icon: "node_主线信标.png", implemented: true },
  "精英": { icon: "node_精英.png", implemented: true, danger: true },
  "战斗": { icon: "node_战斗.png", implemented: true },
  "休整": { icon: "node_休整.png", implemented: true },
  "事件": { icon: "node_事件.png", implemented: true, danger: true },
  "地区Boss": { icon: "node_地区Boss.png", implemented: true, danger: true },
};

const SETTINGS_KEY = "jy_settings_v1";
function loadSettings() {
  try { return { anim: "normal", intent: "simple", log: true, patterns: true, shake: true, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") }; }
  catch { return { anim: "normal", intent: "simple", log: true, patterns: true, shake: true }; }
}
const G = { pack: null, run: null, selectedNode: null, battle: null, sel: null, settle: null, reward: null, shop: null, restDone: false, showLog: false, settings: loadSettings(), scale: 1 };
function saveSettings() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(G.settings)); applySettings(); }
function applySettings() {
  document.body.dataset.anim = G.settings.anim;
  document.body.dataset.patterns = G.settings.patterns ? "on" : "off";
}
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ICON_PATHS = {
  hp: "M12 20s-7-4.6-9.2-8.6C1.2 8.6 2.6 5 6 5c2 0 3.2 1 4 2.2C10.8 6 12 5 14 5c3.4 0 4.8 3.6 3.2 6.4C19 15.4 12 20 12 20z",
  ticket: "M4 8a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z M14 6v12",
  supply: "M3 8l9-4 9 4v8l-9 4-9-4z M3 8l9 4 9-4 M12 12v8",
  rep: "M6 21V4 M6 4h11l-2.5 3.5L17 11H6",
  weather: "M7 15a4 4 0 1 1 .6-7.9A5 5 0 0 1 17 8.3 3.5 3.5 0 0 1 16.5 15z M8 18l-1 2 M12 18l-1 2 M16 18l-1 2",
  ash: "M12 3l8 4-8 4-8-4z M4 12l8 4 8-4 M4 16l8 4 8-4",
  steps: "M5 20l4-9 M9 11l3-6 M12 20l4-9 M16 11l3-6",
  lantern: "M9 3h6 M12 3v2 M8 5h8l1 9a5 5 0 0 1-10 0z M12 10v4",
  steam: "M5 14h14v3a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z M8 10c0-2 2-2 2-4 M12 10c0-2 2-2 2-4 M16 10c0-2 2-2 2-4",
  crack: "M12 3l-2 6 4 2-3 5 2 5 M12 3l3 5-2 3",
  bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 3H4z M10 21a2 2 0 0 0 4 0",
  soundOn: "M4 9v6h4l5 4V5L8 9z M16 9a4 4 0 0 1 0 6 M18.5 6.5a8 8 0 0 1 0 11",
  soundOff: "M4 9v6h4l5 4V5L8 9z M16 9l5 6 M21 9l-5 6",
};
function icon(name, cls = "ic") {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON_PATHS[name]}"/></svg>`;
}

function displayName(e) {
  if (!e) return "";
  if (e.name_status === "title_only") return e.display_name || e.name || "";
  return e.name || e.display_name || "";
}
function sceneUrl(regionId) { return REGION_SCENE_BG[regionId] || REGION_MAP_BG[regionId] || null; }
function setAtmosphere(url) {
  document.getElementById("viewport").style.backgroundImage = url ? `url('${url}')` : "none";
}
function detJitter(id, salt) {
  let h = 2166136261;
  const s = id + salt;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

async function loadPackBrowser() {
  const pack = {};
  await Promise.all(Object.entries(TABLES).map(async ([key, file]) => {
    const res = await fetch(`data/${file}`);
    if (!res.ok) throw new Error(`数据表加载失败：${file}（HTTP ${res.status}）`);
    pack[key] = await res.json();
  }));
  // relay⑤：第一阶段运行时开关读 derived/runtime_features.json（VSC 派生，真源默认不改）。缺失则回退真源。
  try {
    const rf = await fetch("data/derived/runtime_features.json");
    if (rf.ok) pack.runtimeFeatures = await rf.json();
  } catch (e) { /* 派生缺失回退真源 */ }
  return pack;
}
function featureOverride(pack) { return pack.runtimeFeatures?.features_override || null; }

/* ---------- 存档 ---------- */
function saveRun() {
  if (!G.run) return;
  localStorage.setItem(SAVE_KEY, JSON.stringify({ save_version: SAVE_VERSION, saved_at: new Date().toISOString(), run: G.run }));
}
function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data.save_version !== SAVE_VERSION) return null;
    return data;
  } catch { return null; }
}
function clearSave() { localStorage.removeItem(SAVE_KEY); }

/* ---------- 通用 UI ---------- */
let toastTimer = null;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2600);
}
function showOverlay(html) {
  $("#overlay-box").innerHTML = html;
  $("#overlay").classList.remove("hidden");
}
function hideOverlay() { $("#overlay").classList.add("hidden"); }

function repSummary(state) {
  const entries = Object.entries(state.reputation).filter(([k]) => k !== "__running").sort((a, b) => b[1] - a[1]).slice(0, 2);
  if (!entries.length) return "中立";
  return entries.map(([fid, v]) => {
    const f = G.pack.forces.forces.find((x) => x.force_id === fid);
    return `${displayName(f) || fid} ${v > 0 ? "+" : ""}${v}`;
  }).join("、");
}
function renderTopbar() {
  const bar = $("#topbar");
  if (!G.run) { bar.classList.add("hidden"); return; }
  bar.classList.remove("hidden");
  const s = G.run.state;
  const hpNow = G.battle && G.run.screen === "battle" ? G.battle.sides[0].hero.hp : s.hero_hp;
  const supplyWarn = s.supply <= 2 ? "warn" : "";
  const hpWarn = hpNow <= 10 ? "warn" : "";
  $("#resbar").innerHTML = `
    <span class="chip ${hpWarn}">${icon("hp")}生命 <b>${hpNow}</b></span>
    <span class="chip">${icon("ticket")}热票 <b>${s.heat_ticket}</b></span>
    <span class="chip ${supplyWarn}">${icon("supply")}补给 <b>${s.supply}</b></span>
    <span class="chip">${icon("rep")}声望 <b>${esc(repSummary(s))}</b></span>
    <span class="chip">${icon("weather")}天气 <b>${esc(s.weather)}</b></span>
    <span class="chip">${icon("ash")}灰烬 <b>${s.ash_level}</b> 层</span>
    <span class="chip">${icon("steps")}路程 <b>${G.run.steps}</b> 步</span>`;
}
const SCENE_SCREENS = new Set(["opening", "event", "city", "placeholder", "battle", "beacon", "actclear", "finalchoice", "ending"]);
let twTimer = null;
function stopTypewriter() { clearInterval(twTimer); twTimer = null; }
function setScreen(name) {
  stopTypewriter();
  if (G.run) G.run.screen = name;
  renderTopbar();
  $("#app").classList.toggle("no-pad", SCENE_SCREENS.has(name));
  ({ menu: renderMenu, start: renderStart, opening: renderOpening, event: renderEvent, map: renderMap, city: renderCity, placeholder: renderPlaceholder, end: renderEnd,
    battle: renderBattle, shop: renderShop, rest: renderRest, reward: renderReward, quests: renderQuests, beacon: renderBeacon,
    actclear: renderActClear, finalchoice: renderFinalChoice, ending: renderEnding }[name])();
  sfx("whoosh");
  if (G.run && !["battle"].includes(name)) saveRun();
}
function sceneShell(bgUrl, inner) {
  const bg = bgUrl ? `<div class="scene-bg" style="background-image:url('${bgUrl}')"></div>` : `<div class="scene-bg plain"></div>`;
  return `<div class="scene-fade scene-full">${bg}${inner}</div>`;
}

/* ---------- 主菜单 ---------- */
function renderMenu() {
  $("#topbar").classList.add("hidden");
  setAtmosphere(MENU_BG);
  const save = readSave();
  let contBtn = "";
  if (save) {
    const r = save.run;
    const sp = G.pack.startingPoints.starting_points.find((x) => x.start_id === r.startId);
    contBtn = `<button id="m-continue" class="primary">继续旅程（${esc(sp?.city_name || r.startId)} · 第 ${r.steps} 步 · 生命 ${r.state.hero_hp}）</button>`;
  }
  $("#app").innerHTML = sceneShell(MENU_BG, `
    <div class="menu-content">
    <h1 class="title">烬渊大陆 · 灰烬远征</h1>
    <p class="subtitle">核冬天之后，灯火重新亮起。你是无名旅人，路在脚下。</p>
    <div class="menu-list">
      ${contBtn}
      <button id="m-new">新的旅程</button>
      <div class="menu-sub">
        <button id="m-journal">旅人手记</button>
        <button id="m-codex">人物图鉴</button>
        <button id="m-cards">卡牌图鉴</button>
        <button id="m-settings">设置</button>
      </div>
    </div>
    <p class="menu-note">完整循环：选路 → 手牌对战 → 事件抉择 → 商店休整 → 任务信标 → 幕末 Boss → 三幕结局。<br>数值与文案全部读真源数据表；画面为占位美术，登记于待换清单。<br><span class="proto-chip">占位美术 · 待换正式图</span></p>
    </div>`);
  $("#m-new").onclick = () => { G.run = null; renderStart(); };
  $("#m-journal").onclick = showJournal;
  $("#m-codex").onclick = () => showCodex("npc");
  $("#m-cards").onclick = () => showCodex("card");
  $("#m-settings").onclick = showSettings;
  if (save) $("#m-continue").onclick = () => {
    G.run = save.run;
    const unsafe = ["battle", "reward", "rest", "shop", "beacon", "actclear", "finalchoice", "ending"];
    if (unsafe.includes(G.run.screen)) G.run.screen = "map";
    G.battle = null; G.sel = null;
    setScreen(G.run.screen || "map");
  };
}

/* ---------- 选出发地 ---------- */
function renderStart() {
  $("#topbar").classList.add("hidden");
  setAtmosphere(MENU_BG);
  const cards = G.pack.startingPoints.starting_points.map((s) => {
    const city = G.pack.cities.cities.find((c) => c.city_id === s.city_id);
    const art = REGION_SCENE_BG[city?.region_id];
    return `
    <div class="start-card">
      <div class="start-art" ${art ? `style="background-image:url('${art}')"` : ""}><span class="start-region">${esc(G.pack.regions.regions.find((r) => r.region_id === city?.region_id)?.name || "")}</span></div>
      <div class="start-body">
      <h2>${esc(s.city_name)}</h2>
      <div><span class="tag">${esc(s.affiliation)}</span><span class="tag warm">${esc(formatHint(s.covenant_force_and_hero_skill, G.pack.config))}</span></div>
      <p class="sit">${esc(s.situation)}</p>
      <p class="small dim">初始牌组 ${s.starting_deck_card_ids.length} 张 · ${esc(formatHint(s.hp_supply_delta, G.pack.config))} · 行囊物：${esc(formatHint(s.starting_relic, G.pack.config))}</p>
      <p class="small dim">${esc(s.route_priority)}</p>
      <button class="primary" data-start="${s.start_id}">从这里出发</button>
      </div>
    </div>`;
  }).join("");
  $("#app").innerHTML = `
    <div class="scene-fade start-scene">
    <div class="panel"><h2>选择出发地</h2><p class="dim">出发地决定第一幕地区、初始牌组与盟约英雄技能。</p>
    <div class="seed-row"><label>随机种子</label><input id="seed-input" type="number" value="20261227"><span class="small dim">同种子同地图与抽取结果，可复现</span></div></div>
    <div class="start-grid">${cards}</div>
    </div>`;
  document.querySelectorAll("[data-start]").forEach((btn) => {
    btn.onclick = () => {
      const seed = Number($("#seed-input").value) >>> 0;
      newRun(btn.dataset.start, seed);
    };
  });
}

function newRun(startId, seed) {
  const state = createCoreState(G.pack, startId, seed);
  const sp = G.pack.startingPoints.starting_points.find((x) => x.start_id === startId);
  const city = G.pack.cities.cities.find((c) => c.city_id === sp.city_id);
  state.region_id = city.region_id;
  // relay②：开局牌组以 starting_deck_card_ids 为准；缺口牌透明登记（deck_gaps）供 UI 显式标记，替身带标记非静默。
  state.deck_gaps = deckGaps(state.deck, G.pack, state.region_id);
  state.deck = sanitizeDeck(state.deck, G.pack, state.region_id);
  const baseDeck = [...state.deck];
  for (let i = 0; state.deck.length < 16; i++) state.deck.push(baseDeck[i % baseDeck.length]);
  state.delete_count = 0;
  state.upgraded = {};
  state.upgrade_used = 0;
  state.skill_upgraded = false;
  G.run = {
    startId, state, steps: 0,
    visited: [], path: [], seenEvents: [], regionsVisited: [city.region_id],
    currentEventId: state.opening_event_id, lastResult: null,
    screen: "opening",
  };
  G.selectedNode = null;
  setScreen("opening");
}

/* ---------- 开局过场：车站醒来 ---------- */
function renderOpening() {
  const r = G.run;
  const sp = G.pack.startingPoints.starting_points.find((x) => x.start_id === r.startId);
  const bg = sceneUrl(r.state.region_id);
  setAtmosphere(bg);
  const relic = sp.starting_relic_id ? G.pack.relics.relics.find((x) => x.relic_id === sp.starting_relic_id) : null;
  $("#app").innerHTML = sceneShell(bg, `
    <div class="scene-top">
      <div class="overline">${esc(sp.affiliation)} · 第一幕即将开始</div>
      <div class="event-title">${esc(sp.city_name)}</div>
    </div>
    <div class="scene-bottom">
      <div class="event-skeleton"><span id="op-text"></span><span class="caret"></span></div>
      <button id="op-go" class="primary">背起行囊，出发</button>
    </div>`);
  const full = `${sp.situation}。行囊里是一套 ${r.state.deck.length} 张的牌组、${formatHint(sp.hp_supply_delta, G.pack.config)} 的家底${relic ? `，还有一件「${displayName(relic)}」` : ""}，和一张去往远方的车票。不交代身世，路在脚下。`;
  const el = $("#op-text");
  let i = 0;
  twTimer = setInterval(() => {
    i += 2;
    el.textContent = full.slice(0, i);
    if (i >= full.length) stopTypewriter();
  }, 24);
  el.parentElement.onclick = () => { stopTypewriter(); el.textContent = full; };
  $("#op-go").onclick = () => setScreen("event");
}

/* ---------- 剧情事件 ---------- */
function conditionReason(cond, state) {
  const cfg = G.pack.config;
  const reasons = [];
  if (cond.region_id && state.region_id && cond.region_id !== state.region_id) {
    const rg = G.pack.regions.regions.find((x) => x.region_id === cond.region_id);
    reasons.push(`需要在${rg?.name || cond.region_id}`);
  }
  if (cond.heat_ticket_min != null) {
    const need = Number(resolveCfg(cond.heat_ticket_min, cfg));
    if (state.heat_ticket < need) reasons.push(`热票不足（需 ${need}，现有 ${state.heat_ticket}）`);
  }
  if (cond.supply_min != null && state.supply < cond.supply_min) reasons.push(`补给不足（需 ${cond.supply_min}）`);
  if (cond.alternative_relic_type && !(state.relics.length > 0)) reasons.push("需要持有行囊物");
  return reasons.join("；");
}

function renderEvent() {
  const r = G.run;
  const ui = G.pack.eventsUiClean.events.find((e) => e.event_id === r.currentEventId);
  const logic = G.pack.events.events.find((e) => e.event_id === r.currentEventId);
  const bg = sceneUrl(r.state.region_id);
  setAtmosphere(bg);
  if (!ui || !logic) { $("#app").innerHTML = `<div class="panel">事件数据缺失：${esc(r.currentEventId)}</div>`; return; }
  const rendered = renderEventOptions(ui, r.state, G.pack.config);
  const storyCards = [...new Set(r.state.deck)].map((id) => {
    const card = G.pack.cards.cards.find((c) => c.card_id === id);
    return card ? { ...card, copies: r.state.deck.filter((x) => x === id).length } : null;
  }).filter(Boolean).slice(0, 8);
  const storyHand = !r.lastResult ? `
    <div class="story-hand">
      <p class="small dim">从同一副牌中选一张介入事件；选择结果时会把牌与后果记入本局手记，牌仍留在战斗牌组。</p>
      <div class="pick-row">${storyCards.map((c) => `
        <button class="pick-slot story-card ${r.storyCardSelected === c.card_id ? "on" : ""}" data-story-card="${esc(c.card_id)}" aria-pressed="${r.storyCardSelected === c.card_id}">
          ${cardHtml({ ...c, type: c.card_type, atk: c.attack, hp: c.health, text: c.effect_skeleton })}
          <span class="small">持有 ×${c.copies}</span>
        </button>`).join("")}</div>
      ${r.storyCardSelected ? `<p class="small">已选择介入牌：${esc(G.pack.cards.cards.find((c) => c.card_id === r.storyCardSelected)?.name || r.storyCardSelected)}</p>` : ""}
    </div>` : "";
  const opts = rendered.map((o, i) => {
    const reason = o.enabled ? "" : conditionReason(logic.options[i].condition || {}, r.state);
    const hints = [
      o.sys_hint.cost ? `<span class="cost">代价：${esc(o.sys_hint.cost)}</span>` : "",
      o.sys_hint.gain ? `<span class="gain">收益：${esc(o.sys_hint.gain)}</span>` : "",
      o.sys_hint.risk ? `<span>风险：${esc(o.sys_hint.risk)}</span>` : "",
    ].filter(Boolean).join("　");
    return `<button class="opt ${o.fallback ? "fallback" : ""}" data-opt="${i}" ${o.enabled ? "" : "disabled"} style="animation-delay:${i * 70}ms">
      <span class="opt-num">${String(i + 1).padStart(2, "0")}</span>
      <span class="opt-main">
        <span class="opt-text">${esc(o.ui_text)}${o.fallback ? ' <span class="tag">退路</span>' : ""}</span>
        ${hints ? `<span class="opt-hint">${hints}</span>` : ""}
        ${reason ? `<span class="opt-reason">不可选：${esc(reason)}</span>` : ""}
      </span>
    </button>`;
  }).join("");
  const body = r.lastResult ? `
    <div class="result-box">
      <h3>选择已生效</h3>
      ${r.lastResult.costText ? `<p class="small">付出：${esc(r.lastResult.costText)}</p>` : ""}
      ${r.lastResult.gainText ? `<p class="small">获得：${esc(r.lastResult.gainText)}</p>` : ""}
      ${r.lastResult.storyCard ? `<p class="small">介入牌「${esc(r.lastResult.storyCard.name)}」已记入本局手记；这张牌仍在牌组中，可于战斗抽到并打出。</p>` : ""}
      ${r.lastResult.battle ? `<p class="small">这个选择引来了一场战斗。继续即进入手牌对战。</p>` : ""}
      ${r.lastResult.echo ? `<p class="small dim">这件事留下了回响，之后还会被人提起。</p>` : ""}
      <button id="ev-continue" class="primary">继续上路</button>
    </div>` : `<div class="opt-grid">${opts}</div>`;
  $("#app").innerHTML = sceneShell(bg, `
    <div class="scene-top">
      <div class="overline">${esc(ui.city)} · ${esc(ui.scene_day)}</div>
      <div class="event-title">${esc(ui.title_direction)}</div>
      <div class="event-meta">场景骨架 · 正式正文由 DSH 回填 · 画面为占位美术</div>
    </div>
    <div class="scene-bottom">
      <div class="event-skeleton">${esc(ui.scene_skeleton)}</div>
      ${storyHand}
      ${body}
      ${r.lastResult ? "" : `<div class="key-hint">按 1–4 快速选择</div>`}
    </div>`);
  if (!r.lastResult) {
    document.querySelectorAll("[data-story-card]").forEach((btn) => {
      btn.onclick = () => {
        r.storyCardSelected = r.storyCardSelected === btn.dataset.storyCard ? null : btn.dataset.storyCard;
        renderEvent();
      };
    });
    document.querySelectorAll("[data-opt]").forEach((btn) => {
      btn.onclick = () => chooseOption(Number(btn.dataset.opt), logic, r.storyCardSelected);
    });
  } else {
    $("#ev-continue").onclick = () => {
      const wasBattle = r.lastResult?.battle;
      r.lastResult = null; r.currentEventId = null;
      if (wasBattle) startBattle({ node_id: r.state.current_node_id, node_type: "战斗" });
      else if (r.returnToCity) { r.returnToCity = false; setScreen("city"); }
      else setScreen("map");
    };
  }
}

function chooseOption(idx, logicEvent, storyCardId = null) {
  const r = G.run;
  const opt = logicEvent.options[idx];
  const result = applyOption(r.state, opt, G.pack.config);
  if (!r.seenEvents.includes(logicEvent.event_id)) r.seenEvents.push(logicEvent.event_id);
  const storyCard = storyCardId ? G.pack.cards.cards.find((c) => c.card_id === storyCardId) : null;
  if (storyCard) {
    r.storyCardUses ||= [];
    r.storyCardUses.push({ event_id: logicEvent.event_id, card_id: storyCard.card_id, option_id: opt.option_id });
    r.state.event_flags ||= [];
    const cardFlag = `story_card_used:${logicEvent.event_id}:${storyCard.card_id}`;
    if (!r.state.event_flags.includes(cardFlag)) r.state.event_flags.push(cardFlag);
  }
  r.lastResult = {
    costText: formatHint(opt.immediate_cost?.text || "", G.pack.config),
    gainText: formatHint(opt.immediate_gain?.text || "", G.pack.config),
    storyCard,
    echo: result.echo_target, battle: result.trigger_battle,
  };
  r.storyCardSelected = null;
  sfx("confirm");
  renderTopbar();
  renderEvent();
  saveRun();
}

/* ---------- 地图 ---------- */
function currentMap() {
  return G.pack.maps.maps.find((m) => m.region_id === G.run.state.region_id);
}
function reachableIds() {
  const r = G.run;
  const map = currentMap();
  if (!r.state.current_node_id) return new Set(map.nodes.filter((n) => n.layer === 1).map((n) => n.node_id));
  const cur = map.nodes.find((n) => n.node_id === r.state.current_node_id);
  const links = new Set((cur?.upward_links || []).filter(Boolean));
  if (cur && cur.layer === map.layer_count && cur.node_type !== "地区Boss") {
    map.nodes.filter((n) => n.layer === map.layer_count && n.node_type === "地区Boss").forEach((n) => links.add(n.node_id));
  }
  return links;
}
function nodePos(map, n) {
  const slots = map.nodes.filter((x) => x.layer === n.layer).length;
  const bx = ((n.slot - 0.5) / slots) * 100;
  const by = 96 - ((n.layer - 0.5) / map.layer_count) * 90;
  const x = Math.min(94, Math.max(6, bx + (detJitter(n.node_id, "x") - 0.5) * 7));
  const y = Math.min(95, Math.max(5, by + (detJitter(n.node_id, "y") - 0.5) * 4));
  return { x, y };
}

function renderMap() {
  const r = G.run;
  const map = currentMap();
  const bg = REGION_MAP_BG[r.state.region_id] || null;
  setAtmosphere(bg || sceneUrl(r.state.region_id));
  const reach = reachableIds();
  const visited = new Set(r.visited);
  const walkedEdges = new Set(r.path.map(([a, b]) => `${a}->${b}`));
  const pos = {};
  map.nodes.forEach((n) => { pos[n.node_id] = nodePos(map, n); });
  const lines = map.nodes.flatMap((n) => (n.upward_links || []).filter(Boolean).map((l) => {
    const a = pos[n.node_id], b = pos[l];
    if (!a || !b) return "";
    const walked = walkedEdges.has(`${n.node_id}->${l}`);
    const active = n.node_id === r.state.current_node_id && reach.has(l);
    const stroke = walked ? "#d9a05b" : active ? "#e08a3c" : "#4a5665";
    const width = walked || active ? 3 : 1.4;
    const dash = walked || active ? "" : 'stroke-dasharray="5 5"';
    const mx = (a.x + b.x) / 2 + (detJitter(n.node_id + l, "c") - 0.5) * 10;
    const my = (a.y + b.y) / 2;
    const opacity = walked || active ? 0.95 : 0.5;
    return `<path d="M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}" fill="none" stroke="${stroke}" stroke-width="${width}" ${dash} opacity="${opacity}" vector-effect="non-scaling-stroke"/>`;
  })).join("");
  const nodeBtns = map.nodes.map((n) => {
    const p = pos[n.node_id];
    const meta = NODE_META[n.node_type] || {};
    const cls = [
      "node",
      n.node_type === "地区Boss" ? "boss" : "",
      visited.has(n.node_id) ? "visited" : reach.has(n.node_id) ? "reachable" : "locked",
      n.node_id === r.state.current_node_id ? "current" : "",
      n.node_id === G.selectedNode ? "selected" : "",
    ].join(" ");
    return `<button class="${cls}" style="left:${p.x}%;top:${p.y}%" data-node="${n.node_id}" title="${esc(n.node_type)}">
      <img src="assets/placeholders/nodes/${meta.icon}" alt=""><span class="nlabel">${esc(n.node_type)}</span></button>`;
  }).join("");
  const sideHtml = G.selectedNode ? previewHtml(G.selectedNode) : `
    <div class="panel"><h2>选路</h2>
      <p class="small dim">发亮的是可走的下一步；暖色实线是走过的路。只能沿连线向上走，走过不能回头。</p>
      <p class="small dim">点击一个节点查看类型与风险预览，再确认前往。精英与 Boss 不可逃跑。</p>
      <div class="side-btns"><button id="side-quests">任务日志</button><button id="side-deck">牌组 ${r.state.deck.length} 张</button>
      ${map.nodes.some((n) => n.node_type === "城市" && visited.has(n.node_id) && n.node_id !== r.state.current_node_id)
        ? '<button id="map-return-city">返回城市</button>' : ""}</div>
      <div class="map-legend">${Object.entries(NODE_META).map(([t, m]) => `<span><img class="legend-icon" src="assets/placeholders/nodes/${m.icon}" alt="">${t}</span>`).join("")}</div>
    </div>`;
  $("#app").innerHTML = `
    <div class="map-wrap scene-fade">
      <div class="map-canvas ${bg ? "has-bg" : ""}" ${bg ? `style="background-image:url('${bg}')"` : ""}>
        <div class="map-title">${esc(map.name)} · 第${["一", "二", "三"][r.state.act - 1] || r.state.act}幕${bg ? ' <span class="meta-note">背景占位美术</span>' : ""}</div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${nodeBtns}
      </div>
      <div class="map-side">${sideHtml}</div>
    </div>`;
  document.querySelectorAll("[data-node]").forEach((btn) => {
    btn.onclick = () => clickNode(btn.dataset.node);
  });
  const go = $("#btn-travel");
  if (go) go.onclick = () => travelTo(G.selectedNode);
  const sq = $("#side-quests");
  if (sq) sq.onclick = () => showQuestBoard(false);
  const sd = $("#side-deck");
  if (sd) sd.onclick = showDeck;
  const returnCity = $("#map-return-city");
  if (returnCity) returnCity.onclick = () => setScreen("city");
}

function previewHtml(nodeId) {
  const r = G.run;
  const map = currentMap();
  const n = map.nodes.find((x) => x.node_id === nodeId);
  const meta = NODE_META[n.node_type] || {};
  const reach = reachableIds();
  const pv = buildRiskPreview(r.state, G.pack, nodeId);
  let enemyLine = "";
  if (n.node_type === "精英" || n.node_type === "地区Boss") {
    const tier = n.node_type === "精英" ? "地区精英" : null;
    const enemy = G.pack.enemies.enemies.find((e) => e.region_id === r.state.region_id && (tier ? e.tier === tier : e.tier !== "地区精英"));
    if (enemy) enemyLine = `<div class="preview-row"><b>强敌：</b>${esc(displayName(enemy))}　${esc(formatHint(enemy.mechanic || "", G.pack.config))}</div>`;
  } else if (pv.enemy_mechanic) {
    enemyLine = `<div class="preview-row"><b>强敌机制：</b>${esc(formatHint(pv.enemy_mechanic, G.pack.config))}</div>`;
  }
  const known = n.node_type === "事件"
    ? `<div class="preview-row"><b>已知信息：</b>未知事件，具体遭遇进节点才揭晓</div>`
    : n.node_type === "城市"
      ? `<div class="preview-row"><b>已知信息：</b>${esc(G.pack.cities.cities.find((c) => c.region_id === r.state.region_id)?.name || "")}，可进城看风貌</div>`
      : ["战斗", "精英", "地区Boss"].includes(n.node_type)
        ? `<div class="preview-row"><b>已知信息：</b>${esc(displayName(G.pack.enemies.enemies.find((e) => e.region_id === r.state.region_id && (n.node_type === "精英" ? e.tier === "地区精英" : n.node_type === "地区Boss" ? e.tier === "地区Boss" : e.tier === "普通")) || {}))} 的手牌小队</div>`
        : n.node_type === "休整"
          ? `<div class="preview-row"><b>已知信息：</b>炉火帐篷：治疗、升级一张卡、删一张卡，三选一</div>`
          : n.node_type === "商店"
            ? `<div class="preview-row"><b>已知信息：</b>货摊灯笼：五张卡、两件行囊物、删卡与补给</div>`
            : n.node_type === "奖励"
              ? `<div class="preview-row"><b>已知信息：</b>封存货箱：行囊物三选一</div>`
              : `<div class="preview-row"><b>已知信息：</b>主线信标：委托的关键一步</div>`;
  const canGo = reach.has(nodeId);
  return `
    <div class="panel">
      <h2><img class="preview-icon" src="assets/placeholders/nodes/${meta.icon}" alt="">${esc(n.node_type)}</h2>
      ${known}
      <div class="preview-row"><b>地区规则：</b>${esc(pv.region_env || "无").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")}</div>
      <div class="preview-row"><b>天气：</b>${esc(pv.weather)}</div>
      <div class="preview-row"><b>灰烬：</b>${esc(pv.ash_level || "无")}</div>
      ${enemyLine}
      <div class="preview-row"><b>补给消耗：</b>${meta.danger ? G.pack.config.core_state_defaults.supply_cost_danger : G.pack.config.core_state_defaults.supply_cost_normal}（危险路线消耗更高）</div>
      ${canGo
        ? `<button id="btn-travel" class="primary">前往此节点</button>`
        : `<p class="small dim">此节点当前不可达：只能从当前位置沿连线向上走。</p>`}
    </div>`;
}

function clickNode(nodeId) {
  const reach = reachableIds();
  const visited = new Set(G.run.visited);
  if (visited.has(nodeId) && nodeId !== G.run.state.current_node_id) {
    toast("走过的路不能回头。");
    return;
  }
  if (!reach.has(nodeId) && nodeId !== G.run.state.current_node_id) {
    toast("不可达：只能从当前位置沿连线向上走，不扣任何资源。");
    return;
  }
  G.selectedNode = nodeId;
  renderMap();
}

function travelTo(nodeId) {
  const r = G.run;
  const map = currentMap();
  const n = map.nodes.find((x) => x.node_id === nodeId);
  if (!reachableIds().has(nodeId)) { toast("不可达。"); return; }
  const d = G.pack.config.core_state_defaults;
  const meta = NODE_META[n.node_type] || {};
  const cost = meta.danger ? d.supply_cost_danger : d.supply_cost_normal;
  if (r.state.supply <= 0) r.state.hero_hp -= d.supply_zero_damage_per_step;
  r.state.supply = Math.max(0, r.state.supply - cost);
  r.state.weather = pickByStream(r.state, "map_generation", G.pack.regions.weather.map((w) => w.name), G.pack.config);
  const prev = r.state.current_node_id;
  if (prev) r.path.push([prev, nodeId]);
  r.visited.push(nodeId);
  r.state.current_node_id = nodeId;
  r.steps += 1;
  G.selectedNode = null;
  if (r.state.hero_hp <= 0) { finishRun("fell", "补给耗尽，倒在雪地里"); return; }
  const progressed = progressQuests(r.state, G.pack, nodeId);
  if (progressed.length) toast(`任务推进：${progressed.map((q) => q.title).join("、")}（进城交付）`);
  if (n.node_type === "事件") {
    let pool = n.event_pool.filter((e) => !r.seenEvents.includes(e));
    if (!pool.length) pool = n.event_pool;
    const missed = G.pack.quests.quests.find((q) => q.missed_flag && r.state.event_flags.includes(q.missed_flag) && q.catchup_event_id && pool.includes(q.catchup_event_id));
    r.currentEventId = missed ? missed.catchup_event_id : pickByStream(r.state, "event_pool_draw", pool, G.pack.config);
    r.lastResult = null;
    setScreen("event");
    return;
  }
  if (n.node_type === "城市") {
    const cap = G.pack.config.core_state_defaults.starting_supply;
    if (!r.cityRefilled?.[nodeId]) {
      r.cityRefilled ||= {};
      r.cityRefilled[nodeId] = true;
      const add = Math.round(cap * G.pack.config.core_state_defaults.city_supply_refill_ratio);
      r.state.supply = Math.min(cap, r.state.supply + add);
      toast(`城市补给站补充了 ${add} 份补给`);
    }
    setScreen("city");
    return;
  }
  if (n.node_type === "商店") { G.shop = shopStock(r.state, G.pack); setScreen("shop"); return; }
  if (n.node_type === "休整") { G.restDone = false; setScreen("rest"); return; }
  if (n.node_type === "奖励") {
    const relics = [];
    const bag = G.pack.relics.relics.filter((x) => !r.state.relics.includes(x.relic_id));
    for (let i = 0; i < 3 && bag.length; i++) relics.push(bag.splice(Math.floor(nextRandom(r.state, "reward_card_choice", G.pack.config) * bag.length), 1)[0]);
    G.reward = { tier: "treasure", choices: null, relics, tickets: 0 };
    setScreen("reward");
    return;
  }
  if (n.node_type === "主线信标") { setScreen("beacon"); return; }
  if (["战斗", "精英", "地区Boss"].includes(n.node_type)) { startBattle(n); return; }
  setScreen("placeholder");
}

function startBattle(node) {
  const r = G.run;
  G.battle = buildBattle(r.state, G.pack, node);
  if (r.state.skill_upgraded) {
    const h = G.pack.heroes.heroes.find((x) => x.force_id === covenantForce(r.state, G.pack));
    if (h?.upgrade_skill) G.battle.sides[0].skill = { name: h.upgrade_skill.name, clauses: parseEffect(h.upgrade_skill.effect.replace(/^升级后[：:]/, "")), upgraded: true };
  }
  G.sel = null; G.settle = null; G.showLog = false; G.overSfx = false;
  setScreen("battle");
}

/* ---------- 城市（真实数据展示） ---------- */
function renderCity() {
  const r = G.run;
  const city = G.pack.cities.cities.find((c) => c.region_id === r.state.region_id);
  const regionEvents = G.pack.eventsUiClean.events.filter((e) => e.region_id === r.state.region_id && e.act === r.state.act);
  const regionNpcs = G.pack.npcs.npcs.filter((n) => n.region_id === r.state.region_id && n.active_in?.includes("full"));
  const bg = sceneUrl(r.state.region_id);
  setAtmosphere(bg);
  if (!city) { setScreen("placeholder"); return; }
  $("#app").innerHTML = sceneShell(bg, `
    <div class="scene-top">
      <div class="overline">${esc(city.affiliation)} · 城市风貌</div>
      <div class="event-title">${esc(city.name)}</div>
      <div class="event-meta">城市入口 · ${regionEvents.length} 条本地事件 · ${regionNpcs.length} 位登记人物</div>
    </div>
    <div class="scene-bottom">
      <div class="city-grid">
        <div class="city-cell"><h3>${icon("lantern")}奇观</h3><p>${esc(formatHint(city.spectacle, G.pack.config))}</p></div>
        <div class="city-cell"><h3>${icon("steam")}烟火</h3><p>${esc(formatHint(city.daily_life, G.pack.config))}</p></div>
        <div class="city-cell"><h3>${icon("crack")}裂缝</h3><p>${esc(formatHint(city.fracture, G.pack.config))}</p></div>
        <div class="city-cell"><h3>${icon("bell")}余韵</h3><p>${esc(formatHint(city.afterglow, G.pack.config))}</p></div>
      </div>
      <div class="city-actions">
        <button id="city-event">本地事件（${regionEvents.length}）</button>
        <button id="city-npcs">本地人物（${regionNpcs.length}）</button>
        <button id="city-shop">市场（买卡／删卡／补给）</button>
        <button id="city-quests">任务板（接取／交付）</button>
        <button id="city-work">工坊（升级一张卡）</button>
        <button id="city-codex">图鉴与手记</button>
        <button id="city-deck">整理牌组</button>
      </div>
      <button id="city-encounter">城市遭遇（进入战斗）</button>
      <button id="city-leave" class="primary">离开城市，继续上路</button>
    </div>`);
  $("#city-leave").onclick = () => setScreen("map");
  $("#city-event").onclick = () => showCityEvents(regionEvents);
  $("#city-npcs").onclick = () => showCityNpcs(regionNpcs);
  $("#city-shop").onclick = () => { r.returnToCity = true; G.shop = shopStock(r.state, G.pack); setScreen("shop"); };
  $("#city-quests").onclick = () => showQuestBoard(true);
  $("#city-codex").onclick = () => showCityReference();
  $("#city-deck").onclick = showDeck;
  $("#city-encounter").onclick = () => {
    r.returnToCity = true;
    startBattle({ node_id: `CITY-${city.city_id}`, node_type: "战斗" });
  };
  $("#city-work").onclick = () => {
    if ((r.state.upgrade_used || 0) >= 1) { toast("本局工坊升级次数已用完。"); return; }
    showDeckPicker("工坊升级一张随从", 0, (idx) => {
      if (upgradeCard(r.state, G.pack, idx)) {
        saveRun(); toast("卡牌已升级，下一场战斗生效。"); sfx("confirm");
      } else toast("这张卡无法升级。");
      renderCity();
    }, (c) => c?.card_type === "随从");
  };
}

function showCityEvents(events) {
  const r = G.run;
  const unseen = events.filter((e) => !r.seenEvents.includes(e.event_id));
  const rows = (unseen.length ? unseen : events).map((e) =>
    `<button class="quest-row" data-city-event="${esc(e.event_id)}"><b>${esc(e.title_direction)}</b><span>${esc(e.emotion)} · ${esc(e.scarcity.join("／"))}</span><p>${esc(e.scene_skeleton)}</p></button>`).join("");
  showOverlay(`<h2>城市本地事件</h2><div class="quest-list">${rows || '<p class="small dim">本地区当前没有可展示的事件。</p>'}</div><p><button id="ov-close">返回城市</button></p>`);
  document.querySelectorAll("[data-city-event]").forEach((el) => {
    el.onclick = () => {
      r.currentEventId = el.dataset.cityEvent;
      r.lastResult = null;
      r.returnToCity = true;
      hideOverlay();
      setScreen("event");
    };
  });
  $("#ov-close").onclick = hideOverlay;
}

function showCityNpcs(npcs) {
  const visited = G.run.state.npc_visits || [];
  const rows = npcs.map((n) => {
    const seen = visited.includes(n.npc_id);
    return `<div class="quest-row"><b>${esc(displayName(n))}</b><span>${esc(n.identity_title || "")}</span>
      <button data-npc-visit="${esc(n.npc_id)}" ${seen ? "disabled" : ""}>${seen ? "已记入本局来访" : "记录来访"}</button></div>`;
  }).join("");
  showOverlay(`<h2>霜喉港 · 人物登记</h2><div class="quest-list">${rows || '<p class="small dim">本地区没有可见人物记录。</p>'}</div><p><button id="ov-close">返回城市</button></p>`);
  document.querySelectorAll("[data-npc-visit]").forEach((el) => {
    el.onclick = () => {
      G.run.state.npc_visits ||= [];
      if (!G.run.state.npc_visits.includes(el.dataset.npcVisit)) G.run.state.npc_visits.push(el.dataset.npcVisit);
      saveRun();
      showCityNpcs(npcs);
    };
  });
  $("#ov-close").onclick = hideOverlay;
}

function showCityReference() {
  showCodex("npc");
  const close = $("#ov-close");
  if (!close) return;
  const p = document.createElement("p");
  p.innerHTML = '<button id="city-journal">旅人手记</button>';
  close.parentElement.before(p);
  $("#city-journal").onclick = showJournal;
}

/* ---------- 未实现节点占位 ---------- */
function renderPlaceholder() {
  const r = G.run;
  const map = currentMap();
  const n = map.nodes.find((x) => x.node_id === r.state.current_node_id);
  const isBoss = n.node_type === "地区Boss";
  const bg = sceneUrl(r.state.region_id);
  setAtmosphere(bg);
  $("#app").innerHTML = sceneShell(bg, `
    <div class="scene-top">
      <div class="event-title"><img class="preview-icon" src="assets/placeholders/nodes/${NODE_META[n.node_type]?.icon}" alt="">${esc(n.node_type)}</div>
    </div>
    <div class="scene-bottom">
      <div class="event-skeleton">
        <p><span class="tag placeholder">占位</span>该节点类型的内容尚未实现（后续派工单补齐），此处不模拟任何结算。</p>
        ${isBoss
          ? `<p class="dim">这里是第一幕的终点。Boss 战与幕间推进属于后续里程碑，本原型到此为止。</p>`
          : `<p class="dim">路程与补给已按规则推进，节点标记为已走过。</p>`}
      </div>
      ${isBoss
        ? `<button id="ph-menu">返回主菜单</button>`
        : `<button id="ph-back" class="primary">返回地图继续选路</button>`}
    </div>`);
  if (isBoss) $("#ph-menu").onclick = () => { G.run = null; clearSave(); renderMenu(); };
  else $("#ph-back").onclick = () => setScreen("map");
}

/* ---------- 旅程结束 ---------- */
function finishRun(outcome, cause, ending = null) {
  const r = G.run;
  const record = {
    date: new Date().toISOString().slice(0, 10), seed: r.state.seed, start: r.startId,
    steps: r.steps, act: r.state.act, outcome, cause: cause || "",
    hp: Math.max(0, r.state.hero_hp),
    hint: crossRunHint(outcome, cause),
    ending: ending ? ending.id + " " + ending.name : null,
    quests: Object.values(r.state.quests).filter((s) => s === "已完成").length,
    deck: r.state.deck.length,
    storyCardUses: [...(r.storyCardUses || [])],
  };
  journalPush(record);
  G.endInfo = record;
  clearSave();
  G.run = null;
  G.battle = null;
  setScreen(ending ? "ending" : "end");
}
/* 11号§八「输给Boss不白打」：手记记录剩余生命+死因+跨局提示。 */
function crossRunHint(outcome, cause) {
  if (outcome === "clear") return "下一局：试试别的出发地与盟约，曲线与联动会不同。";
  if (/疲劳|抽空/.test(cause || "")) return "下一局：牌库抽空会递增疲劳，别过度抽牌，留牌打后期。";
  if (/投降/.test(cause || "")) return "下一局：精英/Boss 不可逃跑，开局先站场再考虑换血。";
  if (/补给/.test(cause || "")) return "下一局：补给归零每步扣血，路过城市/商店记得补补给。";
  return "下一局：先解威胁随从再打脸，血线低于一半优先治疗/休整。";
}
function renderEnd() {
  setAtmosphere(MENU_BG);
  const info = G.endInfo || { steps: G.run?.steps || 0, cause: "" };
  const cleared = info.outcome === "clear";
  const title = cleared ? "三幕走完 · 旅程收束" : "旅程就此收束";
  const flavor = cleared
    ? "旅人活着走出了烬渊。原型档的故事到这里收束，四结局正文待 DSH 按 text_contract 回填后开放。"
    : "旅人倒在雪地里，被路过的商队救起。这一局的故事到这里为止。";
  $("#app").innerHTML = sceneShell(MENU_BG, `
    <div class="end-box">
      <h1>${title}</h1>
      <p>${flavor}</p>
      ${info.hp != null ? `<p class="small">剩余生命 <b>${info.hp}</b> · ${cleared ? "收束" : "死因"}：${esc(info.cause || "未知")}</p>` : ""}
      ${info.hint ? `<p class="dim small" style="margin-top:6px">${esc(info.hint)}</p>` : ""}
      <p class="dim small">共走了　共走了 ${info.steps} 步 · 第 ${info.act || 1} 幕 · 完成委托 ${info.quests || 0} 件。已记入旅人手记。</p>
      <p style="margin-top:20px"><button id="end-menu" class="primary">返回主菜单</button> <button id="end-journal">翻看手记</button></p>
    </div>`);
  $("#end-menu").onclick = () => { G.run = null; renderMenu(); };
  $("#end-journal").onclick = showJournal;
}

/* ---------- 牌组与开发查看 ---------- */
function showDeck() {
  const counts = {};
  G.run.state.deck.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
  const rows = Object.entries(counts).map(([id, n]) => {
    const c = G.pack.cards.cards.find((x) => x.card_id === id);
    const stats = c?.card_type === "随从" ? (c.attack != null && c.health != null ? `${c.attack}/${c.health}` : "缺（数据未填）") : "—";
    return `<tr><td>${esc(id)}</td><td>${esc(displayName(c) || "？")}</td><td>${c?.card_type ?? "？"}</td><td>${c?.cost ?? "？"}</td><td>${stats}</td><td>${n}</td></tr>`;
  }).join("");
  const gaps = G.run.state.deck_gaps || [];
  const gapRows = gaps.map((g) => `<tr><td>${esc(g.original)}</td><td>${esc(g.original_name)}</td><td>${esc(g.standin)}</td><td>${esc(g.reason)}</td></tr>`).join("");
  showOverlay(`
    <h2>当前牌组（${G.run.state.deck.length} 张）</h2>
    <table class="deck-table"><tr><th>编号</th><th>卡名</th><th>牌型</th><th>费用</th><th>攻/生</th><th>张数</th></tr>${rows}</table>
    ${gaps.length ? `<h3 style="margin-top:14px">数据缺口·透明替身（${gaps.length} 张，待 DSH 回填后还原）</h3>
    <p class="dim small">下列原牌因缺身材/仅 full 版/未开放，暂以同型同费近邻替身占位，非静默替换；真源未改。</p>
    <table class="deck-table"><tr><th>原编号</th><th>原卡名</th><th>替身编号</th><th>原因</th></tr>${gapRows}</table>` : ""}
    <p style="margin-top:12px"><button id="ov-close">关闭</button></p>`);
  $("#ov-close").onclick = hideOverlay;
}
function showDev() {
  const r = G.run;
  const dump = JSON.stringify({ seed: r.state.seed, steps: r.steps, rng_streams_progress: r.state.rng_streams_progress, reputation: r.state.reputation, event_flags: r.state.event_flags, quest_flags: r.state.quest_flags, visited: r.visited, seenEvents: r.seenEvents, state: r.state }, null, 2);
  showOverlay(`
    <h2>开发查看</h2>
    <p class="small dim">种子 ${r.state.seed} · 已写事件标记 ${r.state.event_flags.length} 条 · 任务标记 ${r.state.quest_flags.length} 条</p>
    <h3>事件标记</h3><div class="flag-list">${r.state.event_flags.map(esc).join("<br>") || "（无）"}</div>
    <h3>状态导出（可复制存档排查）</h3>
    <textarea readonly id="dev-dump">${esc(dump)}</textarea>
    <p style="margin-top:12px">
      <button id="dev-copy">复制导出</button>
      <button id="dev-wipe">清除存档并回主菜单</button>
      <button id="ov-close">关闭</button>
    </p>`);
  $("#dev-copy").onclick = () => { $("#dev-dump").select(); navigator.clipboard?.writeText($("#dev-dump").value); toast("已复制到剪贴板"); };
  $("#dev-wipe").onclick = () => {
    if (confirm("确定清除存档并返回主菜单？此操作不可撤销。")) { clearSave(); G.run = null; hideOverlay(); renderMenu(); }
  };
  $("#ov-close").onclick = hideOverlay;
}

/* ---------- 卡牌渲染与战斗反馈 ---------- */
const RARITY_CLS = { 普通: "r-common", 稀有: "r-rare", 史诗: "r-epic", 传说: "r-legend" };
function cardHtml(c, extra = "") {
  const stats = c.type === "随从" || c.card_type === "随从" ? `<span class="c-atk">${c.atk ?? c.attack}</span><span class="c-hp">${c.hp ?? c.health}</span>` : "";
  const kws = (c.keywords || []).slice(0, 3).map((k) => `<i>${esc(k)}</i>`).join("");
  return `<div class="ccard ${RARITY_CLS[c.rarity] || "r-common"} ${extra}">
    <span class="c-cost">${c.cost}</span>
    <span class="c-name">${esc(c.name)}</span>
    <span class="c-type">${esc(c.type || c.card_type)}${c.race ? "·" + esc(c.race) : ""}</span>
    <span class="c-text">${esc(c.text || c.effect_skeleton || "")}</span>
    <span class="c-kws">${kws}</span>${stats}
  </div>`;
}
function floatAt(el, text, cls) {
  if (!el) return;
  const vp = document.getElementById("viewport");
  const a = el.getBoundingClientRect(), v = vp.getBoundingClientRect();
  const span = document.createElement("span");
  span.className = "floater " + (cls || "");
  span.textContent = text;
  span.style.left = (a.left + a.width / 2 - v.left) + "px";
  span.style.top = (a.top - v.top) + "px";
  vp.appendChild(span);
  setTimeout(() => span.remove(), 1000);
}
function shake() {
  if (!G.settings.shake) return;
  const vp = document.getElementById("viewport");
  vp.classList.remove("shake");
  void vp.offsetWidth;
  vp.classList.add("shake");
}
function intentText(b) {
  if (G.settings.intent === "off") return "";
  const e = b.sides[1];
  const hasDmg = e.hand.some((c) => (c.clauses || []).some((x) => ["dmg_minion", "dmg_all", "dmg_hero"].includes(x.kind)));
  const base = hasDmg ? "蓄力法术" : e.board.length ? "准备进攻" : "铺场发育";
  if (G.settings.intent === "simple") return base;
  return base + (e.hand[0] ? `·手牌首张「${e.hand[0].name}」` : "");
}

/* ---------- 卡牌战斗 ---------- */
function renderBattle() {
  const b = G.battle, r = G.run;
  if (!b) { setScreen("map"); return; }
  if (b.over && !G.overSfx) { G.overSfx = true; sfx(b.over === "win" ? "win" : "lose"); }
  const bg = REGION_MAP_BG[r.state.region_id] || sceneUrl(r.state.region_id);
  setAtmosphere(bg);
  const me = b.sides[0], foe = b.sides[1];
  const tg = G.sel?.kind === "atk" ? attackTargets(b, 0) : null;
  const handTargeting = G.sel?.kind === "hand" ? b.sides[0].hand[G.sel.idx] : null;
  const needsFoe = handTargeting && handTargeting.clauses.some((c) => ["dmg_minion", "freeze", "silence", "mark", "dmg_hero"].includes(c.kind));
  const needsFriend = handTargeting && handTargeting.clauses.some((c) => ["buff", "grant", "heal_minion", "copy_stats"].includes(c.kind));
  const minionHtml = (m, side) => {
    const ready = side === 0 && canAttack(b, 0, m).ok;
    const targetable = (side === 1 && tg && (tg.minions.includes(m) || false)) || (side === 1 && needsFoe) || (side === 0 && needsFriend);
    const sel = G.sel?.kind === "atk" && G.sel.uid === m.uid;
    return `<button class="minion ${RARITY_CLS[m.rarity] || ""} ${ready ? "ready" : ""} ${targetable ? "targetable" : ""} ${sel ? "selected" : ""} ${m.sick ? "sick" : ""} ${m.barrier ? "barrier" : ""}" data-m="${side}:${m.uid}">
      <span class="m-name">${esc(m.name)}</span>
      <span class="m-kws">${(m.keywords || []).slice(0, 2).map((k) => `<i>${esc(k)}</i>`).join("")}${m.marked ? "<i class='mk'>标记</i>" : ""}</span>
      <span class="m-atk">${m.atk}</span><span class="m-hp ${m.hp < m.max_hp ? "hurt" : ""}">${m.hp}</span>
    </button>`;
  };
  const crystals = Array.from({ length: me.crystal_max }, (_, i) => `<span class="cry ${i < me.crystal ? "on" : ""}"></span>`).join("");
  const hand = me.hand.map((c, i) => {
    const ok = canPlay(b, 0, i).ok && !b.over;
    const sel = G.sel?.kind === "hand" && G.sel.idx === i;
    const off = i - (me.hand.length - 1) / 2;
    return `<div class="hslot ${sel ? "sel" : ""}" data-h="${i}" style="--rot:${(off * 3.2).toFixed(2)}deg;--ty:${(Math.abs(off) * 5).toFixed(1)}px">${cardHtml(c, ok ? "playable" : "dimmed")}</div>`;
  }).join("");
  const envLine = [b.env.region_env, b.env.weather ? "天气·" + b.env.weather : "", b.env.ash_level].filter(Boolean).join("　");
  $("#app").innerHTML = `
    <div class="battle-wrap scene-fade" ${bg ? `style="background-image:url('${bg}')"` : ""}>
      <div class="b-row b-enemy">
        <div class="hero-plate foe">
          <span class="h-name">${esc(foe.hero.name)}${b.tier === "boss" ? ` <em class="phase">阶段 ${b.phase}</em>` : ""}</span>
          <span class="h-hp">${icon("hp")}${foe.hero.hp}</span>
          ${foe.hero.armor ? `<span class="h-armor">甲${foe.hero.armor}</span>` : ""}
          <span class="h-intent">${esc(intentText(b))}</span>
          <span class="h-counts">牌库${foe.deck_pile.length} · 手牌${foe.hand.length} · 墓${foe.graveyard.length}</span>
        </div>
        <div class="b-tools">
          ${G.settings.log ? `<button id="b-log">${G.showLog ? "收起日志" : "战斗日志"}</button>` : ""}
          <button id="b-flee">${b.tier === "normal" ? "逃跑" : "投降"}</button>
        </div>
      </div>
      <div class="b-board foe-board" id="foe-board">${foe.board.map((m) => minionHtml(m, 1)).join("") || '<span class="board-empty">敌方站场空</span>'}
        <button class="hero-target ${tg?.hero || (needsFoe && handTargeting?.clauses?.some((c) => c.kind === "dmg_hero")) ? "targetable" : ""}" id="foe-hero">敌方英雄</button>
      </div>
      <div class="b-env">${esc(envLine).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")}</div>
      <div class="b-board my-board" id="my-board">${me.board.map((m) => minionHtml(m, 0)).join("") || '<span class="board-empty">我方站场空</span>'}</div>
      <div class="b-row b-me">
        <div class="hero-plate me">
          <span class="h-name">无名旅人</span>
          <span class="h-hp">${icon("hp")}${me.hero.hp}</span>
          ${me.hero.armor ? `<span class="h-armor">甲${me.hero.armor}</span>` : ""}
          ${me.hero.weapon ? `<span class="h-armor">武${me.hero.weapon.atk}/${me.hero.weapon.durability}</span>` : ""}
          <button id="b-skill" class="skill-btn ${me.skill_used || me.crystal < 2 ? "dimmed" : ""}" title="${esc(me.skill.name)}">技能·${esc(me.skill.name)}（2晶）</button>
        </div>
        <div class="crystals">${crystals}<span class="cry-num">${me.crystal}/${me.crystal_max}</span></div>
        <button id="b-end" class="primary end-turn" ${b.over ? "disabled" : ""}>结束回合</button>
      </div>
      <div class="hand-fan ${G.sel ? "aiming" : ""}">${hand}</div>
      ${G.sel ? `<div class="aim-hint">${G.sel.kind === "hand" ? (needsFoe || needsFriend ? "点击高亮目标施放，Esc 取消" : "再次点击该牌打出，Esc 取消") : "点击高亮的敌方目标攻击，Esc 取消"}</div>` : ""}
      ${G.showLog && G.settings.log ? `<div class="b-log">${b.log.slice(-40).reverse().map((l) => `<div>${esc(l)}</div>`).join("")}</div>` : ""}
      ${b.peek ? `<div class="peek-note">窥见：${esc(b.peek)}</div>` : ""}
      ${b.over ? `<div class="b-over"><div class="b-over-box">
        <h2>${b.over === "win" ? "战斗胜利" : "战败"}</h2>
        <p class="small dim">${b.over === "win" ? "灯火又亮了一盏。结算战利品。" : "旅人倒下，但故事里的人还记得你。"}</p>
        <button id="b-settle" class="primary">${b.over === "win" ? "结算战利品" : "收束这一局"}</button>
      </div></div>` : ""}
    </div>`;
  document.querySelectorAll("[data-h]").forEach((el) => {
    el.onclick = () => clickHand(Number(el.dataset.h));
  });
  document.querySelectorAll("[data-m]").forEach((el) => {
    const [side, uid] = el.dataset.m.split(":");
    el.onclick = () => clickMinion(Number(side), uid, el);
  });
  $("#foe-hero").onclick = (e) => clickFoeHero(e.currentTarget);
  $("#b-end").onclick = () => { G.sel = null; endTurn(b, r.state, G.pack); sfx("whoosh"); afterAction(); };
  $("#b-skill").onclick = () => {
    const res = useSkill(b, 0, null, r.state, G.pack);
    if (!res.ok) toast(res.why); else { sfx("confirm"); floatAt($("#b-skill"), me.skill.name, "heal"); }
    afterAction();
  };
  const bl = $("#b-log");
  if (bl) bl.onclick = () => { G.showLog = !G.showLog; renderBattle(); };
  $("#b-flee").onclick = () => {
    if (b.tier === "normal") {
      showOverlay(`<h2>逃跑</h2><p class="small">代价：补给 -${G.pack.config.core_state_defaults.supply_cost_danger}，盟约声望 -1（原型裁定，登记看板）。生命保留。</p>
        <p style="margin-top:12px"><button id="fl-yes" class="primary">确认逃跑</button> <button id="ov-close">返回战斗</button></p>`);
      $("#fl-yes").onclick = () => {
        hideOverlay();
        r.state.supply = Math.max(0, r.state.supply - G.pack.config.core_state_defaults.supply_cost_danger);
        const fid = covenantForce(r.state, G.pack);
        r.state.reputation[fid] = (r.state.reputation[fid] || 0) - 1;
        r.state.hero_hp = Math.max(1, b.sides[0].hero.hp);
        G.battle = null;
        if (r.returnToCity) { r.returnToCity = false; setScreen("city"); }
        else setScreen("map");
      };
      $("#ov-close").onclick = hideOverlay;
    } else {
      showOverlay(`<h2>投降</h2><p class="small">精英与 Boss 战不可逃跑。投降判定本局失败，记入手记。</p>
        <p style="margin-top:12px"><button id="fl-yes" class="primary">确认投降</button> <button id="ov-close">返回战斗</button></p>`);
      $("#fl-yes").onclick = () => { hideOverlay(); finishRun("fell", `向${foe.hero.name}投降`); };
      $("#ov-close").onclick = hideOverlay;
    }
  };
  const st = $("#b-settle");
  if (st) st.onclick = () => {
    if (b.over === "win") {
      G.settle = settleBattle(r.state, G.pack, b);
      const choices = rewardChoices(r.state, G.pack, b.tier);
      const relics = [];
      if (b.tier !== "normal") {
        const bag = G.pack.relics.relics.filter((x) => !r.state.relics.includes(x.relic_id));
        for (let i = 0; i < 3 && bag.length; i++) relics.push(bag.splice(Math.floor(nextRandom(r.state, "reward_card_choice", G.pack.config) * bag.length), 1)[0]);
      }
      G.reward = { tier: b.tier, choices, relics, tickets: G.settle.tickets, boss: b.tier === "boss" };
      G.battle = null;
      setScreen("reward");
    } else {
      finishRun("fell", `战败于${foe.hero.name}（剩余生命 ${Math.max(0, foe.hero.hp)}）`);
    }
  };
  if (b.discover && b.discover.side === 0) showDiscover();
}
function afterAction() {
  const b = G.battle;
  if (!b) return;
  if (b.discover && b.discover.side === 1) {
    const pool = G.pack.cards.cards.filter((c) => c.active_in?.includes("prototype") && (!b.discover.race || c.race === b.discover.race));
    const c = pickByStream(G.run.state, "reward_card_choice", pool, G.pack.config);
    if (c && b.sides[1].hand.length < 10) b.sides[1].hand.push({ ...c, uid: "ed" + b.turn, type: c.card_type, atk: c.attack || 0, hp: c.health || 0, max_hp: c.health || 0, keywords: [...(c.keywords || [])], clauses: parseEffect(c.effect_skeleton), text: c.effect_skeleton, attacks_left: 0, sick: true });
    b.discover = null;
  }
  renderBattle();
  renderTopbar();
}
function clickHand(i) {
  const b = G.battle;
  if (b.over) return;
  if (G.sel?.kind === "hand" && G.sel.idx === i) {
    const card = b.sides[0].hand[i];
    const needs = card.clauses.some((c) => ["dmg_minion", "freeze", "silence", "mark", "buff", "grant", "heal_minion", "copy_stats", "dmg_hero"].includes(c.kind));
    if (needs && (b.sides[1].board.length || b.sides[0].board.length || card.clauses.some((c) => c.kind === "dmg_hero"))) { G.sel = { kind: "hand", idx: i, aim: true }; renderBattle(); return; }
    const res = playCard(b, 0, i, null, G.run.state, G.pack);
    if (!res.ok) toast(res.why); else sfx("confirm");
    G.sel = null; afterAction(); return;
  }
  const chk = canPlay(b, 0, i);
  if (!chk.ok) { toast(chk.why); return; }
  G.sel = { kind: "hand", idx: i };
  renderBattle();
}
function clickMinion(side, uid, el) {
  const b = G.battle;
  if (b.over) return;
  const m = b.sides[side].board.find((x) => x.uid === uid);
  if (!m) return;
  if (G.sel?.kind === "hand") {
    const res = playCard(b, 0, G.sel.idx, { side, m }, G.run.state, G.pack);
    if (!res.ok) toast(res.why); else { sfx("confirm"); floatAt(el, "生效", "heal"); }
    G.sel = null; afterAction(); return;
  }
  if (side === 0) {
    const chk = canAttack(b, 0, m);
    if (!chk.ok) { toast(chk.why); return; }
    G.sel = { kind: "atk", uid };
    renderBattle(); return;
  }
  if (G.sel?.kind === "atk") {
    const atkM = b.sides[0].board.find((x) => x.uid === G.sel.uid);
    const res = doAttack(b, 0, atkM, m, G.run.state, G.pack);
    if (!res.ok) toast(res.why);
    else { sfx("hit"); shake(); floatAt(el, "-" + atkM.atk, "dmg"); }
    G.sel = null; afterAction();
  }
}
function clickFoeHero(el) {
  const b = G.battle;
  if (b.over) return;
  if (G.sel?.kind === "hand") {
    const res = playCard(b, 0, G.sel.idx, { side: 1, hero: true }, G.run.state, G.pack);
    if (!res.ok) toast(res.why); else sfx("confirm");
    G.sel = null; afterAction(); return;
  }
  if (G.sel?.kind === "atk") {
    const atkM = b.sides[0].board.find((x) => x.uid === G.sel.uid);
    const res = doAttack(b, 0, atkM, "hero", G.run.state, G.pack);
    if (!res.ok) toast(res.why);
    else { sfx("hit"); shake(); floatAt(el, "-" + atkM.atk, "dmg"); }
    G.sel = null; afterAction();
  }
}
function showDiscover() {
  const b = G.battle;
  const pool = G.pack.cards.cards.filter((c) => c.active_in?.includes("prototype") && (!b.discover.race || c.race === b.discover.race));
  const picks = [];
  const bag = [...pool];
  for (let i = 0; i < 3 && bag.length; i++) picks.push(bag.splice(Math.floor(nextRandom(G.run.state, "reward_card_choice", G.pack.config) * bag.length), 1)[0]);
  showOverlay(`<h2>发现 · 三选一</h2><div class="pick-row">${picks.map((c, i) => `<div class="pick-slot" data-pick="${i}">${cardHtml({ ...c, type: c.card_type, atk: c.attack, hp: c.health, text: c.effect_skeleton })}</div>`).join("")}</div>`);
  document.querySelectorAll("[data-pick]").forEach((el) => {
    el.onclick = () => {
      const c = picks[Number(el.dataset.pick)];
      b.sides[0].hand.push({ ...c, uid: "dc" + b.turn, type: c.card_type, atk: c.attack || 0, hp: c.health || 0, max_hp: c.health || 0, keywords: [...(c.keywords || [])], clauses: parseEffect(c.effect_skeleton), text: c.effect_skeleton, attacks_left: 0, sick: true });
      b.discover = null; hideOverlay(); sfx("confirm"); renderBattle();
    };
  });
}

/* ---------- 奖励结算 ---------- */
function renderReward() {
  const r = G.run, rw = G.reward;
  if (!rw) { setScreen("map"); return; }
  const bg = sceneUrl(r.state.region_id);
  setAtmosphere(bg);
  const cards = rw.choices ? `<div class="pick-row">${rw.choices.map((x, i) => `
    <div class="pick-slot" data-rc="${i}">${cardHtml({ ...x.card, type: x.card.card_type, atk: x.card.attack, hp: x.card.health, text: x.card.effect_skeleton })}
      <span class="fit-hint">${esc(x.hint)}</span></div>`).join("")}</div>` : "";
  const relics = rw.relics?.length ? `<div class="pick-row relics">${rw.relics.map((x, i) => `
    <div class="pick-slot relic-slot" data-rl="${i}"><div class="relic-card"><b>${esc(displayName(x))}</b><p>${esc(formatHint(x.effect || x.description || "", G.pack.config))}</p></div></div>`).join("")}</div>` : "";
  $("#app").innerHTML = `
    <div class="panel wide reward-panel">
      <h2>${rw.tier === "treasure" ? "封存货箱" : rw.tier === "boss" ? "Boss 战利品" : rw.tier === "elite" ? "精英战利品" : "战斗战利品"}</h2>
      <p class="small dim">热票 +${rw.tickets || 0}${rw.tier === "boss" ? " · 生命恢复与城市整备在幕间进行" : ""}。选卡只给适配信息，不替你做决定。</p>
      ${cards ? `<h3>选一张加入牌组</h3>${cards}` : ""}
      ${relics ? `<h3>行囊物三选一</h3>${relics}` : ""}
      <div class="reward-actions">
        ${rw.choices ? `<button id="rw-skip">跳过选卡，换 ${G.pack.config.econ_profiles[G.pack.config.econ_profile].event_reward_small} 热票</button>` : ""}
        <button id="rw-done" class="primary">${rw.choices || rw.relics?.length ? "先不拿，继续上路" : "继续上路"}</button>
      </div>
    </div>`;
  document.querySelectorAll("[data-rc]").forEach((el) => {
    el.onclick = () => {
      const c = rw.choices[Number(el.dataset.rc)].card;
      const same = r.state.deck.filter((id) => id === c.card_id).length;
      if (same >= (c.rarity === "传说" ? 1 : 2)) { toast("同名卡已达上限。"); return; }
      r.state.deck.push(c.card_id);
      rw.choices = null;
      sfx("confirm"); toast(`「${c.name}」加入牌组`);
      renderReward(); saveRun();
    };
  });
  document.querySelectorAll("[data-rl]").forEach((el) => {
    el.onclick = () => {
      const x = rw.relics[Number(el.dataset.rl)];
      r.state.relics.push(x.relic_id);
      rw.relics = [];
      sfx("confirm"); toast(`行囊物「${displayName(x)}」入囊`);
      renderReward(); saveRun();
    };
  });
  const skip = $("#rw-skip");
  if (skip) skip.onclick = () => {
    r.state.heat_ticket += G.pack.config.econ_profiles[G.pack.config.econ_profile].event_reward_small;
    rw.choices = null; renderTopbar(); renderReward(); saveRun();
  };
  $("#rw-done").onclick = () => {
    const wasBoss = rw.boss;
    G.reward = null;
    if (wasBoss) {
      // relay⑤：第一阶段结局开关关闭/active_in=full 不渲染终选与终局 Boss，三幕走完以手记收束。
      if (r.state.act >= 3 && endingOptions(G.pack, r.state, featureOverride(G.pack)).length) setScreen("finalchoice");
      else if (r.state.act >= 3) finishRun("clear", "走完三幕（原型档·四结局待 DSH 回填后开放）");
      else setScreen("actclear");
    } else if (r.returnToCity) { r.returnToCity = false; setScreen("city"); }
    else setScreen("map");
  };
}

/* ---------- 商店 ---------- */
function renderShop() {
  const r = G.run, sh = G.shop;
  if (!sh) { setScreen("map"); return; }
  const bg = sceneUrl(r.state.region_id);
  setAtmosphere(bg);
  $("#app").innerHTML = `
    <div class="panel wide shop-panel">
      <h2>货摊灯笼 · 商店</h2>
      <p class="small dim">热票 ${r.state.heat_ticket}${sh.discount ? ` · 声望折扣 ${Math.round(sh.discount * 100)}%` : ""}。删卡服务费每次递增。</p>
      <div class="shelf">${sh.cards.map((x, i) => `
        <div class="shelf-slot ${r.state.heat_ticket >= x.price ? "" : "poor"}" data-buy="${i}">
          ${cardHtml({ ...x.card, type: x.card.card_type, atk: x.card.attack, hp: x.card.health, text: x.card.effect_skeleton })}
          <span class="price">${x.price} 热票</span>
        </div>`).join("")}</div>
      <div class="shelf relics">${sh.relics.map((x, i) => `
        <div class="shelf-slot relic-slot ${r.state.heat_ticket >= x.price ? "" : "poor"}" data-buyr="${i}">
          <div class="relic-card"><b>${esc(displayName(x.relic))}</b><p>${esc(formatHint(x.relic.effect || x.relic.description || "", G.pack.config))}</p></div>
          <span class="price">${x.price} 热票</span>
        </div>`).join("")}</div>
      <div class="shop-services">
        <button id="sh-del">删卡服务（${sh.deleteCost} 热票）</button>
        <button id="sh-sup">补给 +3（${sh.supplyPrice} 热票）</button>
        <button id="sh-leave" class="primary">离开商店</button>
      </div>
    </div>`;
  document.querySelectorAll("[data-buy]").forEach((el) => {
    el.onclick = () => {
      const x = sh.cards[Number(el.dataset.buy)];
      if (!x) return;
      if (r.state.heat_ticket < x.price) { toast("热票不足。"); return; }
      const same = r.state.deck.filter((id) => id === x.card.card_id).length;
      if (same >= (x.card.rarity === "传说" ? 1 : 2)) { toast("同名卡已达上限。"); return; }
      r.state.heat_ticket -= x.price; r.state.deck.push(x.card.card_id);
      sh.cards.splice(Number(el.dataset.buy), 1);
      sfx("confirm"); renderTopbar(); renderShop(); saveRun();
    };
  });
  document.querySelectorAll("[data-buyr]").forEach((el) => {
    el.onclick = () => {
      const x = sh.relics[Number(el.dataset.buyr)];
      if (!x || r.state.heat_ticket < x.price) { toast("热票不足。"); return; }
      r.state.heat_ticket -= x.price; r.state.relics.push(x.relic.relic_id);
      sh.relics.splice(Number(el.dataset.buyr), 1);
      sfx("confirm"); renderTopbar(); renderShop(); saveRun();
    };
  });
  $("#sh-del").onclick = () => showDeckPicker("删一张卡", sh.deleteCost, (idx) => {
    r.state.deck.splice(idx, 1);
    r.state.delete_count = (r.state.delete_count || 0) + 1;
    r.state.heat_ticket -= sh.deleteCost;
    G.shop = shopStock(r.state, G.pack);
    renderTopbar(); renderShop(); saveRun();
  });
  $("#sh-sup").onclick = () => {
    if (r.state.heat_ticket < sh.supplyPrice) { toast("热票不足。"); return; }
    r.state.heat_ticket -= sh.supplyPrice; r.state.supply += 3;
    renderTopbar(); renderShop(); saveRun();
  };
  $("#sh-leave").onclick = () => {
    if (G.run.returnToCity) { G.run.returnToCity = false; setScreen("city"); }
    else setScreen("map");
  };
}
function showDeckPicker(title, cost, onPick, eligible = () => true) {
  const r = G.run;
  showOverlay(`<h2>${esc(title)}${cost ? `（${cost} 热票）` : ""}</h2>
    <div class="deck-pick">${r.state.deck.map((id, i) => {
      const c = G.pack.cards.cards.find((x) => x.card_id === id);
      return eligible(c) ? `<div class="pick-slot small" data-dp="${i}">${cardHtml({ ...c, type: c.card_type, atk: c.attack, hp: c.health, text: c.effect_skeleton })}</div>` : "";
    }).join("")}</div>
    <p style="margin-top:12px"><button id="ov-close">取消</button></p>`);
  document.querySelectorAll("[data-dp]").forEach((el) => {
    el.onclick = () => {
      if (cost && r.state.heat_ticket < cost) { toast("热票不足。"); return; }
      hideOverlay(); onPick(Number(el.dataset.dp)); sfx("confirm");
    };
  });
  $("#ov-close").onclick = hideOverlay;
}

/* ---------- 休整 ---------- */
function renderRest() {
  const r = G.run;
  const bg = sceneUrl(r.state.region_id);
  setAtmosphere(bg);
  const d = G.pack.config.core_state_defaults;
  const sp = G.pack.startingPoints.starting_points.find((s) => s.start_id === r.state.start_id);
  const hpCap = (d.hero_hp ?? 30) + (sp?.hero_hp_delta ?? 0);
  const healAmt = Math.round(hpCap * d.rest_heal_ratio);
  const upUsed = (r.state.upgrade_used || 0) >= 1;
  $("#app").innerHTML = `
    <div class="panel wide rest-panel">
      <h2>炉火帐篷 · 休整</h2>
      <p class="small dim">三选一，只做一件事。Boss 前的这堆火，是给你算账用的。</p>
      ${G.restDone ? `<p class="small">已休整完毕。</p><button id="rs-leave" class="primary">返回地图</button>` : `
      <div class="rest-grid">
        <button class="rest-cell" id="rs-heal"><h3>${icon("hp")}治疗</h3><p>恢复 ${healAmt} 点生命（上限 ${hpCap}）</p></button>
        <button class="rest-cell ${upUsed ? "dimmed" : ""}" id="rs-up" ${upUsed ? "disabled" : ""}><h3>${icon("ash")}升级一张卡</h3><p>${upUsed ? "本局已升级过（每局限一次）" : "选一张随从 +1/+1（本局永久·每局一次）"}</p></button>
        <button class="rest-cell" id="rs-del"><h3>${icon("crack")}删一张卡</h3><p>牌组越精简，关键卡越容易抽到</p></button>
      </div>`}
    </div>`;
  const leave = $("#rs-leave");
  if (leave) leave.onclick = () => setScreen("map");
  const done = () => { G.restDone = true; renderRest(); saveRun(); };
  const heal = $("#rs-heal");
  if (heal) heal.onclick = () => { const n = restHeal(r.state, G.pack); toast(`恢复 ${n} 点生命`); sfx("heal"); renderTopbar(); done(); };
  const up = $("#rs-up");
  if (up) up.onclick = () => showDeckPicker("升级一张随从", 0, (idx) => {
    const c = G.pack.cards.cards.find((x) => x.card_id === r.state.deck[idx]);
    if (c?.card_type !== "随从") { toast("只能升级随从牌。"); return; }
    if (!upgradeCard(r.state, G.pack, idx)) { toast("本局已升级过，每局限一次。"); done(); return; }
    toast(`「${c.name}」+1/+1`); done();
  });
  const del = $("#rs-del");
  if (del) del.onclick = () => showDeckPicker("删一张卡", 0, (idx) => { r.state.deck.splice(idx, 1); done(); });
}

/* ---------- 任务 ---------- */
function showQuestBoard(inCity) {
  const r = G.run;
  const list = questBoard(r.state, G.pack);
  const rows = list.map((q) => {
    const st = q.status;
    const canAccept = inCity && st === "未发现";
    const canTurn = inCity && st === "待交付";
    return `<div class="quest-row ${q.type === "main" ? "main" : ""}">
      <div><b>${esc(q.title)}</b> <span class="tag">${esc(q.type === "main" ? "主线" : q.type)}</span> <span class="tag warm">${esc(st)}</span></div>
      <p class="small dim">${esc(q.goal || q.title)}　奖励：${esc(q.reward || "剧情推进")}</p>
      ${canAccept ? `<button data-qa="${q.quest_id}">接取</button>` : ""}
      ${canTurn ? `<button data-qt="${q.quest_id}" class="primary">交付</button>` : ""}
    </div>`;
  }).join("");
  showOverlay(`<h2>任务板${inCity ? "" : "（只读·接取与交付需进城）"}</h2>
    <div class="quest-list">${rows || '<p class="small dim">本地区暂无可接委托。</p>'}</div>
    <p style="margin-top:12px"><button id="ov-close">关闭</button></p>`);
  document.querySelectorAll("[data-qa]").forEach((el) => {
    el.onclick = () => { acceptQuest(r.state, G.pack, el.dataset.qa); sfx("confirm"); hideOverlay(); showQuestBoard(inCity); saveRun(); };
  });
  document.querySelectorAll("[data-qt]").forEach((el) => {
    el.onclick = () => {
      const out = turnInQuest(r.state, G.pack, el.dataset.qt);
      if (out) { toast(`交付完成：${out.card ? "卡「" + out.card.name + "」" : out.rep ? "声望+" + out.rep : "热票+" + out.tickets}`); sfx("confirm"); }
      hideOverlay(); showQuestBoard(inCity); renderTopbar(); saveRun();
    };
  });
  $("#ov-close").onclick = hideOverlay;
}
function renderQuests() { showQuestBoard(false); setScreen("map"); }

/* ---------- 主线信标 ---------- */
function renderBeacon() {
  const r = G.run;
  const nodeId = r.state.current_node_id;
  const q = G.pack.quests.quests.find((x) => x.map_node_ref === nodeId);
  const bg = sceneUrl(r.state.region_id);
  setAtmosphere(bg);
  if (!q) {
    const n = currentMap().nodes.find((x) => x.node_id === nodeId);
    let pool = n.event_pool.filter((e) => !r.seenEvents.includes(e));
    if (!pool.length) pool = n.event_pool;
    r.currentEventId = pickByStream(r.state, "event_pool_draw", pool, G.pack.config);
    r.lastResult = null;
    setScreen("event");
    return;
  }
  if (!r.state.quests[q.quest_id]) acceptQuest(r.state, G.pack, q.quest_id);
  const done = r.state.quests[q.quest_id] === "已完成";
  $("#app").innerHTML = sceneShell(bg, `
    <div class="scene-top">
      <div class="overline">主线信标 · 第${["一", "二", "三"][r.state.act - 1]}幕</div>
      <div class="event-title">${esc(q.title)}</div>
    </div>
    <div class="scene-bottom">
      <div class="event-skeleton">${done ? "这一步已经走完，标记写进了手记。" : "遗物在你行囊里发烫。三条路，三种立场，选一条写进这一局的账本。"}</div>
      ${done ? `<button id="bc-go" class="primary">继续上路</button>` : `
      <div class="opt-grid">${(q.flag_choices || []).map((f, i) => `
        <button class="opt" data-bc="${i}" style="animation-delay:${i * 70}ms"><span class="opt-num">${String(i + 1).padStart(2, "0")}</span>
        <span class="opt-main"><span class="opt-text">${esc(f.split("_").slice(-1)[0])}</span><span class="opt-hint">标记：${esc(f)}</span></span></button>`).join("")}
        ${!(q.flag_choices || []).length ? `<button class="opt" id="bc-plain"><span class="opt-num">01</span><span class="opt-main"><span class="opt-text">记下这一步，继续上路</span><span class="opt-hint">此处暂无立场分支（真源待补），按中立记录推进主线</span></span></button>` : ""}
        <button class="opt fallback" id="bc-miss"><span class="opt-num">00</span><span class="opt-main"><span class="opt-text">绕开这一步 <span class="tag">退路</span></span><span class="opt-hint">写下错过标记，后续事件会补回关键信息</span></span></button>
      </div>`}
    </div>`);
  document.querySelectorAll("[data-bc]").forEach((el) => {
    el.onclick = () => {
      const f = q.flag_choices[Number(el.dataset.bc)];
      if (!r.state.event_flags.includes(f)) r.state.event_flags.push(f);
      transitionQuest(q.quest_id, "进行中", r.state, G.pack);
      transitionQuest(q.quest_id, "待交付", r.state, G.pack);
      transitionQuest(q.quest_id, "已完成", r.state, G.pack);
      r.state.heat_ticket += G.pack.config.econ_profiles[G.pack.config.econ_profile].event_reward_medium;
      sfx("confirm"); renderTopbar(); renderBeacon(); saveRun();
    };
  });
  const plain = $("#bc-plain");
  if (plain) plain.onclick = () => {
    transitionQuest(q.quest_id, "进行中", r.state, G.pack);
    transitionQuest(q.quest_id, "待交付", r.state, G.pack);
    transitionQuest(q.quest_id, "已完成", r.state, G.pack);
    r.state.heat_ticket += G.pack.config.econ_profiles[G.pack.config.econ_profile].event_reward_medium;
    sfx("confirm"); renderTopbar(); renderBeacon(); saveRun();
  };
  const miss = $("#bc-miss");
  if (miss) miss.onclick = () => {
    if (q.missed_flag && !r.state.event_flags.includes(q.missed_flag)) r.state.event_flags.push(q.missed_flag);
    setScreen("map");
  };
  const go = $("#bc-go");
  if (go) go.onclick = () => setScreen("map");
}

/* ---------- 幕间与结局 ---------- */
function renderActClear() {
  const r = G.run;
  const bg = MENU_BG;
  setAtmosphere(bg);
  const actFor = (entry) => entry.act.includes("第一幕") ? 1 : entry.act.includes("第二幕") ? 2 : entry.act.includes("第三幕") ? 3 : 0;
  let targetAct = r.state.act;
  let options = G.pack.expansionRoadmap.region_roadmap
    .filter((entry) => actFor(entry) === targetAct && !r.regionsVisited.includes(entry.region_id));
  if (!options.length && targetAct < G.pack.config.features.max_active_act) {
    targetAct += 1;
    options = G.pack.expansionRoadmap.region_roadmap
      .filter((entry) => actFor(entry) === targetAct && !r.regionsVisited.includes(entry.region_id));
  }
  options = options.map((entry) => G.pack.maps.maps.find((m) => m.region_id === entry.region_id)).filter(Boolean);
  $("#app").innerHTML = sceneShell(bg, `
    <div class="act-box">
      <div class="overline">幕末 Boss 已倒下</div>
      <h1>第${["一", "二", "三"][r.state.act - 1]}幕 · 完</h1>
      <p class="dim">进城休整：生命恢复 ${Math.round(30 * G.pack.config.core_state_defaults.rest_heal_ratio)}，补给补半。下一幕去哪个地区，由你选。</p>
      <div class="act-grid">${options.map((m, i) => {
        const rg = G.pack.regions.regions.find((x) => x.region_id === m.region_id);
        return `<button class="act-cell" data-act="${m.region_id}"><b>${esc(rg?.name || m.name)}</b><span>${esc((m.env_rule || "").replace(/\*\*/g, "")).slice(0, 42)}</span></button>`;
      }).join("")}</div>
    </div>`);
  document.querySelectorAll("[data-act]").forEach((el) => {
    el.onclick = () => {
      const rid = el.dataset.act;
      const nextAct = actFor(G.pack.expansionRoadmap.region_roadmap.find((entry) => entry.region_id === rid));
      r.state.act = nextAct;
      r.state.ash_level = Math.min(G.pack.config.features.ash_level_max, r.state.act);
      r.state.region_id = rid;
      r.state.current_node_id = null;
      r.visited = []; r.path = [];
      r.regionsVisited.push(rid);
      restHeal(r.state, G.pack);
      const cap = G.pack.config.core_state_defaults.starting_supply;
      r.state.supply = Math.min(cap, r.state.supply + Math.round(cap * G.pack.config.core_state_defaults.city_supply_refill_ratio));
      G.selectedNode = null;
      sfx("confirm");
      setScreen("map");
    };
  });
}
function renderFinalChoice() {
  const r = G.run;
  setAtmosphere(MENU_BG);
  const opts = endingOptions(G.pack, r.state, featureOverride(G.pack));
  $("#app").innerHTML = sceneShell(MENU_BG, `
    <div class="act-box">
      <div class="overline">第三幕 · 烬渊回响</div>
      <h1>真相不是答案，而是责任</h1>
      <p class="dim">旧世界系统的残响在你手里。四种走向，四种代价。选一个，写进手记。</p>
      <div class="act-grid endings">${opts.map((e) => `<button class="act-cell" data-end="${e.id}"><b>${esc(e.name)}</b><span>${esc(e.action)}</span></button>`).join("")}</div>
    </div>`);
  document.querySelectorAll("[data-end]").forEach((el) => {
    el.onclick = () => {
      const ending = evaluateEnding(r.state, G.pack, el.dataset.end, featureOverride(G.pack));
      finishRun("clear", "走完三幕", ending);
    };
  });
}
function renderEnding() {
  setAtmosphere(MENU_BG);
  const info = G.endInfo || {};
  const e = (G.pack.branches?.endings || []).find((x) => info.ending?.startsWith(x.ending_id));
  $("#app").innerHTML = sceneShell(MENU_BG, `
    <div class="end-box">
      <div class="overline">结局 · ${esc(e?.ending_id || "")}</div>
      <h1>${esc(e?.name || "旅程收束")}</h1>
      <p>${esc(e?.world_consequence || "")}</p>
      <p class="dim small">种子 ${info.seed} · ${info.steps} 步 · 完成委托 ${info.quests} 件 · 牌组 ${info.deck} 张。已记入旅人手记。</p>
      <p style="margin-top:20px"><button id="end-menu" class="primary">返回主菜单</button> <button id="end-journal">翻看手记</button></p>
    </div>`);
  $("#end-menu").onclick = () => { G.run = null; renderMenu(); };
  $("#end-journal").onclick = showJournal;
}

/* ---------- 图鉴 / 手记 / 设置 ---------- */
function showCodex(tab) {
  const r = G.run;
  const visited = new Set(r?.regionsVisited || []);
  const tabs = `<div class="codex-tabs"><button data-tab="npc" class="${tab === "npc" ? "on" : ""}">人物</button><button data-tab="card" class="${tab === "card" ? "on" : ""}">卡牌</button><button data-tab="region" class="${tab === "region" ? "on" : ""}">地区</button></div>`;
  let body = "";
  if (tab === "npc") {
    body = `<div class="codex-grid">${G.pack.npcs.npcs.filter((n) => n.active_in?.includes("prototype")).map((n) => {
      const met = visited.has(n.region_id);
      const f = G.pack.forces.forces.find((x) => x.force_id === n.force_id);
      return `<div class="codex-cell ${met ? "" : "unmet"}"><b>${met ? esc(displayName(n)) : "？？？"}</b><span>${esc(f?.name || n.force_id)} · ${esc(G.pack.regions.regions.find((x) => x.region_id === n.region_id)?.name || "")}</span><p>${met ? esc(n.identity_title) : "传闻：有人在这一带见过一个有故事的人。"}</p></div>`;
    }).join("")}</div>`;
  } else if (tab === "card") {
    const owned = new Set(r?.state.deck || []);
    body = `<div class="codex-cards">${G.pack.cards.cards.filter((c) => c.active_in?.includes("prototype")).map((c) => `<div class="codex-card ${owned.has(c.card_id) ? "owned" : ""}">${cardHtml({ ...c, type: c.card_type, atk: c.attack, hp: c.health, text: c.effect_skeleton })}</div>`).join("")}</div>`;
  } else {
    body = `<div class="codex-grid">${G.pack.regions.regions.map((rg) => `<div class="codex-cell ${visited.has(rg.region_id) ? "" : "unmet"}"><b>${esc(rg.name)}</b><span>${visited.has(rg.region_id) ? "已到访" : "未到访"}</span><p>${esc(rg.env_rule || "").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")}</p></div>`).join("")}</div>`;
  }
  showOverlay(`<h2>图鉴</h2>${tabs}${body}<p style="margin-top:12px"><button id="ov-close">关闭</button></p>`);
  document.querySelectorAll("[data-tab]").forEach((el) => { el.onclick = () => { hideOverlay(); showCodex(el.dataset.tab); }; });
  $("#ov-close").onclick = hideOverlay;
}
function showJournal() {
  const list = journalRead();
  const storyRows = (G.run?.storyCardUses || []).map((use) => {
    const event = G.pack.events.events.find((x) => x.event_id === use.event_id);
    const card = G.pack.cards.cards.find((x) => x.card_id === use.card_id);
    return `<div class="journal-row"><b>事件介入牌</b><p>${esc(card?.name || use.card_id)} · ${esc(event?.title_direction || use.event_id)} · ${esc(use.option_id)}</p></div>`;
  }).join("");
  showOverlay(`<h2>旅人手记</h2>
    <p class="small dim">跨局记录：通关与失败、结局谱系、死因与步数。</p>
    ${storyRows ? `<h3>本局牌与事件回响</h3><div class="journal-list">${storyRows}</div>` : ""}
    <div class="journal-list">${list.map((j) => `<div class="journal-row ${j.outcome}"><b>${j.outcome === "clear" ? "通关" : "倒下"}</b> <span>${esc(j.date)} · 种子 ${j.seed} · ${j.steps} 步 · 第 ${j.act} 幕</span><p>${esc(j.ending || j.cause || "")}</p></div>`).join("") || '<p class="small dim">还没有记录。走完一局，这里会多一页。</p>'}</div>
    <p style="margin-top:12px"><button id="ov-close">关闭</button></p>`);
  $("#ov-close").onclick = hideOverlay;
}
function showSettings() {
  const s = G.settings;
  showOverlay(`<h2>设置</h2>
    <div class="set-grid">
      <label>动画速度<select id="set-anim"><option value="normal" ${s.anim === "normal" ? "selected" : ""}>正常</option><option value="fast" ${s.anim === "fast" ? "selected" : ""}>快速</option><option value="skip" ${s.anim === "skip" ? "selected" : ""}>跳过非关键</option></select></label>
      <label>敌方意图<select id="set-intent"><option value="full" ${s.intent === "full" ? "selected" : ""}>完整</option><option value="simple" ${s.intent === "simple" ? "selected" : ""}>简略</option><option value="off" ${s.intent === "off" ? "selected" : ""}>关闭</option></select></label>
      <label>战斗日志<input type="checkbox" id="set-log" ${s.log ? "checked" : ""}></label>
      <label>稀有度纹样（色盲辅助）<input type="checkbox" id="set-pat" ${s.patterns ? "checked" : ""}></label>
      <label>屏幕震动<input type="checkbox" id="set-shake" ${s.shake ? "checked" : ""}></label>
    </div>
    <p class="small dim">设置即时生效并持久化。声音开关在顶栏。</p>
    <p style="margin-top:12px"><button id="ov-close">关闭</button></p>`);
  $("#set-anim").onchange = (e) => { G.settings.anim = e.target.value; saveSettings(); };
  $("#set-intent").onchange = (e) => { G.settings.intent = e.target.value; saveSettings(); if (G.run?.screen === "battle") renderBattle(); };
  $("#set-log").onchange = (e) => { G.settings.log = e.target.checked; saveSettings(); };
  $("#set-pat").onchange = (e) => { G.settings.patterns = e.target.checked; saveSettings(); };
  $("#set-shake").onchange = (e) => { G.settings.shake = e.target.checked; saveSettings(); };
  $("#ov-close").onclick = hideOverlay;
}

/* ---------- 启动 ---------- */
function fitStage() {
  const s = Math.min(window.innerWidth / 1536, window.innerHeight / 1024);
  G.scale = s;
  document.getElementById("stage").style.transform = `translate(-50%, -50%) scale(${s})`;
}
function renderSoundChip() {
  const b = $("#btn-sound");
  b.innerHTML = icon(isMuted() ? "soundOff" : "soundOn") + `<span>${isMuted() ? "静音" : "声音"}</span>`;
  b.classList.toggle("off", isMuted());
}
function onKey(e) {
  if (window.__JY_SHOT) return;
  if (e.key === "Escape") {
    if (!$("#overlay").classList.contains("hidden")) { hideOverlay(); return; }
    if (G.sel) { G.sel = null; if (G.run?.screen === "battle") renderBattle(); }
    return;
  }
  if (!$("#overlay").classList.contains("hidden")) return;
  const screen = G.run?.screen;
  if (screen === "battle" && e.key === " ") { e.preventDefault(); if (!G.battle?.over) $("#b-end")?.click(); return; }
  if (screen === "event" && !G.run.lastResult && ["1", "2", "3", "4"].includes(e.key)) {
    const btn = document.querySelector(`[data-opt="${Number(e.key) - 1}"]`);
    if (btn && !btn.disabled) btn.click();
  } else if (e.key === "Enter") {
    const id = { opening: "#op-go", city: "#city-leave", map: "#btn-travel" }[screen];
    const target = G.run?.lastResult ? "#ev-continue" : id;
    if (target) document.querySelector(target)?.click();
  }
}
async function boot() {
  fitStage();
  applySettings();
  window.addEventListener("resize", fitStage);
  startParticles(document.getElementById("fx"));
  renderSoundChip();
  $("#btn-sound").onclick = () => { initAudio(); setMuted(!isMuted()); renderSoundChip(); };
  document.addEventListener("pointerdown", () => initAudio(), { once: true });
  document.addEventListener("click", (e) => { if (e.target.closest("button")) sfx("tick"); });
  document.addEventListener("keydown", onKey);
  try {
    G.pack = await loadPackBrowser();
  } catch (err) {
    $("#app").innerHTML = `<div class="panel"><h2>数据加载失败</h2><p>${esc(err.message)}</p><p class="dim small">请确认通过本地服务器打开（见 README.md），而不是直接双击 index.html。</p></div>`;
    return;
  }
  $("#btn-deck").onclick = () => G.run && showDeck();
  $("#btn-dev").onclick = () => G.run && showDev();
  $("#btn-menu").onclick = () => { if (G.run) saveRun(); G.run = null; renderMenu(); };
  $("#overlay").onclick = (e) => { if (e.target === $("#overlay")) hideOverlay(); };
  await document.fonts.ready;
  await new Promise((r) => { const im = new Image(); im.onload = im.onerror = r; im.src = MENU_BG; });
  renderMenu();
}
boot();
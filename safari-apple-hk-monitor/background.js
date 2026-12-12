const ext = globalThis.browser ?? globalThis.chrome;
const ALARM = "apple-store-monitor";
const REGIONS = {
  cn: { prefix: "/", name: "中国大陆" },
  hk: { prefix: "/hk", name: "中國香港" }
};
const PRODUCT_PATHS = {
  "iPhone 18 Pro": "iphone-18-pro",
  "iPhone 18 Pro Max": "iphone-18-pro"
};
const DEFAULTS = { enabled: false, intervalSeconds: 180, watchList: [], recentConfigs: [], matchedItems: [], fastRefreshCounts: {}, lastProgress: null };

async function get() { return { ...DEFAULTS, ...(await ext.storage.local.get(DEFAULTS)) }; }
function validUrl(value, region) { try { const url = new URL(value); return url.hostname === "www.apple.com" && url.pathname.startsWith(REGIONS[region].prefix); } catch (_) { return false; } }
function officialProductUrl(config) {
  const path = PRODUCT_PATHS[config.model];
  if (!path) return null;
  return config.region === "hk" ? `https://www.apple.com/hk-zh/shop/buy-iphone/${path}` : `https://www.apple.com.cn/shop/buy-iphone/${path}`;
}
function label(config) { return [REGIONS[config.region].name, config.model, config.capacity, config.color].filter(Boolean).join(" · "); }
function available(item) {
  const observation = item.lastObservation ?? item;
  if (item.config?.region === "hk") return observation.status === "pickup" && Array.isArray(observation.stores) && observation.stores.length > 0;
  return observation.status === "pickup" || observation.status === "orderable";
}
async function alarm(value) { await ext.alarms.clear(ALARM); if (value.enabled && value.intervalSeconds === 180) await ext.alarms.create(ALARM, { periodInMinutes: 3 }); }
function watchUrl(item) { return item.url + "#as-watch=" + encodeURIComponent(item.id); }
async function refresh(item) {
  const tab = (await ext.tabs.query({})).find(entry => entry.url === watchUrl(item) || (entry.url?.startsWith(item.url + "/") && entry.url.endsWith("#as-watch=" + item.id)));
  if (tab) await ext.tabs.reload(tab.id);
  else await ext.tabs.create({url: watchUrl(item), active: false});
}
async function refreshAll(value) { await Promise.all(value.watchList.map(refresh)); }
async function prepare(item) {
  let tab = (await ext.tabs.query({})).find((entry) => entry.url === item.lastObservation.url);
  if (tab?.id) await ext.tabs.update(tab.id, { active: true }); else tab = await ext.tabs.create({ url: item.lastObservation.url, active: true });
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 900));
    try { await ext.tabs.sendMessage(tab.id, { type: "config:prepare", config: item.config, observation: item.lastObservation }); return; } catch (_) {}
  }
}

ext.runtime.onInstalled.addListener(async () => { const value = await get(); const supported = (item) => PRODUCT_PATHS[item.config?.model]; const watchList = value.watchList.filter(supported).map((item) => ({ ...item, url: officialProductUrl(item.config), label: label(item.config) })); const ids = new Set(watchList.map((item) => item.id)); await ext.storage.local.set({ ...value, watchList, recentConfigs: value.recentConfigs.filter(supported), matchedItems: value.matchedItems.filter((item) => ids.has(item.id)) }); await alarm({ ...value, watchList }); });
ext.alarms.onAlarm.addListener(async (entry) => { if (entry.name === ALARM) { const value = await get(); if (value.enabled && value.intervalSeconds === 180) await refreshAll(value); } });
let pending = Promise.resolve();
ext.runtime.onMessage.addListener((message) => {
  const operation = pending.then(() => handle(message));
  pending = operation.catch(() => {});
  return operation;
});
async function handle(message) {
  if (message.type === "watch:context") {
    const state = await get();
    return state.enabled && state.watchList.find(item => item.id === message.id)?.config;
  }
  if (message.type === "watch:add") {
    const config = message.config; const url = officialProductUrl(config);
    if (!url) return { ok: false, error: "未找到该型号的 Apple 官方选购页。" };
    const value = await get(); const item = { id: crypto.randomUUID(), url, label: label(config), config, lastObservation: null };
    if (value.watchList.some((entry) => entry.url === item.url && entry.label === item.label)) return { ok: false, error: "该规则已在监听列表中。" };
    const recentConfigs = [{ label: item.label, region: config.region, config }, ...value.recentConfigs.filter((entry) => entry.label !== item.label)].slice(0, 5);
    await ext.storage.local.set({ watchList: [...value.watchList, item], recentConfigs }); return { ok: true };
  }
  if (message.type === "watch:remove") { const value = await get(); const fastRefreshCounts = { ...value.fastRefreshCounts }; delete fastRefreshCounts[message.id]; await ext.storage.local.set({ watchList: value.watchList.filter((item) => item.id !== message.id), fastRefreshCounts }); return { ok: true }; }
  if (message.type === "watch:clearRecent") { await ext.storage.local.set({ recentConfigs: [] }); return { ok: true }; }
  if (message.type === "watch:start") {
    const value = await get(); const watchList = value.watchList.map((item) => ({ ...item, url: officialProductUrl(item.config), label: label(item.config) })).filter((item) => item.url); if (!watchList.length) return { ok: false, error: "请先添加至少一个监听规则。" };
    const intervalSeconds = Number(message.intervalSeconds) === 10 ? 10 : 180;
    const fastRefreshCounts = Object.fromEntries(watchList.map((item) => [item.id, 0]));
    const started = { ...value, enabled: true, intervalSeconds, matchedItems: [], fastRefreshCounts, lastProgress: null, watchList: watchList.map((item) => ({ ...item, lastObservation: null })) };
    await ext.storage.local.set(started); await ext.action.setBadgeText({ text: "" }); await alarm(started); await refreshAll(started); return { ok: true };
  }
  if (message.type === "watch:pause") { const value = await get(); const paused = { ...value, enabled: false }; await ext.storage.local.set(paused); await alarm(paused); return { ok: true }; }
  if (message.type === "monitor:observe" || message.type === "watch:observe") {
    const value = await get(); if (!value.enabled) return { ok: true, ignored: true };
    const index = value.watchList.findIndex((item) => item.id === message.id && (new URL(message.observation.url).origin === new URL(item.url).origin) && new URL(message.observation.url).hash === "#as-watch=" + item.id); if (index < 0) return { ok: true, ignored: true };
    const item = value.watchList[index]; const before = item.lastObservation;
    const nextItem = { ...item, lastObservation: { ...message.observation, checkedAt: new Date().toISOString() } };
    const next = { ...value, watchList: value.watchList.map((entry, i) => i === index ? nextItem : entry) };
    const matchedItems = available(nextItem)
      ? [...value.matchedItems.filter((entry) => entry.id !== nextItem.id), nextItem]
      : value.matchedItems.filter((entry) => entry.id !== nextItem.id);
    next.matchedItems = matchedItems;
    const isNewMatch = available(nextItem) && (!before || !available({ ...item, lastObservation: before }));
    if (isNewMatch) await ext.action.setBadgeText({ text: "!" });
    const count = value.intervalSeconds === 10 ? (value.fastRefreshCounts[item.id] ?? 0) + 1 : 0;
    const fastRefreshCounts = value.intervalSeconds === 10 ? { ...value.fastRefreshCounts, [item.id]: count } : value.fastRefreshCounts;
    if (isNewMatch) {
      const paused = { ...next, enabled: false, matchedItems, fastRefreshCounts, lastProgress: { completed: count, outcome: "matched", itemId: item.id } };
      await ext.storage.local.set(paused); await alarm(paused);
      if (next.watchList.length === 1) { await prepare(nextItem); return { ok: true, matched: true, autoPrepared: true }; }
      return { ok: true, matched: true, autoPrepared: false };
    }
    if (value.intervalSeconds === 10) {
      const hasRemaining = value.watchList.some((entry) => (fastRefreshCounts[entry.id] ?? 0) < 10);
      const updated = { ...next, fastRefreshCounts, enabled: hasRemaining, lastProgress: { completed: count, outcome: hasRemaining ? "checking" : "finished", itemId: item.id } };
      await ext.storage.local.set(updated); await alarm(updated);
      return { ok: true, intervalSeconds: hasRemaining && count < 10 ? 10 : null, fastLimitReached: !hasRemaining, fastRefreshCount: count };
    }
    await ext.storage.local.set(next); return { ok: true, intervalSeconds: 180 };
  }
  if (message.type === "watch:checkout") { const value = await get(); const item = value.matchedItems.find((entry) => entry.id === message.id); if (!item) return { ok: false, error: "当前没有匹配结果。" }; await prepare(item); return { ok: true }; }
}

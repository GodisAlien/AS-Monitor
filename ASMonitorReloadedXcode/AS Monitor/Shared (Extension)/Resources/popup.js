const ext = globalThis.browser ?? globalThis.chrome;
const $ = (selector) => document.querySelector(selector);
let value;

const TEXT = {
  "zh-Hans": { title: "购买监测", intro: "命中后由你确认加入购物袋与付款。", configEyebrow: "配置", configHint: "选好配置后，一键加入监听列表。", addHeading: "添加监听型号", region: "购买地区", model: "型号", capacity: "容量", color: "颜色", add: "添加到监听列表", listEyebrow: "我的规则", listHeading: "监听列表", historyEyebrow: "快捷复用", historyHeading: "最近监听", reuse: "一键添加", recentEmpty: "添加过的配置会显示在这里。", rulesEyebrow: "自动化", rulesHeading: "监听规则", frequency: "刷新频率", fast: "每 10 秒，最多连续刷新 10 次", slow: "每 3 分钟（后台监测）", start: "开始监听", pause: "暂停", checkout: "去下单", empty: "尚未添加型号。", waiting: "等待检查", checking: "后台检查中", removed: "移除", ready: "就绪", live: "监听中", activeFast: "10 秒监听中（每个规则最多 10 次）。", activeSlow: "后台监听中：每 3 分钟检查一次。", paused: "监听已暂停。", found: "找到可订购配置", matchEyebrow: "库存状态", inStock: "有货", noPickup: "有货但无法自提", stores: "可自提店铺：" },
  "zh-Hant": { title: "購買監測", intro: "命中後由你確認加入購物袋與付款。", configEyebrow: "設定", configHint: "選好設定後，一鍵加入監聽列表。", addHeading: "加入監聽型號", region: "購買地區", model: "型號", capacity: "容量", color: "顏色", add: "加入監聽列表", listEyebrow: "我的規則", listHeading: "監聽列表", historyEyebrow: "快捷重用", historyHeading: "最近監聽", reuse: "一鍵加入", recentEmpty: "加入過的設定會顯示在這裡。", rulesEyebrow: "自動化", rulesHeading: "監聽規則", frequency: "重新整理頻率", fast: "每 10 秒，最多連續重新整理 10 次", slow: "每 3 分鐘（背景監測）", start: "開始監聽", pause: "暫停", checkout: "前往下單", empty: "尚未加入型號。", waiting: "等待檢查", checking: "背景檢查中", removed: "移除", ready: "就緒", live: "監聽中", activeFast: "10 秒監聽中（每個規則最多 10 次）。", activeSlow: "背景監聽中：每 3 分鐘檢查一次。", paused: "監聽已暫停。", found: "找到可訂購配置", matchEyebrow: "庫存狀態", inStock: "有貨", noPickup: "有貨但無法自提", stores: "可自提店舖：", results: "監測結果" }
};
const COLORS = {
  "iPhone 18 Pro": [{ cn: "勃艮第酒红色", hk: "布根地紅色" }, { cn: "冰川蓝色", hk: "冰川色" }, { cn: "银色", hk: "銀色" }, { cn: "黑色", hk: "黑色" }],
  "iPhone 18 Pro Max": [{ cn: "勃艮第酒红色", hk: "布根地紅色" }, { cn: "冰川蓝色", hk: "冰川色" }, { cn: "银色", hk: "銀色" }, { cn: "黑色", hk: "黑色" }]
};
function locale() { return $("#region").value === "hk" ? "zh-Hant" : "zh-Hans"; }
function t() { return TEXT[locale()]; }
function setLabel(id, text) { $(`${id} .field-name`).textContent = text; }
function updateColors() { const select = $("#color"); select.replaceChildren(); const key = $("#region").value === "hk" ? "hk" : "cn"; COLORS[$("#model").value].forEach((color) => { const option = document.createElement("option"); option.value = color[key]; option.textContent = color[key]; select.append(option); }); }
function localize() {
  const copy = t(); document.documentElement.lang = locale(); document.title = copy.title;
  $("#title").textContent = copy.title; $("#intro").textContent = copy.intro; $("#configEyebrow").textContent = copy.configEyebrow; $("#configHint").textContent = copy.configHint; $("#addHeading").textContent = copy.addHeading;
  setLabel("#regionLabel", copy.region); setLabel("#modelLabel", copy.model); setLabel("#capacityLabel", copy.capacity); setLabel("#colorLabel", copy.color); setLabel("#frequencyLabel", copy.frequency);
  $("#add").textContent = `＋ ${copy.add}`; $("#listEyebrow").textContent = copy.listEyebrow; $("#listHeading").textContent = copy.listHeading; $("#historyEyebrow").textContent = copy.historyEyebrow; $("#historyHeading").textContent = copy.historyHeading; $("#rulesEyebrow").textContent = copy.rulesEyebrow; $("#rulesHeading").textContent = copy.rulesHeading; $("#start").textContent = copy.start; $("#pause").textContent = copy.pause; $("#matchEyebrow").textContent = copy.matchEyebrow;
  $("#region").querySelector("[value=cn]").textContent = locale() === "zh-Hant" ? "中國大陸" : "中国大陆"; $("#region").querySelector("[value=hk]").textContent = locale() === "zh-Hant" ? "中國香港" : "中国香港";
  $("#intervalSeconds").querySelector("[value='10']").textContent = copy.fast; $("#intervalSeconds").querySelector("[value='180']").textContent = copy.slow; updateColors();
}
function config() { return { region: $("#region").value, locale: locale(), model: $("#model").value, capacity: $("#capacity").value, color: $("#color").value }; }
function awaitingHongKongFinal(item) {
  const count = value.fastRefreshCounts?.[item.id] ?? 0;
  return value.enabled && value.intervalSeconds === 10 && item.config.region === "hk" && item.lastObservation && count < 10;
}
function render() {
  const copy = t(); const interval = value.intervalSeconds === 10 ? 10 : 180; $("#count").textContent = `${value.watchList.length} ${locale() === "zh-Hant" ? "條" : "条"}`; $("#intervalSeconds").value = String(interval);
  const list = $("#watchList"); list.replaceChildren(); if (!value.watchList.length) list.textContent = copy.empty;
  value.watchList.forEach((item) => { const row = document.createElement("article"); row.className = "watch-row"; const title = document.createElement("strong"); title.textContent = item.label; const detail = document.createElement("small"); const count = value.fastRefreshCounts?.[item.id] ?? 0; detail.textContent = awaitingHongKongFinal(item) ? `${copy.checking} ${count}/10` : item.lastObservation ? `${item.lastObservation.statusLabel} · ${new Date(item.lastObservation.checkedAt).toLocaleString(locale(), { hour12: false })}` : copy.waiting; const remove = document.createElement("button"); remove.className = "remove"; remove.textContent = copy.removed; remove.onclick = async () => { await ext.runtime.sendMessage({ type: "watch:remove", id: item.id }); await load(); }; row.append(title, detail, remove); list.append(row); });
  const recent = $("#recentList"); recent.replaceChildren();
  if (!value.recentConfigs.length) recent.textContent = copy.recentEmpty;
  value.recentConfigs.forEach((entry) => { const row = document.createElement("article"); row.className = "recent-item"; const copyBlock = document.createElement("div"); const title = document.createElement("strong"); title.textContent = entry.label; const detail = document.createElement("small"); detail.textContent = entry.region === "hk" ? "中國香港" : "中国大陆"; copyBlock.append(title, detail); const reuse = document.createElement("button"); reuse.textContent = copy.reuse; reuse.onclick = async () => { const response = await ext.runtime.sendMessage({ type: "watch:add", config: entry.config }); if (!response.ok) $("#result").textContent = response.error; await load(); }; row.append(copyBlock, reuse); recent.append(row); });
  const matches = value.matchedItems.length ? value.matchedItems : (value.matchedItem ? [value.matchedItem] : []); const statusItems = value.watchList.filter((item) => item.lastObservation && !awaitingHongKongFinal(item) && !matches.some((match) => match.id === item.id)); $("#matched").hidden = !(matches.length || statusItems.length); $("#matchedTitle").textContent = matches.length ? copy.found : (copy.results ?? "监测结果");
  const matchedList = $("#matchedList"); matchedList.replaceChildren(); [...matches, ...statusItems].forEach((item) => { const isMatch = matches.some((match) => match.id === item.id); const noPickup = item.config.region === "hk" && ["pickup", "orderable"].includes(item.lastObservation?.status) && !isMatch; const row = document.createElement("article"); row.className = "matched-item"; const text = document.createElement("div"); const title = document.createElement("strong"); title.textContent = isMatch ? `${item.label} · ${copy.inStock}` : `${item.label} · ${noPickup ? copy.noPickup : item.lastObservation.statusLabel}`; const stores = document.createElement("small"); stores.textContent = isMatch && item.config.region === "hk" ? `${copy.stores}${item.lastObservation.stores.join("、")}` : noPickup ? (locale() === "zh-Hant" ? "官方頁面未確認可自提門店，已停止跳轉。" : "官方页面未确认可自提门店，已停止跳转。") : isMatch ? "官方页面可继续选购" : "以 Apple 官方页面显示为准"; text.append(title, stores); row.append(text); if (isMatch) { const checkout = document.createElement("button"); checkout.textContent = copy.checkout; checkout.onclick = async () => { const response = await ext.runtime.sendMessage({ type: "watch:checkout", id: item.id }); if (!response.ok) $("#result").textContent = response.error; }; row.append(checkout); } matchedList.append(row); });
  const progress = value.lastProgress; const traditional = locale() === "zh-Hant"; $("#result").textContent = interval === 10 && progress ? (progress.outcome === "matched" ? (traditional ? `已完成 ${progress.completed} 次監聽，發現有貨，已停止監聽。` : `已完成 ${progress.completed} 次监听，发现有货，已停止监听。`) : progress.outcome === "finished" ? (traditional ? `已完成 ${progress.completed} 次監聽，監聽完畢未發現結果。` : `已完成 ${progress.completed} 次监听，监听完毕未发现结果。`) : (traditional ? `已完成 ${progress.completed} 次監聽。` : `已完成 ${progress.completed} 次监听。`)) : value.enabled ? (interval === 10 ? copy.activeFast : copy.activeSlow) : copy.paused;
  $("#watchState").textContent = value.enabled ? copy.live : copy.ready; $("#watchState").classList.toggle("is-live", value.enabled);
}
async function load() { value = await ext.storage.local.get({ enabled: false, intervalSeconds: 180, watchList: [], recentConfigs: [], matchedItems: [], matchedItem: null, fastRefreshCounts: {}, lastProgress: null }); render(); }
$("#region").onchange = () => { localize(); render(); };
$("#model").onchange = updateColors;
$("#add").onclick = async () => { const response = await ext.runtime.sendMessage({ type: "watch:add", config: config() }); if (!response.ok) $("#result").textContent = response.error; await load(); };
$("#start").onclick = async () => { const response = await ext.runtime.sendMessage({ type: "watch:start", intervalSeconds: Number($("#intervalSeconds").value) }); if (!response.ok) $("#result").textContent = response.error; await load(); };
$("#pause").onclick = async () => { await ext.runtime.sendMessage({ type: "watch:pause" }); await load(); };
$("#clearRecent").onclick = async () => { await ext.runtime.sendMessage({ type: "watch:clearRecent" }); await load(); };
localize();
if (!ext?.runtime?.sendMessage || !ext?.storage?.local) {
  $("#result").textContent = "请在 Safari 工具栏中打开 AS Monitor；直接打开此文件无法添加监听规则。";
  ["#add", "#start", "#pause"].forEach((selector) => { $(selector).disabled = true; });
} else {
  ext.storage.onChanged.addListener((_, area) => { if (area === "local") load(); });
  load();
}

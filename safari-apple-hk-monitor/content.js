const ext = globalThis.browser ?? globalThis.chrome;

function compact(value) { return value.replace(/\s+/g, " ").trim(); }
function classifyAvailability(pageText) {
  const unavailable = /not currently available|currently unavailable|out of stock|unavailable|暫無供應|暫時無法取貨|暂无供应|暂时无法取货/i;
  const preorderNotOpen = /(?:今晚|晚)?\s*\d{1,2}\s*(?:点|時).*?(?:接受预购|接受預訂)|(?:接受预购|接受預訂).*?\d{1,2}\s*(?:点|時)/i;
  if (unavailable.test(pageText)) return ["unavailable", "无货"];
  if (preorderNotOpen.test(pageText)) return ["preorder", "尚未开放预购"];
  return ["unknown", "暂未识别库存状态"];
}

function pickupStores(text) {
  const names = /Apple (?:Canton Road|Causeway Bay|Festival Walk|ifc mall|New Town Plaza|Pacific Place|apm|Cityplaza)/g;
  const available = /available for pickup|pick up today|可供取貨|可供取货/i;
  const unavailable = /not currently available|unavailable|暫無供應|暫時無法取貨|暂无供应|暂时无法取货/i;
  const stores = new Set(); let match;
  while ((match = names.exec(text))) {
    const nearby = text.slice(Math.max(0, match.index - 180), match.index + match[0].length + 220);
    if (available.test(nearby) && !unavailable.test(nearby)) stores.add(match[0]);
  }
  return [...stores];
}

function observe(config) {
  const text = compact(document.body?.innerText ?? "");
  const title = compact(document.querySelector("h1")?.textContent ?? document.title ?? "Apple iPhone");
  let [status, statusLabel] = classifyAvailability(text);
  let stores = [];
  if (config && matchesConfig(document.title, config) && status === "unknown") {
    const bag = [...document.querySelectorAll("main button, main input[type=submit]")].find(el =>
      el.getClientRects().length && !el.matches(":disabled,[aria-disabled=true]") &&
      /^(add to bag|加入购物袋|加入購物袋)$/i.test(compact(el.innerText || el.value || el.getAttribute("aria-label") || "")));
    const rows = document.querySelectorAll("main li, main [role=option], main label");
    stores = [...new Set([...rows].filter(row => row.getClientRects().length).flatMap(row => {
      const names = pickupStores(row.innerText);
      return names.length === 1 && !/不可|無法|無貨|not available/i.test(row.innerText) ? names : [];
    }))];
    if (stores.length) [status, statusLabel] = ["pickup", "可自提"];
    else if (bag) [status, statusLabel] = ["orderable", config.region === "hk" ? "有貨但無法自提" : "可订购"];
  }
  return { product: title, status, statusLabel, stores, quantity: "Apple 頁面未公布", url: location.href, signature: `${title}|${status}|${text.slice(0, 420)}` };
}

async function reportWhenReady() {
  await new Promise((resolve) => setTimeout(resolve, 1200));
  try {
    const id = new URLSearchParams(location.hash.slice(1)).get("as-watch");
    if (!id) return;
    const config = await ext.runtime.sendMessage({type: "watch:context", id});
    if (!config) return;
    if (!isSpecificConfigurationPage()) {
      const url = await exactConfigurationLink(config);
      if (url) { url.hash = location.hash; location.replace(url.href); return; }
    }
    const response = await ext.runtime.sendMessage({type: "monitor:observe", id, observation: observe(config)});
    if (response?.intervalSeconds === 10) window.setTimeout(() => location.reload(), 10000);
    if (response?.fastLimitReached) showInfoOverlay("10 秒监听已完成 10 次刷新并自动暂停。");
  } catch (_) {}
}
reportWhenReady();

ext.runtime.onMessage.addListener((message) => {
  if (message.type === "page:metadata") return observe();
  if (message.type === "config:prepare") prepareConfiguration(message.config, message.observation);
});

function normalize(value) { return compact(value).toLowerCase(); }
function compactToken(value) { return normalize(value).replace(/\s+/g, ""); }
function matchesConfig(title, config) {
  const key = compactToken(title);
  const model = key.match(/iphone18pro(?:max)?/)?.[0];
  return model === compactToken(config.model) && key.includes(compactToken(config.capacity)) && key.includes(compactToken(config.color));
}
async function exactConfigurationLink(config) {
  const base = location.pathname.replace(/\/$/, "") + "/";
  const candidates = new Set();
  for (const anchor of document.querySelectorAll("a[href]")) {
    const url = new URL(anchor.href, location.href);
    const label = compactToken(anchor.textContent || "");
    if (url.origin === location.origin && url.pathname.startsWith(base) &&
        /^[a-z0-9]+\/a\/?$/i.test(url.pathname.slice(base.length)) &&
        label.includes(compactToken(config.capacity)) && label.includes(compactToken(config.color))) candidates.add(url.href);
  }
  for (const href of [...candidates].slice(0, 4)) {
    try {
      const response = await fetch(href, {redirect: "error"});
      if (!response.ok) continue;
      const doc = new DOMParser().parseFromString(await response.text(), "text/html");
      if (matchesConfig(doc.title, config)) return new URL(href);
    } catch (_) {}
  }
}
function isSpecificConfigurationPage() { return /\/buy-iphone\/[^/]+\/[^/]+\/[^/]+\/?$/.test(location.pathname); }
async function continueOnSpecificConfigurationPage(config, observation) {
  if (isSpecificConfigurationPage()) return false;
  const url = await exactConfigurationLink(config);
  if (!url) return false;
  sessionStorage.setItem("as-monitor-pending-configuration", JSON.stringify({ config, observation }));
  location.assign(url.href);
  return true;
}
function clickOption(value) {
  const target = normalize(value);
  const candidates = [...document.querySelectorAll("button, label, [role=radio], [role=option]")];
  const option = candidates.find((element) => normalize(element.textContent ?? "") === target);
  if (option) { option.click(); return true; }
  return false;
}
function clickFirstChoice(patterns) {
  const candidates = [...document.querySelectorAll("button, label, [role=radio], [role=option]")];
  const option = candidates.find((element) => patterns.some((pattern) => pattern.test(compact(element.textContent ?? ""))));
  if (option) { option.click(); return true; }
  return false;
}
function selectNoExtras() {
  clickFirstChoice([
    /^no applecare(?:\+)?(?: coverage)?$/i,
    /^(?:不添加|不選購|不購買).{0,20}applecare\+?$/i,
    /^不需要 applecare\+?$/i
  ]);
  clickFirstChoice([
    /^no trade-?in$/i,
    /^(?:不進行|不参与|不參與|不需要).{0,20}(?:换购|換購|以旧换新|以舊換新|折抵)$/i,
    /^(?:不進行|不参与|不參與).{0,20}trade-?in$/i
  ]);
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function showInfoOverlay(text, title = "Apple Store 監測") {
  document.querySelector("#apple-monitor-prepare-overlay")?.remove();
  const panel = document.createElement("aside"); panel.id = "apple-monitor-prepare-overlay";
  panel.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:2147483647;max-width:340px;padding:16px;border-radius:14px;background:#fff;box-shadow:0 12px 32px #0003;font:14px -apple-system,BlinkMacSystemFont,sans-serif;color:#1d1d1f";
  const heading = document.createElement("strong"); heading.textContent = title;
  const detail = document.createElement("p"); detail.textContent = text; detail.style.cssText = "margin:7px 0 0;color:#515154;line-height:1.45";
  panel.append(heading, detail); document.body.append(panel);
}

async function prepareConfiguration(config, observation = {}) {
  if (await continueOnSpecificConfigurationPage(config, observation)) return;
  for (const option of [config.model, config.capacity, config.color]) { clickOption(option); await wait(350); }
  selectNoExtras(); await wait(350);
  const addButton = [...document.querySelectorAll("button, a")].find((element) => /add to bag|加入购物袋|加入購物袋/i.test(compact(element.textContent ?? "")));
  if (addButton) { addButton.scrollIntoView({ behavior: "smooth", block: "center" }); addButton.style.outline = "3px solid #0071e3"; addButton.style.outlineOffset = "3px"; }
  const traditional = config.locale === "zh-Hant";
  const selected = `${config.model} · ${config.capacity} · ${config.color}`;
  const storeText = config.region === "hk" && observation.stores?.length ? `${traditional ? "可自提門店：" : "可自提门店："}${observation.stores.join("、")}。` : config.region === "hk" ? (traditional ? "請在 Apple 頁面確認可自提門店。" : "请在 Apple 页面确认可自提门店。") : "";
  const actionText = addButton ? (traditional ? "確認無誤後，請自行點擊已標示的 Apple「加入購物袋」。" : "确认无误后，请自行点击已标示的 Apple“加入购物袋”。") : (traditional ? "Apple 目前未顯示「加入購物袋」按鈕，因此未能定位。" : "Apple 当前未显示“加入购物袋”按钮，因此未能定位。");
  const message = traditional ? `${selected} 已嘗試預選，並已嘗試選擇不加購 AppleCare+、不換購。${storeText}${actionText}` : `${selected} 已尝试预选，并已尝试选择不加购 AppleCare+、不置换。${storeText}${actionText}`;
  showInfoOverlay(message, traditional ? "找到可訂購配置" : "找到可订购配置");
}
async function resumePendingPreparation() {
  const raw = sessionStorage.getItem("as-monitor-pending-configuration");
  if (!raw) return;
  sessionStorage.removeItem("as-monitor-pending-configuration");
  try {
    const { config, observation } = JSON.parse(raw);
    await wait(900);
    await prepareConfiguration(config, observation);
  } catch (_) {}
}
resumePendingPreparation();

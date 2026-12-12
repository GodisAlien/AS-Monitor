const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("safari-apple-hk-monitor/content.js", "utf8");
const config = {model:"iPhone 18 Pro", capacity:"256GB", color:"黑色", region:"cn"};
function check(title, buttons, text = "Buy available 加入购物袋") {
  const scope = {setTimeout() {}, browser:{runtime:{onMessage:{addListener(){}}}},
    sessionStorage:{getItem(){return null}}, location:{href:"https://www.apple.com.cn/shop/buy-iphone/iphone-18-pro/sku/a"},
    document:{title, body:{innerText:text}, querySelector(){return null},
      querySelectorAll(selector){return selector.includes("button") ? buttons : []}}};
  vm.runInNewContext(source, scope);
  return scope.observe(config).status;
}
const title = "购买 iPhone 18 Pro 256GB 黑色";
const button = {innerText:"加入购物袋", getClientRects(){return [1]}, matches(){return false}};
test("页面宣传文案不会命中", () => assert.equal(check(title, []), "unknown"));
test("可用购物袋按钮与配置一致", () => assert.equal(check(title, [button]), "orderable"));
test("Pro Max 不匹配 Pro", () => assert.equal(check(title.replace("Pro","Pro Max"), [button]), "unknown"));
test("禁用按钮不命中", () => assert.equal(check(title, [{...button,matches(){return true}}]), "unknown"));
test("颜色不一致不命中", () => assert.equal(check(title.replace("黑色","银色"), [button]), "unknown"));
test("同一商品页的并发回执分别写入对应规则", async () => {
  const url = "https://www.apple.com.cn/shop/buy-iphone/iphone-18-pro";
  const state = {enabled:true, intervalSeconds:10, watchList:["first","second"].map(id => ({id,config,url}))};
  let handler;
  const noop = {addListener(){}};
  const browser = {storage:{local:{async get(defaults){return {...defaults,...structuredClone(state)}},
    async set(next){Object.assign(state,next)}}}, alarms:{onAlarm:noop,async clear(){}},
    runtime:{onInstalled:noop,onMessage:{addListener(fn){handler=fn}}}};
  vm.runInNewContext(fs.readFileSync("safari-apple-hk-monitor/background.js","utf8"), {browser,URL});
  await Promise.all(state.watchList.map(({id}) => handler({type:"monitor:observe",id,
    observation:{url:url+"#as-watch="+id,status:"unknown"}})));
  assert.deepEqual(Object.entries(state.fastRefreshCounts), [["first",1],["second",1]]);
});

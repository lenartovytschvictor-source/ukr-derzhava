// 📦 Тижневий внесок земель ресурсами (срібло, вугілля, нафта, руда).
// Шаблон — ud_config/levy { on, res, dow, time }. Кожного тижня створюється ud_levies/<РРРР-Wтт>:
// загальна сума ділиться між Крайовими Осавулами, які обіймають посади, пропорційно кількості
// неокупованих регіонів землі (частки вакантних земель розкладаються на інших).
// Уряд позначає «здав / частково / не здав»; після строку на тих, хто не здав, автоматично відкривається справа.
import { S, B, me, player, pos, lands, land, holds, isAdmin, isHetman, log } from "../store.js";
import { t } from "../i18n.js";
import { esc, avatar, run, fmtDate } from "../ui.js";
import { symHtml } from "./common.js";
import { weekOf, computeShares, levyOn } from "../levyc.js";

export const RES = [["silver", "🥈"], ["coal", "⚫"], ["oil", "🛢"], ["ore", "⛏"]];
export const canLevy = () => isAdmin() || isHetman() || holds("finance") || holds("pysar");
const cfg = () => S.levyCfg || {};

const num = n => Number(n || 0).toLocaleString(document.documentElement.lang || "uk");
const resStr = r => RES.filter(([k]) => r && r[k]).map(([k, ic]) => `${ic} ${t("lv.r." + k)} ${num(r[k])}`).join(" · ");
export const resHtml = r => RES.filter(([k]) => r && r[k]).map(([k, ic]) => `<span class="rchip">${ic} ${esc(t("lv.r." + k))} <b>${num(r[k])}</b></span>`).join("") || `<span class="hint">—</span>`;
export const weekNow = () => weekOf(Date.now(), cfg());
const holderOf = id => { const p = pos(id); return p && p.holder && player(p.holder) ? p.holder : ""; };
export const computeSharesNow = res => computeShares(res, lands().filter(l => l.id !== "kyiv" || (l.regions || []).length), holderOf);
// запасний варіант на випадок, якщо бот не працює: тиждень створює браузер уряду (справи до суду відкриває бот)
const DONE = { week: "", sig: "" };
// частки поточного тижня завжди відповідають тим, хто зараз Осавул (до строку): нові Осавули отримують частку,
// звільнені — випадають; позначки «здав / частково» тих самих людей зберігаються
export function mergeShares(old, fresh) {
  return fresh.map(s => { const o = (old || []).find(x => x.land === s.land && x.pid === s.pid); return o ? { ...s, status: o.status, ...(o.markedBy ? { markedBy: o.markedBy, markedAt: o.markedAt } : {}), ...(o.caseId ? { caseId: o.caseId, caseNo: o.caseNo } : {}) } : s; });
}
export const shareSig = sh => JSON.stringify((sh || []).map(s => [s.land, s.pid, s.regions, s.res]));
function syncCurrent(lv) {
  if (!lv || Date.parse(lv.due) <= Date.now()) return;
  const fresh = mergeShares(lv.shares, computeSharesNow(lv.res));
  const sig = lv.id + shareSig(fresh);
  if (DONE.sig === sig || shareSig(fresh) === shareSig(lv.shares)) return;
  DONE.sig = sig;
  B.update("ud_levies", lv.id, { shares: fresh }).then(() => log("econ", `📦 ${lv.week}: ${t("lv.synced")}`)).catch(() => { DONE.sig = ""; });
}
export function levyAuto() {
  const c = cfg(), m = me(); if (!m || !S.levyLoaded || !canLevy()) return;
  const wk = weekNow(), cur = S.levies.find(x => x.id === wk.id);
  if (cur) return syncCurrent(cur);
  if (!levyOn(c) || DONE.week === wk.id) return;
  DONE.week = wk.id;
  B.get("ud_levies", wk.id).then(ex => {
    if (ex) return;
    const shares = computeSharesNow(c.res);
    if (shares.length) return B.set("ud_levies", wk.id, { week: wk.id, start: wk.start, due: wk.due, res: c.res, shares, at: B.now(), by: m.id }).then(() => log("econ", `📦 ${wk.id}`));
  }).catch(() => { DONE.week = ""; });
}
// плашка для Осавула з його незданою часткою
export function levyBar() {
  const m = me(); if (!m) return "";
  const lv = S.levies.find(x => (x.shares || []).some(s => s.pid === m.id && s.status === "open") && Date.parse(x.due) > Date.now() - 864e5 * 2);
  if (!lv) return "";
  const s = lv.shares.find(x => x.pid === m.id && x.status === "open"), late = Date.parse(lv.due) < Date.now();
  return `<a class="levybar${late ? " late" : ""}" href="#/derzhava/ekonomika">📦 <b>${esc(t(late ? "lv.barLate" : "lv.bar"))}</b> ${esc(resStr(s.res))} · ${esc(t("lv.dueAt", { x: new Date(lv.due).toLocaleString(document.documentElement.lang || "uk", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) }))}</a>`;
}

const badge = s => {
  const k = s.status || "open";
  return `<span class="tag ${k === "paid" ? "ok" : k === "part" ? "warn" : k === "no" ? "bad" : ""}">${{ paid: "✅", part: "½", no: "❌", open: "⏳" }[k]} ${esc(t("lv.st." + k))}</span>`;
};
function weekTable(lv, ed) {
  const late = Date.parse(lv.due) < Date.now();
  return `<div class="lvtable">${(lv.shares || []).map((s, i) => { const L = land(s.land), p = player(s.pid);
    return `<div class="lvrow" style="--lc:${esc((L && L.color) || "#ccc")}"><div class="lvland">${symHtml("land_" + s.land, "sm")}<b>${esc(L ? L.name : s.land)}</b><small class="hint">${esc(t("lv.regions", { n: s.regions }))}</small></div>
      <a class="who" href="#/narod/gravets/${esc(s.pid)}">${avatar(p || { name: "?" }, "av sm")}<span>${esc(p ? p.name : "?")}</span></a>
      <div class="lvres">${resHtml(s.res)}</div>
      <div class="lvst">${badge(s)}${s.caseId ? `<a class="tag bad" href="#/zakon/sud/${esc(s.caseId)}">⚖️ ${esc(t("lw.caseNo", { n: s.caseNo || "?" }))}</a>` : late && s.status !== "paid" ? `<small class="hint">${esc(t("lv.toCourt"))}</small>` : ""}</div>
      ${ed ? `<div class="lvact">${[["paid", "✅"], ["part", "½"], ["no", "❌"]].map(([k, ic]) => `<button type="button" class="sm${s.status === k ? " primary" : " ghost"}" data-lvmark="${esc(lv.id)}|${i}|${k}" title="${esc(t("lv.st." + k))}">${ic}</button>`).join("")}</div>` : ""}</div>`; }).join("") || `<p class="hint">${esc(t("lv.noShares"))}</p>`}</div>`;
}
export function levySection() {
  const c = cfg(), ed = canLevy(), wk = weekNow(), cur = S.levies.find(x => x.id === wk.id);
  const past = S.levies.filter(x => x.id !== wk.id).sort((a, b) => b.id.localeCompare(a.id));
  let h = `<section class="card levy"><div class="row between"><h2>📦 ${esc(t("lv.title"))}</h2>${cur ? `<span class="hint">${esc(t("lv.week", { w: cur.week }))} · ${esc(t("lv.dueAt", { x: new Date(cur.due).toLocaleString(document.documentElement.lang || "uk", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }))}</span>` : ""}</div>`;
  if (cur) {
    const n = cur.shares.length, ok = cur.shares.filter(s => s.status === "paid").length;
    h += `<div class="lvtot"><span class="hint">${esc(t("lv.total"))}:</span> ${resHtml(cur.res)} <span class="tag">${esc(t("lv.paidN", { n: ok, of: n }))}</span></div>${weekTable(cur, ed)}`;
  } else h += `<p class="hint">${esc(c.on ? t("lv.waiting") : t("lv.off"))}</p>`;
  if (ed) h += `<details class="lvcfg"><summary><b>⚙️ ${esc(t("lv.settings"))}</b></summary><form class="form" data-lvcfg>
      <label class="chk"><input type="checkbox" name="on"${c.on ? " checked" : ""}> ${esc(t("lv.on"))}</label>
      <div class="lvgrid">${RES.map(([k, ic]) => `<label>${ic} ${esc(t("lv.r." + k))}<input type="number" name="${k}" min="0" max="1000000000000" step="1" value="${esc((c.res || {})[k] || 0)}"></label>`).join("")}</div>
      <div class="row2"><label>${esc(t("lv.dow"))}<select name="dow">${[1, 2, 3, 4, 5, 6, 0].map(d => `<option value="${d}"${(c.dow ?? 6) === d ? " selected" : ""}>${esc(new Date(2024, 0, d === 0 ? 7 : d).toLocaleDateString(document.documentElement.lang || "uk", { weekday: "long" }))}</option>`).join("")}</select></label>
      <label>${esc(t("lv.time"))}<input type="time" name="time" value="${esc(c.time || "20:00")}"></label></div>
      <p class="hint">${esc(t("lv.cfgHint"))}</p>
      <div class="row end">${cur ? `<button type="button" class="ghost sm" data-lvredo="${esc(cur.id)}">${esc(t("lv.redo"))}</button>` : ""}<button class="primary">${esc(t("save"))}</button></div></form></details>`;
  if (past.length) h += `<details class="lvarch"><summary><b>🗄 ${esc(t("lv.archive"))}</b> <span class="badge">${past.length}</span></summary>${past.slice(0, 20).map(lv => {
    const sh = lv.shares || [], ok = sh.filter(s => s.status === "paid").length;
    return `<details class="lvweek"><summary><b>${esc(lv.week)}</b> <span class="hint">${esc(fmtDate(lv.due))}</span> <span class="tag${ok === sh.length ? " ok" : " warn"}">${esc(t("lv.paidN", { n: ok, of: sh.length }))}</span></summary>${weekTable(lv, ed)}</details>`; }).join("")}</details>`;
  return h + `</section>`;
}
export function mountLevy(root) {
  const f = root.querySelector("[data-lvcfg]");
  if (f) f.onsubmit = async e => {
    e.preventDefault();
    const res = {}; RES.forEach(([k]) => { const v = Math.max(0, Math.round(+f[k].value || 0)); if (v) res[k] = v; });
    const v = { on: f.on.checked, res, dow: +f.dow.value, time: f.time.value || "20:00" };
    if (await run(() => B.set("ud_config", "levy", v, true), t("saved"))) log("econ", `📦 ${t("lv.settings")}: ${resStr(res)}`);
  };
  const rd = root.querySelector("[data-lvredo]");
  if (rd) rd.onclick = async () => {
    const lv = S.levies.find(x => x.id === rd.dataset.lvredo); if (!lv) return;
    // перерахувати поточний тиждень за новими сумами/Осавулами; позначки й справи збережених Осавулів лишаються
    const fresh = mergeShares(lv.shares, computeSharesNow(cfg().res));
    if (await run(() => B.update("ud_levies", lv.id, { res: cfg().res || {}, shares: fresh }), t("saved"))) log("econ", `📦 ${lv.week}: ${t("lv.redo")}`);
  };
  root.querySelectorAll("[data-lvmark]").forEach(b => b.onclick = async () => {
    const [id, i, k] = b.dataset.lvmark.split("|"), lv = S.levies.find(x => x.id === id); if (!lv) return;
    const shares = lv.shares.map(s => ({ ...s })), s = shares[+i], m = me();
    s.status = s.status === k ? "open" : k; s.markedBy = m ? m.id : ""; s.markedAt = new Date().toISOString();
    if (await run(() => B.update("ud_levies", id, { shares }), t("saved"))) log("econ", `📦 ${lv.week} · ${(land(s.land) || {}).name || s.land}: ${t("lv.st." + s.status)}`);
  });
}
// історія внесків гравця (для трудової книжки)
export const levyHistory = pid => S.levies.flatMap(lv => (lv.shares || []).filter(s => s.pid === pid).map(s => ({ lv, s }))).sort((a, b) => b.lv.id.localeCompare(a.lv.id));
export { badge as levyBadge };

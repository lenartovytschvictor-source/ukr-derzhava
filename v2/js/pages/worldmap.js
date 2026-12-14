// 🌍 Карта світу з регіонів DragPolit: кожен регіон гри фарбується в колір землі, до якої належить.
// Обриси регіонів — data/world-regions.json (вивантаження карти гри). Належність регіонів, утворення
// (домініони, автономії) і збережений вигляд лежать у ud_config/lands: { list, groups, view }.
// SVG будується один раз і переноситься між перерендерами сторінки — щоб не вставляти 2 МБ розмітки щоразу.
import { asset, esc, modal, closeModal, run, toast } from "../ui.js";
import { S, B, lands, landsFromPlan, landGroups, landGroup, canLands, isAdmin, pos, log, changed } from "../store.js";
import { EDIT, go } from "../app.js";
import { t } from "../i18n.js";

const NS = "http://www.w3.org/2000/svg";
import { epColor } from "./church.js";
const WM = { data: null, loading: false, el: null, view: null, draft: null, dirty: 0, brush: "", sel: "", tip: null, viewKey: "", mode: "lands" };
// шар карти: «lands» — землі, «church» — єпархії
export function setMapMode(m) { WM.mode = m === "church" ? "church" : "lands"; }
function eparchyOf(landId) { const i = S.eparchies.findIndex(e => (e.lands || []).includes(landId)); return i < 0 ? null : { e: S.eparchies[i], c: epColor(S.eparchies[i], i) }; }

export function loadWorld() {
  if (!WM.data && !WM.loading) {
    WM.loading = true;
    fetch(asset("data/world-regions.json")).then(r => r.json()).then(d => {
      WM.data = { vb: d.viewBox.split(" ").map(Number), R: d.regions, at: d.at };
      changed();
    }).catch(() => { WM.loading = false; });
  }
  return WM.data;
}
export const worldRegion = sid => WM.data && WM.data.R[sid];

// ---------- робоча копія земель (під час редагування) ----------
const clone = x => JSON.parse(JSON.stringify(x));
const baseList = () => clone(S.lands || landsFromPlan());
const work = () => WM.draft || { list: lands(), groups: S.landGroups || [] };
function ensureDraft() { if (!WM.draft) WM.draft = { list: baseList(), groups: clone(S.landGroups || []) }; return WM.draft; }
export const mapDirty = () => WM.dirty;

// регіон → { land, occ }
function owners() {
  const o = {};
  for (const l of work().list) for (const r of l.regions || []) if (r.sid) o[r.sid] = { land: l, occ: !!r.occ };
  return o;
}
function setRegion(sid, landId, occ) {
  const D = ensureDraft(), R = WM.data.R[sid]; if (!R) return;
  let entry = null;
  for (const l of D.list) { const i = (l.regions || []).findIndex(r => r.sid === sid); if (i >= 0) { entry = l.regions[i]; l.regions.splice(i, 1); } }
  if (landId) {
    const L = D.list.find(l => l.id === landId); if (!L) return;
    const e = entry || { id: String(R.g ?? sid), sid, name: R.n };
    if (occ != null) e.occ = !!occ;
    if (!e.occ) delete e.occ;
    (L.regions = L.regions || []).push(e);
  }
  WM.dirty++;
}

// ---------- вигляд (рамка) ----------
function bboxOf(sids) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of sids) { const r = WM.data.R[s]; if (!r) continue; x0 = Math.min(x0, r.b[0]); y0 = Math.min(y0, r.b[1]); x1 = Math.max(x1, r.b[2]); y1 = Math.max(y1, r.b[3]); }
  if (!isFinite(x0)) return WM.data.vb.slice();
  const w = x1 - x0, h = y1 - y0, m = Math.max(w, h) * 0.12 + 6;
  return [x0 - m, y0 - m, w + 2 * m, h + 2 * m];
}
export function defaultView() {
  if (S.mapView) return S.mapView.slice();
  return bboxOf(Object.keys(owners()));
}
function fitAspect(v, el) {
  // підганяємо рамку під пропорції блоку, щоб карта не розтягувалась
  const r = el && el.clientWidth ? el.clientHeight / el.clientWidth : 0.66;
  let [x, y, w, h] = v; const want = w * r;
  if (want > h) { y -= (want - h) / 2; h = want; } else { const ww = h / r; x -= (ww - w) / 2; w = ww; }
  return [x, y, w, h];
}

// ---------- побудова SVG (один раз) ----------
function build() {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "wmap"); svg.setAttribute("role", "img");
  svg.innerHTML = `<defs><pattern id="wmHatch" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(45)"><rect width="3" height="3" fill="none"/><line x1="0" y1="0" x2="0" y2="3" stroke="rgba(0,0,0,.55)" stroke-width="1.1"/></pattern></defs>
    <rect class="sea" x="-5000" y="-5000" width="15000" height="15000"/><g class="base"></g><g class="halo"></g><g class="refill"></g><g class="hatch"></g><g class="selg"></g><g class="lbls"></g>`;
  const base = svg.querySelector(".base");
  let html = "";
  for (const [sid, r] of Object.entries(WM.data.R)) html += `<path id="wr-${esc(sid)}" data-sid="${esc(sid)}" d="${r.d}"/>`;
  base.innerHTML = html;
  bindPointer(svg);
  return svg;
}
// копія обрису регіону для верхніх шарів (не <use>: його заливку перебиває стиль оригіналу)
const useOf = (sid, cls, style) => `<path d="${WM.data.R[sid].d}" class="${cls}"${style ? ` style="${style}"` : ""}/>`;

function paint() {
  const svg = WM.el; if (!svg) return;
  const own = owners(), groups = work().groups || [];
  for (const p of svg.querySelector(".base").children) {
    const o = own[p.dataset.sid];
    if (o) { p.setAttribute("class", "own"); const ep = WM.mode === "church" && eparchyOf(o.land.id); p.style.fill = WM.mode === "church" ? (ep ? ep.c : "#d6d0c2") : (o.land.color || "#bbb"); }
    else { p.removeAttribute("class"); p.style.fill = ""; }
  }
  // утворення: обводка кольору утворення по зовнішньому краю (товстий штрих під повторною заливкою)
  let halo = "", refill = "", hatch = "", selg = "";
  for (const [sid, o] of Object.entries(own)) {
    const g = WM.mode === "lands" && o.land.group && groups.find(x => x.id === o.land.group);
    if (g) { halo += useOf(sid, "gh", `stroke:${g.color || "#c00"}`); refill += useOf(sid, "rf", `fill:${o.land.color || "#bbb"}`); }
    if (o.occ) hatch += useOf(sid, "oc");
    if (WM.sel && o.land.id === WM.sel) selg += useOf(sid, "sl");
  }
  svg.querySelector(".halo").innerHTML = halo;
  svg.querySelector(".refill").innerHTML = refill;
  svg.querySelector(".hatch").innerHTML = hatch;
  svg.querySelector(".selg").innerHTML = selg;
  labels();
}
function labels() {
  const svg = WM.el; if (!svg || !WM.view) return;
  const own = owners(), acc = {};
  for (const [sid, o] of Object.entries(own)) {
    const r = WM.data.R[sid]; if (!r) continue;
    let key = o.land.id, lab = o.land;
    if (WM.mode === "church") { const ep = eparchyOf(o.land.id); if (!ep) continue; key = "ep_" + ep.e.id; lab = { id: key, short: ep.e.name, name: ep.e.name }; }
    const a = Math.max(1, r.a), k = acc[key] || (acc[key] = { l: lab, x: 0, y: 0, a: 0, n: 0, big: 0, bx: 0, by: 0 });
    k.x += r.x * a; k.y += r.y * a; k.a += a; k.n++;
    if (a > k.big) { k.big = a; k.bx = r.x; k.by = r.y; }
  }
  const px = WM.view[2] / Math.max(300, WM.el.clientWidth || 800);   // одиниць карти на 1 екранний піксель
  const fs = 12.5 * px;
  let h = "";
  for (const k of Object.values(acc)) {
    // підпис у центрі мас; якщо земля розірвана (центр поза нею) — у найбільшому регіоні
    let x = k.x / k.a, y = k.y / k.a;
    const span = Math.sqrt(k.a);
    if (k.n > 1 && Math.hypot(x - k.bx, y - k.by) > span * 0.9) { x = k.bx; y = k.by; }
    if (k.l.id === "kyiv" || span / px < 26) continue;   // столиця — крапкою; дрібні землі на цьому масштабі не підписуємо
    const nm = k.l.short || k.l.name;
    h += `<text class="wl" x="${x}" y="${y}" font-size="${fs}">${esc(nm)}</text>`;
  }
  // столиця
  const kv = lands().find(l => l.id === "kyiv"), ks = kv && (kv.regions || [])[0], kr = ks && WM.data.R[ks.sid];
  if (kr) h += `<circle class="cap" cx="${kr.x}" cy="${kr.y}" r="${4.5 * px}" stroke-width="${1.6 * px}"/>`;
  svg.querySelector(".lbls").innerHTML = h;
  svg.querySelectorAll(".lbls text").forEach(tx => tx.setAttribute("stroke-width", 3 * px));
}
function applyView() {
  if (!WM.el || !WM.view) return;
  WM.el.setAttribute("viewBox", WM.view.map(v => +v.toFixed(2)).join(" "));
  labels();
}

// ---------- миша, палець: рух, масштаб, натискання ----------
function toMap(svg, cx, cy) {
  const r = svg.getBoundingClientRect();
  return [WM.view[0] + (cx - r.left) / r.width * WM.view[2], WM.view[1] + (cy - r.top) / r.height * WM.view[3]];
}
function zoomAt(f, cx, cy) {
  const svg = WM.el, [mx, my] = cx == null ? [WM.view[0] + WM.view[2] / 2, WM.view[1] + WM.view[3] / 2] : toMap(svg, cx, cy);
  const full = WM.data.vb[2];
  let w = Math.min(full * 1.3, Math.max(6, WM.view[2] * f)), k = w / WM.view[2];
  WM.view = [mx - (mx - WM.view[0]) * k, my - (my - WM.view[1]) * k, w, WM.view[3] * k];
  applyView();
}
function bindPointer(svg) {
  const pts = new Map(); let moved = 0, start = null, pinch = 0;
  svg.addEventListener("wheel", e => { e.preventDefault(); zoomAt(Math.exp(e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
  svg.addEventListener("pointerdown", e => {
    svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) { moved = 0; start = [e.clientX, e.clientY, e.target]; }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; }
  });
  svg.addEventListener("pointermove", e => {
    if (!pts.has(e.pointerId)) { hover(e); return; }
    const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomAt(pinch / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; return;
    }
    const dx = e.clientX - prev[0], dy = e.clientY - prev[1]; moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 4) {
      const r = svg.getBoundingClientRect();
      WM.view[0] -= dx / r.width * WM.view[2]; WM.view[1] -= dy / r.height * WM.view[3]; applyView(); hideTip();
    }
  });
  const up = e => {
    pts.delete(e.pointerId);
    if (pts.size === 0 && start && moved <= 4) { const p = start[2].closest && start[2].closest("[data-sid]"); clickRegion(p ? p.dataset.sid : "", e); }
    if (pts.size < 2) pinch = 0;
    if (!pts.size) start = null;
  };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", e => { pts.delete(e.pointerId); start = null; });
  svg.addEventListener("pointerleave", hideTip);
}
function hover(e) {
  const p = e.target.closest && e.target.closest("[data-sid]"); if (!p) return hideTip();
  const r = WM.data.R[p.dataset.sid], o = owners()[p.dataset.sid];
  if (!WM.tip) { WM.tip = document.createElement("div"); WM.tip.className = "wtip"; document.body.appendChild(WM.tip); }
  WM.tip.innerHTML = `<b>${esc(r.n)}</b>${o ? `<span>${esc(o.land.name)}${o.occ ? " · 🔒 " + esc(t("wm.occ")) : ""}</span>` : `<span class="hint">${esc(t("wm.foreign"))}</span>`}`;
  WM.tip.style.left = e.clientX + 14 + "px"; WM.tip.style.top = e.clientY + 12 + "px"; WM.tip.hidden = false;
}
function hideTip() { if (WM.tip) WM.tip.hidden = true; }

function clickRegion(sid) {
  if (!sid) return;
  const ed = EDIT && canLands(), o = owners()[sid];
  if (!ed) { if (o) go("derzhava/karta/" + o.land.id); return; }
  if (WM.brush) {
    if (WM.brush === "__occ") { if (o) setRegion(sid, o.land.id, !o.occ); else return toast(t("wm.notOurs"), "err"); }
    else if (WM.brush === "__none") { if (o) setRegion(sid, ""); }
    else setRegion(sid, WM.brush, o ? o.occ : false);
    paint(); syncBar(); return;
  }
  regionDialog(sid);
}
function landOptions(cur) {
  const W = work(), core = W.list.filter(l => !l.group), gs = (W.groups || []);
  const opt = l => `<option value="${esc(l.id)}"${l.id === cur ? " selected" : ""}>${esc(l.name)}</option>`;
  return `<option value="">— ${esc(t("wm.notOurs"))} —</option><optgroup label="${esc(t("wm.core"))}">${core.map(opt).join("")}</optgroup>`
    + gs.map(g => { const ls = W.list.filter(l => l.group === g.id); return ls.length ? `<optgroup label="${esc(g.name)}">${ls.map(opt).join("")}</optgroup>` : ""; }).join("");
}
function regionDialog(sid) {
  const r = WM.data.R[sid], o = owners()[sid];
  const w = modal(r.n, `<form class="form" data-rdlg>
    <label>${esc(t("wm.belongs"))}<select name="land">${landOptions(o ? o.land.id : "")}</select></label>
    <label class="chk"><input type="checkbox" name="occ"${o && o.occ ? " checked" : ""}> 🔒 ${esc(t("wm.occupied"))}</label>
    <p class="hint">${esc(t("wm.dlgHint"))}</p>
    <div class="row end"><button type="button" class="ghost" data-close>${esc(t("cancel"))}</button><button class="primary">${esc(t("wm.apply"))}</button></div></form>`);
  const f = w.querySelector("[data-rdlg]");
  f.onsubmit = e => { e.preventDefault(); setRegion(sid, f.land.value, f.land.value ? f.occ.checked : false); closeModal(); paint(); syncBar(); };
}

// ---------- збереження ----------
// усі зміни земель і утворень проходять тут: беремо робочу копію (з незбереженими змінами пензля), змінюємо, пишемо одним записом
export async function saveLands(mut, extra = {}, posOps = []) {
  const D = ensureDraft();
  if (mut) mut(D);
  const v = { list: D.list, groups: D.groups || [], ...extra };
  const ok = await run(() => B.batch([{ op: "set", c: "ud_config", id: "lands", v, merge: true }, ...posOps]), t("saved"));
  if (ok) { WM.draft = null; WM.dirty = 0; }
  return ok;
}
function syncBar() {
  const b = document.querySelector("[data-wmsave]"); if (!b) return;
  b.hidden = !WM.dirty; b.querySelector("b").textContent = WM.dirty;
  const d = document.querySelector("[data-wmdrop]"); if (d) d.hidden = !WM.dirty;
}

// ---------- розмітка блоку карти ----------
export function worldMapBlock(sel = "") {
  if (!loadWorld()) return `<div class="mapbox loading">${esc(t("loading"))}</div>`;
  WM.sel = sel;
  const ed = EDIT && canLands(), W = work();
  const brushOpts = `<option value="">${esc(t("wm.brushOff"))}</option><option value="__occ"${WM.brush === "__occ" ? " selected" : ""}>🔒 ${esc(t("wm.brushOcc"))}</option><option value="__none"${WM.brush === "__none" ? " selected" : ""}>✕ ${esc(t("wm.notOurs"))}</option>`
    + W.list.map(l => `<option value="${esc(l.id)}"${WM.brush === l.id ? " selected" : ""}>🖌 ${esc(l.name)}</option>`).join("");
  const gs = (W.groups || []).filter(g => W.list.some(l => l.group === g.id));
  const legend = `<div class="wleg">${gs.map(g => `<span><i class="lgh" style="border-color:${esc(g.color || "#c00")}"></i>${esc(g.name)}</span>`).join("")}
    <span><i class="lgo"></i>${esc(t("wm.occ"))}</span><span><i class="lgf"></i>${esc(t("wm.foreign"))}</span></div>`;
  const legendCh = `<div class="wleg">${S.eparchies.map((e, i) => `<span><i style="background:${esc(epColor(e, i))}"></i>${esc(e.name)}</span>`).join("")}<span><i style="background:#d6d0c2"></i>${esc(t("wm.noEp"))}</span></div>`;
  return `<div class="wmwrap">
    <div class="wbar"><span class="seg" role="group"><button type="button" class="sm${WM.mode === "lands" ? " on" : ""}" data-wmode="lands" aria-pressed="${WM.mode === "lands"}">🛡 ${esc(t("wm.mLands"))}</button><button type="button" class="sm${WM.mode === "church" ? " on" : ""}" data-wmode="church" aria-pressed="${WM.mode === "church"}">⛪ ${esc(t("wm.mChurch"))}</button></span>
      <button type="button" class="ghost sm" data-wz="in" aria-label="+">＋</button><button type="button" class="ghost sm" data-wz="out" aria-label="−">－</button><button type="button" class="ghost sm" data-wz="home" title="${esc(t("wm.home"))}" aria-label="${esc(t("wm.home"))}">⟲</button>
      ${ed ? `<span class="grow"></span><label class="wbrush">${esc(t("wm.brush"))} <select data-wbrush>${brushOpts}</select></label>
        <button type="button" class="ghost sm" data-wview title="${esc(t("wm.saveViewHint"))}">📌 ${esc(t("wm.saveView"))}</button>
        <button type="button" class="ghost sm" data-wmdrop${WM.dirty ? "" : " hidden"}>${esc(t("wm.drop"))}</button>
        <button type="button" class="primary sm" data-wmsave${WM.dirty ? "" : " hidden"}>${esc(t("wm.saveChanges"))} (<b>${WM.dirty}</b>)</button>` : ""}</div>
    <div class="mapbox wbox" data-wmap></div>${WM.mode === "church" ? legendCh : legend}
    ${ed ? `<p class="hint">${esc(t("wm.editHint"))}</p>` : `<p class="hint">${esc(t("wm.viewHint"))}</p>`}</div>`;
}
export function mountWorldMap(root) {
  const host = root.querySelector("[data-wmap]"); if (!host || !WM.data) return;
  if (!WM.el) WM.el = build();
  host.appendChild(WM.el);
  // рамка: при першому показі або коли змінилась збережена рамка — з бази, інакше лишаємо як користувач посунув
  const key = JSON.stringify(S.mapView || null);
  if (!WM.view || WM.viewKey !== key) { WM.viewKey = key; WM.view = fitAspect(defaultView(), host); }
  applyView(); paint();
  root.querySelectorAll("[data-wz]").forEach(b => b.onclick = () => {
    if (b.dataset.wz === "home") { WM.view = fitAspect(defaultView(), host); applyView(); }
    else zoomAt(b.dataset.wz === "in" ? 0.7 : 1 / 0.7);
  });
  root.querySelectorAll("[data-wmode]").forEach(b => b.onclick = () => { WM.mode = b.dataset.wmode; changed(); });
  const br = root.querySelector("[data-wbrush]"); if (br) br.onchange = () => { WM.brush = br.value; };
  const sv = root.querySelector("[data-wmsave]"); if (sv) sv.onclick = async () => { const n = WM.dirty; if (await saveLands()) log("lands", t("wm.logSaved", { n })); };
  const dr = root.querySelector("[data-wmdrop]"); if (dr) dr.onclick = () => { WM.draft = null; WM.dirty = 0; paint(); syncBar(); };
  const vw = root.querySelector("[data-wview]");
  if (vw) vw.onclick = async () => { const v = WM.view.map(x => +x.toFixed(1)); if (await saveLands(null, { view: v })) { WM.viewKey = JSON.stringify(v); log("lands", t("wm.saveView")); } };
}
// для інших сторінок (наприклад, створення землі): чи є незбережені зміни карти
export function dropDraft() { WM.draft = null; WM.dirty = 0; }
export { work as mapWork, ensureDraft };

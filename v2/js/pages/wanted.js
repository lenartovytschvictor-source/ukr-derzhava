// 🚨 Реєстр: розшукувані, терористи, іноземні агенти, санкції тощо. Вкладка в «Законі».
// Вносять суд (галочкою у вироку) або вручну Гетьман, Генеральний Писар, Секретар внутрішніх справ, судді — з обов'язковою підставою.
// Наслідок — лише запис і червона плашка в профілі. Помилування Гетьмана знімає запис; особа може оскаржити запис у суді.
import { S, B, me, player, canWanted, isAdmin, log } from "../store.js";
import { render as rerender, go } from "../app.js";
import { t } from "../i18n.js";
import { esc, avatar, fmtDate, run, modal, closeModal, confirmBox, toast } from "../ui.js";
import { empty, paras } from "./common.js";
import { lawNo } from "./law.js";

export const CATS = [["wanted", "🚨"], ["terror", "💣"], ["agent", "🕵️"], ["sanction", "⛔"], ["png", "🚫"], ["extremist", "🔥"], ["traitor", "🗡"], ["collab", "⚠️"], ["deserter", "🏃"], ["smuggler", "📦"]];
export const catIcon = k => (CATS.find(c => c[0] === k) || ["", "•"])[1];
const STS = ["active", "caught", "appeal", "pardoned", "lifted"];
const stIcon = { active: "🔴", caught: "🔒", appeal: "⚖️", pardoned: "🕊", lifted: "⚪" };
let F = { cat: "", st: "active", q: "" };

const cases = () => { const m = new Map(); [...S.casesPub, ...S.casesPriv].forEach(c => m.set(c.id, c)); return [...m.values()]; };
const lawById = id => S.laws.find(l => l.id === id);
const nameOf = w => w.who ? ((player(w.who) || {}).name || "?") : (w.name || "?");
export const statusOf = w => w.status === "active" && w.appeal ? "appeal" : w.status;

// червоні плашки для профілю гравця
export function wantedTags(pid) {
  return S.wanted.filter(w => w.who === pid && w.status === "active").map(w =>
    `<a class="tag wtag" href="#/zakon/reiestr/${esc(w.id)}">${catIcon(w.cat)} ${esc(t("wt.cat." + w.cat))}${w.appeal ? " · " + esc(t("wt.st.appeal")) : ""}</a>`).join("");
}
function basisHtml(b) {
  if (!b) return "";
  if (b.kind === "case") { const c = cases().find(x => x.id === b.id); return `⚖️ <a href="#/zakon/sud/${esc(b.id)}">${esc(t("lw.caseNo", { n: (c && c.no) || b.no || "?" }))}</a>`; }
  if (b.kind === "law") { const l = lawById(b.id); return `📑 ${l ? `<a href="#/zakon/zakony/${esc(l.id)}">${esc(lawNo(l))} «${esc(l.title)}»</a>` : esc(t("wt.lawGone"))}`; }
  return `📝 ${esc(t("wt.order"))}${b.text ? `: <span class="hint">${esc(String(b.text).slice(0, 300))}</span>` : ""}`;
}
function card(w) {
  const p = w.who && player(w.who), st = statusOf(w), m = me(), by = player(w.by);
  const mine = m && w.who === m.id;
  return `<article class="card wcard st-${esc(st)}" id="w-${esc(w.id)}"><div class="row">
    ${p ? avatar(p, "av md") : `<span class="av md ini" aria-hidden="true">🌍</span>`}
    <div class="grow"><b>${p ? `<a href="#/narod/gravets/${esc(p.id)}">${esc(p.name)}</a>` : esc(w.name || "?")}</b>${!p && w.state ? ` <span class="hint">· ${esc(w.state)}</span>` : ""}${!p && w.profile ? ` <a class="hint" href="${esc(w.profile)}" target="_blank" rel="noopener">${esc(t("pl.gameProfile"))} ↗</a>` : ""}
      <p class="tags"><span class="tag wcat">${catIcon(w.cat)} ${esc(t("wt.cat." + w.cat))}</span><span class="tag">${stIcon[st] || ""} ${esc(t("wt.st." + st))}</span>${w.at ? `<span class="tag">📅 ${esc(fmtDate(w.at))}</span>` : ""}</p>
      <p class="small">${esc(t("wt.basis"))}: ${basisHtml(w.basis)}</p>
      ${w.note ? `<div class="small">${paras(w.note)}</div>` : ""}
      ${w.appeal ? `<p class="small">⚖️ ${esc(t("wt.appealCase"))}: <a href="#/zakon/sud/${esc(w.appeal)}">${esc(t("wt.openCase"))}</a></p>` : ""}
      <p class="hint small">${by ? esc(t("wt.addedBy", { x: by.name })) : ""}</p></div></div>
    <div class="row end">${mine && w.status === "active" && !w.appeal ? `<button type="button" class="sm" data-wappeal="${esc(w.id)}">⚖️ ${esc(t("wt.appeal"))}</button>` : ""}
      ${canWanted() ? `<select class="sm" data-wst="${esc(w.id)}" aria-label="${esc(t("wt.status"))}">${["active", "caught", "pardoned", "lifted"].map(k => `<option value="${k}"${w.status === k ? " selected" : ""}>${esc(t("wt.st." + k))}</option>`).join("")}</select>` : ""}
      ${isAdmin() ? `<button type="button" class="ghost sm danger" data-wdel="${esc(w.id)}" aria-label="${esc(t("delete"))}">✕</button>` : ""}</div></article>`;
}

export function render(parts = []) {
  if (parts[1] && S.wanted.some(w => w.id === parts[1])) F.st = "all";
  const all = S.wanted, cnt = k => all.filter(w => (!F.cat || w.cat === F.cat) && (k === "all" || statusOf(w) === k)).length;
  const q = F.q.toLowerCase();
  const list = all.filter(w => (!F.cat || w.cat === F.cat) && (F.st === "all" || statusOf(w) === F.st) && (!q || (nameOf(w) + " " + (w.state || "")).toLowerCase().includes(q)));
  let h = `<p class="lead">${esc(t("wt.intro"))}</p>`;
  if (canWanted()) h += `<p><button type="button" class="primary" data-wnew>+ ${esc(t("wt.add"))}</button></p>`;
  h += `<div class="toolbar"><input type="search" data-wq value="${esc(F.q)}" placeholder="🔎 ${esc(t("wt.search"))}" aria-label="${esc(t("wt.search"))}">
    <select data-wcat aria-label="${esc(t("wt.cat"))}"><option value="">${esc(t("wt.allCats"))}</option>${CATS.map(([k, i]) => `<option value="${k}"${F.cat === k ? " selected" : ""}>${i} ${esc(t("wt.cat." + k))}</option>`).join("")}</select>
    <div class="chips">${[...STS, "all"].map(k => `<button type="button" class="chip${F.st === k ? " on" : ""}" data-wfs="${k}" aria-pressed="${F.st === k}">${k === "all" ? esc(t("st.all")) : (stIcon[k] + " " + esc(t("wt.st." + k)))} · ${cnt(k)}</button>`).join("")}</div></div>`;
  h += list.length ? list.map(card).join("") : `<div class="card">${empty(t("wt.none"))}</div>`;
  return h;
}

// ---------- форма ----------
function form() {
  const m = me(); if (!m) return;
  const ppl = S.players.slice().sort((a, b) => a.name.localeCompare(b.name, "uk"));
  const vcs = cases().filter(c => c.status === "verdict").sort((a, b) => (b.no || 0) - (a.no || 0));
  const lws = S.laws.filter(l => l.status !== "repealed").sort((a, b) => (a.kind > b.kind ? 1 : -1) || (b.no || 0) - (a.no || 0));
  const w = modal(t("wt.add"), `<form class="form" data-wf>
    <fieldset class="seg"><legend>${esc(t("wt.who"))}</legend><label class="chk"><input type="radio" name="wk" value="our" checked> ${esc(t("wt.our"))}</label><label class="chk"><input type="radio" name="wk" value="foreign"> ${esc(t("wt.foreign"))}</label></fieldset>
    <label data-our>${esc(t("wt.player"))}<select name="who"><option value="">—</option>${ppl.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label>
    <div data-for hidden><label>${esc(t("wt.name"))}<input name="name" maxlength="60"></label><div class="row2"><label>${esc(t("wt.state"))}<input name="state" maxlength="80"></label><label>${esc(t("wt.profile"))}<input name="profile" maxlength="200" placeholder="https://dragpolit.com/profile/…"></label></div></div>
    <label>${esc(t("wt.cat"))}<select name="cat" required>${CATS.map(([k, i]) => `<option value="${k}">${i} ${esc(t("wt.cat." + k))}</option>`).join("")}</select></label>
    <fieldset class="seg"><legend>${esc(t("wt.basis"))}</legend><label class="chk"><input type="radio" name="bk" value="case" checked> ${esc(t("wt.b.case"))}</label><label class="chk"><input type="radio" name="bk" value="law"> ${esc(t("wt.b.law"))}</label><label class="chk"><input type="radio" name="bk" value="order"> ${esc(t("wt.b.order"))}</label></fieldset>
    <label data-b="case">${esc(t("wt.b.case"))}<select name="bcase"><option value="">—</option>${vcs.map(c => `<option value="${esc(c.id)}">${esc(t("lw.caseNo", { n: c.no || "?" }))}: ${esc(c.title)}</option>`).join("")}</select></label>
    <label data-b="law" hidden>${esc(t("wt.b.law"))}<select name="blaw"><option value="">—</option>${lws.map(l => `<option value="${esc(l.id)}">${esc(lawNo(l))} «${esc(l.title)}»</option>`).join("")}</select></label>
    <label data-b="order" hidden>${esc(t("wt.orderText"))}<textarea name="border" rows="3" maxlength="2000"></textarea></label>
    <label>${esc(t("wt.note"))}<textarea name="note" rows="3" maxlength="3000"></textarea></label>
    <div class="row end"><button type="button" class="ghost" data-close>${esc(t("cancel"))}</button><button class="primary">${esc(t("wt.addBtn"))}</button></div></form>`, { wide: true });
  const f = w.querySelector("[data-wf]");
  const sync = () => { const fo = f.wk.value === "foreign"; w.querySelector("[data-our]").hidden = fo; w.querySelector("[data-for]").hidden = !fo;
    w.querySelectorAll("[data-b]").forEach(x => x.hidden = x.dataset.b !== f.bk.value); };
  f.querySelectorAll("[name=wk],[name=bk]").forEach(x => x.onchange = sync);
  f.onsubmit = async e => {
    e.preventDefault();
    const fo = f.wk.value === "foreign", bk = f.bk.value;
    const v = { who: fo ? "" : f.who.value, name: fo ? f.name.value.trim().slice(0, 60) : "", state: fo ? f.state.value.trim().slice(0, 80) : "", profile: fo ? f.profile.value.trim().slice(0, 200) : "",
      cat: f.cat.value, status: "active", note: f.note.value.trim().slice(0, 3000), by: m.id, at: B.now() };
    if (fo ? !v.name : !v.who) return toast(t("wt.needWho"), "err");
    if (v.profile && !/^https?:\/\//.test(v.profile)) v.profile = "https://" + v.profile;
    if (bk === "case") { const c = cases().find(x => x.id === f.bcase.value); if (!c) return toast(t("wt.needBasis"), "err"); v.basis = { kind: "case", id: c.id, no: c.no || 0 }; }
    else if (bk === "law") { if (!f.blaw.value) return toast(t("wt.needBasis"), "err"); v.basis = { kind: "law", id: f.blaw.value }; }
    else { const tx = f.border.value.trim(); if (!tx) return toast(t("wt.needBasis"), "err"); v.basis = { kind: "order", text: tx.slice(0, 2000) }; }
    if (await run(() => B.set("ud_wanted", B.newId("ud_wanted"), v), t("wt.added"))) { log("wanted", `${catIcon(v.cat)} ${nameOf(v)}: ${t("wt.cat." + v.cat)}`); closeModal(); }
  };
}

// запис із вироку (викликає форма вироку в суді)
export function fromVerdict(c, cat, note) {
  const m = me(); if (!m || !cat || !c.defendant) return Promise.resolve(false);
  return run(() => B.set("ud_wanted", B.newId("ud_wanted"), { who: c.defendant, name: "", state: "", profile: "", cat, status: "active", note: String(note || "").slice(0, 3000), basis: { kind: "case", id: c.id, no: c.no || 0 }, by: m.id, at: B.now() }), t("wt.added"))
    .then(ok => { if (ok) log("wanted", `${catIcon(cat)} ${(player(c.defendant) || {}).name}: ${t("wt.cat." + cat)} (${t("lw.caseNo", { n: c.no })})`); return ok; });
}
// помилування: записи, внесені за цією справою, стають «помилуваний»
export const pardonOps = caseId => S.wanted.filter(w => w.status === "active" && w.basis && w.basis.kind === "case" && w.basis.id === caseId)
  .map(w => ({ op: "update", c: "ud_wanted", id: w.id, v: { status: "pardoned", upd: B.now() } }));

export function mount(root, parts = []) {
  const nw = root.querySelector("[data-wnew]"); if (nw) nw.onclick = form;
  const q = root.querySelector("[data-wq]"); if (q) q.onchange = () => { F.q = q.value.trim(); rerender(); };
  const c = root.querySelector("[data-wcat]"); if (c) c.onchange = () => { F.cat = c.value; rerender(); };
  root.querySelectorAll("[data-wfs]").forEach(b => b.onclick = () => { F.st = b.dataset.wfs; rerender(); });
  root.querySelectorAll("[data-wst]").forEach(s => s.onchange = async () => {
    const w = S.wanted.find(x => x.id === s.dataset.wst); if (!w) return;
    if (await run(() => B.update("ud_wanted", w.id, { status: s.value, upd: B.now() }), t("saved"))) log("wanted", `${nameOf(w)}: ${t("wt.st." + s.value)}`);
  });
  root.querySelectorAll("[data-wdel]").forEach(b => b.onclick = async () => { if (await confirmBox(t("wt.delQ"), t("delete"))) run(() => B.del("ud_wanted", b.dataset.wdel), t("deleted")); });
  root.querySelectorAll("[data-wappeal]").forEach(b => b.onclick = () => appeal(S.wanted.find(x => x.id === b.dataset.wappeal)));
  // перехід за якорем #w-…
  if (parts[1]) { const el = document.getElementById("w-" + parts[1]); if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); } }
}

// оскарження: позов до того, хто вніс запис (для вироку — до позивача у справі)
function appeal(w) {
  const m = me(); if (!w || !m) return;
  const bc = w.basis && w.basis.kind === "case" && cases().find(c => c.id === w.basis.id);
  let def = (bc && (bc.plaintiff !== m.id ? bc.plaintiff : bc.judge)) || w.by;
  if (!def || def === m.id || !player(def)) return toast(t("wt.noDefendant"), "err");
  const md = modal(t("wt.appeal"), `<form class="form" data-af><p class="hint">${esc(t("wt.appealHint", { x: (player(def) || {}).name || "?" }))}</p>
    <label>${esc(t("lw.claim"))}<textarea name="text" rows="6" maxlength="10000" required>${esc(t("wt.appealText", { c: t("wt.cat." + w.cat) }))}</textarea></label>
    <div class="row end"><button type="button" class="ghost" data-close>${esc(t("cancel"))}</button><button class="primary">⚖️ ${esc(t("wt.appeal"))}</button></div></form>`, { wide: true });
  md.querySelector("[data-af]").onsubmit = async e => {
    e.preventDefault();
    const no = ((S.caseCounter && S.caseCounter.n) || 0) + 1, id = B.newId("ud_cases");
    const v = { no, title: t("wt.appealTitle", { c: t("wt.cat." + w.cat) }).slice(0, 150), text: e.target.text.value.slice(0, 10000), plaintiff: m.id, defendant: def, forState: false, closed: false, status: "filed", judge: "", parties: [m.id, def], at: B.now() };
    if (!(await run(() => B.batch([{ op: "set", c: "ud_counters", id: "cases", v: { n: no } }, { op: "set", c: "ud_cases", id, v }]), t("lw.filed")))) return;
    await run(() => B.update("ud_wanted", w.id, { appeal: id }));
    log("court", `${t("lw.caseNo", { n: no })}: ${v.title}`); closeModal(); go("zakon/sud/" + id);
  };
}

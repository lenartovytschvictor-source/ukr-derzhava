// 🎗 Партії: вкладка в «Народі». Партію засновує будь-хто з реєстру, реєструють Гетьман, Писар або Секретар
// внутрішніх справ, суд може заборонити (у формі вироку). Фракція = депутати Палати з однієї партії.
import { S, B, me, player, pos, partyOf, myParty, canParties, isAdmin, log } from "../store.js";
import { render as rerender, go } from "../app.js";
import { t } from "../i18n.js";
import { esc, avatar, fmtDate, run, modal, closeModal, confirmBox, toast } from "../ui.js";
import { empty, paras } from "./common.js";
import { upload, imgTag } from "../imgs.js";

const COLORS = ["#c62828", "#1565c0", "#2e7d32", "#f9a825", "#6a1b9a", "#ef6c00", "#00838f", "#5d4037", "#37474f", "#ad1457"];
export const seatHolders = () => S.positions.filter(p => p.chamber === "zemska" || p.chamber === "sotenna" || p.chamber === "chair").map(p => p.holder).filter(Boolean);
const members = p => (p.members || []).map(player).filter(Boolean);
const seatsOf = p => { const hs = new Set(seatHolders()); return (p.members || []).filter(id => hs.has(id)).length; };
export function emblem(p, cls = "pemb") {
  if (p.emblem) return `<span class="${cls}" style="--pc:${esc(p.color || "#888")}">${imgTag(p.emblem, { cls: "thumb", alt: p.name })}</span>`;
  return `<span class="${cls}" style="--pc:${esc(p.color || "#888")}" aria-hidden="true">${esc((p.short || p.name || "?").slice(0, 3))}</span>`;
}
// маленька плашка партії (профіль, Палата)
export function partyTag(pid) {
  const p = partyOf(pid); if (!p) return "";
  return `<a class="tag ptag" href="#/narod/partii/${esc(p.id)}" style="--pc:${esc(p.color || "#888")}"><i aria-hidden="true"></i>${esc(p.short || p.name)}</a>`;
}

// ---------- список ----------
export function render(parts) {
  if (parts[1]) return page(parts[1]);
  const m = me(), mine = myParty(), off = canParties();
  const act = S.parties.filter(p => p.status === "active"), pend = S.parties.filter(p => p.status === "pending" && (off || (m && p.leader === m.id)));
  const banned = S.parties.filter(p => p.status === "banned");
  const card = p => { const L = player(p.leader), n = seatsOf(p);
    return `<a class="pcard" href="#/narod/partii/${esc(p.id)}" style="--pc:${esc(p.color || "#888")}">${emblem(p)}<span class="grow"><b>${esc(p.name)}</b>${p.short ? ` <small class="hint">(${esc(p.short)})</small>` : ""}
      <small class="hint">${L ? esc(t("pt.leaderX", { x: L.name })) + " · " : ""}${esc(t("pt.membersN", { n: (p.members || []).length }))}${n ? " · 🏛 " + esc(t("pt.seatsN", { n })) : ""}</small></span>${p.status === "pending" ? `<span class="tag">⏳ ${esc(t("pt.st.pending"))}</span>` : p.status === "banned" ? `<span class="tag warn">⛔ ${esc(t("pt.st.banned"))}</span>` : ""}</a>`; };
  let h = `<p class="lead">${esc(t("pt.intro"))}</p>`;
  const bt = [];
  if (m && m.status !== "exiled" && !mine) bt.push(`<button type="button" class="primary" data-pnew>🎗 ${esc(t("pt.found"))}</button>`);
  if (isAdmin()) bt.push(`<button type="button" class="ghost" data-padmnew>🛠 ${esc(t("pt.adminNew"))}</button>`);
  if (bt.length) h += `<p class="row">${bt.join("")}</p>`;
  if (pend.length) h += `<section class="card"><h2>⏳ ${esc(t("pt.pending"))}</h2><div class="plist">${pend.map(card).join("")}</div></section>`;
  h += `<section class="card"><h2>🎗 ${esc(t("pt.list"))}</h2>${act.length ? `<div class="plist">${act.map(card).join("")}</div>` : empty(t("pt.none"))}</section>`;
  if (banned.length) h += `<details class="card"><summary><b>⛔ ${esc(t("pt.banned"))}</b> (${banned.length})</summary><div class="plist">${banned.map(card).join("")}</div></details>`;
  return h;
}

// ---------- сторінка партії ----------
function page(id) {
  const p = S.parties.find(x => x.id === id);
  if (!p) return `<p><a href="#/narod/partii">← ${esc(t("pt.back"))}</a></p><div class="card">${empty(t("pt.notFound"))}</div>`;
  const m = me(), lead = m && p.leader === m.id, inP = m && (p.members || []).includes(m.id), off = canParties();
  const reqs = S.partyreqs.filter(r => r.party === p.id), myReq = m && reqs.find(r => r.pid === m.id);
  const L = player(p.leader), hs = new Set(seatHolders());
  const st = { pending: "⏳ " + t("pt.st.pending"), active: "✅ " + t("pt.st.active"), banned: "⛔ " + t("pt.st.banned"), rejected: "✕ " + t("pt.st.rejected") }[p.status] || p.status;
  const banCase = p.banCase && [...S.casesPub, ...S.casesPriv].find(c => c.id === p.banCase);
  let h = `<p><a href="#/narod/partii">← ${esc(t("pt.back"))}</a></p>
  <section class="card pparty" style="--pc:${esc(p.color || "#888")}"><div class="row">${emblem(p, "pemb xl")}<div class="grow"><h1>${esc(p.name)}</h1>
    <p class="tags"><span class="tag">${esc(st)}</span>${p.short ? `<span class="tag">${esc(p.short)}</span>` : ""}${p.at ? `<span class="tag">📅 ${esc(fmtDate(p.at))}</span>` : ""}<span class="tag">👥 ${(p.members || []).length}</span>${seatsOf(p) ? `<span class="tag">🏛 ${esc(t("pt.seatsN", { n: seatsOf(p) }))}</span>` : ""}</p>
    ${L ? `<p>${esc(t("pt.leader"))}: <a href="#/narod/gravets/${esc(L.id)}">${esc(L.name)}</a></p>` : ""}</div></div>
    ${p.status === "banned" ? `<p class="ban">⛔ ${esc(t("pt.bannedBy"))}${banCase ? ` <a href="#/zakon/sud/${esc(banCase.id)}">${esc(t("lw.caseNo", { n: banCase.no || "?" }))}</a>` : ""}${p.banNote ? ` — ${esc(p.banNote)}` : ""}</p>` : ""}
    <div class="row">${lead && p.status !== "banned" ? `<button type="button" class="sm" data-pedit>✏️ ${esc(t("edit"))}</button>` : ""}
      ${m && !inP && !myReq && !myParty() && p.status === "active" && m.status !== "exiled" ? `<button type="button" class="primary sm" data-pjoin>🙋 ${esc(t("pt.join"))}</button>` : ""}
      ${myReq ? `<span class="tag">⏳ ${esc(t("pt.reqSent"))}</span> <button type="button" class="ghost sm" data-preqdel="${esc(myReq.id)}">${esc(t("pt.reqCancel"))}</button>` : ""}
      ${inP && !lead ? `<button type="button" class="ghost sm danger" data-pleave>${esc(t("pt.leave"))}</button>` : ""}
      ${lead && p.status !== "banned" ? `<button type="button" class="ghost sm danger" data-pdissolve>${esc(t("pt.dissolve"))}</button>` : ""}
      ${off && p.status === "pending" ? `<button type="button" class="primary sm" data-papprove>✓ ${esc(t("pt.approve"))}</button><button type="button" class="ghost sm danger" data-preject>✕ ${esc(t("pt.reject"))}</button>` : ""}
      ${isAdmin() && p.status === "banned" ? `<button type="button" class="ghost sm" data-punban>${esc(t("pt.unban"))}</button>` : ""}
      ${isAdmin() ? `<button type="button" class="ghost sm" data-padmedit>🛠 ${esc(t("pt.adminEdit"))}</button>` : ""}</div></section>`;
  h += `<section class="card"><h2>📜 ${esc(t("pt.program"))}</h2>${p.program ? `<div class="billtext">${paras(p.program)}</div>` : empty(t("pt.noProgram"))}</section>`;
  if (lead && reqs.length) h += `<section class="card"><h2>📨 ${esc(t("pt.reqs"))} <span class="badge">${reqs.length}</span></h2>${reqs.map(r => { const c = player(r.pid);
    return `<div class="row between preq"><span>${c ? avatar(c, "av sm") : ""} <b>${esc(c ? c.name : r.pid)}</b>${r.note ? ` <small class="hint">— ${esc(r.note)}</small>` : ""}</span><span class="row"><button type="button" class="primary sm" data-pok="${esc(r.id)}">${esc(t("pt.accept"))}</button><button type="button" class="ghost sm" data-pno="${esc(r.id)}">${esc(t("pt.decline"))}</button></span></div>`; }).join("")}</section>`;
  h += `<section class="card"><h2>👥 ${esc(t("pt.members"))}</h2><div class="pmembers">${members(p).map(c => `<div class="row between"><a class="who" href="#/narod/gravets/${esc(c.id)}">${avatar(c, "av sm")} <b>${esc(c.name)}</b></a><span class="row">${c.id === p.leader ? `<span class="tag">⭐ ${esc(t("pt.leader"))}</span>` : ""}${hs.has(c.id) ? `<span class="tag">🏛 ${esc(t("pt.deputy"))}</span>` : ""}
    ${lead && c.id !== p.leader && p.status !== "banned" ? `<button type="button" class="ghost sm" data-plead="${esc(c.id)}" title="${esc(t("pt.makeLeader"))}">⭐</button><button type="button" class="ghost sm" data-pkick="${esc(c.id)}" aria-label="${esc(t("pt.kick"))}">✕</button>` : ""}</span></div>`).join("") || empty(t("pt.noMembers"))}</div></section>`;
  return h;
}

// ---------- форма ----------
function form(p, adm = false) {
  const isNew = !p; p = p || { name: "", short: "", color: COLORS[S.parties.length % COLORS.length], program: "", emblem: "" };
  let emb = p.emblem || "";
  const w = modal(isNew ? t(adm ? "pt.adminNew" : "pt.found") : t("pt.edit"), `<form class="form" data-pform>
    ${isNew && !adm ? `<p class="hint">${esc(t("pt.foundHint"))}</p>` : ""}
    <label>${esc(t("pt.name"))}<input name="name" required maxlength="80" value="${esc(p.name)}"></label>
    <div class="row2"><label>${esc(t("pt.short"))}<input name="short" maxlength="20" value="${esc(p.short || "")}" placeholder="${esc(t("pt.shortPh"))}"></label>
      <label>${esc(t("pt.color"))}<input type="color" name="color" value="${esc(p.color || "#888888")}"></label></div>
    <div class="row embrow"><span class="embprev" data-embv>${emb ? imgTag(emb, { cls: "thumb" }) : ""}</span><label class="btn ghost sm">🖼 ${esc(t("pt.emblem"))}<input type="file" accept="image/*" hidden data-embf></label>${emb ? `<button type="button" class="ghost sm" data-embx>✕</button>` : ""}</div>
    ${adm ? adminFields(p) : ""}
    <label>${esc(t("pt.program"))}<textarea data-imgs name="program" rows="10" maxlength="20000">${esc(p.program || "")}</textarea></label>
    <div class="row end"><button type="button" class="ghost" data-close>${esc(t("cancel"))}</button><button class="primary">${esc(isNew && !adm ? t("pt.submit") : t("save"))}</button></div></form>`, { wide: true });
  if (adm) bindAdminFields(w);
  const f = w.querySelector("[data-pform]"), ef = w.querySelector("[data-embf]");
  ef.onchange = async () => { if (!ef.files[0]) return; try { toast(t("im.uploading"), "ok"); const r = await upload(ef.files[0], "doc"); emb = r.id; w.querySelector("[data-embv]").innerHTML = imgTag(emb, { cls: "thumb" }); } catch (e) { toast(e.message || String(e), "err"); } ef.value = ""; };
  const ex = w.querySelector("[data-embx]"); if (ex) ex.onclick = () => { emb = ""; w.querySelector("[data-embv]").innerHTML = ""; ex.remove(); };
  f.onsubmit = async e => {
    e.preventDefault(); const m = me(); if (!m) return;
    const v = { name: f.name.value.trim().slice(0, 80), short: f.short.value.trim().slice(0, 20), color: f.color.value, emblem: emb, program: f.program.value.slice(0, 20000) };
    if (!v.name) return;
    if (adm) return adminSave(p, isNew, v, f);
    if (isNew) {
      if (myParty()) return toast(t("pt.already"), "err");
      const id = B.newId("ud_parties");
      if (await run(() => B.set("ud_parties", id, { ...v, leader: m.id, members: [m.id], status: "pending", by: m.id, at: B.now() }), t("pt.submitted"))) { log("party", `🎗 ${v.name}`); closeModal(); go("narod/partii/" + id); }
    } else if (await run(() => B.update("ud_parties", p.id, v), t("saved"))) { log("party", `✏️ ${v.name}`); closeModal(); }
  };
}

// ---------- адмін: створює партію одразу зареєстрованою, призначає лідера й учасників ----------
const ppl = () => S.players.filter(x => x.status !== "exiled").sort((a, b) => a.name.localeCompare(b.name, "uk"));
function adminFields(p) {
  const mem = new Set(p.members || []);
  return `<fieldset class="admparty"><legend>🛠 ${esc(t("pt.admin"))}</legend>
    <label>${esc(t("pt.leader"))}<select name="leader" required><option value="">—</option>${ppl().map(x => `<option value="${esc(x.id)}"${p.leader === x.id ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
    <label>${esc(t("pt.members"))} <input type="search" data-msearch placeholder="🔎 ${esc(t("pl.search"))}" aria-label="${esc(t("pl.search"))}"></label>
    <div class="mpick" data-mpick>${ppl().map(x => { const o = partyOf(x.id), other = o && o.id !== p.id;
      return `<label class="chk" data-n="${esc(x.name.toLowerCase())}"><input type="checkbox" name="mem" value="${esc(x.id)}"${mem.has(x.id) ? " checked" : ""}> ${esc(x.name)}${other ? ` <small class="hint">(${esc(o.short || o.name)})</small>` : ""}</label>`; }).join("")}</div>
    <p class="hint">${esc(t("pt.adminHint"))}</p></fieldset>`;
}
function bindAdminFields(w) {
  const sr = w.querySelector("[data-msearch]"), box = w.querySelector("[data-mpick]");
  sr.oninput = () => { const q = sr.value.trim().toLowerCase(); box.querySelectorAll("[data-n]").forEach(l => l.hidden = !!q && !l.dataset.n.includes(q)); };
  const ld = w.querySelector("[name=leader]");
  ld.onchange = () => { const c = box.querySelector(`[value="${CSS.escape(ld.value)}"]`); if (c) c.checked = true; };
}
async function adminSave(p, isNew, v, f) {
  const m = me(), leader = f.leader.value; if (!leader) return toast(t("pt.needLeader"), "err");
  const id = isNew ? B.newId("ud_parties") : p.id;
  const members = [...new Set([leader, ...[...f.querySelectorAll("[name=mem]:checked")].map(x => x.value)])];
  // одна людина — одна партія: з інших партій прибираємо (крім тих, де вона лідер)
  const ops = [], skip = [];
  for (const o of S.parties.filter(x => x.id !== id && x.status !== "rejected")) {
    const hit = members.filter(pid => (o.members || []).includes(pid)); if (!hit.length) continue;
    const lead = hit.filter(pid => o.leader === pid); skip.push(...lead);
    const rm = hit.filter(pid => o.leader !== pid);
    if (rm.length) ops.push({ op: "update", c: "ud_parties", id: o.id, v: { members: (o.members || []).filter(x => !rm.includes(x)) } });
  }
  if (skip.includes(leader)) return toast(t("pt.leadsOther", { x: (player(leader) || {}).name || "?" }), "err");
  const fin = members.filter(x => !skip.includes(x));
  const base = { ...v, leader, members: fin };
  ops.push(isNew ? { op: "set", c: "ud_parties", id, v: { ...base, status: "active", by: m ? m.id : "admin", at: B.now(), decidedBy: m ? m.id : "admin", decidedAt: B.now() } }
    : { op: "update", c: "ud_parties", id, v: base });
  if (await run(() => B.batch(ops), t("saved"))) {
    if (skip.length) toast(t("pt.skipped", { x: skip.map(x => (player(x) || {}).name).join(", ") }), "err");
    log("party", `🛠 ${v.name}: ${fin.length}`); closeModal(); if (isNew) go("narod/partii/" + id);
  }
}

export function mount(root, parts) {
  const nw = root.querySelector("[data-pnew]"); if (nw) nw.onclick = () => form(null);
  const na = root.querySelector("[data-padmnew]"); if (na) na.onclick = () => form(null, true);
  const ea = root.querySelector("[data-padmedit]"); if (ea) ea.onclick = () => form(S.parties.find(x => x.id === parts[1]), true);
  const p = parts[1] && S.parties.find(x => x.id === parts[1]); if (!p) return;
  const m = me(), on = (sel, fn) => { const el = root.querySelector(sel); if (el) el.onclick = fn; };
  const upd = (v, msg, txt) => run(() => B.update("ud_parties", p.id, v), msg || t("saved")).then(ok => { if (ok && txt) log("party", `${p.name}: ${txt}`); return ok; });
  on("[data-pedit]", () => form(p));
  on("[data-pjoin]", async () => {
    const w = modal(t("pt.join"), `<form class="form" data-jf><label>${esc(t("pt.reqNote"))}<input name="note" maxlength="200"></label><div class="row end"><button type="button" class="ghost" data-close>${esc(t("cancel"))}</button><button class="primary">${esc(t("pt.sendReq"))}</button></div></form>`);
    w.querySelector("[data-jf]").onsubmit = async e => { e.preventDefault(); if (await run(() => B.set("ud_partyreqs", p.id + "_" + m.id, { party: p.id, pid: m.id, note: e.target.note.value.trim().slice(0, 200), at: B.now() }), t("pt.reqSent"))) closeModal(); };
  });
  root.querySelectorAll("[data-preqdel]").forEach(b => b.onclick = () => run(() => B.del("ud_partyreqs", b.dataset.preqdel), t("saved")));
  on("[data-pleave]", async () => { if (await confirmBox(t("pt.leaveQ"), t("pt.leave"))) upd({ members: (p.members || []).filter(x => x !== m.id) }, t("saved"), "↩ " + m.name); });
  on("[data-pdissolve]", async () => { if (await confirmBox(t("pt.dissolveQ"), t("pt.dissolve")) && await run(() => B.del("ud_parties", p.id), t("deleted"))) { log("party", `🗑 ${p.name}`); go("narod/partii"); } });
  on("[data-papprove]", () => upd({ status: "active", decidedBy: m ? m.id : "", decidedAt: B.now() }, t("pt.approved"), "✓ " + t("pt.st.active")));
  on("[data-preject]", async () => { if (await confirmBox(t("pt.rejectQ"), t("pt.reject"))) upd({ status: "rejected", decidedBy: m ? m.id : "", decidedAt: B.now() }, t("saved"), "✕ " + t("pt.st.rejected")); });
  on("[data-punban]", () => upd({ status: "active", banCase: "", banNote: "" }, t("saved"), t("pt.unban")));
  root.querySelectorAll("[data-pok]").forEach(b => b.onclick = async () => {
    const r = S.partyreqs.find(x => x.id === b.dataset.pok); if (!r) return;
    if (partyOf(r.pid)) { toast(t("pt.inOther"), "err"); return run(() => B.del("ud_partyreqs", r.id)); }
    if (await run(() => B.batch([{ op: "update", c: "ud_parties", id: p.id, v: { members: [...new Set([...(p.members || []), r.pid])] } }, { op: "del", c: "ud_partyreqs", id: r.id }]), t("saved"))) log("party", `${p.name}: + ${(player(r.pid) || {}).name}`);
  });
  root.querySelectorAll("[data-pno]").forEach(b => b.onclick = () => run(() => B.del("ud_partyreqs", b.dataset.pno), t("saved")));
  root.querySelectorAll("[data-pkick]").forEach(b => b.onclick = async () => { const c = player(b.dataset.pkick); if (await confirmBox(t("pt.kickQ", { x: c ? c.name : "?" }), t("pt.kick"))) upd({ members: (p.members || []).filter(x => x !== b.dataset.pkick) }, t("saved"), "✕ " + (c ? c.name : "")); });
  root.querySelectorAll("[data-plead]").forEach(b => b.onclick = async () => { const c = player(b.dataset.plead); if (await confirmBox(t("pt.makeLeaderQ", { x: c ? c.name : "?" }), t("pt.makeLeader"))) upd({ leader: b.dataset.plead }, t("saved"), "⭐ " + (c ? c.name : "")); });
}

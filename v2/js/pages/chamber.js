// 🏛 Палата Земель: Голова, Земська й Сотенна лави, законопроєкти, петиції, голосування.
import { pickCode, nextNo, lawNo } from "./law.js";
import { S, B, me, player, pos, lands, land, sym, seats, mySeat, isAdmin, isHetman, isCitizen, isChair, canChamber, canAppoint, landGroups, landGroup, landOccupied, isOsavul, CH, ms, log, changed, partyOf } from "../store.js";
import { partyTag } from "./parties.js";
import { EDIT, go, render as rerender } from "../app.js";
import { t } from "../i18n.js";
import { esc, avatar, run, confirmBox, toast, fmtDate, modal, closeModal } from "../ui.js";
import { txt, empty, paras, holderSel, bindHolders, symHtml } from "./common.js";
import { fxSelect, bindFx, fxRead, fxDesc, fxCard, applyFx, bindFxCard } from "./fxui.js";

// законопроєкт: signatures (петиція збирає підписи) → discussion → voting → passed / rejected → signed / vetoed
// вето можна подолати: vetoed → override (голосування, потрібно 2/3) → overridden (закон набирає чинності без підпису)
const ST = { signatures: "✍️", discussion: "💬", voting: "🗳", passed: "✅", rejected: "❌", signed: "📜", vetoed: "⛔", withdrawn: "↩️", override: "🔁", overridden: "💪" };

// ---------- живі дані відкритого законопроєкту ----------
const CUR = { id: "", votes: [], ovotes: [], signs: [], cmts: [], un: [] };
let HM = "land";   // розфарбування півкола: за землями або за фракціями
function follow(id) {
  if (CUR.id === id) return;
  CUR.un.forEach(f => { try { f(); } catch (_) {} });
  Object.assign(CUR, { id, votes: [], ovotes: [], signs: [], cmts: [], un: [] });
  if (!id) return;
  CUR.un.push(B.watch(`ud_bills/${id}/votes`, r => { CUR.votes = r; changed(); }));
  CUR.un.push(B.watch(`ud_bills/${id}/ovotes`, r => { CUR.ovotes = r; changed(); }));
  CUR.un.push(B.watch(`ud_bills/${id}/signs`, r => { CUR.signs = r; changed(); }));
  CUR.un.push(B.watch(`ud_bills/${id}/cmts`, r => { CUR.cmts = r.sort((a, b) => ms(a.at) - ms(b.at)); changed(); }));
}

// члени Палати — унікальні люди: хто обіймає два місця (напр. Голова й представник землі), має один голос
const occupied = () => [...new Set(seats().filter(p => p.holder && player(p.holder)).map(p => p.holder))];
const quorumNeed = () => Math.floor(occupied().length * CH().quorum / 100) + 1;
function tally(votes, ov) {
  const valid = votes.filter(v => occupied().includes(v.id));   // голоси тих, хто досі в Палаті
  const c = { for: 0, against: 0, abstain: 0 };
  valid.forEach(v => { if (c[v.v] != null) c[v.v]++; });
  const cast = c.for + c.against + c.abstain;
  const q = cast >= quorumNeed();
  // подолання вето: «За» щонайменше 2/3 (налаштування Палати) від тих, хто голосував
  const pass = ov ? q && c.for * 100 >= cast * (CH().override || 67) : q && c.for > c.against;
  return { ...c, cast, quorum: q, pass };
}
const left = end => { const d = ms(end) - Date.now(); if (d <= 0) return t("ch.ended"); const h = Math.floor(d / 3600e3), m = Math.floor(d % 3600e3 / 60e3); return t("ch.left", { h, m }); };
const votingOpen = b => b.status === "voting" && ms(b.voteEnd) > Date.now();
const ovOpen = b => b.status === "override" && ms(b.ovEnd) > Date.now();

export function render(parts) {
  if (parts[1]) { follow(parts[1]); return billPage(parts[1]); }
  follow("");
  return overview();
}

// ---------- Палата: склад + списки ----------
// місце в Палаті: великий герб землі / уділу / міста зліва, прапор — тлом справа, колір землі — смужкою
function seatRow(p, inModal = false) {
  const pl = player(p.holder), L = p.land ? land(p.land) : null;
  const canH = EDIT && canAppoint(p);
  const own = p.place ? sym("place_" + p.place) : p.land ? sym("land_" + p.land) : null, ls = p.land ? sym("land_" + p.land) : null;
  const img = (own && (own.coat || own.flag)) || (p.place && ls && ls.coat) || "";
  const ini = esc(((L && (L.short || L.name)) || p.title || "?").replace(/[^\p{L}]/gu, "").slice(0, 2).toUpperCase());
  const badge = p.id === "chair" ? "" : `<span class="sbadge${img ? "" : " none"}${own && !own.coat && own.flag ? " fl" : ""}">${img ? `<img src="${esc(img)}" alt="">` : ini}${p.place && ls && ls.coat && own && (own.coat || own.flag) ? `<img class="mini" src="${esc(ls.coat)}" alt="" title="${esc((L && L.name) || "")}">` : ""}</span>`;
  const flag = own && own.flag && own.coat ? `<img class="sflag" src="${esc(own.flag)}" alt="" aria-hidden="true">` : "";
  const style = L && L.color ? ` style="--lc:${esc(L.color)}"` : "";
  // коротка підпис для плитки на телефоні: назва землі / уділу / міста
  const PL = p.place && S.places.find(x => x.id === p.place);
  const short = PL ? PL.name : L ? (L.short || L.name) : p.title;
  const tile = badge && !canH && !inModal;
  const occ = L && landOccupied(L) ? ` <span class="tag occ">🔒 ${esc(t("hc.occ"))}</span>` : "";
  return `<div class="seat${badge ? " hsym" : ""}${tile ? " tile" : ""}${inModal ? " big" : ""}" data-seatcard="${esc(p.id)}"${style} title="${esc(p.title)}">${flag}${badge}<span class="stx"><small class="sfull">${esc(p.title)}${occ}</small><small class="sshort${short.length > 11 ? " long" : ""}">${esc(short)}</small>${canH ? holderSel(p, p.land) : `<b>${pl ? `<a href="#/narod/gravets/${esc(pl.id)}">${esc(pl.name)}</a>` : `<i class="vac">${esc(t("vacant"))}</i>`}</b>`}</span>
    ${avatar(pl || { name: "?" }, badge ? "av sm" : "av md")}${EDIT && isAdmin() ? `<button type="button" class="ghost sm danger" data-sdel="${esc(p.id)}" aria-label="${esc(t("delete"))}">✕</button>` : ""}</div>`;
}
const shortOf = p => { const PL = p.place && S.places.find(x => x.id === p.place), L = p.land && land(p.land); return PL ? PL.name : p.chamber === "zemska" && L ? (L.short || L.name) : p.title; };
// Сотенна лава — згрупована за землями, з гербом землі в заголовку групи
function sotGroups(sot) {
  const order = lands().map(l => l.id), groups = {};
  sot.forEach(p => { (groups[p.land || ""] = groups[p.land || ""] || []).push(p); });
  return [...order.filter(id => groups[id]), ...(groups[""] ? [""] : []), ...Object.keys(groups).filter(k => k && !order.includes(k))].map(id => {
    const L = land(id);
    const o = id && pos("osavul_" + id), op = o && player(o.holder), busy = groups[id].filter(p => p.holder).length;
    return `<div class="sotgrp"${L && L.color ? ` style="--lc:${esc(L.color)}"` : ""}><h4>${id ? symHtml("land_" + id, "sm") : ""}${esc(L ? L.name : "—")} <span class="badge">${busy}/${groups[id].length}</span>
      ${id ? `<span class="osv">🛡 ${esc(t("map.osavul"))}: ${op ? `<a href="#/narod/gravets/${esc(op.id)}">${esc(op.name)}</a>` : `<i>${esc(t("vacant"))}</i>`}</span>` : ""}</h4><div class="seats">${groups[id].map(p => seatRow(p)).join("")}</div></div>`;
  }).join("");
}
// Земська лава за утвореннями: землі України, далі домініони й автономії
function zemGroups(zem) {
  const gOf = p => { const L = land(p.land); return L && L.group && landGroup(L.group) ? L.group : ""; };
  const out = [["", zem.filter(p => !gOf(p))], ...landGroups().map(g => [g.id, zem.filter(p => gOf(p) === g.id)])].filter(x => x[1].length);
  return out.map(([gid, list]) => { const g = landGroup(gid);
    return `<div class="zgrp"${g ? ` style="--gc:${esc(g.color || "#c00")}"` : ""}><h4>${esc(g ? g.name : t("wm.core"))}${g ? ` <small class="hint">${esc(t("wm.gt." + (g.type || "other")))}</small>` : ""} <span class="badge">${list.filter(p => p.holder).length}/${list.length}</span></h4><div class="seats">${list.map(p => seatRow(p)).join("")}</div></div>`; }).join("");
}
// порядок місць: земля за землею (землі України, далі утворення) — так сектори півкола збігаються з землями
function landRank() {
  const order = [...lands().filter(l => !l.group || !landGroup(l.group)), ...landGroups().flatMap(g => lands().filter(l => l.group === g.id))].map(l => l.id);
  return id => { const i = order.indexOf(id); return i < 0 ? 999 : i; };
}
// розкладка місць у півколі: кілька рядів, у зовнішньому ряду більше місць
function arc(n, r0, r1, rows) {
  if (!n) return [];
  const rs = Array.from({ length: rows }, (_, i) => rows === 1 ? r0 : r0 + (r1 - r0) * i / (rows - 1));
  const tot = rs.reduce((a, b) => a + b, 0);
  const cnt = rs.map(r => Math.max(1, Math.round(n * r / tot)));
  let d = n - cnt.reduce((a, b) => a + b, 0); for (let i = rows - 1; d !== 0; i = (i - 1 + rows) % rows) { if (d > 0) { cnt[i]++; d--; } else if (cnt[i] > 1) { cnt[i]--; d++; } }
  const pts = [];
  rs.forEach((r, i) => { for (let k = 0; k < cnt[i]; k++) { const a = Math.PI * (1 - (k + 0.5) / cnt[i]); pts.push({ a, x: r * Math.cos(a), y: -r * Math.sin(a), r, row: i, step: Math.PI * r / cnt[i] }); } });
  return pts.sort((p, q) => q.a - p.a || p.r - q.r);
}
function hemicycle(zem, sot) {
  const rk = landRank(), byLand = (a, b) => rk(a.land) - rk(b.land) || (a.order ?? 0) - (b.order ?? 0);
  zem = zem.slice().sort(byLand); sot = sot.slice().sort(byLand);
  const zRows = zem.length <= 14 ? 1 : zem.length <= 32 ? 2 : 3;
  const sRows = !sot.length ? 0 : sot.length <= 16 ? 1 : sot.length <= 36 ? 2 : sot.length <= 70 ? 3 : sot.length <= 120 ? 4 : 5;
  // радіус внутрішнього кола — щоб герби земель були помітними (≈46 одиниць на місце)
  const R0 = Math.max(115, zem.length * 46 / (Math.PI * zRows)), zR1 = zRows === 1 ? R0 : R0 + 42 * (zRows - 1);
  const sR0 = zR1 + 56, sR1 = sR0 + 30 * Math.max(0, sRows - 1);
  const RM = sRows ? sR1 : zR1;
  const zp = arc(zem.length, R0, zR1, zRows), sp = sRows ? arc(sot.length, sR0, sR1, sRows) : [];
  const zr = Math.min(21, Math.min(...zp.map(p => p.step)) * 0.44, zRows > 1 ? 18 : 21);
  // однаковий розмір усіх місць Сотенної лави; не дрібніше за 7, щоб на телефоні влучати пальцем
  const sr = sp.length ? Math.max(7, Math.min(13, Math.min(...sp.map(p => p.step)) * 0.42)) : 0;
  const m = me(), uid = "hc";
  const dot = (p, q, r, big) => {
    const L = land(p.land), pl = player(p.holder), vac = !pl, pp = HM === "party" && pl && partyOf(pl.id);
    const col = HM === "party" ? (pp ? pp.color || "#888" : vac ? "#d9d9d9" : "#9e9e9e") : (L && L.color) || "#9aa";
    const own = p.place ? sym("place_" + p.place) : sym("land_" + p.land), ls = sym("land_" + p.land);
    const flag = HM === "party" ? "" : (own && own.flag) || (ls && ls.flag) || "", coat = HM === "party" ? "" : big && ((own && own.coat) || "");
    const occ = L && landOccupied(L), mine = m && p.holder === m.id;
    const x = q.x.toFixed(1), y = q.y.toFixed(1), box = (k) => `x="${(q.x - r * k).toFixed(1)}" y="${(q.y - r * k).toFixed(1)}" width="${(r * 2 * k).toFixed(1)}" height="${(r * 2 * k).toFixed(1)}"`;
    return `<g class="hs${vac ? " vac" : ""}${mine ? " me" : ""}" data-hseat="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.title)}: ${esc(pl ? pl.name : t("vacant"))}">
      <circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" style="fill:${esc(col)}" class="hd"/>
      ${flag ? `<image href="${esc(flag)}" ${box(1)} preserveAspectRatio="xMidYMid slice" clip-path="url(#${uid}c)"/>` : ""}
      ${coat ? `<image href="${esc(coat)}" ${box(flag ? 0.66 : 0.78)} preserveAspectRatio="xMidYMid meet" class="hcoat"/>` : ""}
      ${occ ? `<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" fill="url(#${uid}h)" class="ho"/>` : ""}
      <circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" class="hr"/>
      <title>${esc(p.title)} — ${esc(pl ? pl.name : t("vacant"))}${pp ? " · " + esc(pp.short || pp.name) : ""}</title></g>`;
  };
  const chair = pos("chair"), cp = chair && player(chair.holder);
  const W = RM + 26, mid = (zR1 + sR0) / 2;
  return `<svg class="hemi" viewBox="${-W} ${-RM - 24} ${2 * W} ${RM + 62}" role="group" aria-label="${esc(t("hc.title"))}">
    <defs><pattern id="${uid}h" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="rgba(0,0,0,.6)" stroke-width="1.6"/></pattern>
      <clipPath id="${uid}c" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath></defs>
    <path class="hfloor" d="M ${-RM - 16} 0 A ${RM + 16} ${RM + 16} 0 0 1 ${RM + 16} 0 Z"/>
    ${sRows ? `<path class="hsep" d="M ${-mid} 0 A ${mid} ${mid} 0 0 1 ${mid} 0"/>` : ""}
    <text class="hlab" x="${-(R0 + zR1) / 2}" y="16" text-anchor="middle">${esc(t("hc.zem"))}</text><text class="hlab" x="${(R0 + zR1) / 2}" y="16" text-anchor="middle">${esc(t("hc.zem"))}</text>
    ${sRows ? `<text class="hlab" x="${-(sR0 + sR1) / 2}" y="16" text-anchor="middle">${esc(t("hc.sot"))}</text><text class="hlab" x="${(sR0 + sR1) / 2}" y="16" text-anchor="middle">${esc(t("hc.sot"))}</text>` : ""}
    ${sot.map((p, i) => dot(p, sp[i], sr, false)).join("")}
    ${zem.map((p, i) => dot(p, zp[i], zr, true)).join("")}
    ${chair ? `<g class="hs chair${cp ? "" : " vac"}" data-hseat="chair" tabindex="0" role="button" aria-label="${esc(chair.title)}">
      <circle cx="0" cy="-34" r="31" class="hd"/>
      ${cp ? `<foreignObject x="-27" y="-61" width="54" height="54"><div xmlns="http://www.w3.org/1999/xhtml" class="hcav">${avatar(cp, "av")}</div></foreignObject>` : `<text x="0" y="-26" text-anchor="middle" font-size="22">⚖️</text>`}
      <circle cx="0" cy="-34" r="31" class="hr"/>
      <title>${esc(chair.title)} — ${esc(cp ? cp.name : t("vacant"))}</title></g>
      <text class="hcap" x="0" y="20" text-anchor="middle">${esc(cp ? cp.name : t("vacant"))}</text>` : ""}
  </svg>`;
}
// перемикач «за землями / за фракціями» і легенда фракцій (показується, лише якщо є партії)
function hmodeBar(all) {
  if (!S.parties.some(p => p.status === "active")) { HM = "land"; return ""; }
  let h = `<div class="chips hmode" role="group" aria-label="${esc(t("pt.colorBy"))}">${[["land", "🗺", "pt.byLand"], ["party", "🎗", "pt.byFaction"]].map(([k, i, l]) => `<button type="button" class="chip${HM === k ? " on" : ""}" data-hmode="${k}" aria-pressed="${HM === k}">${i} ${esc(t(l))}</button>`).join("")}</div>`;
  if (HM === "party") {
    const cnt = new Map(); let none = 0;
    all.forEach(p => { const pl = player(p.holder); if (!pl) return; const pp = partyOf(pl.id); if (pp) cnt.set(pp, (cnt.get(pp) || 0) + 1); else none++; });
    h += `<div class="hleg">${[...cnt.entries()].sort((a, b) => b[1] - a[1]).map(([pp, n]) => `<a class="tag ptag" href="#/narod/partii/${esc(pp.id)}" style="--pc:${esc(pp.color || "#888")}"><i aria-hidden="true"></i>${esc(pp.short || pp.name)} · ${n}</a>`).join("")}${none ? `<span class="tag ptag" style="--pc:#9e9e9e"><i aria-hidden="true"></i>${esc(t("pt.noFaction"))} · ${none}</span>` : ""}</div>`;
  }
  return h;
}
function overview() {
  const chair = pos("chair");
  const zem = seats().filter(p => p.chamber === "zemska"), sot = seats().filter(p => p.chamber === "sotenna");
  let h = txt("palata", "intro", t("ch.intro"), { cls: "lead" });
  if (isAdmin() && (!chair || zem.length < lands().length)) h += `<div class="card warn small">${esc(t("ch.noSeats"))} <button type="button" class="sm" data-seed>${esc(t("ch.seed"))}</button></div>`;
  const vac = [...zem, ...sot].filter(p => !player(p.holder)), zf = zem.filter(p => player(p.holder)).length, sf = sot.filter(p => player(p.holder)).length;
  const myApps = S.seatapps.filter(a => a.status === "new");
  const forMe = myApps.filter(a => { const p = pos(a.pos); return p && canAppoint(p); });
  h += `<section class="card hcard"><div class="row between"><h2>${esc(t("ch.compo"))}</h2><span class="hint">${esc(t("ch.quorum", { n: quorumNeed(), of: occupied().length }))}</span></div>
    <div class="hfind"><input type="search" data-hfind placeholder="🔍 ${esc(t("hc.find"))}" aria-label="${esc(t("hc.find"))}" autocomplete="off"><div class="hres" data-hres hidden></div></div>
    ${hmodeBar([...zem, ...sot, ...(chair ? [chair] : [])])}${hemicycle(zem, sot)}
    <div class="hstat"><span><b>${esc(t("ch.zemska"))}</b> ${zf}/${zem.length}</span><span><b>${esc(t("ch.sotenna"))}</b> ${sf}/${sot.length}</span><span class="hint">${esc(t("hc.tapHint"))}</span></div>
    ${forMe.length ? `<div class="card warn small">📨 ${esc(t("hc.appsWaiting", { n: forMe.length }))} ${forMe.slice(0, 6).map(a => `<button type="button" class="sm" data-hopen="${esc(a.pos)}">${esc((pos(a.pos) || {}).title || a.pos)}</button>`).join(" ")}</div>` : ""}
    ${vac.length ? (() => { const b = p => `<button type="button" class="linkish" data-hopen="${esc(p.id)}">${esc(shortOf(p))}</button>`;
      return `<div class="hvac"><b>⚪ ${esc(t("hc.vacant", { n: vac.length }))}:</b> ${vac.slice(0, 10).map(b).join(", ")}${vac.length > 10 ? ` <details class="inl"><summary>+${vac.length - 10}</summary>${vac.slice(10).map(b).join(", ")}</details>` : ""}</div>`; })() : ""}
    <details class="hlist"><summary><b>📋 ${esc(t("hc.list"))}</b></summary>
      ${chair ? `<div class="seats chairrow">${seatRow(chair)}</div>` : ""}
      <h3>${esc(t("ch.zemska"))} <small class="hint">${esc(t("ch.zemskaHint"))}</small></h3>${zem.length ? zemGroups(zem) : empty(t("ch.noZem"))}
      <h3>${esc(t("ch.sotenna"))} <small class="hint">${esc(t("ch.sotennaHint"))}</small></h3>${sot.length ? sotGroups(sot) : empty(t("ch.noSot"))}
      ${EDIT && isAdmin() ? `<form class="row" data-sadd><input name="title" required maxlength="80" placeholder="${esc(t("ch.sotTitle"))}"><select name="land"><option value="">—</option>${lands().map(l => `<option value="${esc(l.id)}">${esc(l.short || l.name)}</option>`).join("")}</select><button class="sm">+ ${esc(t("ch.addSot"))}</button></form>
        <p class="hint">${esc(t("ch.appointHint"))}</p>` : ""}
    </details>
  </section>`;
  if (EDIT && isAdmin()) h += settings();
  h += newBillBlock();
  const by = st => S.bills.filter(b => st.includes(b.status)).sort((a, b) => ms(b.at) - ms(a.at));
  const sec = (title, list, open = true) => list.length ? `<section class="card"><h2>${esc(title)} <span class="badge">${list.length}</span></h2><div class="bills">${list.map(billRow).join("")}</div></section>` : "";
  h += sec(t("ch.sec.voting"), by(["voting", "override"]));
  h += sec(t("ch.sec.passed"), by(["passed"]));
  h += sec(t("ch.sec.discussion"), by(["discussion"]));
  h += sec(t("ch.sec.petitions"), by(["signatures"]));
  const arch = by(["signed", "overridden", "rejected", "vetoed", "withdrawn"]);
  if (arch.length) h += `<details class="card"><summary><b>${esc(t("ch.sec.archive"))}</b> <span class="badge">${arch.length}</span></summary><div class="bills">${arch.map(billRow).join("")}</div></details>`;
  if (!S.bills.length) h += `<div class="card">${empty(t("ch.noBills"))}</div>`;
  return h;
}
function billRow(b) {
  const a = player(b.author);
  return `<a class="bill" href="#/derzhava/palata/${esc(b.id)}"><span class="bst" aria-hidden="true">${ST[b.status] || "•"}</span><span class="bt"><b>${esc(b.title)}</b>
    <small class="hint">${esc(t("ch.st." + b.status))}${b.kind === "call" ? " · " + esc(t("ch.kind.call")) : b.kind === "petition" ? " · " + esc(t("ch.kind.petition")) : ""}${a ? " · " + esc(a.name) : ""}${b.status === "voting" ? " · " + esc(left(b.voteEnd)) : b.status === "override" ? " · " + esc(left(b.ovEnd)) : ""}${b.fx && b.fx.type ? " · ⚙️" : ""}</small></span></a>`;
}
function settings() {
  const c = CH();
  return `<section class="card"><h2>⚙️ ${esc(t("ch.settings"))}</h2><form class="setgrid" data-cset>
    <label>${esc(t("ch.set.hours"))}<input type="number" name="hours" min="1" max="336" value="${c.hours}"></label>
    <label>${esc(t("ch.set.quorum"))}<input type="number" name="quorum" min="1" max="100" value="${c.quorum}"></label>
    <label>${esc(t("ch.set.petition"))}<input type="number" name="petition" min="1" max="100" value="${c.petition}"></label>
    <label>${esc(t("ch.set.nom"))}<input type="number" name="nomHours" min="1" max="336" value="${c.nomHours}"></label>
    <label>${esc(t("ch.set.vote"))}<input type="number" name="voteHours" min="1" max="336" value="${c.voteHours}"></label>
    <label>${esc(t("ch.set.override"))}<input type="number" name="override" min="51" max="100" value="${c.override || 67}"></label>
    <div><button class="sm">${esc(t("save"))}</button></div></form></section>`;
}
function newBillBlock() {
  const m = me();
  if (!S.user || !m) return "";
  const full = !!mySeat() || isHetman() || isAdmin();
  if (!full && !isCitizen()) return "";
  const targets = S.positions.filter(p => p.appointBy === "election");
  return `<details class="card newbill"><summary><b>✍️ ${esc(full ? t("ch.newBill") : t("ch.newPetition"))}</b></summary>
    <p class="hint">${esc(full ? t("ch.newBillHint") : t("ch.newPetitionHint", { n: CH().petition }))}</p>
    <form class="form" data-bnew>
      ${full ? `<label>${esc(t("ch.kind"))}<select name="kind"><option value="law">${esc(t("ch.kind.law"))}</option><option value="call">${esc(t("ch.kind.call"))}</option></select></label>
      <label data-target hidden>${esc(t("ch.target"))}<select name="target">${targets.map(p => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join("")}</select></label>` : ""}
      <label>${esc(t("ch.title"))}<input name="title" required maxlength="150"></label>
      <label>${esc(t("ch.text"))}<textarea data-imgs name="text" rows="8" maxlength="20000" required></textarea></label>
      <div data-fxwrap class="fxwrap">${fxSelect()}</div>
      <button class="primary">${esc(t("ch.submit"))}</button></form></details>`;
}

// ---------- сторінка законопроєкту ----------
function billPage(id) {
  const b = S.bills.find(x => x.id === id);
  if (!b) return `<p><a href="#/derzhava/palata">← ${esc(t("ch.back"))}</a></p><div class="card">${empty(S.bills.length ? t("ch.notFound") : t("loading"))}</div>`;
  const a = player(b.author); const m = me();
  const tg = b.kind === "call" ? pos(b.target) : null;
  let h = `<p><a href="#/derzhava/palata">← ${esc(t("ch.back"))}</a></p><section class="card billcard">
    <p class="tags"><span class="tag">${ST[b.status] || ""} ${esc(t("ch.st." + b.status))}</span><span class="tag">${esc(t(b.kind === "call" ? "ch.kind.call" : b.kind === "petition" ? "ch.kind.petition" : "ch.kind.law"))}</span>${b.at ? `<span class="tag">📅 ${esc(fmtDate(b.at))}</span>` : ""}</p>
    <h1>${esc(b.title)}</h1>
    <p class="hint">${esc(t("ch.author"))}: ${a ? `<a href="#/narod/gravets/${esc(a.id)}">${esc(a.name)}</a>` : "—"}${tg ? ` · ${esc(t("ch.target"))}: <b>${esc(tg.title)}</b>` : ""}</p>
    ${(() => { const l = S.laws.find(x => x.bill === b.id); return l ? `<p><a class="tag" href="#/zakon/zakony/${esc(l.id)}">📜 ${esc(lawNo(l))}</a></p>` : ""; })()}
    <div class="billtext">${paras(b.text)}</div></section>${fxCard(b)}`;
  // збір підписів
  if (b.status === "signatures") {
    const need = CH().petition, have = CUR.signs.length, signed = m && CUR.signs.some(s => s.id === m.id);
    h += `<section class="card"><h2>✍️ ${esc(t("ch.signs"))} ${have}/${need}</h2><div class="meter"><span style="width:${Math.min(100, have / need * 100)}%"></span></div>
      <p class="hint">${CUR.signs.map(s => esc((player(s.id) || {}).name || "?")).join(", ")}</p>
      <div class="row">${isCitizen() ? `<button type="button" class="${signed ? "ghost" : "primary"}" data-sign="${signed ? 0 : 1}">${esc(t(signed ? "ch.unsign" : "ch.sign"))}</button>` : ""}
      ${canChamber() ? `<button type="button" class="sm" data-to="discussion" ${have >= need || isAdmin() ? "" : "disabled"}>${esc(t("ch.toDiscussion"))}</button>` : ""}</div></section>`;
  }
  // голосування
  if (["voting", "passed", "rejected", "signed", "vetoed", "override", "overridden"].includes(b.status)) h += votingBlock(b);
  if (b.status === "override" || b.ovResult) h += votingBlock(b, true);
  // дії керівництва Палати
  const acts = [];
  if (canChamber() && b.status === "discussion") acts.push(`<button type="button" class="primary" data-open>${esc(t("ch.openVote", { h: CH().hours }))}</button>`);
  if (canChamber() && b.status === "voting" && !votingOpen(b)) acts.push(`<button type="button" class="primary" data-close>${esc(t("ch.finalize"))}</button>`);
  if (isAdmin() && b.status === "voting" && votingOpen(b)) acts.push(`<button type="button" class="ghost sm" data-close>${esc(t("ch.finalizeNow"))}</button>`);
  if (canChamber() && b.status === "vetoed" && !b.ovDone && b.kind !== "call") acts.push(`<button type="button" class="primary" data-ovopen>🔁 ${esc(t("ch.ovOpen", { h: CH().hours }))}</button>`);
  if (canChamber() && b.status === "override" && !ovOpen(b)) acts.push(`<button type="button" class="primary" data-ovclose>${esc(t("ch.finalize"))}</button>`);
  if (isAdmin() && b.status === "override" && ovOpen(b)) acts.push(`<button type="button" class="ghost sm" data-ovclose>${esc(t("ch.finalizeNow"))}</button>`);
  if ((isHetman() || isAdmin()) && b.status === "passed" && b.kind !== "call") acts.push(`<button type="button" class="primary" data-sign-law>📜 ${esc(t("ch.signLaw"))}</button><button type="button" class="ghost danger" data-veto>⛔ ${esc(t("ch.veto"))}</button>`);
  if (m && b.author === m.id && ["signatures", "discussion"].includes(b.status)) acts.push(`<button type="button" class="ghost sm danger" data-withdraw>${esc(t("ch.withdraw"))}</button>`);
  if (isAdmin()) acts.push(`<button type="button" class="ghost sm danger" data-bdel>${esc(t("delete"))}</button>`);
  if (acts.length) h += `<section class="card"><div class="row">${acts.join("")}</div></section>`;
  // обговорення
  h += `<section class="card"><h2>💬 ${esc(t("ch.discuss"))} <span class="badge">${CUR.cmts.length}</span></h2>${CUR.cmts.map(c => { const p = player(c.by); return `<div class="cmt">${avatar(p || { name: "?" }, "av sm")}<div><b>${esc(p ? p.name : "?")}</b> <span class="hint">${esc(fmtDate(c.at))}</span>${(m && c.by === m.id) || isAdmin() ? ` <button type="button" class="icon sm" data-cdel="${esc(c.id)}" aria-label="${esc(t("delete"))}">✕</button>` : ""}<div>${paras(c.text)}</div></div></div>`; }).join("") || empty(t("ch.noCmts"))}
    ${isCitizen() ? `<form class="cmtform" data-cmt><textarea name="text" rows="2" maxlength="1000" required placeholder="${esc(t("ch.cmtPh"))}"></textarea><button class="sm">${esc(t("ch.send"))}</button></form>` : ""}</section>`;
  return h;
}
function votingBlock(b, ov) {
  const VV = ov ? CUR.ovotes : CUR.votes;
  const live0 = ov ? b.status === "override" : b.status === "voting", saved = ov ? b.ovResult : b.result;
  // після підсумку показуємо збережений результат (голоси могли змінитися, а люди — піти з Палати)
  const T = !live0 && saved ? { ...saved, quorum: (saved.cast || 0) >= (saved.need || 0) } : tally(VV, ov); const m = me(); const seat = mySeat();
  const mine = m && VV.find(v => v.id === m.id);
  const open = ov ? ovOpen(b) : votingOpen(b);
  const bar = (k, cls) => `<div class="vbar ${cls}"><span>${esc(t("ch.v." + k))}</span><b>${T[k]}</b><i style="width:${T.cast ? T[k] / T.cast * 100 : 0}%"></i></div>`;
  const live = ov ? b.status === "override" : b.status === "voting";
  let h = `<section class="card${ov ? " ovcard" : ""}"><div class="row between"><h2>${ov ? "🔁 " + esc(t("ch.ovVoting")) : "🗳 " + esc(t("ch.voting"))}</h2><span class="hint">${live ? esc(left(ov ? b.ovEnd : b.voteEnd)) : ov ? esc(t(b.status === "overridden" ? "ch.ovPassed" : "ch.ovFailed")) : esc(t("ch.st." + b.status))}</span></div>
    ${ov ? `<p class="hint">${esc(t("ch.ovRule", { p: CH().override || 67 }))}</p>` : ""}
    ${bar("for", "yes")}${bar("against", "no")}${bar("abstain", "abs")}
    <p class="hint">${esc(t("ch.cast", { n: T.cast, q: quorumNeed() }))} ${T.quorum ? "✓" : "✗"}${live && !open ? " · " + esc(t(T.pass ? "ch.willPass" : "ch.willFail")) : ""}</p>`;
  if (open && seat) h += `<div class="row vbtns">${["for", "against", "abstain"].map(k => `<button type="button" class="${mine && mine.v === k ? "primary" : ""}" data-vote="${k}" data-ov="${ov ? 1 : 0}">${esc(t("ch.v." + k))}</button>`).join("")}</div>${mine ? `<p class="hint">${esc(t("ch.youVoted"))}</p>` : ""}`;
  else if (open && S.user) h += `<p class="hint">${esc(t("ch.onlyMembers"))}</p>`;
  if (VV.length) h += `<details><summary class="hint">${esc(t("ch.whoVoted"))}</summary><ul class="vlist">${VV.map(v => `<li>${esc((player(v.id) || {}).name || "?")} — ${esc(t("ch.v." + v.v))}</li>`).join("")}</ul></details>`;
  if (VV.length && S.parties.some(p => p.status === "active")) {
    const g = new Map();
    VV.forEach(v => { const pp = partyOf(v.id), k = pp ? pp.id : ""; if (!g.has(k)) g.set(k, { pp, for: 0, against: 0, abstain: 0 }); g.get(k)[v.v] = (g.get(k)[v.v] || 0) + 1; });
    h += `<details><summary class="hint">${esc(t("pt.byFactionVotes"))}</summary><table class="ftab"><thead><tr><th>${esc(t("pt.faction"))}</th><th>${esc(t("ch.v.for"))}</th><th>${esc(t("ch.v.against"))}</th><th>${esc(t("ch.v.abstain"))}</th></tr></thead><tbody>${[...g.values()].sort((a, b) => (b.for + b.against + b.abstain) - (a.for + a.against + a.abstain)).map(r => `<tr><td>${r.pp ? `<span class="ptag" style="--pc:${esc(r.pp.color || "#888")}"><i aria-hidden="true"></i>${esc(r.pp.short || r.pp.name)}</span>` : esc(t("pt.noFaction"))}</td><td>${r.for}</td><td>${r.against}</td><td>${r.abstain}</td></tr>`).join("")}</tbody></table></details>`;
  }
  return h + "</section>";
}

// ---------- дії ----------
const DEFAULT_CHAIR = { title: "Голова Палати Земель", order: 100, appointBy: "election", chamber: "chair", holder: "" };
// спливна плитка місця: той самий дизайн картки + призначення, кандидатури
function seatModal(id) {
  const p = pos(id); if (!p) return;
  const pl = player(p.holder), m = me(), L = p.land && land(p.land);
  const apps = S.seatapps.filter(a => a.pos === id && a.status === "new");
  const mine = m && apps.find(a => a.pid === m.id);
  const canApply = !pl && m && isCitizen() && p.appointBy === "osavul" && p.place;
  let body = `<div class="seats one">${seatRow(p, true)}</div>`;
  if (pl && partyTag(pl.id)) body += `<p class="tags">${partyTag(pl.id)}</p>`;
  if (L && landOccupied(L)) body += `<p class="hint">🔒 ${esc(t("hc.occHint"))}</p>`;
  if (!pl && p.appointBy === "election") body += `<p class="hint">🗳 ${esc(t("hc.byElection"))} <a href="#/derzhava/vybory" data-close>${esc(t("hc.toElections"))}</a></p>`;
  if (canApply) body += mine ? `<p class="tag ok">✅ ${esc(t("hc.applied"))}</p> <button type="button" class="ghost sm" data-appdel="${esc(mine.id)}">${esc(t("hc.cancelApp"))}</button>`
    : `<button type="button" class="primary" data-apply="${esc(id)}">🙋 ${esc(t("hc.apply"))}</button><p class="hint">${esc(t("hc.applyHint"))}</p>`;
  if (canAppoint(p) && apps.length) body += `<h4>📨 ${esc(t("hc.apps"))}</h4><div class="happs">${apps.map(a => { const c = player(a.pid);
    return `<div class="row between"><span>${c ? avatar(c, "av sm") : ""} <b>${esc(c ? c.name : a.pid)}</b></span><span class="row"><button type="button" class="primary sm" data-appok="${esc(a.id)}">${esc(t("hc.appoint"))}</button><button type="button" class="ghost sm" data-appno="${esc(a.id)}">${esc(t("hc.reject"))}</button></span></div>`; }).join("")}</div>`;
  if (L) body += `<p class="hend"><a href="#/derzhava/karta/${esc(L.id)}" data-close>${esc(t("hc.toLand", { x: L.name }))} →</a></p>`;
  const w = modal(p.title, body, { wide: false });
  bindHolders(w);
  const ap = w.querySelector("[data-apply]");
  if (ap) ap.onclick = async () => { if (await run(() => B.set("ud_seatapps", id + "_" + m.id, { pos: id, pid: m.id, land: p.land || "", note: "", status: "new", at: B.now() }), t("hc.applied"))) { log("chamber", `🙋 ${p.title}`); closeModal(); } };
  const ad = w.querySelector("[data-appdel]");
  if (ad) ad.onclick = async () => { if (await run(() => B.del("ud_seatapps", ad.dataset.appdel), t("deleted"))) closeModal(); };
  w.querySelectorAll("[data-appok]").forEach(b => b.onclick = async () => {
    const a = S.seatapps.find(x => x.id === b.dataset.appok), c = a && player(a.pid); if (!a) return;
    if (await run(() => B.batch([{ op: "update", c: "ud_positions", id, v: { holder: a.pid, since: B.now() } }, { op: "update", c: "ud_seatapps", id: a.id, v: { status: "ok" } }]), t("saved"))) { log("appoint", `${p.title}: ${c ? c.name : a.pid}`); closeModal(); }
  });
  w.querySelectorAll("[data-appno]").forEach(b => b.onclick = async () => { await run(() => B.update("ud_seatapps", b.dataset.appno, { status: "no" }), t("saved")); closeModal(); });
}
export function mount(root, parts) {
  bindHolders(root);
  root.querySelectorAll("[data-hmode]").forEach(b => b.onclick = () => { HM = b.dataset.hmode; rerender(true); });
  // півколо: натискання / Enter на місці — спливна плитка
  root.querySelectorAll("[data-hseat]").forEach(g => {
    g.addEventListener("click", () => seatModal(g.dataset.hseat));
    g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); seatModal(g.dataset.hseat); } });
  });
  root.querySelectorAll("[data-hopen]").forEach(b => b.onclick = () => seatModal(b.dataset.hopen));
  // пошук депутата
  const hf = root.querySelector("[data-hfind]"), hr = root.querySelector("[data-hres]");
  if (hf) {
    const mark = ids => root.querySelectorAll("[data-hseat]").forEach(g => g.classList.toggle("hit", ids.includes(g.dataset.hseat)));
    hf.oninput = () => {
      const q = hf.value.trim().toLowerCase();
      if (!q) { hr.hidden = true; mark([]); return; }
      const found = seats().filter(p => { const pl = player(p.holder); return (pl && pl.name.toLowerCase().includes(q)) || p.title.toLowerCase().includes(q); }).slice(0, 8);
      mark(found.map(p => p.id));
      hr.innerHTML = found.length ? found.map(p => { const pl = player(p.holder); return `<button type="button" data-hpick="${esc(p.id)}">${pl ? `<b>${esc(pl.name)}</b> · ` : ""}${esc(p.title)}</button>`; }).join("") : `<p class="hint">${esc(t("hc.notFound"))}</p>`;
      hr.hidden = false;
      hr.querySelectorAll("[data-hpick]").forEach(b => b.onclick = () => seatModal(b.dataset.hpick));
    };
  }
  const seed = root.querySelector("[data-seed]");
  if (seed) seed.onclick = async () => {
    const ops = [];
    if (!pos("chair")) ops.push({ op: "set", c: "ud_positions", id: "chair", v: DEFAULT_CHAIR });
    lands().forEach((l, i) => { if (!pos("seat_" + l.id)) ops.push({ op: "set", c: "ud_positions", id: "seat_" + l.id, v: { title: t("ch.seatTitle", { x: l.short || l.name }), order: 101 + i, appointBy: "election", chamber: "zemska", land: l.id, holder: "" } }); });
    if (await run(() => B.batch(ops), t("saved"))) log("chamber", t("ch.seed"));
  };
  root.querySelectorAll("[data-sdel]").forEach(b => b.onclick = async () => {
    const p = pos(b.dataset.sdel); if (!(await confirmBox(t("pw.delq", { x: p.title }), t("delete")))) return;
    if (await run(() => B.del("ud_positions", p.id), t("deleted"))) log("chamber", `− ${p.title}`);
  });
  const sa = root.querySelector("[data-sadd]");
  if (sa) sa.onsubmit = async e => {
    e.preventDefault(); const title = sa.title.value.trim(); if (!title) return;
    const order = 200 + seats().length;
    if (await run(() => B.set("ud_positions", B.newId("ud_positions"), { title, order, appointBy: "admin", chamber: "sotenna", land: sa.land.value, holder: "" }), t("saved"))) log("chamber", `+ ${title}`);
  };
  const cs = root.querySelector("[data-cset]");
  if (cs) cs.onsubmit = async e => {
    e.preventDefault(); const n = k => Math.max(1, Math.min(k === "quorum" || k === "petition" || k === "override" ? 100 : 336, parseInt(cs[k].value, 10) || 1));
    if (await run(() => B.set("ud_config", "chamber", { hours: n("hours"), quorum: n("quorum"), petition: n("petition"), nomHours: n("nomHours"), voteHours: n("voteHours"), override: Math.max(51, n("override")) }), t("saved"))) log("chamber", t("ch.settings"));
  };
  const bn = root.querySelector("[data-bnew]");
  if (bn) {
    const kind = bn.querySelector("[name=kind]"), tl = bn.querySelector("[data-target]");
    const fw = bn.querySelector("[data-fxwrap]");
    bindFx(bn);
    if (kind) kind.onchange = () => { tl.hidden = kind.value !== "call"; fw.hidden = kind.value === "call"; if (kind.value === "call" && !bn.title.value) bn.title.value = t("ch.callTitle"); };
    bn.onsubmit = async e => {
      e.preventDefault();
      const full = !!mySeat() || isHetman() || isAdmin(); const k = full ? (kind ? kind.value : "law") : "petition";
      const v = { title: bn.title.value.trim().slice(0, 150), text: bn.text.value.trim().slice(0, 20000), kind: k, author: me().id,
        status: full ? "discussion" : "signatures", at: B.now() };
      if (k === "call") { v.target = bn.target.value; if (!v.target) return toast(t("ch.noTarget"), "err"); }
      else { let fx; try { fx = fxRead(bn); } catch (er) { return toast(String(er.message || er), "err"); } if (fx) { v.fx = fx; v.fxText = fxDesc(fx).slice(0, 300); } }
      if (mySeat()) v.seat = mySeat().id;
      const id = B.newId("ud_bills");
      if (await run(() => B.set("ud_bills", id, v), t("ch.submitted"))) { log("bill", `+ ${v.title}`); go("derzhava/palata/" + id); }
    };
  }
  if (!parts[1]) return;
  const b = S.bills.find(x => x.id === parts[1]); if (!b) return;
  const m = me();
  const upd = (v, msg, logText) => run(() => B.update("ud_bills", b.id, v), msg).then(ok => { if (ok && logText) log("bill", logText); return ok; });
  root.querySelectorAll("[data-sign]").forEach(x => x.onclick = () => x.dataset.sign === "1"
    ? run(() => B.set(`ud_bills/${b.id}/signs`, m.id, { at: B.now() }), t("ch.signed"))
    : run(() => B.del(`ud_bills/${b.id}/signs`, m.id)));
  root.querySelectorAll("[data-to]").forEach(x => x.onclick = () => upd({ status: x.dataset.to }, t("saved"), `${b.title}: ${t("ch.st." + x.dataset.to)}`));
  const op = root.querySelector("[data-open]");
  if (op) op.onclick = () => upd({ status: "voting", voteStart: B.now(), voteEnd: new Date(Date.now() + CH().hours * 3600e3) }, t("ch.voteOpened"), `${b.title}: ${t("ch.st.voting")}`);
  bindFxCard(root, b);
  root.querySelectorAll("[data-vote]").forEach(x => x.onclick = () => run(() => B.set(`ud_bills/${b.id}/${x.dataset.ov === "1" ? "ovotes" : "votes"}`, m.id, { v: x.dataset.vote, seat: mySeat().id, at: B.now() }), t("ch.voted")));
  root.querySelectorAll("[data-close]").forEach(x => x.onclick = async () => {
    if (votingOpen(b) && !(await confirmBox(t("ch.finalizeEarly"), t("ch.finalize")))) return;
    const T = tally(CUR.votes);
    const res = { for: T.for, against: T.against, abstain: T.abstain, cast: T.cast, need: quorumNeed(), seats: occupied().length };
    const status = T.pass ? "passed" : "rejected";
    const ok = await upd({ status, result: res, closedAt: B.now() }, t(T.pass ? "ch.passedMsg" : "ch.rejectedMsg"), `${b.title}: ${t("ch.st." + status)}`);
    // постанова про вибори: якщо ухвалено — одразу оголошуємо вибори на посаду
    if (ok && T.pass && b.kind === "call" && b.target) {
      const p = pos(b.target);
      if (p) await run(() => B.set("ud_elections", B.newId("ud_elections"), { pos: p.id, title: p.title, scope: p.land || "", stage: "nomination", nomEnd: new Date(Date.now() + CH().nomHours * 3600e3), bill: b.id, by: m ? m.id : "", at: B.now() }), t("el.created"));
    }
  });
  // підписаний закон одразу потрапляє в реєстр «Закони й укази» з номером і кодексом
  const sl = root.querySelector("[data-sign-law]");
  if (sl) sl.onclick = async () => {
    const r = await pickCode(t("ch.signLaw")); if (!r) return;
    const lid = B.newId("ud_laws"), d = new Date().toISOString().slice(0, 10);
    const law = { kind: "law", no: nextNo("law"), title: b.title, text: b.text || "", code: r.code, status: "active", date: d, by: m ? m.id : "", bill: b.id, at: B.now() };
    if (await run(() => B.batch([
      { op: "update", c: "ud_bills", id: b.id, v: { status: "signed", signedAt: B.now(), signedBy: m ? m.id : "" } },
      { op: "set", c: "ud_laws", id: lid, v: law },
    ]), t("ch.lawSigned"))) {
      log("bill", `📜 ${lawNo(law)} ${b.title}`);
      if (isAdmin() && b.fx && b.fx.type) setTimeout(() => { const nb = S.bills.find(x => x.id === b.id); if (nb && !nb.fxDone) applyFx(nb, true); }, 300);
    }
  };
  // подолання вето
  const oo = root.querySelector("[data-ovopen]");
  if (oo) oo.onclick = () => upd({ status: "override", ovStart: B.now(), ovEnd: new Date(Date.now() + CH().hours * 3600e3) }, t("ch.voteOpened"), `🔁 ${b.title}`);
  root.querySelectorAll("[data-ovclose]").forEach(x => x.onclick = async () => {
    if (ovOpen(b) && !(await confirmBox(t("ch.finalizeEarly"), t("ch.finalize")))) return;
    const T = tally(CUR.ovotes, true);
    const res = { for: T.for, against: T.against, abstain: T.abstain, cast: T.cast, need: quorumNeed(), seats: occupied().length };
    if (!T.pass) { await upd({ status: "vetoed", ovResult: res, ovDone: true }, t("ch.ovFailed"), `⛔ ${b.title}: ${t("ch.ovFailed")}`); return; }
    const r = await pickCode(t("ch.ovPassed")); if (!r) return;
    const lid = B.newId("ud_laws");
    const law = { kind: "law", no: nextNo("law"), title: b.title, text: b.text || "", code: r.code, status: "active", date: new Date().toISOString().slice(0, 10), by: "", bill: b.id, note: "override", at: B.now() };
    if (await run(() => B.batch([
      { op: "update", c: "ud_bills", id: b.id, v: { status: "overridden", ovResult: res, ovDone: true } },
      { op: "set", c: "ud_laws", id: lid, v: law },
    ]), t("ch.ovPassed"))) {
      log("bill", `💪 ${lawNo(law)} ${b.title}`);
      if (isAdmin() && b.fx && b.fx.type) setTimeout(() => { const nb = S.bills.find(x => x.id === b.id); if (nb && !nb.fxDone) applyFx(nb, true); }, 300);
    }
  });
  const vt = root.querySelector("[data-veto]"); if (vt) vt.onclick = async () => { if (await confirmBox(t("ch.vetoQ"), t("ch.veto"))) upd({ status: "vetoed", signedAt: B.now(), signedBy: m ? m.id : "" }, t("saved"), `⛔ ${b.title}`); };
  const wd = root.querySelector("[data-withdraw]"); if (wd) wd.onclick = async () => { if (await confirmBox(t("ch.withdrawQ"), t("ch.withdraw"))) upd({ status: "withdrawn" }, t("saved"), `↩️ ${b.title}`); };
  const bd = root.querySelector("[data-bdel]"); if (bd) bd.onclick = async () => { if (await confirmBox(t("ch.delQ"), t("delete")) && await run(() => B.del("ud_bills", b.id), t("deleted"))) { log("bill", `${t("deleted")}: ${b.title}`); go("derzhava/palata"); } };
  const cf = root.querySelector("[data-cmt]");
  if (cf) cf.onsubmit = async e => { e.preventDefault(); const text = cf.text.value.trim(); if (!text) return; if (await run(() => B.add(`ud_bills/${b.id}/cmts`, { by: m.id, text: text.slice(0, 1000), at: B.now() }))) cf.reset(); };
  root.querySelectorAll("[data-cdel]").forEach(x => x.onclick = () => run(() => B.del(`ud_bills/${b.id}/cmts`, x.dataset.cdel)));
}

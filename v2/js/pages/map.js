// 🗺 Карта: 9 земель і Київ, сторінка землі з Осавулом, представником у Палаті, уділами (джури) і містами (війти).
// Уділ або місто = документ ud_places + посада pl_<id> у Сотенній лаві Палати, яку призначає Крайовий Осавул.
import { asset } from "../ui.js";
import { meetsRank, S, B, me, pos, player, lands, land, landsFromPlan, landGroups, landGroup, occRegions, landOccupied, landTitle, canLands, canAppoint, canPlaces, isAdmin, isCitizen, log, changed } from "../store.js";
import { worldMapBlock, mountWorldMap, saveLands, mapWork } from "./worldmap.js";
import { EDIT } from "../app.js";
import { t } from "../i18n.js";
import { esc, avatar, run, confirmBox, toast } from "../ui.js";
import { txt, empty, holderSel, symHtml, symEditor, bindSym } from "./common.js";
import { modal } from "../ui.js";

const residents = id => S.players.filter(p => p.land === id && p.status === "cit").sort((a, b) => a.name.localeCompare(b.name, "uk"));
const placesOf = (id, kind) => S.places.filter(p => p.land === id && p.kind === kind);
// назви посад зберігаються українською — це дані держави, а не підписи інтерфейсу
const placeTitle = (kind, name) => (kind === "city" ? "Війт міста " : "Джура уділу ") + name;
export function render(parts) {
  return parts[1] ? landPage(parts[1]) : overview();
}

const GTYPES = ["dominion", "autonomy", "other"];
function landCard(l) {
  const o = pos("osavul_" + l.id), op = o && player(o.holder), occ = occRegions(l), all = (l.regions || []).length;
  return `<a class="lcard${l.status === "lost" || landOccupied(l) ? " dim" : ""}" href="#/derzhava/karta/${esc(l.id)}" style="--lc:${esc(l.color || "#ccc")}"><h3>${symHtml("land_" + l.id, "sm")}${esc(l.name)}</h3>${l.status && l.status !== "normal" ? `<p><span class="tag ls-${esc(l.status)}">${esc(t("ls." + l.status))}${l.statusAt ? " · " + esc(l.statusAt.split("-").reverse().join(".")) : ""}</span></p>` : ""}
      ${occ ? `<p><span class="tag occ">🔒 ${esc(occ === all ? t("wm.occAll") : t("wm.occN", { n: occ, of: all }))}</span></p>` : ""}
      <p class="hint">${esc(t("map.osavul"))}: ${op ? `<b>${esc(op.name)}</b>` : `<i>${esc(t("vacant"))}</i>`}</p>
      <p class="hint">👥 ${residents(l.id).length} · ${esc(t("map.udilsN", { n: placesOf(l.id, "udil").length }))} · ${esc(t("map.citiesN", { n: placesOf(l.id, "city").length }))}</p></a>`;
}
function overview() {
  const L = lands();
  let h = txt("karta", "intro", t("map.intro"), { cls: "lead" });
  if (!S.lands && canLands()) h += `<div class="card warn small">${esc(t("map.notSaved"))} <button type="button" class="sm" data-lseed>${esc(t("map.save"))}</button></div>`;
  const noOsavul = L.filter(l => !pos("osavul_" + l.id));
  if (isAdmin() && noOsavul.length) h += `<div class="card warn small">${esc(t("map.noOsavulPos"))} <button type="button" class="sm" data-oseed>${esc(t("map.seedOsavul"))}</button></div>`;
  h += `<section class="card mapcard">${worldMapBlock("")}</section>`;
  if (EDIT && canLands()) h += editorCard();
  const core = L.filter(l => !l.group || !landGroup(l.group));
  h += `<h2 class="lgh2">${esc(t("wm.core"))}</h2><div class="lgrid">${core.map(landCard).join("")}</div>`;
  for (const g of landGroups()) {
    const ls = L.filter(l => l.group === g.id); if (!ls.length) continue;
    h += `<h2 class="lgh2 grp" style="--gc:${esc(g.color || "#c00")}">${esc(g.name)} <small class="hint">${esc(t("wm.gt." + (g.type || "other")))}</small></h2><div class="lgrid">${ls.map(landCard).join("")}</div>`;
  }
  return h;
}
// редактор: нові землі й утворення (клини, автономії)
function editorCard() {
  const W = mapWork(), gs = W.groups || [];
  const gsel = (cur, name = "group") => `<select name="${name}"><option value="">${esc(t("wm.core"))}</option>${gs.map(g => `<option value="${esc(g.id)}"${g.id === cur ? " selected" : ""}>${esc(g.name)}</option>`).join("")}</select>`;
  return `<section class="card"><h2>✏️ ${esc(t("wm.edTitle"))}</h2>
    <h3>${esc(t("wm.newLand"))}</h3>
    <form class="setgrid" data-lnew><label>${esc(t("map.name"))}<input name="name" required maxlength="60" placeholder="${esc(t("wm.landPh"))}"></label>
      <label>${esc(t("map.short"))}<input name="short" maxlength="30"></label><label>${esc(t("map.color"))}<input type="color" name="color" value="#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0")}"></label>
      <label>${esc(t("wm.group"))}${gsel("")}</label><div><button class="primary sm">+ ${esc(t("wm.addLand"))}</button></div></form>
    <p class="hint">${esc(isAdmin() ? t("wm.newLandHint") : t("wm.newLandHintNoAdmin"))}</p>
    <h3>${esc(t("wm.groups"))}</h3>
    ${gs.length ? gs.map(g => `<form class="setgrid grow4" data-gedit="${esc(g.id)}"><label>${esc(t("map.name"))}<input name="name" required maxlength="60" value="${esc(g.name)}"></label>
      <label>${esc(t("wm.gtype"))}<select name="type">${GTYPES.map(x => `<option value="${x}"${(g.type || "other") === x ? " selected" : ""}>${esc(t("wm.gt." + x))}</option>`).join("")}</select></label>
      <label>${esc(t("map.color"))}<input type="color" name="color" value="${esc(g.color || "#cc0000")}"></label>
      <div class="row"><button class="sm">${esc(t("save"))}</button><button type="button" class="ghost sm danger" data-gdel="${esc(g.id)}" aria-label="${esc(t("delete"))}">✕</button></div></form>`).join("") : `<p class="hint">${esc(t("wm.noGroups"))}</p>`}
    <form class="setgrid grow4" data-gnew><label>${esc(t("map.name"))}<input name="name" required maxlength="60" placeholder="${esc(t("wm.groupPh"))}"></label>
      <label>${esc(t("wm.gtype"))}<select name="type">${GTYPES.map(x => `<option value="${x}">${esc(t("wm.gt." + x))}</option>`).join("")}</select></label>
      <label>${esc(t("map.color"))}<input type="color" name="color" value="#cc2222"></label><div><button class="sm">+ ${esc(t("wm.addGroup"))}</button></div></form></section>`;
}

// ---------- сторінка землі ----------
function personCard(p, label) {
  if (!p) return `<div class="pcard"><span class="av lg ini" aria-hidden="true">?</span><div class="pct"><small>${esc(label)}</small><b><i class="vac">${esc(t("map.noPos"))}</i></b></div></div>`;
  const pl = player(p.holder);
  const can = EDIT && canAppoint(p);
  return `<div class="pcard">${avatar(pl || { name: "?" }, "av lg")}<div class="pct"><small>${esc(label)}</small>
    ${can ? holderSelect(p, S.players.filter(x => x.status === "cit")) : `<b>${pl ? `<a href="#/narod/gravets/${esc(pl.id)}">${esc(pl.name)}</a>` : `<i class="vac">${esc(t("vacant"))}</i>`}</b>`}
    ${!pl && p.appointBy === "election" ? `<a class="hint" href="#/derzhava/vybory">${esc(t("map.byElection"))}</a>` : ""}</div></div>`;
}
const holderSelect = (p, _people) => holderSel(p, p.land);   // спершу прописані в землі, далі всі громадяни
function placeList(l, kind) {
  const list = placesOf(l.id, kind), ed = EDIT && canPlaces(l.id);
  const people = residents(l.id);
  const rows = list.map(pl => {
    const p = pos("pl_" + pl.id), who = p && player(p.holder);
    const can = EDIT && p && canAppoint(p);
    return `<div class="place">
      ${symHtml("place_" + pl.id, "sm")}<div class="grow">${ed ? `<input class="ttl" data-pname="${esc(pl.id)}" value="${esc(pl.name)}" maxlength="60" aria-label="${esc(t("map.placeName"))}">` : `<b>${esc(pl.name)}</b>`}
        ${pl.note && !ed ? `<small class="hint">${esc(pl.note)}</small>` : ""}</div>
      <div class="who">${who ? avatar(who, "av sm") : ""}<span><small>${esc(t(kind === "city" ? "map.viit" : "map.dzhura"))}</small>
        ${can ? holderSelect(p, people.length ? people : S.players.filter(x => x.status === "cit")) : who ? `<a href="#/narod/gravets/${esc(who.id)}">${esc(who.name)}</a>` : `<i class="vac">${esc(t("vacant"))}</i>`}</span></div>
      ${ed ? `<button type="button" class="ghost sm" data-psym="${esc(pl.id)}" title="${esc(t("sy.both"))}" aria-label="${esc(t("sy.both"))}">🛡</button><button type="button" class="ghost sm danger" data-pdel="${esc(pl.id)}" aria-label="${esc(t("delete"))}">✕</button>` : ""}</div>`;
  }).join("");
  return `<section class="card"><h2>${kind === "city" ? "🏙" : "🏘"} ${esc(t(kind === "city" ? "map.cities" : "map.udils"))} <span class="badge">${list.length}</span></h2>
    <p class="hint">${esc(t(kind === "city" ? "map.citiesHint" : "map.udilsHint"))}</p>
    ${rows || empty(t(kind === "city" ? "map.noCities" : "map.noUdils"))}
    ${ed ? `<form class="row addplace" data-padd="${kind}"><input name="name" required maxlength="60" placeholder="${esc(t(kind === "city" ? "map.cityPh" : "map.udilPh"))}"><button class="sm">+ ${esc(t(kind === "city" ? "map.addCity" : "map.addUdil"))}</button></form>` : ""}</section>`;
}

function landPage(id) {
  const l = land(id);
  if (!l) return `<p><a href="#/derzhava/karta">← ${esc(t("map.back"))}</a></p><div class="card">${empty(t("map.notFound"))}</div>`;
  const edL = EDIT && canLands();
  const m = me(), res = residents(id);
  let h = `<p><a href="#/derzhava/karta">← ${esc(t("map.back"))}</a></p>`;
  h += `<section class="card landhead" style="--lc:${esc(l.color || "#ccc")}">
    ${edL ? `<form class="setgrid" data-ledit><label>${esc(t("map.name"))}<input name="name" required maxlength="60" value="${esc(l.name)}"></label>
      <label>${esc(t("map.short"))}<input name="short" maxlength="30" value="${esc(l.short || "")}"></label>
      <label>${esc(t("map.color"))}<input type="color" name="color" value="${esc(l.color || "#cccccc")}"></label>
      <label>${esc(t("wm.group"))}<select name="group"><option value="">${esc(t("wm.core"))}</option>${(mapWork().groups || []).map(g => `<option value="${esc(g.id)}"${g.id === l.group ? " selected" : ""}>${esc(g.name)}</option>`).join("")}</select></label>
      <div class="row"><button class="primary sm">${esc(t("save"))}</button>${l.id !== "kyiv" ? `<button type="button" class="ghost sm danger" data-ldel>${esc(t("wm.delLand"))}</button>` : ""}</div></form>`
      : `<div class="lhrow">${symHtml("land_" + id, "lg")}<h1>${esc(l.name)}</h1></div>`}${l.group && landGroup(l.group) ? `<p><span class="tag grp" style="--gc:${esc(landGroup(l.group).color || "#c00")}">${esc(landGroup(l.group).name)} · ${esc(t("wm.gt." + (landGroup(l.group).type || "other")))}</span></p>` : ""}${occRegions(l) ? `<p><span class="tag occ">🔒 ${esc(occRegions(l) === (l.regions || []).length ? t("wm.occAll") : t("wm.occN", { n: occRegions(l), of: l.regions.length }))}</span></p>` : ""}${l.status && l.status !== "normal" ? `<p><span class="tag ls-${esc(l.status)}">${esc(t("ls." + l.status))}${l.statusAt ? " · " + esc(l.statusAt.split("-").reverse().join(".")) : ""}</span>${l.statusNote ? ` <span class="hint">${esc(l.statusNote)}</span>` : ""}</p>` : ""}
    ${EDIT && canPlaces(id) ? symEditor("land_" + id, id) : ""}
    <p class="hint">👥 ${esc(t("map.residents", { n: res.length }))}</p>
    ${m && m.status === "cit" ? (m.land === id ? `<p class="tag">🏠 ${esc(t("map.youLive"))}</p>` : `<button type="button" class="sm" data-live>🏠 ${esc(t("map.liveHere"))}</button>`) : ""}</section>`;
  h += `<section class="card"><h2>${esc(t("map.leaders"))}</h2><div class="pgrid">
    ${personCard(pos("osavul_" + id), t("map.osavul"))}${personCard(pos("seat_" + id), t("map.rep"))}</div>
    ${EDIT && canPlaces(id) ? `<p class="hint">${esc(t("map.osavulHint"))}</p>` : ""}</section>`;
  h += placeList(l, "udil") + placeList(l, "city");
  // регіони гри
  const regs = l.regions || [];
  h += `<section class="card"><h2>🧭 ${esc(t("map.regions"))} <span class="badge">${regs.length}</span></h2>
    ${regs.length ? (edL ? `<p class="hint">${esc(t("map.moveHint"))}</p><div class="regs ed">${regs.map(r => `<label class="reg"><span>${r.occ ? "🔒 " : ""}${esc(r.name)}</span><select data-rmove="${esc(r.id)}">${lands().map(x => `<option value="${esc(x.id)}"${x.id === id ? " selected" : ""}>${esc(x.short || x.name)}</option>`).join("")}</select></label>`).join("")}</div>`
      : `<p class="regs">${regs.map(r => (r.occ ? "🔒 " : "") + esc(r.name)).join(" · ")}</p>`) : empty("—")}
    ${edL ? `<p class="hint">${esc(t("wm.regHint"))}</p>` : ""}</section>`;
  h += `<section class="card"><h2>👥 ${esc(t("map.people"))} <span class="badge">${res.length}</span></h2>
    ${res.length ? `<div class="chips">${res.map(p => `<a class="chip" href="#/narod/gravets/${esc(p.id)}">${avatar(p, "av sm")}<span>${esc(p.name)}</span></a>`).join("")}</div>` : empty(t("map.nobody"))}</section>`;
  return h;
}

// ---------- дії ----------

export function mount(root, parts) {
  const ls = root.querySelector("[data-lseed]");
  if (ls) ls.onclick = async () => { if (await run(() => B.set("ud_config", "lands", { list: landsFromPlan() }), t("saved"))) log("lands", t("map.save")); };
  const os = root.querySelector("[data-oseed]");
  if (os) os.onclick = async () => {
    const ops = lands().filter(l => !pos("osavul_" + l.id)).map((l, i) => ({ op: "set", c: "ud_positions", id: "osavul_" + l.id,
      v: { title: "Крайовий Осавул: " + (l.short || l.name), order: 50 + (l.order ?? i), appointBy: "election", land: l.id, holder: "" } }));
    if (await run(() => B.batch(ops), t("saved"))) log("position", t("map.seedOsavul"));
  };
  root.querySelectorAll("[data-hold]").forEach(s => s.onchange = async () => {
    const p = pos(s.dataset.hold), pl = player(s.value);
    if (await run(() => B.update("ud_positions", p.id, { holder: s.value || "", since: B.now() }), t("saved"))) log("appoint", `${p.title}: ${pl ? pl.name : t("vacant")}`);
  });
  mountWorldMap(root);
  // нова земля: одразу з посадами Осавула й представника в Земській лаві (посади створює адмін)
  const ln = root.querySelector("[data-lnew]");
  if (ln) ln.onsubmit = async e => {
    e.preventDefault();
    const name = ln.name.value.trim().slice(0, 60); if (!name) return;
    const short = ln.short.value.trim().slice(0, 30) || name.replace(/\s*земля$/i, "");
    const nid = "l" + Date.now().toString(36);
    const n = lands().length;
    const ops = isAdmin() ? [
      { op: "set", c: "ud_positions", id: "osavul_" + nid, v: { title: "Крайовий Осавул: " + short, order: 50 + n, appointBy: "election", land: nid, holder: "" } },
      { op: "set", c: "ud_positions", id: "seat_" + nid, v: { title: t("ch.seatTitle", { x: short }), order: 101 + n, appointBy: "election", chamber: "zemska", land: nid, holder: "" } },
    ] : [];
    const v = { id: nid, name, short, color: ln.color.value, order: n, regions: [] };
    if (ln.group.value) v.group = ln.group.value;
    if (await saveLands(D => { D.list.push(v); }, {}, ops)) { log("lands", "+ " + name); toast(t("wm.landAdded"), "ok"); }
  };
  const gn = root.querySelector("[data-gnew]");
  if (gn) gn.onsubmit = async e => {
    e.preventDefault();
    const g = { id: "g" + Date.now().toString(36), name: gn.name.value.trim().slice(0, 60), type: gn.type.value, color: gn.color.value, order: (mapWork().groups || []).length };
    if (g.name && await saveLands(D => { (D.groups = D.groups || []).push(g); })) log("lands", "+ " + g.name);
  };
  root.querySelectorAll("[data-gedit]").forEach(f => f.onsubmit = async e => {
    e.preventDefault();
    if (await saveLands(D => { const g = (D.groups || []).find(x => x.id === f.dataset.gedit); if (g) Object.assign(g, { name: f.name.value.trim().slice(0, 60) || g.name, type: f.type.value, color: f.color.value }); })) log("lands", f.name.value);
  });
  root.querySelectorAll("[data-gdel]").forEach(b => b.onclick = async () => {
    const gid = b.dataset.gdel;
    if (mapWork().list.some(l => l.group === gid)) return toast(t("wm.groupNotEmpty"), "err");
    if (await confirmBox(t("wm.delGroupQ"), t("delete")) && await saveLands(D => { D.groups = (D.groups || []).filter(x => x.id !== gid); })) log("lands", "− " + gid);
  });
  const id = parts[1]; if (!id) return;
  const l = land(id); if (!l) return;
  const ld = root.querySelector("[data-ldel]");
  if (ld) ld.onclick = async () => {
    if ((l.regions || []).length || S.places.some(p => p.land === id)) return toast(t("wm.landNotEmpty"), "err");
    const busy = ["osavul_", "seat_"].map(k => pos(k + id)).filter(p => p && p.holder);
    if (busy.length) return toast(t("wm.landBusy"), "err");
    if (!(await confirmBox(t("wm.delLandQ", { x: l.name }), t("delete")))) return;
    const ops = isAdmin() ? ["osavul_", "seat_"].filter(k => pos(k + id)).map(k => ({ op: "del", c: "ud_positions", id: k + id })) : [];
    if (await saveLands(D => { D.list = D.list.filter(x => x.id !== id); }, {}, ops)) { log("lands", "− " + l.name); location.hash = "#/derzhava/karta"; }
  };
  const lv = root.querySelector("[data-live]");
  if (lv) lv.onclick = async () => { const m = me(); if (await run(() => B.update("ud_players", m.id, { land: id }), t("saved"))) log("land", `${m.name} → ${l.name}`); };
  bindSym(root);
  root.querySelectorAll("[data-psym]").forEach(b => b.onclick = () => {
    const pl = S.places.find(x => x.id === b.dataset.psym); if (!pl) return;
    const draw = () => `<p class="hint">${esc(pl.name)}</p>${symEditor("place_" + pl.id, pl.land)}`;
    const w = modal(t("sy.both"), `<div data-symbox>${draw()}</div><div class="row end"><button type="button" class="primary" data-close>${esc(t("sy.done"))}</button></div>`);
    const box = w.querySelector("[data-symbox]"); bindSym(box);
    // після збереження оновлюємо вікно, щоб було видно нову картинку
    const iv = setInterval(() => { if (!box.isConnected) return clearInterval(iv); const h = draw(); if (box.dataset.h !== h) { box.dataset.h = h; box.innerHTML = h; bindSym(box); } }, 500);
  });
  const le = root.querySelector("[data-ledit]");
  if (le) le.onsubmit = async e => {
    e.preventDefault();
    let nm = "";
    const nn = le.name.value.trim().slice(0, 60) || l.name, ns = le.short.value.trim().slice(0, 30);
    // адмін одразу переписує й збережені назви посад цієї землі (їх бачить і бот)
    const ops = isAdmin() ? ["seat_", "osavul_"].map(k => pos(k + id)).filter(Boolean).map(p => ({ op: "update", c: "ud_positions", id: p.id, v: { title: landTitle(String(p.title).includes(":") ? String(p.title).split(":")[0].trim() : (p.id.startsWith("seat_") ? "Представник" : "Крайовий Осавул"), { name: nn, short: ns }) } })) : [];
    if (await saveLands(D => { const x = D.list.find(y => y.id === id); Object.assign(x, { name: nn, short: ns, color: le.color.value, group: le.group.value }); if (!x.group) delete x.group; nm = x.name; }, {}, ops)) log("lands", nm);
  };
  root.querySelectorAll("[data-rmove]").forEach(s => s.onchange = async () => {
    const to = s.value; if (to === id) return;
    let msg = "";
    if (await saveLands(D => {
      const from = D.list.find(y => y.id === id), dest = D.list.find(y => y.id === to);
      const r = from.regions.find(y => String(y.id) === s.dataset.rmove); if (!r || !dest) return;
      from.regions = from.regions.filter(y => y !== r); (dest.regions = dest.regions || []).push(r);
      msg = `${r.name}: ${from.short || from.name} → ${dest.short || dest.name}`;
    })) log("lands", msg);
  });
  root.querySelectorAll("[data-padd]").forEach(f => f.onsubmit = async e => {
    e.preventDefault();
    const kind = f.dataset.padd, name = f.name.value.trim().slice(0, 60); if (!name) return;
    if (S.places.some(p => p.land === id && p.kind === kind && p.name.toLowerCase() === name.toLowerCase())) return toast(t("map.exists"), "err");
    const pid = B.newId("ud_places");
    const order = Math.max(0, ...S.places.filter(p => p.land === id).map(p => p.order || 0)) + 1;
    const ok = await run(() => B.batch([
      { op: "set", c: "ud_places", id: pid, v: { land: id, kind, name, note: "", order } },
      { op: "set", c: "ud_positions", id: "pl_" + pid, v: { title: placeTitle(kind, name), order: 300 + order, appointBy: "osavul", chamber: "sotenna", land: id, place: pid, holder: "" } },
    ]), t("saved"));
    if (ok) { log("place", `+ ${placeTitle(kind, name)} (${l.short || l.name})`); f.reset(); }
  });
  root.querySelectorAll("[data-pname]").forEach(i => i.onchange = async () => {
    const pl = S.places.find(p => p.id === i.dataset.pname), name = i.value.trim().slice(0, 60);
    if (!pl || !name || name === pl.name) return;
    const ops = [{ op: "update", c: "ud_places", id: pl.id, v: { name } }];
    if (pos("pl_" + pl.id)) ops.push({ op: "update", c: "ud_positions", id: "pl_" + pl.id, v: { title: placeTitle(pl.kind, name) } });
    if (await run(() => B.batch(ops), t("saved"))) log("place", `${pl.name} → ${name}`);
  });
  root.querySelectorAll("[data-pdel]").forEach(b => b.onclick = async () => {
    const pl = S.places.find(p => p.id === b.dataset.pdel); if (!pl) return;
    if (!(await confirmBox(t("map.delQ", { x: pl.name }), t("delete")))) return;
    const ops = [{ op: "del", c: "ud_places", id: pl.id }];
    if (pos("pl_" + pl.id)) ops.push({ op: "del", c: "ud_positions", id: "pl_" + pl.id });
    if (await run(() => B.batch(ops), t("deleted"))) log("place", `− ${placeTitle(pl.kind, pl.name)}`);
  });
}

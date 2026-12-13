// 🛠 Адмінпанель: гравці, адміни, перенесення зі старого сайту, журнал, резервна копія.
import { asset } from "../ui.js";
import { S, B, OWNERS, isAdmin, isOwner, me, player, land, positionsOf, emailOf, ms, log } from "../store.js";
import { render as rerender } from "../app.js";
import { SEASONS, SEASON_IC, seasonMode, seasonNow, rainStart, PIECES, musicAuto, musicOff, musicCustom, trackUrl } from "../season.js";
import { t } from "../i18n.js";
import { esc, avatar, run, toast, confirmBox, fmtDate, normEmail, okEmail, profNum, today } from "../ui.js";
import { tabs, empty, statusLabel, statusIcon } from "./common.js";
import { playerForm } from "./people.js";

const TABS = [["gravtsi", "👥", "ad.tab.players"], ["admins", "🛡", "ad.tab.admins"], ["moderatsiya", "🔇", "ad.tab.mod"], ["bot", "🤖", "ad.tab.bot"], ["oformlennia", "🎨", "ss.tab"], ["perenesennya", "📦", "ad.tab.migrate"], ["zhurnal", "📒", "ad.tab.log"], ["kopiya", "💾", "ad.tab.backup"]];

export function render(parts) {
  if (!S.user) return `<section class="card center"><p>${esc(t("pf.needLogin"))}</p><button type="button" class="primary" data-act="login">${esc(t("login"))}</button></section>`;
  if (!isAdmin()) return `<section class="card center">${empty(t("ad.noAccess"))}</section>`;
  const cur = TABS.some(x => x[0] === parts[0]) ? parts[0] : "gravtsi";
  let h = `<h1 class="ptitle">🛠 ${esc(t("nav.admin"))}</h1>${tabs("admin", TABS, cur)}`;
  if (cur === "gravtsi") h += playersTab();
  else if (cur === "admins") h += adminsTab();
  else if (cur === "moderatsiya") h += modTab();
  else if (cur === "bot") h += botTab();
  else if (cur === "oformlennia") h += seasonTab();
  else if (cur === "perenesennya") h += migrateTab();
  else if (cur === "zhurnal") h += `<section class="card"><h2>${esc(t("ad.tab.log"))}</h2><div data-log>${esc(t("loading"))}</div></section>`;
  else h += backupTab();
  return h;
}

// ---------- Гравці ----------
function playersTab() {
  const all = S.players.slice().sort((a, b) => a.name.localeCompare(b.name, "uk"));
  const unlinked = all.filter(p => !emailOf(p.id)).length;
  return `<section class="card"><div class="row between"><h2>${esc(t("ad.tab.players"))} <span class="badge">${all.length}</span></h2><button type="button" class="primary sm" data-padd>+ ${esc(t("pl.add"))}</button></div>
    <p class="hint">${esc(t("ad.unlinked", { n: unlinked }))}</p>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>${esc(t("pl.name"))}</th><th>${esc(t("pl.status"))}</th><th>${esc(t("pl.land"))}</th><th>${esc(t("pl.email"))}</th><th>${esc(t("pl.positions"))}</th><th></th></tr></thead><tbody>
    ${all.map(p => { const L = land(p.land); const m = emailOf(p.id); return `<tr><td><span class="cellp">${avatar(p, "av sm")}<a href="#/narod/gravets/${esc(p.id)}">${esc(p.name)}</a></span></td>
      <td>${statusIcon(p.status)} ${esc(statusLabel(p.status))}</td><td>${L ? esc(L.short || L.name) : "—"}</td><td>${m ? esc(m) : `<span class="muted">${esc(t("ad.noMail"))}</span>`}</td>
      <td class="small">${esc(positionsOf(p.id).map(x => x.title).join(", "))}</td><td><button type="button" class="ghost sm" data-pedit="${esc(p.id)}" aria-label="${esc(t("edit"))}: ${esc(p.name)}">✏️</button></td></tr>`; }).join("")}
    </tbody></table></div></section>`;
}

// ---------- Адміни ----------
function adminsTab() {
  return `<section class="card"><h2>${esc(t("ad.tab.admins"))}</h2><p class="hint">${esc(t("ad.adminsHint"))}</p>
    <ul class="list">${OWNERS.map(e => `<li>🔒 ${esc(e)} <span class="tag">${esc(t("ad.owner"))}</span></li>`).join("")}
    ${S.admins.map(e => `<li>🛡 ${esc(e)} <button type="button" class="ghost sm danger" data-adrm="${esc(e)}">${esc(t("delete"))}</button></li>`).join("")}</ul>
    <form class="row" data-adadd><input type="email" name="email" required placeholder="name@gmail.com" aria-label="${esc(t("pl.email"))}"><button class="sm">+ ${esc(t("ad.addAdmin"))}</button></form></section>`;
}

// ---------- Модерація чатів ----------
function modTab() {
  const mods = S.chatCfg.mods || [];
  const act = S.mutes.filter(m => ms(m.until) > Date.now());
  return `<section class="card"><h2>🔇 ${esc(t("ad.mods"))}</h2><p class="hint">${esc(t("ad.modsHint"))}</p>
    <ul class="list">${mods.map(id => `<li>${esc((player(id) || {}).name || id)} <button type="button" class="ghost sm danger" data-modrm="${esc(id)}">${esc(t("delete"))}</button></li>`).join("") || `<li class="hint">—</li>`}</ul>
    <form class="row" data-modadd><select name="pid" required><option value="">—</option>${S.players.filter(p => !mods.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name, "uk")).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select><button class="sm">+ ${esc(t("ad.addMod"))}</button></form></section>
  <section class="card"><h2>${esc(t("ad.mutes"))} <span class="badge">${act.length}</span></h2>${act.length ? `<ul class="list">${act.map(m => `<li><b>${esc((player(m.id) || {}).name || m.id)}</b> — ${esc(m.reason || "")} <small class="hint">${esc(t("ad.until", { x: fmtDate(m.until) }))} · ${esc((player(m.by) || {}).name || "")}</small> <button type="button" class="ghost sm" data-unmute="${esc(m.id)}">🔊 ${esc(t("cht.unmute"))}</button></li>`).join("")}</ul>` : empty(t("ad.noMutes"))}
    <p class="hint">${esc(t("ad.dmNote"))}</p></section>`;
}

// ---------- Сезонне оформлення ----------
function seasonTab() {
  const mode = seasonMode(), now = seasonNow(), mus = (S.site || {}).music || {};
  const opts = [["auto", "⏱ " + t("ss.auto")], ...SEASONS.map(k => [k, SEASON_IC[k] + " " + t("ss." + k)]), ["off", "🚫 " + t("ss.off")]];
  return `<section class="card"><h2>🎨 ${esc(t("ss.title"))}</h2>
    <label class="fl">${esc(t("ss.show"))} <select data-ssmode>${opts.map(([v, l]) => `<option value="${v}"${mode === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
    <p class="hint">${esc(t("ss.autoHint"))}</p><p>${esc(t("ss.nowIs"))}: <b>${now ? SEASON_IC[now] + " " + esc(t("ss." + now)) : esc(t("ss.none"))}</b></p>
    ${now === "au" ? `<p class="hint">🌧 ${esc(t("ss.rainHint"))}</p><button type="button" class="sm" data-rain>🌧 ${esc(t("ss.rainNow"))}</button>` : ""}</section>
  <section class="card"><h2>🎵 ${esc(t("ss.music"))}</h2>
    <label class="chk"><input type="checkbox" data-musauto${musicAuto() ? " checked" : ""}> ${esc(t("ss.musAuto"))}</label>
    ${["xm", "hw", "au", "sp", "df", "ind"].map(sn => { const off = musicOff(sn), cus = musicCustom(sn);
      return `<div class="musg"><h3>${SEASON_IC[sn]} ${esc(t("ss." + sn))}</h3>
      ${(PIECES[sn] || []).map(p => `<label class="chk"><input type="checkbox" data-muspiece="${sn}:${p.id}"${off.includes(p.id) ? "" : " checked"}> ${esc(p.name)} <span class="hint">· ${esc(t("ss.builtin"))}</span></label>`).join("")}
      ${cus.map((x, i) => `<div class="musc"><span>${/^ud:/.test(x.url || "") ? "💾" : "🎧"} ${esc(x.name || "♪")}</span>${/^ud:/.test(x.url || "") ? `<button type="button" class="ghost sm ud-play" data-udplay="${esc(x.url)}">▶ ${esc(t("mu.listen"))}</button>` : `<audio controls preload="none" src="${esc(x.url)}"></audio>`}<button type="button" class="ghost sm danger" data-musdel="${sn}:${i}" aria-label="${esc(t("delete"))}">✕</button></div>`).join("")}
      <form class="row" data-musadd="${sn}"><input name="name" maxlength="60" placeholder="${esc(t("ss.trackName"))}"><input name="url" type="url" maxlength="500" placeholder="https://…/track.mp3"><button class="sm">+ ${esc(t("ss.addTrack"))}</button>
        <label class="ghost sm filebtn btn">📁 ${esc(t("mu.file"))}<input type="file" accept="audio/*,.mp3,.ogg,.m4a" data-musfile="${sn}"></label></form></div>`; }).join("")}
    <p class="hint">💾 ${esc(t("mu.hint"))}</p>
    <p class="hint">${esc(t("ss.musHint"))}</p></section>`;
}

// ---------- Telegram-бот ----------
let BOTST = undefined;
function botTab() {
  if (BOTST === undefined) { BOTST = null; B.get("ud_bot", "state").then(d => { BOTST = d || false; rerender(); }).catch(() => { BOTST = false; rerender(); }); }
  const st = BOTST;
  return `<section class="card"><h2>🤖 ${esc(t("ad.bot"))}</h2><p class="hint">${esc(t("ad.botHint"))}</p>
    <form class="row" data-botname><label class="fl">${esc(t("ad.botName"))} <input name="u" maxlength="40" placeholder="@UkrDerzhavaBot" value="${esc(S.botCfg.username || "")}"></label><button class="sm primary">${esc(t("save"))}</button></form></section>
  <section class="card"><h2>${esc(t("ad.botState"))}</h2>${st === null ? `<p>${esc(t("loading"))}</p>` : st ? `<p>${esc(t("ad.botLast", { x: fmtDate(st.at) }))}</p>${(st.log || []).length ? `<ul class="slog">${st.log.map(l => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}` : empty(t("ad.botNever"))}</section>`;
}

// ---------- Перенесення зі старого сайту ----------
let MIG = null;   // { players: [...], hist: {...} }
function migrateTab() {
  let h = `<section class="card"><h2>📦 ${esc(t("ad.migPlayers"))}</h2><p>${esc(t("ad.migPlayersHint"))}</p>`;
  if (!MIG || !MIG.players) h += `<button type="button" class="primary" data-migload>${esc(t("ad.migLoad"))}</button>`;
  else {
    const rows = MIG.players;
    const neu = rows.filter(r => !r.exists).length;
    h += `<p><b>${esc(t("ad.migFound", { n: rows.length, k: neu }))}</b></p>
      <div class="tblwrap"><table class="tbl"><thead><tr><th>${esc(t("pl.name"))}</th><th>${esc(t("pl.status"))}</th><th>${esc(t("pl.email"))}</th><th>${esc(t("pl.profile"))}</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr class="${r.exists ? "muted" : ""}"><td>${esc(r.name)}</td><td>${statusIcon(r.status)} ${esc(statusLabel(r.status))}</td><td>${esc(r.email || "—")}</td><td>${esc(r.profile || "—")}</td><td>${r.exists ? esc(t("ad.migExists")) : "✓"}</td></tr>`).join("")}
      </tbody></table></div>
      <div class="row"><button type="button" class="primary" data-migrun ${neu ? "" : "disabled"}>${esc(t("ad.migRun", { n: neu }))}</button><button type="button" class="ghost" data-migload>${esc(t("ad.migReload"))}</button></div>`;
  }
  h += `</section><section class="card"><h2>📜 ${esc(t("ad.migHist"))}</h2><p>${esc(t("ad.migHistHint"))}</p>
    ${S.history ? `<p class="hint">✓ ${esc(t("ad.histSaved"))}</p>` : ""}
    <button type="button" class="primary" data-mighist>${esc(t("ad.migHistRun"))}</button></section>`;
  return h;
}

async function loadOldPlayers() {
  const d = await B.get("site", "players");
  let list = [];
  if (d && d.json) { try { list = JSON.parse(d.json).list || []; } catch (_) {} }
  if (!list.length) {   // реєстр міг лежати всередині site/state
    const s = await B.get("site", "state");
    if (s && s.json) { try { list = ((JSON.parse(s.json).sections || []).find(x => x.kind === "players") || {}).list || []; } catch (_) {} }
  }
  const names = new Set(S.players.map(p => p.name.toLowerCase()));
  const mails = new Set(S.links.map(l => l.id));
  return list.filter(p => String(p.name || "").trim()).map(p => {
    const email = normEmail(p.email);
    return {
      name: String(p.name).trim().slice(0, 60), email: okEmail(email) ? email : "", profile: profNum(p.profile) || "",
      status: p.exiled ? "exiled" : p.tourist ? "tour" : "cit", since: String(p.since || "").slice(0, 20), img: String(p.img || ""),
      exists: names.has(String(p.name).trim().toLowerCase()) || (okEmail(email) && mails.has(email)),
    };
  });
}
async function resolveImg(v) {
  if (!v) return "";
  if (v.startsWith("img:")) { try { const d = await B.get("images", v.slice(4)); v = (d && d.data) || ""; } catch (_) { v = ""; } }
  if (v.startsWith("data:") && v.length > 150000) return "";   // завеликі картинки не переносимо — підтягнеться аватар із гри
  return v.startsWith("data:") || v.startsWith("https://") ? v : "";
}
async function runMigration() {
  const rows = MIG.players.filter(r => !r.exists);
  const seen = new Set();
  const ops = [];
  for (const r of rows) {
    if (seen.has(r.name.toLowerCase())) continue; seen.add(r.name.toLowerCase());
    const id = B.newId("ud_players");
    ops.push({ op: "set", c: "ud_players", id, v: { name: r.name, profile: r.profile, status: r.status, land: "", since: r.since || today(), img: await resolveImg(r.img), at: B.now() } });
    if (r.email && !seen.has(r.email)) { seen.add(r.email); ops.push({ op: "set", c: "ud_links", id: r.email, v: { pid: id } }); }
  }
  for (let i = 0; i < ops.length; i += 400) await B.batch(ops.slice(i, i + 400));
  return rows.length;
}
async function migrateHistory() {
  let h = null;
  const s = await B.get("site", "state");
  if (s && s.json) { try { h = (JSON.parse(s.json).sections || []).find(x => x.kind === "history") || null; } catch (_) {} }
  if (!h || !(h.tree || []).length) h = await (await fetch(asset("data/history-default.json"))).json();
  const tree = await Promise.all((h.tree || []).map(async n => ({ ...n, img: await resolveImg(n.img || "") })));
  const doc = { tree, events: h.events || [], at: B.now(), by: (me() && me().id) || "admin" };
  if (Array.isArray(h.arrows)) doc.arrows = h.arrows;
  if (JSON.stringify(doc).length > 900000) throw new Error(t("hs.tooBig"));
  await B.set("ud_history", "main", doc);
}

// ---------- Резервна копія ----------
// особисті повідомлення в копію не потрапляють — адміни їх не читають
const COLS = ["ud_players", "ud_links", "ud_positions", "ud_config", "ud_texts", "ud_history", "ud_apps", "ud_log",
  "ud_bills", "ud_elections", "ud_states", "ud_treaties", "ud_places", "ud_codes", "ud_laws", "ud_law", "ud_cases", "ud_counters",
  "ud_army", "ud_units", "ud_stars", "ud_awards", "ud_grants", "ud_church", "ud_clergy", "ud_parishes", "ud_holidays", "ud_mutes"];
function backupTab() {
  return `<section class="card"><h2>💾 ${esc(t("ad.tab.backup"))}</h2><p>${esc(t("ad.backupHint"))}</p><button type="button" class="primary" data-backup>${esc(t("ad.backupRun"))}</button></section>`;
}

export function mount(root, parts) {
  const pa = root.querySelector("[data-padd]"); if (pa) pa.onclick = () => playerForm(null);
  root.querySelectorAll("[data-pedit]").forEach(b => b.onclick = () => playerForm(player(b.dataset.pedit)));
  // оформлення
  const saveMusic = (fn, msg) => { const m = JSON.parse(JSON.stringify((S.site || {}).music || {})); fn(m); return run(() => B.set("ud_config", "site", { music: m }, true), msg || t("saved")); };
  const sm = root.querySelector("[data-ssmode]"); if (sm) sm.onchange = async () => { if (await run(() => B.set("ud_config", "site", { season: sm.value }, true), t("saved"))) log("site", t("ss.title") + ": " + sm.value); };
  const rn = root.querySelector("[data-rain]"); if (rn) rn.onclick = () => rainStart(60000);
  const ma = root.querySelector("[data-musauto]"); if (ma) ma.onchange = () => saveMusic(m => { m.auto = ma.checked; });
  root.querySelectorAll("[data-muspiece]").forEach(c => c.onchange = () => { const [sn, id] = c.dataset.muspiece.split(":"); saveMusic(m => { m.off = m.off || {}; const L = new Set(m.off[sn] || []); c.checked ? L.delete(id) : L.add(id); m.off[sn] = [...L]; }); });
  root.querySelectorAll("[data-musdel]").forEach(b => b.onclick = async () => {
    const [sn, i] = b.dataset.musdel.split(":"), x = musicCustom(sn)[+i];
    if (!x || !(await confirmBox(t("mu.delQ", { x: x.name || "♪" }), t("delete")))) return;
    const ok = await saveMusic(m => { (m.custom = m.custom || {})[sn] = (m.custom[sn] || []).filter((_, k) => k !== +i); });
    // файл, завантажений на сайт, прибираємо з бази разом зі шматочками
    if (ok && /^ud:/.test(x.url || "")) { const id = x.url.slice(3); try { const ps = await B.list(`ud_music/${id}/parts`); await B.batch([...ps.map(p => ({ op: "del", c: `ud_music/${id}/parts`, id: p.id })), { op: "del", c: "ud_music", id }]); } catch (_) {} }
  });
  root.querySelectorAll("[data-udplay]").forEach(b => b.onclick = async () => {
    b.disabled = true; b.textContent = "⏳";
    try { const u = await trackUrl(b.dataset.udplay); const a = document.createElement("audio"); a.controls = true; a.src = u; b.replaceWith(a); a.play().catch(() => {}); }
    catch (_) { b.disabled = false; b.textContent = "⚠️"; toast(t("mu.loadErr"), "err"); }
  });
  // завантаження власного аудіофайлу: base64 шматочками по ~900 КБ у ud_music/<id>/parts/<n>
  root.querySelectorAll("[data-musfile]").forEach(inp => inp.onchange = async () => {
    const f = inp.files && inp.files[0], sn = inp.dataset.musfile, form = inp.closest("form"); inp.value = "";
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) return toast(t("mu.tooBig", { n: (f.size / 1048576).toFixed(1) }), "err");
    if (!/^audio\//.test(f.type) && !/\.(mp3|ogg|m4a|wav)$/i.test(f.name)) return toast(t("mu.notAudio"), "err");
    const name = (form.name.value.trim() || f.name.replace(/\.[^.]+$/, "")).slice(0, 60);
    const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = rej; r.readAsDataURL(f); });
    const CH = 900000, n = Math.ceil(b64.length / CH), id = B.newId("ud_music"), m = me();
    const ok = await run(async () => {
      await B.set("ud_music", id, { name, season: sn, type: f.type || "audio/mpeg", size: f.size, parts: n, by: m ? m.id : "", at: B.now() });
      for (let k = 0; k < n; k++) { toast(t("mu.uploading", { k: k + 1, n }), "ok"); await B.set(`ud_music/${id}/parts`, String(k), { d: b64.slice(k * CH, (k + 1) * CH) }); }
      await saveMusic(m2 => { (m2.custom = m2.custom || {})[sn] = [...(m2.custom[sn] || []), { name, url: "ud:" + id }]; }, t("ss.trackAdded"));
    }, t("ss.trackAdded"));
    if (ok) { log("site", "🎵 " + name); form.name.value = ""; if (document.activeElement) document.activeElement.blur(); rerender(true); }
  });
  root.querySelectorAll("[data-musadd]").forEach(f => f.onsubmit = e => { e.preventDefault(); const sn = f.dataset.musadd, url = f.url.value.trim(); if (!/^https:\/\//.test(url)) return toast(t("ss.badUrl"), "err");
    saveMusic(m => { (m.custom = m.custom || {})[sn] = [...(m.custom[sn] || []), { name: f.name.value.trim().slice(0, 60) || "♪", url: url.slice(0, 500) }]; }, t("ss.trackAdded")); });
  const bn = root.querySelector("[data-botname]");
  if (bn) bn.onsubmit = async e => { e.preventDefault(); const u = bn.u.value.trim().replace(/^@/, "").replace(/[^\w]/g, "").slice(0, 40); if (await run(() => B.set("ud_config", "bot", { username: u }, true), t("saved"))) log("bot", "@" + u); };
  // модератори чатів
  const mf = root.querySelector("[data-modadd]");
  if (mf) mf.onsubmit = async e => { e.preventDefault(); const id = mf.pid.value; if (!id) return; if (await run(() => B.set("ud_config", "chat", { mods: [...(S.chatCfg.mods || []), id] }, true), t("saved"))) log("chat", `+ mod ${player(id).name}`); };
  root.querySelectorAll("[data-modrm]").forEach(b => b.onclick = async () => { if (await run(() => B.set("ud_config", "chat", { mods: (S.chatCfg.mods || []).filter(x => x !== b.dataset.modrm) }, true), t("saved"))) log("chat", `− mod ${(player(b.dataset.modrm) || {}).name}`); });
  root.querySelectorAll("[data-unmute]").forEach(b => b.onclick = async () => { if (await run(() => B.del("ud_mutes", b.dataset.unmute), t("saved"))) log("chat", `🔊 ${(player(b.dataset.unmute) || {}).name}`); });
  // адміни
  const af = root.querySelector("[data-adadd]");
  if (af) af.onsubmit = async e => {
    e.preventDefault(); const em = normEmail(af.email.value);
    if (!okEmail(em)) return toast(t("pl.badEmail"), "err");
    if (OWNERS.includes(em) || S.admins.includes(em)) return toast(t("ad.already"), "err");
    if (await run(() => B.set("ud_config", "admins", { emails: [...S.admins, em] }), t("saved"))) log("admins", `+ ${em}`);
  };
  root.querySelectorAll("[data-adrm]").forEach(b => b.onclick = async () => {
    const em = b.dataset.adrm;
    if (em === S.user.email && !isOwner() && !(await confirmBox(t("ad.rmSelf"), t("delete")))) return;
    if (await run(() => B.set("ud_config", "admins", { emails: S.admins.filter(x => x !== em) }), t("saved"))) log("admins", `− ${em}`);
  });
  // перенесення
  root.querySelectorAll("[data-migload]").forEach(b => b.onclick = async () => {
    b.disabled = true;
    const r = await run(() => loadOldPlayers());
    if (r) { MIG = { ...(MIG || {}), players: r }; if (!r.length) toast(t("ad.migNone"), "err"); }
    rerender();
  });
  const mr = root.querySelector("[data-migrun]");
  if (mr) mr.onclick = async () => {
    if (!(await confirmBox(t("ad.migConfirm"), t("ad.migGo")))) return;
    mr.disabled = true; mr.textContent = t("loading");
    const n = await run(() => runMigration());
    if (n) { toast(t("ad.migDone", { n }), "ok"); log("migrate", t("ad.migDone", { n })); MIG = null; rerender(); }
    else mr.disabled = false;
  };
  const mh = root.querySelector("[data-mighist]");
  if (mh) mh.onclick = async () => {
    if (S.history && !(await confirmBox(t("ad.histOverwrite"), t("ad.migGo")))) return;
    mh.disabled = true;
    if (await run(() => migrateHistory(), t("ad.histDone"))) log("migrate", t("ad.histDone"));
    mh.disabled = false;
  };
  // журнал
  const lg = root.querySelector("[data-log]");
  if (lg) B.list("ud_log").then(r => {
    r.sort((a, b) => ts(b.at) - ts(a.at));
    const name = em => { const l = S.links.find(x => x.id === em); const p = l && player(l.pid); return p ? p.name : em; };
    lg.innerHTML = r.length ? `<ul class="loglist">${r.slice(0, 300).map(x => `<li><span class="hint">${esc(fmtDate(x.at))}</span> <b>${esc(name(x.by))}</b> — ${esc(x.text)}</li>`).join("")}</ul>` : empty(t("ad.logEmpty"));
  }).catch(e => { lg.textContent = String(e.message || e); });
  // резервна копія
  const bk = root.querySelector("[data-backup]");
  if (bk) bk.onclick = async () => {
    bk.disabled = true;
    const out = await run(async () => { const o = { at: new Date().toISOString() }; for (const c of COLS) o[c] = await B.list(c); return o; });
    bk.disabled = false;
    if (!out) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: "application/json" }));
    a.download = `ud-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    log("backup", t("ad.backupRun"));
  };
}
const ts = v => v && v.toMillis ? v.toMillis() : typeof v === "number" ? v : v && v.seconds ? v.seconds * 1000 : 0;

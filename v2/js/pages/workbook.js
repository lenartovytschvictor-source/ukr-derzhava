// 📘 Трудова книжка гравця: історія посад (ud_service — записує бот, коли змінюється власник посади;
// давні посади адмін дописує вручну), нагороди, перемоги на виборах і тижневі внески земель.
import { S, B, player, positionsOf, isAdmin, ms, log, changed } from "../store.js";
import { EDIT } from "../app.js";
import { t } from "../i18n.js";
import { esc, run, confirmBox } from "../ui.js";
import { levyHistory, levyBadge, resHtml } from "./levy.js";

const SUBS = {};
function follow(pid) {
  if (SUBS[pid]) return;
  SUBS[pid] = B.watchWhere("ud_service", "pid", "==", pid, r => { S.service[pid] = r; changed(); }, () => { S.service[pid] = []; });
}
const when = v => typeof v === "string" ? (Date.parse(v.length <= 10 ? v + "T12:00:00" : v) || 0) : ms(v);
const fd = v => { const x = when(v); return x ? new Date(x).toLocaleDateString(document.documentElement.lang || "uk", { day: "numeric", month: "short", year: "numeric" }) : "…"; };

export function workbook(p) {
  follow(p.id);
  const rows = (S.service[p.id] || []).slice();
  // посади, які людина обіймає зараз, але бот їх ще не записав
  for (const x of positionsOf(p.id)) if (!rows.some(r => r.pos === x.id && !r.to)) rows.push({ id: "", pos: x.id, title: x.title, from: x.since || null, to: null, live: true });
  rows.sort((a, b) => (b.to ? 0 : 1) - (a.to ? 0 : 1) || when(b.from) - when(a.from));
  const ev = [];
  const aw = Object.fromEntries(S.awards.map(a => [a.id, a]));
  for (const g of S.grants.filter(g => g.pid === p.id && !g.revoked)) ev.push({ at: ms(g.at), ic: (aw[g.award] || {}).emoji || "🏅", tx: t("wb.award", { x: (aw[g.award] || {}).name || "?" }) });
  for (const e of S.elections.filter(e => e.winner === p.id && e.stage === "done")) ev.push({ at: ms(e.closedAt), ic: "🗳", tx: t("wb.elected", { x: e.title }) });
  ev.sort((a, b) => b.at - a.at);
  const lv = levyHistory(p.id);
  const ed = EDIT && isAdmin();
  if (!rows.length && !ev.length && !lv.length && !ed) return "";
  return `<section class="card wbook"><h2>📘 ${esc(t("wb.title"))}</h2>
    <h3>${esc(t("wb.posts"))}</h3>${rows.length ? `<ol class="wbl">${rows.map(r => `<li class="${r.to ? "" : "now"}"><span class="wbd">${esc(fd(r.from))} — ${r.to ? esc(fd(r.to)) : `<b>${esc(t("wb.now"))}</b>`}</span><span class="grow"><b>${esc(r.title || r.pos)}</b>${r.note ? `<small class="hint">${esc(r.note)}</small>` : ""}</span>${ed && r.id && r.manual ? `<button type="button" class="ghost sm danger" data-wbdel="${esc(r.id)}" aria-label="${esc(t("delete"))}">✕</button>` : ""}</li>`).join("")}</ol>` : `<p class="hint">${esc(t("wb.noPosts"))}</p>`}
    ${ed ? `<details><summary class="hint">✏️ ${esc(t("wb.add"))}</summary><form class="setgrid" data-wbadd><label>${esc(t("wb.post"))}<input name="title" required maxlength="100"></label><label>${esc(t("wb.from"))}<input type="date" name="from" required></label><label>${esc(t("wb.to"))}<input type="date" name="to"></label><label>${esc(t("wb.note"))}<input name="note" maxlength="150"></label><div><button class="sm">+ ${esc(t("wb.addBtn"))}</button></div></form><p class="hint">${esc(t("wb.addHint"))}</p></details>` : ""}
    ${ev.length ? `<h3>${esc(t("wb.events"))}</h3><ul class="wbl">${ev.map(e => `<li><span class="wbd">${esc(e.at ? fd(e.at) : "")}</span><span class="grow">${e.ic} ${esc(e.tx)}</span></li>`).join("")}</ul>` : ""}
    ${lv.length ? `<h3>📦 ${esc(t("wb.levies"))}</h3><ul class="wbl">${lv.slice(0, 26).map(({ lv: w, s }) => `<li><span class="wbd">${esc(w.week)}</span><span class="grow wbres">${resHtml(s.res)}</span>${levyBadge(s)}</li>`).join("")}</ul>` : ""}
  </section>`;
}
export function mountWorkbook(root, pid) {
  const f = root.querySelector("[data-wbadd]");
  if (f) f.onsubmit = async e => {
    e.preventDefault();
    const v = { pid, pos: "", title: f.title.value.trim().slice(0, 100), from: f.from.value, to: f.to.value || null, note: f.note.value.trim().slice(0, 150), manual: true };
    if (await run(() => B.set("ud_service", B.newId("ud_service"), v), t("saved"))) { log("player", `📘 ${(player(pid) || {}).name}: ${v.title}`); f.reset(); }
  };
  root.querySelectorAll("[data-wbdel]").forEach(b => b.onclick = async () => { if (await confirmBox(t("wb.delQ"), t("delete"))) run(() => B.del("ud_service", b.dataset.wbdel), t("deleted")); });
}

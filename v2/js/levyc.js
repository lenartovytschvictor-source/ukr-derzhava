// Спільні для сайту й бота розрахунки тижневого внеску земель (без залежностей від браузера).
// Час — київський: тиждень з понеділка 00:00, строк — вибраний день тижня й час цього тижня.
export const LEVY_RES = ["silver", "coal", "oil", "ore"];
const TZ = "Europe/Kiev";

function kyivParts(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false })
    .formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday);
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, wd };
}
// київський «настінний» час → мітка UTC (зсув 2 або 3 години залежно від літнього часу)
function kyivToMs(y, m, d, h, mi) {
  let guess = Date.UTC(y, m - 1, d, h, mi);
  for (let i = 0; i < 2; i++) { const k = kyivParts(guess); guess += Date.UTC(y, m - 1, d, h, mi) - Date.UTC(k.y, k.m - 1, k.d, k.h, k.mi); }
  return guess;
}
export function weekOf(now, cfg = {}) {
  const k = kyivParts(now);
  const mon = new Date(Date.UTC(k.y, k.m - 1, k.d - k.wd));                 // понеділок цього тижня (дата)
  const th = new Date(mon); th.setUTCDate(mon.getUTCDate() + 3);           // четвер — для номера тижня ISO
  const jan4 = new Date(Date.UTC(th.getUTCFullYear(), 0, 4));
  const w = 1 + Math.round(((th - jan4) / 864e5 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  const dow = cfg.dow ?? 6, off = (dow + 6) % 7, [hh, mm] = String(cfg.time || "20:00").split(":").map(Number);
  const dd = new Date(mon); dd.setUTCDate(mon.getUTCDate() + off);
  const due = kyivToMs(dd.getUTCFullYear(), dd.getUTCMonth() + 1, dd.getUTCDate(), hh || 0, mm || 0);
  return { id: `${th.getUTCFullYear()}-W${String(w).padStart(2, "0")}`, start: mon.toISOString().slice(0, 10), due: new Date(due).toISOString() };
}
// частки пропорційно кількості неокупованих регіонів земель, де є Осавул; залишки від округлення — найбільшим
export function computeShares(res, lands, holderOf) {
  const L = (lands || []).map(l => {
    const regs = l.regions || [], free = regs.filter(r => !r.occ).length;
    const occ = l.status === "occupied" || (regs.length > 0 && free === 0);
    return { land: l.id, pid: holderOf("osavul_" + l.id) || "", w: occ ? 0 : Math.max(free, 1) };
  }).filter(x => x.pid && x.w > 0);
  const sum = L.reduce((a, x) => a + x.w, 0);
  const shares = L.map(x => ({ land: x.land, pid: x.pid, regions: x.w, res: {}, status: "open" }));
  for (const k of LEVY_RES) {
    const tot = Math.max(0, Math.round(+((res || {})[k]) || 0)); if (!tot || !sum) continue;
    const raw = L.map(x => tot * x.w / sum), base = raw.map(Math.floor);
    let left = tot - base.reduce((a, b) => a + b, 0);
    raw.map((v, i) => [v - base[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { base[i]++; left--; } });
    shares.forEach((s, i) => { if (base[i]) s.res[k] = base[i]; });
  }
  return shares;
}
export const levyOn = cfg => !!(cfg && cfg.on && LEVY_RES.some(k => (cfg.res || {})[k] > 0));

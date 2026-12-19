// 🖼 Зображення на сайті: у тексті законів, указів, законопроєктів, новин тощо — і в чаті.
// Картинка стискається в браузері (WebP, до 1600 px) і лежить у базі: ud_images/<id> { d: base64, … }.
// Картинки документів зберігаються назавжди; картинки чату мають строк exp (14 днів) — після нього бот їх видаляє.
// У тексті документа картинка — це мітка [img:<id>|<розташування>|<підпис>], розташування: full · center · left · right.
import { B, me, muteOf } from "./store.js";
import { t } from "./i18n.js";
import { esc, toast } from "./ui.js";

export const CHAT_DAYS = 14;
const MAXB64 = 900000;                 // документ Firestore ≤ 1 МБ
const MAXFILE = 15 * 1024 * 1024;      // вихідний файл — до 15 МБ (після стиснення стає маленьким)
export const MARK_RE = /\[img:([A-Za-z0-9_-]{6,40})(?:\|(full|center|left|right))?(?:\|([^\]\n]{0,200}))?\]/g;
const ALIGNS = ["center", "full", "left", "right"];

// ---------- стиснення ----------
const WEBP = (() => { try { return document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp"); } catch (_) { return false; } })();
// картинку повністю розкодовуємо ДО того, як відпустити посилання на файл (інакше браузер іноді малює порожнечу)
async function loadImg(file) {
  if (window.createImageBitmap) { try { const bm = await createImageBitmap(file); return { src: bm, w: bm.width, h: bm.height }; } catch (_) {} }
  const u = URL.createObjectURL(file), im = new Image();
  try {
    await new Promise((res, rej) => { im.onload = res; im.onerror = () => rej(new Error(t("im.notImage"))); im.src = u; });
    if (im.decode) await im.decode().catch(() => {});
    return { src: im, w: im.naturalWidth, h: im.naturalHeight, url: u };
  } catch (e) { URL.revokeObjectURL(u); throw e; }
}
function encode(cv, q) {
  let s = cv.toDataURL("image/webp", q);
  if (!s.startsWith("data:image/webp")) s = cv.toDataURL("image/jpeg", q);   // старий Safari не вміє WebP
  const i = s.indexOf(","); return { type: s.slice(5, s.indexOf(";")), d: s.slice(i + 1) };
}
export async function compress(file, max = 1600) {
  if (!file || !/^image\//.test(file.type)) throw new Error(t("im.notImage"));
  if (file.size > MAXFILE) throw new Error(t("im.tooBig"));
  const im = await loadImg(file);
  try { return draw(im, file, max); } finally { if (im.url) URL.revokeObjectURL(im.url); if (im.src.close) im.src.close(); }
}
function draw(im, file, max) {
  let side = max, q = .85;
  for (let k = 0; k < 8; k++) {
    const s = Math.min(1, side / Math.max(im.w, im.h));
    const w = Math.max(1, Math.round(im.w * s)), h = Math.max(1, Math.round(im.h * s));
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const c = cv.getContext("2d"); c.fillStyle = "#fff"; if (!WEBP || !/png|webp|gif/.test(file.type)) c.fillRect(0, 0, w, h);   // JPEG не має прозорості
    c.drawImage(im.src, 0, 0, w, h);
    const r = encode(cv, q);
    if (r.d.length <= MAXB64) return { ...r, w, h };
    if (q > .6) q -= .1; else side = Math.round(side * .8);
  }
  throw new Error(t("im.tooBig"));
}

// ---------- завантаження ----------
export async function upload(file, kind) {
  const m = me(); if (!m) throw new Error(t("im.login"));
  const r = await compress(file, kind === "chat" ? 1280 : 1600);
  const id = B.newId("ud_images");
  const v = { d: r.d, type: r.type, w: r.w, h: r.h, kind, by: m.id, at: B.now() };
  if (kind === "chat") v.exp = new Date(Date.now() + CHAT_DAYS * 864e5);
  await B.set("ud_images", id, v);
  CACHE.set(id, Promise.resolve(`data:${r.type};base64,${r.d}`));
  return { id, w: r.w, h: r.h };
}
export const remove = id => id ? B.del("ud_images", id).catch(() => {}) : Promise.resolve();

// ---------- показ ----------
const CACHE = new Map();
export function src(id) {
  if (!CACHE.has(id)) CACHE.set(id, B.get("ud_images", id).then(x => x && x.d ? `data:${x.type || "image/webp"};base64,${x.d}` : null).catch(() => null));
  return CACHE.get(id);
}
// <img>, який сам підвантажиться (див. спостерігач нижче)
export function imgTag(id, { w, h, cls = "", alt = "", fit = 0 } = {}) {
  const k = fit && w && h ? Math.min(1, fit / Math.max(w, h)) : 0;
  const ar = w && h ? ` style="aspect-ratio:${+w}/${+h}${k ? `;width:${Math.round(w * k)}px` : ""}"` : "";
  return `<img data-udimg="${esc(id)}" class="udimg ${cls}" alt="${esc(alt)}"${w && h ? ` width="${+w}" height="${+h}"` : ""}${ar} loading="lazy">`;
}
function figure(id, align, cap) {
  const a = ALIGNS.includes(align) ? align : "center";
  return `<figure class="udfig ${a}">${imgTag(id, { alt: cap || "" })}${cap ? `<figcaption>${esc(cap)}</figcaption>` : ""}</figure>`;
}
// текст з мітками → HTML: abzatsFn робить абзаци зі звичайного тексту
export function richHtml(text, abzatsFn) {
  const s = String(text || ""); let out = "", last = 0, m;
  MARK_RE.lastIndex = 0;
  while ((m = MARK_RE.exec(s))) { out += abzatsFn(s.slice(last, m.index)) + figure(m[1], m[2], (m[3] || "").trim()); last = m.index + m[0].length; }
  out += abzatsFn(s.slice(last));
  return /\[img:/.test(s) ? out + `<div class="udclear"></div>` : out;
}
export const hasMarks = s => /\[img:[A-Za-z0-9_-]{6,40}/.test(String(s || ""));
export const stripMarks = s => String(s || "").replace(MARK_RE, "🖼").trim();

async function hydrate(el) {
  if (el.dataset.udl) return; el.dataset.udl = "1";
  const u = await src(el.dataset.udimg);
  if (u) { el.src = u; return; }
  const ph = document.createElement("span"); ph.className = "udgone"; ph.textContent = "🖼 " + t("im.gone");
  el.replaceWith(ph);
}
function scan(root) {
  if (!root || !root.querySelectorAll) return;
  if (root.matches && root.matches("img[data-udimg]")) hydrate(root);
  root.querySelectorAll("img[data-udimg]:not([data-udl])").forEach(hydrate);
  if (root.matches && root.matches("textarea[data-imgs]")) enhance(root);
  root.querySelectorAll("textarea[data-imgs]:not([data-imgsok])").forEach(enhance);
}
// перегляд на весь екран
function lightbox(url, alt) {
  const w = document.createElement("div"); w.className = "udlight"; w.setAttribute("role", "dialog"); w.setAttribute("aria-label", alt || t("im.image"));
  w.innerHTML = `<img src="${url}" alt="${esc(alt || "")}"><button type="button" class="icon" aria-label="${esc(t("close"))}">✕</button>`;
  const close = () => { w.remove(); document.removeEventListener("keydown", key, true); };
  const key = e => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  w.onclick = close; document.addEventListener("keydown", key, true);
  document.body.appendChild(w);
}

// ---------- редактор: кнопка, вставка Ctrl+V, перетягування; список картинок з розташуванням і підписом ----------
function insertAt(ta, str) {
  const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a;
  const before = ta.value.slice(0, a), after = ta.value.slice(b);
  const pre = before && !before.endsWith("\n") ? "\n" : "", post = after && !after.startsWith("\n") ? "\n" : "";
  ta.value = before + pre + str + post + after;
  const pos = (before + pre + str).length; ta.setSelectionRange(pos, pos);
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}
function enhance(ta) {
  ta.dataset.imgsok = "1";
  const bar = document.createElement("div"); bar.className = "imgbar";
  bar.innerHTML = `<label class="btn sm ghost imgbtn">🖼 ${esc(t("im.add"))}<input type="file" accept="image/*" multiple hidden></label><small class="hint">${esc(t("im.hint"))}</small>`;
  const list = document.createElement("div"); list.className = "imglist";
  ta.before(bar); ta.after(list);
  const inp = bar.querySelector("input");
  const doFiles = async files => {
    const fs = [...files].filter(f => /^image\//.test(f.type)); if (!fs.length) return;
    if (!me()) return toast(t("im.login"), "err");
    for (const f of fs) {
      toast(t("im.uploading"), "ok");
      try { const r = await upload(f, "doc"); insertAt(ta, `[img:${r.id}|center]`); }
      catch (e) { toast(e.message || String(e), "err"); }
    }
  };
  inp.onchange = () => { doFiles(inp.files); inp.value = ""; };
  ta.addEventListener("paste", e => { const fs = [...(e.clipboardData ? e.clipboardData.files : [])]; if (fs.some(f => /^image\//.test(f.type))) { e.preventDefault(); doFiles(fs); } });
  ta.addEventListener("dragover", e => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); ta.classList.add("drop"); } });
  ta.addEventListener("dragleave", () => ta.classList.remove("drop"));
  ta.addEventListener("drop", e => { ta.classList.remove("drop"); if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); doFiles(e.dataTransfer.files); } });
  let tm = 0; const sync = () => { clearTimeout(tm); tm = setTimeout(() => drawList(ta, list), 250); };
  ta.addEventListener("input", sync); drawList(ta, list);
}
function drawList(ta, list) {
  const marks = []; let m; MARK_RE.lastIndex = 0;
  while ((m = MARK_RE.exec(ta.value))) marks.push({ id: m[1], align: m[2] || "center", cap: m[3] || "" });
  const key = JSON.stringify(marks); if (list.dataset.k === key) return; list.dataset.k = key;
  list.innerHTML = marks.map((x, i) => `<div class="imgrow" data-i="${i}">${imgTag(x.id, { cls: "thumb" })}
    <select aria-label="${esc(t("im.align"))}">${ALIGNS.map(a => `<option value="${a}"${a === x.align ? " selected" : ""}>${esc(t("im.al." + a))}</option>`).join("")}</select>
    <input maxlength="200" placeholder="${esc(t("im.caption"))}" value="${esc(x.cap)}" aria-label="${esc(t("im.caption"))}">
    <button type="button" class="ghost sm" data-rm aria-label="${esc(t("delete"))}">✕</button></div>`).join("");
  const rewrite = (i, fn) => {
    let n = -1; MARK_RE.lastIndex = 0;
    ta.value = ta.value.replace(MARK_RE, (all, id, al, cap) => { n++; if (n !== i) return all; return fn({ id, align: al || "center", cap: cap || "" }); });
    list.dataset.k = ""; ta.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const mk = x => `[img:${x.id}|${x.align}${x.cap.trim() ? "|" + x.cap.replace(/[\]\n|]/g, " ").trim() : ""}]`;
  list.querySelectorAll(".imgrow").forEach(row => {
    const i = +row.dataset.i;
    row.querySelector("select").onchange = e => rewrite(i, x => mk({ ...x, align: e.target.value }));
    row.querySelector("input").onchange = e => rewrite(i, x => mk({ ...x, cap: e.target.value }));
    row.querySelector("[data-rm]").onclick = () => rewrite(i, () => "");
  });
}

// ---------- запуск ----------
export function initImgs() {
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && scan(n)))).observe(document.body, { childList: true, subtree: true });
  scan(document.body);
  document.addEventListener("click", e => {
    const im = e.target.closest && e.target.closest("img[data-udimg]");
    if (!im || !im.src || im.classList.contains("thumb")) return;
    e.preventDefault(); lightbox(im.src, im.alt);
  });
}
export const canChatImg = () => { const m = me(); return !!m && m.status !== "exiled" && !muteOf(m.id); };

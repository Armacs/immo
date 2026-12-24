/* Voir une image en grand : toucher la miniature, ou garder le doigt sur l'image ou sur sa ligne. Deux doigts pour zoomer. */
(() => {
'use strict';
const pt = document.documentElement.lang.startsWith('pt'), T = pt ? { f: 'Fechar', p: 'Abrir o PDF', a: 'Use dois dedos para ampliar', e: 'Não foi possível abrir a imagem.' } : { f: 'Fermer', p: 'Ouvrir le PDF', a: 'Deux doigts pour zoomer', e: "L'image n'a pas pu s'ouvrir." };
if (matchMedia('(hover:hover) and (pointer:fine)').matches) T.a = pt ? 'Use a roda do rato para ampliar' : 'Molette de la souris pour zoomer';
const st = document.createElement('style');
st.textContent = `dialog.zo{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:#000;color:#fff;overflow:hidden;touch-action:none}dialog.zo::backdrop{background:#000}.zo img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;transform-origin:0 0;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:none}
.zo button{position:absolute;z-index:2;right:max(14px,env(safe-area-inset-right));top:max(14px,env(safe-area-inset-top));width:46px;height:46px;min-height:46px;padding:0;border:1px solid #50555d;border-radius:15px;background:#33363ce6;color:#ff4b4b;display:grid;place-items:center}.zo p{position:absolute;z-index:1;left:0;right:0;bottom:max(18px,env(safe-area-inset-bottom));margin:0;text-align:center;color:#ffffffc0;font-size:15px;pointer-events:none;transition:opacity .4s;text-shadow:0 1px 4px #000}
.zo a{position:absolute;inset:0;margin:auto;width:240px;height:58px;display:grid;place-items:center;border-radius:16px;background:#f3f3f4;color:#141517;font-weight:600;text-decoration:none}
.item,.lin,.shot,.card .ph2,.mini,.hero .ph2{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}.item img,.mini,.item .pdf{cursor:zoom-in}`;
document.head.append(st);
let ouvert = null, dernier = 0;
function voir(src, pdf) {
  if (ouvert || !src || /^data:/.test(src)) return false;
  const d = document.createElement('dialog'), x = document.createElement('button'), p = document.createElement('p'); d.className = 'zo'; d.setAttribute('aria-label', pt ? 'Imagem' : 'Image');
  x.type = 'button'; x.setAttribute('aria-label', T.f); x.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  const fin = () => { if (!ouvert) return; ouvert = null; dernier = Date.now(); d.close(); d.remove(); }; x.onclick = fin; d.addEventListener('cancel', e => { e.preventDefault(); fin(); }); d.append(x);
  if (pdf) { const a = document.createElement('a'); a.href = src; a.target = '_blank'; a.rel = 'noopener'; a.textContent = T.p; d.append(a); }
  else {
    const im = document.createElement('img'); im.alt = ''; im.draggable = false; im.src = src; p.textContent = T.a; im.onerror = () => { p.textContent = T.e; p.style.opacity = 1; }; d.append(im, p); setTimeout(() => { if (p.textContent === T.a) p.style.opacity = 0; }, 2500);
    // zoom : z = taille, (a, b) = déplacement
    let z = 1, a = 0, b = 0, der = 0; const P = new Map(), pose = () => { const w = d.clientWidth, h = d.clientHeight; a = Math.min(0, Math.max(w - w * z, a)); b = Math.min(0, Math.max(h - h * z, b)); im.style.transform = `translate(${a}px,${b}px) scale(${z})`; };
    const vers = (n, x, y) => { n = Math.min(6, Math.max(1, n)); a = x - (x - a) * n / z; b = y - (y - b) * n / z; z = n; pose(); };
    im.onpointerdown = e => { P.set(e.pointerId, [e.clientX, e.clientY, e.clientX, e.clientY]); try { im.setPointerCapture(e.pointerId); } catch { /* sans capture */ } };
    im.onpointermove = e => { const q = P.get(e.pointerId); if (!q) return; const av = [...P.values()].map(v => v.slice(0, 2)); q[0] = e.clientX; q[1] = e.clientY; const ap = [...P.values()];
      if (ap.length === 1) { a += ap[0][0] - av[0][0]; b += ap[0][1] - av[0][1]; pose(); }
      else { const D = v => Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) || 1, mx = (ap[0][0] + ap[1][0]) / 2, my = (ap[0][1] + ap[1][1]) / 2; a += mx - (av[0][0] + av[1][0]) / 2; b += my - (av[0][1] + av[1][1]) / 2; vers(z * D(ap) / D(av), mx, my); } };
    const leve = e => { const q = P.get(e.pointerId), seul = P.size === 1; P.delete(e.pointerId); if (e.type === 'pointerup' && q && seul && Math.hypot(q[0] - q[2], q[1] - q[3]) < 10) { if (Date.now() - der < 320) { vers(z > 1 ? 1 : 2.5, q[0], q[1]); der = 0; } else der = Date.now(); } };
    im.onpointerup = im.onpointercancel = leve; d.addEventListener('wheel', e => { e.preventDefault(); vers(z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); }, { passive: false });
  }
  document.body.append(d); ouvert = d; d.showModal(); x.blur(); return true;
}
// ce qu'il y a à montrer sous le doigt
const cible = t => { const z = t.closest?.('.item,.lin,.shot,.ph2,.car,.mp,.ah2,.phA'); if (!z || t.closest('button.ok2,.addph,.fl')) return null;
  const pdf = z.querySelector('[data-z]'); if (pdf) return { s: pdf.dataset.z, pdf: true };
  let im = t.closest('img') || (z.matches('.ph2,.car') ? (c => c && c.children[Math.round(c.scrollLeft / Math.max(1, c.clientWidth))])(z.matches('.car') ? z : z.querySelector('.car')) : z.querySelector('img')); return im?.tagName === 'IMG' && im.src ? { s: im.currentSrc || im.src } : null; };
let app = null;
const stop = () => { if (app) { clearTimeout(app.t); app = null; } };
document.addEventListener('pointerdown', e => { stop(); if (ouvert || !e.isPrimary || e.button) return; const c = cible(e.target); if (!c) return; app = { x: e.clientX, y: e.clientY, t: setTimeout(() => { app = null; if (voir(c.s, c.pdf)) { dernier = Date.now(); navigator.vibrate?.(15); } }, 420) }; }, true);
document.addEventListener('pointermove', e => { if (app && Math.hypot(e.clientX - app.x, e.clientY - app.y) > 10) stop(); }, true);
for (const n of ['pointerup', 'pointercancel', 'scroll']) document.addEventListener(n, e => { if (ouvert && n === 'pointerup' && !ouvert.contains(e.target)) dernier = Date.now(); stop(); }, true);
document.addEventListener('contextmenu', e => { if (e.pointerType !== 'mouse' && cible(e.target)) e.preventDefault(); });
// après un appui long, le relâchement ne doit ni ouvrir la fiche ni la galerie ; un simple toucher sur la miniature l'ouvre en grand
document.addEventListener('click', e => {
  if (Date.now() - dernier < 500 && !ouvert?.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  const v = e.target.closest?.('.item img,.item [data-z],.mini,.voir,.phA img'); if (!v) return; const c = v.matches('.voir') ? { s: v.href, pdf: v.dataset.pdf === '1' } : cible(v);
  if (c && voir(c.s, c.pdf)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
window.voirImage = voir;
})();

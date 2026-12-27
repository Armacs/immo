/* Relie l'app à la base Supabase : connexion, données, photos, verrou Face ID.
   La clé ci-dessous est publique par nature : sans la connexion du propriétaire, elle ne donne accès à rien. */
(() => {
'use strict';
const URL0 = 'https://idttjormmcrlectveikt.supabase.co', CLE = 'sb_publishable_dC5h26hNNW2BGryFcvniDA_Q9_cPXEG';
const lire = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const ecrire = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* plein ou privé */ } };
const COLS = ['projets', 'factures', 'prets', 'notes', 'photos', 'ibans', 'planning', 'reglages', 'depenses', 'annonces', 'contacts', 'documents'];
const err = (code, fr) => Object.assign(new Error(code), { code, ...(fr ? { fr } : {}) });

/* ---- réseau ---- */
async function appel(url, o = {}, ms = 20000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...o, signal: c.signal, cache: 'no-store' }); } catch { throw err('unavailable'); } finally { clearTimeout(t); }
}

/* ---- session ---- */
let S = lire('immo.session', null), attente = null, pret = null;
const prete = new Promise(r => { pret = r; });
function garder(j) { S = { a: j.access_token, r: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, uid: j.user?.id || S?.uid, mail: j.user?.email || S?.mail }; ecrire('immo.session', S); }
async function auth(chemin, corps) {
  const r = await appel(URL0 + '/auth/v1/' + chemin, { method: 'POST', headers: { apikey: CLE, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(err(j.error_code || j.code || 'refuse'), { status: r.status });
  return j;
}
function jeton() {
  if (!S) return Promise.reject(err('revoked'));
  if (S.exp - 60000 > Date.now()) return Promise.resolve(S.a);
  return attente ??= (async () => {
    try { garder(await auth('token?grant_type=refresh_token', { refresh_token: S.r })); return S.a; }
    catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { S = null; ecrire('immo.session', null); montrerConnexion('Ta connexion a expiré. Entre à nouveau ton mot de passe.'); throw err('revoked'); } throw err('unavailable'); }
    finally { attente = null; }
  })();
}
async function api(chemin, o = {}, ms) {
  for (let i = 0; ; i++) {
    const t = await jeton(), r = await appel(URL0 + chemin, { ...o, headers: { apikey: CLE, Authorization: 'Bearer ' + t, ...o.headers } }, ms);
    if (r.status === 401 && !i && S) { S.exp = 0; continue; }
    if (!r.ok) { const j = await r.clone().json().catch(() => ({})); throw Object.assign(err(r.status === 404 ? 'not_found' : /quota|exceed/i.test(j.message || '') ? 'quota_exceeded' : 'unavailable'), { status: r.status }); }
    return r;
  }
}

/* ---- données : copie en mémoire, relue régulièrement ---- */
const M = new Map(COLS.map(c => [c, new Map()])), ecoutes = new Map(COLS.map(c => [c, new Set()])), vus = new Map();
const Cp = { dl: new Map(), liste: [] }; let cpVu = '';
let frais = false, complet = false, gen = 0, enCours = 0, lecture = null;
const fige = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(fige); } return o; };
const cliche = c => { const m = { fromCache: !frais, hasPendingWrites: enCours > 0 }; return { docs: [...M.get(c)].map(([id, d]) => ({ id, exists: true, data: () => d, metadata: m })), size: M.get(c).size, empty: !M.get(c).size, metadata: m, complet: frais || complet }; };
const dire = c => { vus.set(c, JSON.stringify([frais, [...M.get(c)]])); for (const f of ecoutes.get(c)) f(cliche(c)); };
const copie = () => { if (S && (frais || complet)) ecrire('immo.copie', { uid: S.uid, d: Object.fromEntries(COLS.map(c => [c, [...M.get(c)]])), cpt2: [[...Cp.dl], Cp.liste] }); };
{ const k = lire('immo.copie', null); if (k && S && k.uid === S.uid) { complet = true; if (k.cpt2) { Cp.dl = new Map(k.cpt2[0]); Cp.liste = k.cpt2[1]; } for (const c of COLS) for (const [id, d] of k.d[c] || []) M.get(c).set(id, fige(d)); } }
async function tout(ch) { const L = []; for (let o = 0; ; o += 1000) { const j = await (await api(`${ch}&limit=1000&offset=${o}`)).json(); L.push(...j); if (j.length < 1000) return L; } }
const lireCpt = () => api('/rest/v1/comptable?select=id,email,expire,actif_le&order=place').then(r => r.json());
function charger() {
  return lecture ??= (async () => {
    try {
      for (;;) {
        const g = gen, L = await tout('/rest/v1/docs?select=col,id,data&order=col,id');
        if (g !== gen || enCours) { await new Promise(r => setTimeout(r, 300)); continue; } // une écriture est passée entre-temps : relire
        const [dl, ac] = await Promise.all([tout('/rest/v1/telecharges?select=photo,quand,comptable&order=photo,comptable'), lireCpt()]).catch(() => []); // un souci côté comptables ne bloque jamais les projets
        if (dl) Cp.dl = new Map(); if (dl) for (const x of dl) Cp.dl.has(x.photo) ? Cp.dl.get(x.photo).push(x) : Cp.dl.set(x.photo, [x]); if (ac) Cp.liste = ac;
        const N = new Map(COLS.map(c => [c, new Map()])); for (const x of L) N.get(x.col)?.set(x.id, fige(x.data));
        frais = true; for (const c of COLS) { M.set(c, N.get(c)); if (JSON.stringify([true, [...N.get(c)]]) !== vus.get(c)) dire(c); }
        copie(); signerTout(); { const v = JSON.stringify([[...Cp.dl], Cp.liste]); if (v !== cpVu) { cpVu = v; window.immo.surCompta?.(); } } return;
      }
    } finally { lecture = null; }
  })();
}
const relire = () => { if (S && !document.hidden) charger().catch(() => {}); };
setInterval(relire, 30000); addEventListener('online', relire); document.addEventListener('visibilitychange', relire);
const files = new Map(); // une écriture à la fois par élément
const serie = (k, fn) => { const p = (files.get(k) || Promise.resolve()).catch(() => {}).then(async () => { enCours++; gen++; try { return await fn(); } finally { enCours--; gen++; } }); files.set(k, p); p.catch(() => {}).finally(() => { if (files.get(k) === p) files.delete(k); }); return p; };
const db = {
  doc(p) {
    const [c, id] = p.split('/'), poser = async d => { const o = JSON.parse(JSON.stringify(d)); await api('/rest/v1/docs?on_conflict=user_id,col,id', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ col: c, id, data: o }) }); M.get(c).set(id, fige(o)); copie(); dire(c); };
    return {
      set: d => serie(p, () => poser(d)),
      update: d => serie(p, () => { const a = M.get(c).get(id); if (!a) throw err('invalid_argument'); return poser({ ...a, ...d }); }),
      delete: () => serie(p, async () => { await api(`/rest/v1/docs?col=eq.${c}&id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }); M.get(c).delete(id); copie(); dire(c); }),
    };
  },
  collection: c => ({
    async get() { await charger(); return cliche(c); },
    onSnapshot(f) { ecoutes.get(c).add(f); queueMicrotask(() => { if (frais || complet) f(cliche(c)); }); return () => ecoutes.get(c).delete(f); },
  }),
};

/* ---- photos : espace privé, adresses signées valables 7 jours ---- */
const SEM = 7 * 864e5, VIDE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
let adr = new Map(), aSigner = new Set(), absentes = new Set(), minu = 0;
{ const k = lire('immo.photos', null); if (k && S && k.uid === S.uid) adr = new Map(k.a); }
const bon = id => { const a = adr.get(id); return a && a[1] - 2 * 864e5 > Date.now() ? a[0] : null; };
async function signer() {
  minu = 0; const L = [...aSigner].slice(0, 200); L.forEach(i => aSigner.delete(i)); if (!L.length || !S) return;
  try {
    const j = await (await api('/storage/v1/object/sign/photos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: SEM / 1000, paths: L.map(i => S.uid + '/' + i) }) })).json();
    j.forEach((x, k) => { const u = x.signedURL || x.signedUrl; if (u) adr.set(L[k], [URL0 + '/storage/v1' + u, Date.now() + SEM]); else absentes.add(L[k]); });
    ecrire('immo.photos', { uid: S.uid, a: [...adr].filter(([, a]) => a[0].startsWith('https:')) }); window.claude.surPhotos?.();
  } catch { L.forEach(i => aSigner.add(i)); minu ||= setTimeout(signer, 8000); }
  if (aSigner.size) minu ||= setTimeout(signer, 50);
}
const demander = id => { if (!bon(id) && !absentes.has(id)) { aSigner.add(id); minu ||= setTimeout(signer, 20); } };
function signerTout() { for (const c of ['projets', 'factures', 'photos', 'depenses', 'annonces', 'documents']) for (const d of M.get(c).values()) for (const x of [d.photo, d.comp]) if (/^[\w-]+$/.test(x || '')) demander(x); }
window.ph = id => { demander(id); return bon(id) || adr.get(id)?.[0] || VIDE; };
window.phLire = id => api(`/storage/v1/object/authenticated/photos/${S.uid}/${id}`, {}, 60000).catch(e => ({ ok: false, status: e.status || 0 }));
const assets = {
  async upload(b) {
    const id = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
    await api(`/storage/v1/object/photos/${S.uid}/${id}`, { method: 'POST', headers: { 'Content-Type': b.type || 'image/jpeg', 'cache-control': 'max-age=31536000' }, body: b }, 120000);
    adr.set(id, [URL.createObjectURL(b), Date.now() + 3 * 864e5]); return { id, url: window.ph(id), sizeBytes: b.size, contentType: b.type };
  },
  async delete(id) { try { await api(`/storage/v1/object/photos/${S.uid}/${id}`, { method: 'DELETE' }); } catch (e) { if (e.status !== 400 && e.status !== 404) throw e; } adr.delete(id); return { deleted: true }; },
  async list() { const L = []; for (let o = 0; ; o += 1000) { const j = await (await api('/storage/v1/object/list/photos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: S.uid, limit: 1000, offset: o }) })).json(); L.push(...j); if (j.length < 1000) break; } return { assets: L.map(x => ({ id: x.name })) }; },
};

/* ---- écrans : connexion, verrou, enregistrement d'un fichier ---- */
const el = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild; };
const MAISON = '<svg class="ecL" viewBox="0 0 100 100" aria-hidden="true"><path d="M56 9 90 37Q94 41 94 47V86Q94 94 86 94H71Q66 94 66 89V70Q66 62 58 62H42Q34 62 34 70V89Q34 94 29 94H14Q6 94 6 86V47Q6 41 10 37L44 9Q50 4 56 9Z" fill="none" stroke="currentColor" stroke-width="10" stroke-linejoin="round"/></svg>';
document.head.append(el(`<style>.ec form>.btn.acc::before{display:none}dialog.ec::after{display:none!important}dialog.ec{width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;border-radius:0}.ec{position:fixed;inset:0;z-index:2147483000;background:#0f1011;color:#f3f3f4;overflow-y:auto;display:grid;place-items:center;padding:24px 24px max(24px,env(safe-area-inset-bottom))}.ec>div{width:100%;max-width:380px;display:grid;gap:14px;text-align:center}.ecL{width:76px;margin:0 auto 4px}.ec h1{font-size:26px;font-weight:600}.ec p{color:#a3a7ae}.ec form{padding:0;display:grid;gap:12px;zoom:1}.ec .ecE{color:#ff7070}.ec .btn.acc{background:#24272c!important;border:1px solid #50555d!important;color:#f3f3f4!important;box-shadow:none!important}.ec .btn.acc:active{background:#33363c!important}.ec .btn:focus-visible{outline-color:#8d939c!important}.ec button.lien{color:#a3a7ae;min-height:44px}.ecP{display:flex;justify-content:center;gap:20px;margin:6px 0 4px}.ecP i{width:17px;height:17px;border:2px solid #7b8089;border-radius:50%}.ecP i.on{background:#f3f3f4;border-color:#f3f3f4}.ecP.non{animation:ecN .35s}@keyframes ecN{25%{transform:translateX(-10px)}50%{transform:translateX(10px)}75%{transform:translateX(-6px)}}@media(prefers-reduced-motion:reduce){.ecP.non{animation:none}}.ecK{display:grid;grid-template-columns:repeat(3,76px);justify-content:center;gap:14px 22px;margin:8px 0}.ec .ecK button{width:76px;height:76px;padding:0;border:1px solid #3d4148;border-radius:50%;background:#1b1d20;color:#f3f3f4;font-size:28px;font-weight:500;display:grid;place-items:center;touch-action:manipulation;user-select:none;-webkit-user-select:none}.ec .ecK button:active{background:#3a3e45}.ec .ecK button.nu{border-color:transparent;background:none}.ec>div.k{gap:10px}.k .ecL{width:58px}.ec h1.cache{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.ec .ecL:has(+.cache){width:84px;margin-bottom:26px}.k .ecS+.ecP{margin-top:10px}</style>`));
let ecran = null, creer = false;
const dessus = () => { document.body.append(ecran); ecran.addEventListener('cancel', e => e.preventDefault()); ecran.showModal(); }; // au-dessus de tout, même d'une fiche ouverte
const ferme = () => { ecran?.remove(); ecran = null; };
function montrerConnexion(mot) {
  if (ecran?.dataset.k === 'c') return; ferme();
  ecran = el(`<dialog class="ec" data-k="c" aria-label="Connexion"><div>${MAISON}<h1 class="cache">ACS INOVA</h1><p id="ecT">Chargement…</p><form novalidate hidden><input id="ecM" name="username" type="email" autocomplete="username" placeholder="E-mail" aria-label="E-mail" autocapitalize="none" autocorrect="off"><input id="ecP" name="password" type="password" placeholder="Mot de passe" aria-label="Mot de passe"><p class="ecE" role="alert" hidden></p><button class="btn acc"></button></form></div></dialog>`);
  dessus();
  const q = s => ecran.querySelector(s), f = q('form'), T = q('#ecT'), E = q('.ecE'), B = q('button'), dit = t => { E.textContent = t || ''; E.hidden = !t; };
  const mode = c => { creer = c; f.hidden = false; T.textContent = mot || (c ? 'Crée ton compte. Il n\'y en aura qu\'un seul : le tien.' : 'Connecte-toi pour retrouver tes projets.'); B.textContent = c ? 'Créer mon compte' : 'Se connecter'; q('#ecP').autocomplete = c ? 'new-password' : 'current-password'; q('#ecP').placeholder = c ? 'Mot de passe (8 caractères minimum)' : 'Mot de passe'; };
  const chercher = async () => { try { const r = await appel(URL0 + '/functions/v1/creer-compte', { headers: { apikey: CLE } }); const j = await r.json(); if (typeof j.existe !== 'boolean') throw 0; mode(!j.existe); } catch { if (!ecran) return; mode(false); } };
  mot || lire('immo.connu', false) ? mode(false) : chercher();
  f.onsubmit = async e => {
    e.preventDefault(); if (B.disabled) return; const email = q('#ecM').value.trim(), mdp = q('#ecP').value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return dit('Entre ton e-mail.'); if (!mdp || creer && mdp.length < 8) return dit(creer ? 'Choisis un mot de passe d\'au moins 8 caractères.' : 'Entre ton mot de passe.');
    dit(''); B.disabled = true; const t = B.textContent; B.textContent = 'Un instant…';
    try {
      if (creer) { const r = await appel(URL0 + '/functions/v1/creer-compte', { method: 'POST', headers: { apikey: CLE, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, mdp }) }), j = await r.json().catch(() => ({}));
        if (!r.ok) { if (j.erreur === 'existe') { mot = ''; mode(false); throw { m: 'Un compte existe déjà. Connecte-toi.' }; } throw { m: j.erreur === 'mdp' ? 'Ce mot de passe est trop simple. Choisis-en un plus long.' : j.erreur === 'email' ? 'Cet e-mail n\'est pas valide.' : 'Le compte n\'a pas pu être créé. Réessaie.' }; } mode(false); }
      const j = await auth('token?grant_type=password', { email, password: mdp }), avant = lire('immo.copie', null);
      if (avant && avant.uid !== j.user.id) { ecrire('immo.copie', null); ecrire('immo.photos', null); adr.clear(); complet = false; for (const c of COLS) M.get(c).clear(); }
      { const x = await appel(URL0 + '/rest/v1/rpc/compta_proprio', { method: 'POST', headers: { apikey: CLE, Authorization: 'Bearer ' + j.access_token, 'Content-Type': 'application/json' }, body: '{}' }); if (x.ok && /[0-9a-f-]{30}/.test(await x.text())) { location.href = 'comptable.html'; return; } }
      garder(j); ecrire('immo.connu', true); mot = ''; ferme(); pret(); charger().catch(() => {});
    } catch (x) { dit(x.m || (x.code === 'unavailable' ? 'Pas de connexion. Vérifie ton réseau.' : x.status === 429 ? 'Trop d\'essais. Attends quelques minutes.' : 'E-mail ou mot de passe incorrect.')); } finally { if (B.isConnected) { B.disabled = false; B.textContent = creer ? 'Créer mon compte' : 'Se connecter'; } }
  };
}
/* clavier à 4 chiffres : fini(code) rend un message d'erreur, ou rien quand c'est bon */
function clavier(k, titre, sous, lien, fini, surLien) {
  ecran = el(`<dialog class="ec" data-k="${k}" aria-label="${titre}"><div class="k">${MAISON}<h1${k==='v'?' class="cache"':''}>${titre}</h1><p class="ecS">${sous}</p><div class="ecP" role="img" aria-label="0 chiffre sur 4"><i></i><i></i><i></i><i></i></div><p class="ecE" role="alert" style="min-height:1.5em"></p><div class="ecK">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-n="${n}">${n}</button>`).join('')}<span></span><button type="button" data-n="0">0</button><button type="button" class="nu" data-n="x" aria-label="Effacer"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7zM12 9.500l5 5M17 9.500l-5 5"/></svg></button></div><button class="lien" type="button">${lien}</button></div></dialog>`);
  dessus(); document.activeElement?.blur(); const d = ecran, pts = d.querySelector('.ecP'), E = d.querySelector('.ecE'); let v = '', pris = false;
  const pose = () => { [...pts.children].forEach((p, i) => p.classList.toggle('on', i < v.length)); pts.setAttribute('aria-label', v.length + ' chiffre' + (v.length > 1 ? 's' : '') + ' sur 4'); };
  const touche = async n => { if (pris) return; if (n === 'x') { v = v.slice(0, -1); return pose(); } E.textContent = ''; v += n; pose(); if (v.length < 4) return;
    pris = true; const c = v; await new Promise(o => setTimeout(o, 120)); const t = await fini(c, d); v = ''; pris = false; if (!d.isConnected) return; pose(); if (t) { E.textContent = t; pts.classList.remove('non'); void pts.offsetWidth; pts.classList.add('non'); } };
  d.querySelector('.ecK').onclick = e => { const n = e.target.closest('button')?.dataset.n; if (n) touche(n); };
  d.addEventListener('keydown', e => { if (/^\d$/.test(e.key)) touche(e.key); else if (e.key === 'Backspace') touche('x'); }); d.querySelector('.lien').onclick = surLien;
}
const brouille = async (c, sel) => b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deb(sel), iterations: 200000 }, await crypto.subtle.importKey('raw', new TextEncoder().encode(c), 'PBKDF2', false, ['deriveBits']), 256));
/* verrou : Face ID ou code, cache l'écran de ce téléphone */
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))), deb = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), alea = () => crypto.getRandomValues(new Uint8Array(32));
let cle = lire('immo.faceid', null), code = lire('immo.code', null), sorti = 0, ouvre = false;
async function verifier() {
  if (ouvre) return; ouvre = true;
  try { const c = await navigator.credentials.get({ publicKey: { challenge: alea(), userVerification: 'required', timeout: 60000, allowCredentials: [{ type: 'public-key', id: deb(cle), transports: ['internal'] }] } }); if (c && ecran?.dataset.k === 'v') { ferme(); sorti = 0; vu(); relire(); } }
  catch { /* annulé ou non reconnu : l'écran reste, le bouton permet de réessayer */ } finally { ouvre = false; }
}
function verrou(auto) {
  if (!(cle || code) || !S || ecran) return;
  if (code) return clavier('v', 'ACS INOVA', 'Entre ton code', 'Code oublié ?', async c => { // cinq erreurs : il faut le mot de passe
    if (await brouille(c, code.s) === code.h) { code.n = 0; ecrire('immo.code', code); ferme(); sorti = 0; vu(); relire(); return; }
    code.n = (code.n || 0) + 1; ecrire('immo.code', code); if (code.n >= 5) { quitter(false); return 'Trop d\'essais. Connecte-toi avec ton mot de passe.'; } const r = 5 - code.n; return `Mauvais code. Encore ${r} essai${r > 1 ? 's' : ''}.`; }, () => { ferme(); quitter(false); });
  ecran = el(`<dialog class="ec" data-k="v" aria-label="App verrouillée"><div>${MAISON}<h1 class="cache">ACS INOVA</h1><p>App verrouillée</p><button class="btn acc" type="button">Ouvrir avec Face ID</button><button class="lien" type="button">Utiliser le mot de passe</button></div></dialog>`);
  dessus(); const [a, b] = ecran.querySelectorAll('button'); a.onclick = verifier; b.onclick = () => { ferme(); quitter(false); }; document.activeElement?.blur(); if (auto) verifier();
}
// l'app reste ouverte 2 minutes après la dernière utilisation, même si on la ferme entre-temps
const DELAI = 120000, vu = () => ecrire('immo.vu', Date.now()), recent = () => { const d = Date.now() - lire('immo.vu', 0); return d >= 0 && d < DELAI; };
const libre = () => (cle || code) && S && !ecran;
document.addEventListener('visibilitychange', () => { if (!libre()) return; if (document.hidden) { if (!sorti) { sorti = 1; vu(); } } else if (sorti) { sorti = 0; recent() ? vu() : verrou(true); } });
addEventListener('pagehide', () => { if (libre() && !sorti) { sorti = 1; vu(); } });
addEventListener('pageshow', e => { if (e.persisted && libre() && sorti) { sorti = 0; recent() ? vu() : verrou(true); } });
setInterval(() => { if (libre() && !sorti && !document.hidden) recent() ? vu() : verrou(true); }, 5000);
function quitter(tout) { const r = S?.a; S = null; ecrire('immo.session', null); ecrire('immo.faceid', null); ecrire('immo.code', null); ecrire('immo.vu', null); cle = code = null; if (tout) { ecrire('immo.notifs', null); if (peutN()) aboN().then(a => a?.unsubscribe()).catch(() => {}); ecrire('immo.copie', null); ecrire('immo.photos', null); try { caches.delete('immo-fond').catch(() => {}); } catch { /* pas de cache */ } if (r) appel(URL0 + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: CLE, Authorization: 'Bearer ' + r } }).catch(() => {}); return setTimeout(() => location.reload(), 300); } location.reload(); }
async function fnC(o, ou = 'comptable') { const t = await jeton(), r = await appel(URL0 + '/functions/v1/' + ou, { method: 'POST', headers: { apikey: CLE, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(o) }), j = await r.json().catch(() => ({})); if (!r.ok) throw err(j.erreur || 'unavailable'); return j; }
/* notifications : l'autorisation se demande au toucher, l'abonnement est gardé sur le serveur */
let cleN = null; const peutN = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, aboN = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
const cleNotif = async () => cleN ??= (await fnC({ action: 'cle' }, 'notifs')).cle, octets = s => deb(s.replace(/-/g, '+').replace(/_/g, '/'));
const gardeAbo = a => { const j = a.toJSON(); return fnC({ action: 'abonner', endpoint: a.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, 'notifs'); };
const Nt = {
  async etat() { if (!peutN()) return 'non'; if (Notification.permission === 'denied') return 'refus'; if (Notification.permission !== 'granted') return 'off'; const a = await Promise.race([aboN(), new Promise(o => setTimeout(o, 3000))]); return a && lire('immo.notifs', '') === a.endpoint ? 'on' : 'off'; },
  prepare: async () => { if (peutN()) await cleNotif(); },
  async activer() { if (!peutN()) throw err('non'); const p = await Notification.requestPermission(); if (p !== 'granted') throw err('refus'); const k = await cleNotif(), r = (await navigator.serviceWorker.ready).pushManager; let a = await r.getSubscription(); if (a) { await a.unsubscribe().catch(() => {}); } a = await r.subscribe({ userVisibleOnly: true, applicationServerKey: octets(k) }); await gardeAbo(a); ecrire('immo.notifs', a.endpoint); },
  async couper() { const a = await aboN(); ecrire('immo.notifs', null); if (a) { const e = a.endpoint; await a.unsubscribe().catch(() => {}); await fnC({ action: 'retirer', endpoint: e }, 'notifs'); } },
  async essai() { const a = await aboN(); if (!a) throw err('absent'); await fnC({ action: 'essai', endpoint: a.endpoint }, 'notifs'); },
};
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { const h = e.data?.aller; if (typeof h === 'string' && /^#[\w-]{0,40}$/.test(h)) location.hash = h; });
window.immo = {
  compta: Cp, relire, jeton,
  async inviter(email) { const j = await fnC({ action: 'inviter', email }); try { Cp.liste = await lireCpt(); copie(); window.immo.surCompta?.(); } catch { /* relu plus tard */ } return new URL('comptable.html#' + j.jeton, location.href).href; },
  async retirer(id) { await fnC({ action: 'retirer', id }); Cp.liste = Cp.liste.filter(c => c.id !== id); copie(); window.immo.surCompta?.(); },
  apercu: url => fnC({ url }, 'apercu'),
  notifs: Nt,
  // le serveur vérifie le mot de passe actuel, puis on se reconnecte aussitôt avec le nouveau
  async changer(quoi, v, mdp) { const e = quoi === 'email', av = S?.mail; await fnC(e ? { action: 'email', email: v, mdp } : { action: 'mdp', nouveau: v, mdp }, 'compte'); if (e && S) { S.mail = v; ecrire('immo.session', S); } try { garder(await auth('token?grant_type=password', { email: e ? v : av, password: e ? mdp : v })); } catch { /* la session en cours continue */ } },
  mail: () => S?.mail || '', verrouille: () => code ? 'code' : cle ? 'face' : 'non', quitter: () => quitter(true),
  possible: async () => { try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } },
  // choisir un code : deux fois le même, rend false si on annule
  nouveauCode: () => new Promise(ok => { let un = null; const sous = t => { ecran.querySelector('.ecS').textContent = t; };
    clavier('n', 'Ton code', 'Choisis 4 chiffres', 'Annuler', async c => { if (un === null) { un = c; sous('Tape-le une deuxième fois'); return; } if (c !== un) { un = null; sous('Choisis 4 chiffres'); return 'Les deux codes sont différents. Recommence.'; }
      const s = b64(alea()); code = { s, h: await brouille(c, s), n: 0 }; ecrire('immo.code', code); cle = null; ecrire('immo.faceid', null); vu(); ferme(); ok(true); }, () => { ferme(); ok(false); }); }),
  async verrouiller(oui) {
    if (!oui) { cle = code = null; ecrire('immo.faceid', null); ecrire('immo.code', null); return; }
    const c = await navigator.credentials.create({ publicKey: { challenge: alea(), rp: { name: 'Immo' }, user: { id: new TextEncoder().encode(S.uid), name: S.mail || 'Immo', displayName: 'Immo' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
    cle = b64(c.rawId); ecrire('immo.faceid', cle); code = null; ecrire('immo.code', null); vu();
  },
};
/* enregistrer un fichier : la feuille de partage de l'iPhone demande un toucher juste avant */
const downloads = { save: ({ filename, data }) => new Promise((ok, non) => {
  const f = new File([data], filename, { type: 'application/zip' }), d = el(`<div class="ec" role="dialog" aria-modal="true" aria-label="Fichier prêt"><div>${MAISON}<h1>Fichier prêt</h1><p>Choisis ensuite « Enregistrer dans Fichiers ».</p><button class="btn acc" type="button">Enregistrer le fichier</button><button class="lien" type="button">Annuler</button></div></div>`), [a, b] = d.querySelectorAll('button'), hote = document.querySelector('dialog[open]') || document.body;
  hote.append(d); const fin = fn => { d.remove(); fn(); };
  b.onclick = () => fin(() => non(err('declined')));
  a.onclick = async () => { try { if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }); else { const l = document.createElement('a'), u = URL.createObjectURL(f); l.href = u; l.download = filename; l.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); } fin(() => ok({ status: 'saved' })); } catch (e) { if (e?.name !== 'AbortError') fin(() => non(err('unavailable'))); } };
}) };

window.claude = { use: async n => { await prete; return { db, assets, downloads }[n] ?? null; } };
document.addEventListener('DOMContentLoaded', () => { if (S) { pret(); if (!recent()) verrou(true); charger().catch(() => {}); } else montrerConnexion(); });
if ('serviceWorker' in navigator && isSecureContext) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();

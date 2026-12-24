/* Página do contabilista: vê e descarrega os documentos, mais nada. As permissões são verificadas na base de dados. */
(() => {
'use strict';
const URL0 = 'https://idttjormmcrlectveikt.supabase.co', CLE = 'sb_publishable_dC5h26hNNW2BGryFcvniDA_Q9_cPXEG', K = 'immo.cpt', m = document.getElementById('m');
const lire = () => { try { return JSON.parse(localStorage.getItem(K)); } catch { return null; } }, gravar = v => { try { v ? localStorage.setItem(K, JSON.stringify(v)) : localStorage.removeItem(K); } catch { /* privado */ } };
// cria elementos sem HTML em texto, para nada do conteúdo ser interpretado
const e = (t, p, ...f) => { const x = document.createElement(t); for (const [k, v] of Object.entries(p || {})) if (v == null || v === false) continue; else if (k.startsWith('on')) x[k] = v; else if (k === 'class') x.className = v; else x.setAttribute(k, v === true ? '' : v); x.append(...f.flat().filter(a => a != null && a !== false)); return x; };
const VOIR = new URLSearchParams(location.search).get('voir'), HOTE = (() => { try { return VOIR && window.parent !== window ? window.parent.immo : null; } catch { return null; } })(); // le propriétaire regarde, sans rien marquer
let S = VOIR ? null : lire(), L = [], pedido = null, soNovos = false, mes = '', ocupado = false, U = new Map(), P = new Map(), Uh = 0;

async function rede(u, o = {}, ms = 25000) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { return await fetch(u, { ...o, signal: c.signal, cache: 'no-store' }); } catch { throw { rede: true }; } finally { clearTimeout(t); } }
const post = (u, b, h) => rede(URL0 + u, { method: 'POST', headers: { apikey: CLE, 'Content-Type': 'application/json', ...h }, body: JSON.stringify(b) });
async function sessao(tipo, b) { const r = await post('/auth/v1/token?grant_type=' + tipo, b), j = await r.json().catch(() => ({})); if (!r.ok) throw { s: r.status }; S = { a: j.access_token, r: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, mail: j.user?.email }; gravar(S); }
const chave = () => HOTE ? HOTE.jeton().then(a => { S = { a, exp: Infinity }; }) : S.exp - 60000 > Date.now() ? Promise.resolve() : pedido ??= sessao('refresh_token', { refresh_token: S.r }).catch(x => { if (x.s >= 400 && x.s < 500 && x.s !== 429) { sair(); throw { fim: true }; } throw { rede: true }; }).finally(() => { pedido = null; });
async function api(u, b) { for (let i = 0; ; i++) { await chave(); const h = { apikey: CLE, Authorization: 'Bearer ' + S.a }, r = b ? await post(u, b, h) : await rede(URL0 + u, { headers: h }, 90000); if (r.status === 401 && !i) { S.exp = 0; continue; } if (!r.ok) throw { s: r.status }; return r; } }
function sair() { if (VOIR) return; S = null; gravar(null); L = []; U.clear(); entrar(); }

/* entrada e primeiro acesso */
function ecra(titulo, texto, campos, botao, enviar, extra) {
  const er = e('p', { class: 'err', role: 'alert', hidden: true }), b = e('button', { class: 'acc' }, botao);
  const f = e('form', { novalidate: true, onsubmit: async v => { v.preventDefault(); if (b.disabled) return; er.hidden = true; b.disabled = true; b.textContent = 'Um momento…'; try { await enviar(); } catch (x) { er.textContent = typeof x === 'string' ? x : x?.rede ? 'Sem ligação. Verifique a Internet.' : 'Algo correu mal. Tente de novo.'; er.hidden = false; } finally { b.disabled = false; b.textContent = botao; } } }, e('img', { src: 'icone-192.png', alt: '' }), e('h1', {}, titulo), e('p', { class: 'dim' }, texto), ...campos, er, campos.length ? b : null, extra);
  m.replaceChildren(e('div', { class: 'ec' }, f));
}
function entrar() {
  const M = e('input', { type: 'email', name: 'username', autocomplete: 'username', placeholder: 'E-mail', 'aria-label': 'E-mail' }), P = e('input', { type: 'password', name: 'password', autocomplete: 'current-password', placeholder: 'Palavra-passe', 'aria-label': 'Palavra-passe' });
  ecra('ACS INOVA', 'Documentos para a contabilidade', [M, P], 'Entrar', async () => {
    if (!M.value.trim() || !P.value) throw 'Escreva o e-mail e a palavra-passe.';
    try { await sessao('password', { email: M.value.trim(), password: P.value }); } catch (x) { throw x.rede ? x : x.s === 429 ? 'Demasiadas tentativas. Espere uns minutos.' : 'E-mail ou palavra-passe incorretos.'; }
    if (!/[0-9a-f-]{30}/.test(await (await api('/rest/v1/rpc/compta_proprio', {})).text())) { sair(); throw 'Esta conta não tem acesso a esta página.'; } abrir();
  }, e('p', { class: 'dim' }, 'Esqueceu-se da palavra-passe? Peça um novo link à ACS INOVA.'));
}
async function convite(j) {
  const fn = b => post('/functions/v1/comptable', b); let r, d;
  try { r = await fn({ action: 'voir', jeton: j }); d = await r.json(); } catch { return ecra('Sem ligação', 'Verifique a Internet e abra o link de novo.', [], ''); }
  if (!r.ok) return ecra('Link inválido', 'Este link já foi usado ou expirou. Peça um novo link à ACS INOVA.', [], '', null, e('button', { type: 'button', onclick: () => { history.replaceState(null, '', location.pathname); entrar(); } }, 'Já tenho acesso'));
  const M = e('input', { type: 'email', name: 'username', autocomplete: 'username', value: d.email, readonly: true, 'aria-label': 'E-mail' }), P = e('input', { type: 'password', name: 'password', autocomplete: 'new-password', placeholder: 'Nova palavra-passe (mínimo 8 caracteres)', 'aria-label': 'Nova palavra-passe' });
  ecra('Bem-vindo', 'Escolha uma palavra-passe para aceder aos documentos da ACS INOVA.', [M, P], 'Criar acesso', async () => {
    if (P.value.length < 8) throw 'A palavra-passe precisa de pelo menos 8 caracteres.';
    const a = await fn({ action: 'accepter', jeton: j, mdp: P.value }), k = await a.json().catch(() => ({})); if (!a.ok) throw k.erreur === 'mdp' ? 'Palavra-passe demasiado simples. Escolha outra.' : k.erreur === 'lien' ? 'Este link já foi usado ou expirou.' : 'Algo correu mal. Tente de novo.';
    history.replaceState(null, '', location.pathname); await sessao('password', { email: d.email, password: P.value }); abrir();
  });
}

/* documentos */
const DEP = { ess: 'Combustível', res: 'Restaurante', aut: 'Outras despesas' }, eur = c => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(c / 100), dia = d => d ? new Date(+d).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const iso = d => { const x = new Date(+d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const grupo = x => x.genre === 'depenses' ? 'Despesas: ' + (DEP[x.cat] || DEP.aut) : x.projet || 'Sem obra', nome = x => x.note || (x.genre === 'depenses' ? DEP[x.cat] || 'Despesa' : 'Fatura'), novo = x => !x.telecharge;
const limpo = t => String(t || '').normalize('NFC').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/^\.+|[. ]+$/g, '') || 'Documento';
const EXT = { 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
async function buscar(x) { const r = await api(`/storage/v1/object/authenticated/photos/${x.dossier}/${x.photo}`), b = await r.blob(); if (!b.size) throw {}; return { b, n: `${x.date_ms ? iso(x.date_ms) : 'sem data'} ${limpo(nome(x))}${+x.montant ? ' ' + (x.montant / 100).toFixed(2) : ''}.${EXT[b.type] || 'jpg'}` }; }
const guardar = (b, n) => { const u = URL.createObjectURL(b), a = e('a', { href: u, download: n }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 120000); };
// marcar antes de abrir o download: no iPhone, abrir um download corta os pedidos em curso. O que falhar fica guardado e é enviado depois
const PK = 'immo.cpt.marcar', porMarcar = () => { try { return JSON.parse(localStorage.getItem(PK)) || []; } catch { return []; } }, guardarPM = v => { try { v.length ? localStorage.setItem(PK, JSON.stringify(v)) : localStorage.removeItem(PK); } catch { /* privado */ } };
async function enviarMarcas() { const p = porMarcar(); if (!p.length) return; await api('/rest/v1/rpc/compta_marquer', { photos: p }); guardarPM(porMarcar().filter(x => !p.includes(x))); }
async function marcar(xs) { guardarPM([...new Set([...porMarcar(), ...xs.map(x => x.photo)])]); for (let i = 0; i < 2; i++) try { await enviarMarcas(); break; } catch (z) { if (z?.fim) throw z; } const t = new Date().toISOString(); xs.forEach(x => { x.telecharge ||= t; }); }
async function carregar() { if (Date.now() - Uh > 36e6) { U.clear(); P.clear(); Uh = Date.now(); } if (!HOTE) await enviarMarcas().catch(() => {}); L = await (await (HOTE ? api('/rest/v1/rpc/compta_apercu', { qui: VOIR }) : api('/rest/v1/rpc/compta_liste', {}))).json(); const f = L.filter(x => !U.has(x.photo) && !P.has(x.photo)); for (let i = 0; i < f.length; i += 200) { const g = f.slice(i, i + 200), j = await (await api('/storage/v1/object/sign/photos', { expiresIn: 43200, paths: g.map(x => x.dossier + '/' + x.photo) })).json(); j.forEach((s, k) => { const u = s.signedURL || s.signedUrl; if (u) (g[k].pdf ? P : U).set(g[k].photo, URL0 + '/storage/v1' + u); }); } }
async function abrir() { m.replaceChildren(e('p', { class: 'dim' }, 'A carregar…')); try { await carregar(); desenhar(); } catch (x) { if (x?.fim) return; m.replaceChildren(e('p', { class: 'err' }, 'Não foi possível carregar os documentos.'), e('button', { onclick: abrir, style: 'margin-top:12px' }, 'Tentar de novo')); } }

const CRC = new Uint32Array(256).map((_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xEDB88320 ^ (i >>> 1) : i >>> 1; return i; }), crc = u => { let c = -1; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zip(F) { const d = new Date(), h = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), j = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), out = [], cen = []; let o = 0, tc = 0;
  for (const { n, u } of F) { const nb = new TextEncoder().encode(n), k = crc(u), t = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)); t.setUint32(0, 0x04034b50, true); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true);
    for (const [v, b] of [[t, 4], [c, 6]]) { v.setUint16(b, 20, true); v.setUint16(b + 2, 0x800, true); v.setUint16(b + 6, h, true); v.setUint16(b + 8, j, true); v.setUint32(b + 10, k, true); v.setUint32(b + 14, u.length, true); v.setUint32(b + 18, u.length, true); v.setUint16(b + 22, nb.length, true); }
    c.setUint32(42, o, true); out.push(t.buffer, nb, u); cen.push(c.buffer, nb); o += 30 + nb.length + u.length; tc += 46 + nb.length; }
  const x = new DataView(new ArrayBuffer(22)); x.setUint32(0, 0x06054b50, true); x.setUint16(8, F.length, true); x.setUint16(10, F.length, true); x.setUint32(12, tc, true); x.setUint32(16, o, true); return new Blob([...out, ...cen, x.buffer], { type: 'application/zip' }); }
const csv = xs => { const c = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }; return '\ufeff' + [['Data', 'Obra ou despesa', 'Fornecedor', 'Valor (EUR)', 'Ficheiro'], ...xs].map(l => l.map(c).join(';')).join('\r\n'); };
let aviso = '';
async function um(x, b) { if (ocupado || HOTE) return; ocupado = true; b.disabled = true; b.textContent = 'A descarregar…'; aviso = ''; let fim; try { const f = await buscar(x); await marcar([x]); fim = () => guardar(f.b, limpo(grupo(x)) + ' ' + f.n); } catch (z) { if (z?.fim) return; aviso = 'O download falhou. Tente de novo.'; } finally { ocupado = false; } if (S) desenhar(); if (fim) setTimeout(fim, 60); }
async function varios(xs, b) { if (ocupado || HOTE) return; ocupado = true; aviso = ''; document.querySelectorAll('button').forEach(q => { q.disabled = true; }); let falhas = 0, i = 0; const fins = [];
  try { for (let p = 0; p < xs.length; p += 120) { const F = [], ok = [], li = [], vus = new Set(); for (const x of xs.slice(p, p + 120)) { b.textContent = `${++i} de ${xs.length}…`; try { const f = await buscar(x), g = x.genre === 'depenses' ? 'Despesas/' + limpo(DEP[x.cat] || DEP.aut) : limpo(grupo(x)); let n = g + '/' + f.n, k = 2; while (vus.has(n)) n = g + '/' + f.n.replace(/(\.\w+)$/, ` (${k++})$1`); vus.add(n); F.push({ n, u: new Uint8Array(await f.b.arrayBuffer()) }); ok.push(x); li.push([x.date_ms ? iso(x.date_ms) : '', grupo(x), nome(x), +x.montant ? (x.montant / 100).toFixed(2).replace('.', ',') : '', n]); } catch (z) { if (z?.fim) return; falhas++; } }
    if (!F.length) continue; F.unshift({ n: 'Lista.csv', u: new TextEncoder().encode(csv(li)) }); await marcar(ok); fins.push([zip(F), `ACS INOVA documentos ${iso(Date.now())}${xs.length > 120 ? ' parte ' + (p / 120 + 1) : ''}.zip`]); } } catch (z) { if (z?.fim) return; falhas ||= 1; } finally { ocupado = false; }
  if (falhas) aviso = `${falhas} documento(s) não foram descarregados. Continuam a vermelho: tente de novo.`; if (S) desenhar(); fins.forEach((f, k) => setTimeout(() => guardar(...f), 60 + k * 1500)); }

function desenhar() {
  const N = L.filter(novo), meses = [...new Set(L.filter(x => x.date_ms).map(x => iso(x.date_ms).slice(0, 7)))].sort().reverse(); if (mes && !meses.includes(mes)) mes = '';
  const V = L.filter(x => (!soNovos || novo(x)) && (!mes || x.date_ms && iso(x.date_ms).startsWith(mes))), G = new Map(); for (const x of V) { const g = grupo(x); G.has(g) || G.set(g, []); G.get(g).push(x); }
  const doc = (n, a = 'documento') => n + ' ' + a + (n === 1 ? '' : 's'), nm = k => { const t = new Date(k + '-15').toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
  const b = N.length ? e('button', { class: 'acc' }, `Descarregar os novos (${N.length})`) : null; if (b) b.onclick = () => varios(N, b);
  const t = V.length && !soNovos ? e('button', {}, `Descarregar esta lista (${V.length})`) : null; if (t) t.onclick = () => varios(V, t);
  setTimeout(() => { if (HOTE) document.querySelectorAll('.lin button,.topo button,.filtros button:not([aria-pressed]),header .nu').forEach(q => { q.disabled = true; }); }, 0);
  m.replaceChildren(...[e('header', {}, e('span', { class: 'logo' }, e('img', { src: 'logo-acs.png', alt: '' })), e('div', {}, e('h1', { class: 'cadre' }, 'ACS INOVA'), e('p', { class: 'dim' }, 'Documentos para a contabilidade')), e('button', { class: 'nu', onclick: () => { const a = S?.a; if (a) rede(URL0 + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: CLE, Authorization: 'Bearer ' + a } }).catch(() => {}); sair(); } }, 'Sair')),
    e('div', { class: 'topo' + (N.length ? ' new' : '') }, e('div', {}, e('b', {}, N.length ? doc(N.length) + (N.length === 1 ? ' novo' : ' novos') : 'Está tudo descarregado'), e('p', { class: 'dim' }, N.length ? 'A vermelho: ainda não descarregado. A verde: já descarregado.' : doc(L.length) + ' no total')), b),
    aviso ? e('p', { class: 'err', role: 'alert', style: 'margin-bottom:12px' }, aviso) : null,
    e('div', { class: 'filtros' }, ...[[false, `Todos (${L.length})`], [true, `Novos (${N.length})`]].map(([v, x]) => e('button', { 'aria-pressed': String(soNovos === v), onclick: () => { soNovos = v; desenhar(); } }, x)), e('select', { 'aria-label': 'Mês', onchange: v => { mes = v.target.value; desenhar(); } }, e('option', { value: '' }, 'Todos os meses'), ...meses.map(k => e('option', { value: k, selected: k === mes }, nm(k)))), t),
    ...[...G].sort((a, c) => a[0].startsWith('Despesas') - c[0].startsWith('Despesas') || a[0].localeCompare(c[0])).map(([g, xs]) => { const s = xs.reduce((q, x) => q + +x.montant, 0); return e('section', {}, e('div', { class: 'cab' }, e('h2', {}, g), s ? e('span', { class: 'val dim' }, eur(s)) : null), ...xs.map(x => { const d = e('button', {}, novo(x) ? 'Descarregar' : 'Descarregar de novo'); d.onclick = () => um(x, d); const u = U.get(x.photo);
      return e('div', { class: 'lin' + (novo(x) ? '' : ' ok') }, u ? e('a', { class: 'mini', href: u, target: '_blank', rel: 'noopener', 'aria-label': 'Ver ' + nome(x) }, e('img', { src: u, alt: '', loading: 'lazy' })) : x.pdf ? e('button', { type: 'button', class: 'mini', 'data-z': P.get(x.photo) || '', 'aria-label': 'Ver ' + nome(x) }, 'PDF') : e('span', { class: 'mini' }, '—'), e('div', { class: 'txt' }, e('b', {}, nome(x)), e('span', { class: 'dim' }, dia(x.date_ms)), e('div', { class: 'est' }, novo(x) ? 'Novo' : 'Descarregado em ' + dia(Date.parse(x.telecharge)))), +x.montant ? e('span', { class: 'val' }, eur(x.montant)) : null, d); })); }),
    !V.length ? e('p', { class: 'dim', style: 'text-align:center;padding:36px 0' }, L.length ? 'Nenhum documento aqui.' : 'Ainda não há documentos.') : null].filter(Boolean));
}
const reler = () => { if (S && L.length !== undefined && !document.hidden && !ocupado && m.querySelector('.topo') && document.activeElement?.tagName !== 'SELECT') carregar().then(() => { if (!ocupado && S) desenhar(); }).catch(() => {}); };
setInterval(reler, 60000); document.addEventListener('visibilitychange', reler);
addEventListener('hashchange', () => { if (/^#[0-9a-f]{64}$/.test(location.hash)) location.reload(); });
const j = location.hash.slice(1); if (/^[0-9a-f]{64}$/.test(j)) { S = null; gravar(null); convite(j); } else if (VOIR) { if (HOTE) { S = { a: '', exp: 0 }; abrir(); } else location.replace('comptable.html'); } else S ? abrir() : entrar();
})();

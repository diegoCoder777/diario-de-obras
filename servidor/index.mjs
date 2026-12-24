// API do Diário de obras (Neon Functions). Tela -> esta função -> regras em banco.sql.
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
const E = process.env, sha = x => createHash('sha256').update(x).digest('hex'), hm = (k, s) => createHmac('sha256', k).update(s).digest();
const SQL = E.SQL_URL || `https://${new URL(E.DATABASE_URL).hostname.replace(/^[^.]+/, 'api')}/sql`;
const falha = (c, s = 400) => Object.assign(Error(c), { c, s });

async function q(query, ...params) {
  const r = await fetch(SQL, { method: 'POST', headers: { 'Neon-Connection-String': E.DATABASE_URL }, body: JSON.stringify({ query, params }) }), j = await r.json();
  if (r.ok) return j.rows;
  if (j.code === 'P0001') throw falha(j.message, { sessao: 401, permissao: 403, conflito: 409, travado: 409 }[j.message] || 400);
  if (/^(23|22)/.test(j.code)) throw falha(j.code === '23505' ? 'login' : 'formato');
  throw Error(j.message);
}
const um = async (f, ...p) => (await q(`select ${f}(${p.map((_, i) => '$' + (i + 1))}) x`, ...p))[0].x;
const js = o => JSON.stringify(o ?? {});

const kdf = (s, sal) => new Promise((ok, no) => scrypt(s.normalize('NFKC'), sal, 32, { N: 32768, r: 8, p: 1, maxmem: 1e8 }, (e, k) => e ? no(e) : ok(k)));
const embaralhar = async s => { const sal = randomBytes(16); return sal.toString('hex') + ':' + (await kdf(s, sal)).toString('hex'); };
const confere = async (s, g) => { const [a, b] = (g || '00'.repeat(16) + ':' + '00'.repeat(32)).split(':'); return timingSafeEqual(await kdf(s, Buffer.from(a, 'hex')), Buffer.from(b, 'hex')) && !!g; };
const senhaBoa = (s, l) => { if (typeof s !== 'string' || s.length < 8 || s.length > 200 || s.toLowerCase() === l || /^(.)\1+$|^(12345678|senha123|password)/i.test(s)) throw falha('senhafraca'); };
const novo = () => randomBytes(24).toString('hex');
async function abrir(uid) { const t = novo(); await q('insert into sessoes(token, usuario_id) values ($1, $2)', sha(t), uid); return t; }
async function freio(...ch) { // no máximo 8 erros por login e 40 por endereço em 15 minutos
  const r = await q(`select chave, count(*)::int n from tentativas where chave in ($1, $2) and em > now() - interval '15 minutes' group by 1`, ...ch);
  if (r.some(x => x.n >= (x.chave === ch[0] ? 8 : 40))) throw falha('espera', 429);
}
const errou = (...ch) => q(`with x as (delete from tentativas where em < now() - interval '1 day') insert into tentativas(chave) values ($1), ($2)`, ...ch);

async function s3(method, chave, body) {
  const u = new URL(`${E.AWS_ENDPOINT_URL_S3.replace(/\/$/, '')}/fotos/${chave}`), d = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), esc = [d.slice(0, 8), E.AWS_REGION, 's3', 'aws4_request'];
  const h = { host: u.host, 'x-amz-content-sha256': sha(body || ''), 'x-amz-date': d }, sh = Object.keys(h).join(';');
  const can = [method, u.pathname, '', ...Object.entries(h).map(x => x.join(':')), '', sh, h['x-amz-content-sha256']].join('\n');
  const sig = hm(esc.reduce(hm, 'AWS4' + E.AWS_SECRET_ACCESS_KEY), ['AWS4-HMAC-SHA256', d, esc.join('/'), sha(can)].join('\n')).toString('hex');
  delete h.host; h.authorization = `AWS4-HMAC-SHA256 Credential=${E.AWS_ACCESS_KEY_ID}/${esc.join('/')}, SignedHeaders=${sh}, Signature=${sig}`;
  if (body) h['content-type'] = 'image/jpeg';
  return fetch(u, { method, body, headers: h });
}

const LIVRE = {
  async entrar({ login, senha }, ip) {
    const l = String(login || '').trim().toLowerCase().slice(0, 80), ch = ['l:' + l, 'i:' + ip]; await freio(...ch);
    const [u] = await q('select id, senha, ativo from usuarios where login = $1', l);
    if (!await confere(String(senha || '').slice(0, 200), u?.senha) || !u.ativo) { await errou(...ch); throw falha('entrada', 401); }
    return { token: await abrir(u.id) };
  },
  async convite({ codigo }, ip) { const ch = ['c:' + ip, 'i:' + ip]; await freio(...ch); try { return await um('ver_convite', sha(String(codigo))); } catch (e) { await errou(...ch); throw e; } },
  async aceitar({ codigo, login, nome, senha }) {
    const l = String(login || '').trim().toLowerCase(); senhaBoa(senha, l); await um('ver_convite', sha(String(codigo)));
    const t = novo(); await um('aceitar_convite', sha(String(codigo)), l, String(nome || ''), await embaralhar(senha), sha(t)); return { token: t };
  }
};
const LOGADO = {
  sincronizar: (t, b) => um('sincronizar', t, b.desde || null, b.chave || null),
  async salvarRdo(t, b) {
    const r = await um('salvar_rdo', t, b.obra, b.data, js(b.dados), b.versao | 0);
    for (const f of await um('sobras', r.id)) await s3('DELETE', f).catch(() => {});
    return r;
  },
  mudarRdo: (t, b) => um('mudar_rdo', t, b.id, b.acao, b.motivo || '', b.img || '', b.versao | 0),
  apagarRdo: (t, b) => um('apagar_rdo', t, b.id),
  salvarObra: (t, b) => um('salvar_obra', t, b.id, js(b.dados), b.versao | 0),
  apagarObra: (t, b) => um('apagar_obra', t, b.id),
  salvarEmpresa: (t, b) => um('salvar_empresa', t, js(b.dados)),
  equipe: t => um('equipe', t),
  async salvarPessoa(t, b) { const c = b.convidar || !b.id ? novo() : null, u = await um('salvar_pessoa', t, b.id || null, js(b.dados), c && sha(c)); return { ...u, convite: c }; },
  async trocarSenha(t, b) {
    const u = (await q('select (x).id, (x).login, (x).senha from (select eu($1) x) y', t))[0], ch = ['l:' + u.login, 's:' + u.id]; await freio(...ch);
    if (!await confere(String(b.atual || ''), u.senha)) { await errou(...ch); throw falha('entrada'); }
    senhaBoa(b.nova, u.login); await q('with x as (delete from sessoes where usuario_id = $1 and token <> $3) update usuarios set senha = $2 where id = $1', u.id, await embaralhar(b.nova), t); return { ok: true };
  },
  async sair(t) { await q('delete from sessoes where token = $1', t); return { ok: true }; }
};

export default {
  async fetch(req) {
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT', 'access-control-max-age': '86400', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    const out = (o, status = 200) => Response.json(o, { status, headers: H });
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
      const u = new URL(req.url), foto = u.pathname.match(/^\/foto\/([a-z0-9]{6,40})$/)?.[1], a = req.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{48})$/)?.[1], t = a && sha(a);
      if (foto) {
        if (!t) throw falha('sessao', 401);
        if (req.method === 'PUT') {
          const rdo = u.searchParams.get('rdo'); if (Number(req.headers.get('content-length')) > 3e6) throw falha('grande', 413);
          const b = Buffer.from(await req.arrayBuffer()); if (b.length > 3e6) throw falha('grande', 413); if (b.length < 100 || b.readUIntBE(0, 3) !== 0xffd8ff) throw falha('formato');
          if ((await um('foto_enviar', t, foto, rdo, b.length, 'false')).ja) return out({ ok: true });
          const r = await s3('PUT', foto, b); if (!r.ok) throw Error('s3 ' + r.status + ' ' + (await r.text()).slice(0, 300));
          return out(await um('foto_enviar', t, foto, rdo, b.length, 'true'));
        }
        await um('foto_ver', t, foto); const r = await s3('GET', foto); if (!r.ok) throw falha('foto', 404);
        return new Response(r.body, { headers: { ...H, 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000' } });
      }
      if (req.method !== 'POST') return out({ servico: 'diario-de-obras', versao: 1 });
      const tx = await req.text(); if (tx.length > 5e5) throw falha('grande', 413);
      let b; try { b = JSON.parse(tx); } catch { throw falha('formato'); }
      if (Object.hasOwn(LIVRE, b.op)) return out(await LIVRE[b.op](b, req.headers.get('x-forwarded-for')?.split(',').at(-1).trim() || '-'));
      if (!Object.hasOwn(LOGADO, b.op)) throw falha('formato'); if (!t) throw falha('sessao', 401);
      return out(await LOGADO[b.op](t, b));
    } catch (e) { if (!e.c) console.error(e.stack || e); return out({ erro: e.c || 'servidor' }, e.c ? e.s : 500); }
  }
};

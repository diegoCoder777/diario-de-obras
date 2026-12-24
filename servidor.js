/* Ligação com o servidor: entrada, sincronização e uso sem internet.
   O aparelho guarda uma cópia (IndexedDB). Rascunho e foto são gravados primeiro aqui e enviados assim que houver conexão.
   Quem pode fazer o quê é decidido no servidor; a tela só esconde o que a pessoa não usa. */
const Srv = {
  ativo: !!window.DIARIO_API && !window.claude, url: String(window.DIARIO_API || '').replace(/\/*$/, '/'),
  token: '', eu: null, b: null, cursor: null, chave: null, online: true, outra: new Map(), curso: new Map(), ultimoUso: Date.now(),

  async api(op, corpo = {}) {
    let r; try { r = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json', ...(this.token && { authorization: 'Bearer ' + this.token }) }, body: JSON.stringify({ op, ...corpo }) }); }
    catch { this.rede(false); throw { code: 'rede' }; }
    const j = await r.json().catch(() => ({ erro: 'servidor' })); this.rede(true);
    if (r.ok) return j;
    if (j.erro === 'sessao' && this.token) this.cair();
    throw { code: j.erro || 'servidor' };
  },
  rede(on) { if (this.online !== on) { this.online = on; this.chip(); } },
  pendentes: () => [...Dados.rdos.values()].filter(r => r.pend).length,
  chip() { const e = document.getElementById('rede'), n = this.pendentes(); if (!e) return; e.hidden = !this.token || (this.online && !n); e.textContent = this.online ? 'Enviando…' : n ? `Sem internet, ${n} para enviar` : 'Sem internet'; },

  async abrir() {
    this.b = await guarda(); this.token = this.ler('token');
    try { this.eu = JSON.parse(this.ler('eu')); } catch { this.eu = null; }
    addEventListener('online', () => this.sincronizar()); addEventListener('offline', () => this.rede(false));
    document.addEventListener('visibilitychange', () => document.hidden || this.sincronizar());
    for (const x of ['pointerdown', 'keydown']) addEventListener(x, () => { const parado = Date.now() - this.ultimoUso > 6e5; this.ultimoUso = Date.now(); if (parado) this.sincronizar(); }, true);
    setInterval(() => document.hidden || Date.now() - this.ultimoUso > 6e5 || this.sincronizar(), 30000); // parado há 10 min: deixa o banco dormir
    if (this.token && this.eu) await this.carregar(); else { this.token = ''; Dados.pronto = true; }
    Dados.aoMudar(); if (this.token) this.sincronizar();
  },
  ler(k) { try { return localStorage.getItem('do-' + k) || ''; } catch { return ''; } },
  por(k, v) { try { v ? localStorage.setItem('do-' + k, v) : localStorage.removeItem('do-' + k); } catch { } },
  async carregar() {
    for (const c of COLS) Dados[c] = new Map((await this.b.tudo(c)).map(o => [o.id, o]));
    const m = await this.b.um('meta', 'sinc'); this.cursor = m?.cursor || null; this.chave = m?.chave || null;
    Dados.pronto = !!m; this.papel();
  },
  papel() { Dados.escreve = !!this.eu && this.eu.papel !== 'cliente'; Dados.enviaFoto = Dados.escreve; },

  async entrou(token) {
    const antes = this.ler('dono'); this.token = token; this.por('token', token);
    const s = await this.api('sincronizar'); this.eu = s.usuario; this.por('eu', JSON.stringify(s.usuario));
    if (antes && antes !== s.usuario.id) await this.b.limpar(); // outra pessoa no mesmo aparelho não herda nada
    this.por('dono', s.usuario.id); await this.carregar(); this.papel(); await this.aplicar(s); Dados.pronto = true; this.empurrarTudo();
  },
  cair() { this.token = ''; this.eu = null; this.por('token'); this.por('eu'); Dados.pronto = true; for (const c of COLS) Dados[c] = new Map(); this.chip(); Dados.aoMudar(); },
  async sair() { this.api('sair').catch(() => {}); await this.b.limpar(); this.por('dono'); for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); this.cursor = this.chave = null; this.cair(); },

  sincronizar() {
    if (!this.token) return Promise.resolve(); if (this.sinc) return this.sinc;
    return this.sinc = (async () => {
      try { await this.aplicar(await this.api('sincronizar', { desde: this.cursor, chave: this.chave })); }
      catch (e) { if (e.code !== 'rede' && e.code !== 'sessao') console.warn(e); if (!Dados.pronto) { Dados.erro = e.code === 'rede' ? 'lento' : 'falha'; Dados.aoMudar(); } }
      finally { this.sinc = null; } this.empurrarTudo();
    })();
  },
  async aplicar(s) {
    let mexeu = s.completo || !Dados.pronto; const papelAntes = this.eu?.papel;
    this.eu = s.usuario; this.por('eu', JSON.stringify(s.usuario)); this.papel(); if (papelAntes !== s.usuario.papel) mexeu = true;
    if (s.completo) {
      const vem = new Set(s.obras.map(o => o.id)), rv = new Set(s.rdos.map(r => r.id));
      for (const id of [...Dados.obras.keys()]) if (!vem.has(id)) await this.solta('obras', id);
      for (const r of [...Dados.rdos.values()]) if (!vem.has(r.obraId) || (!rv.has(r.id) && !r.pend && !r.novo)) await this.solta('rdos', r.id);
    }
    if (s.empresa) { const e = { ...s.empresa, id: 'empresa' }; if (JSON.stringify(e) !== JSON.stringify(Dados.config.get('empresa'))) { await this.poe('config', e); mexeu = true; } }
    for (const o of s.obras) {
      if (o.apagado) { if (Dados.obras.has(o.id)) { mexeu = true; await this.solta('obras', o.id); for (const r of [...Dados.rdos.values()]) if (r.obraId === o.id) await this.solta('rdos', r.id); } }
      else if ((Dados.obras.get(o.id)?.versao || 0) < o.versao) { await this.poe('obras', o); mexeu = true; }
    }
    for (const r of s.rdos) {
      const l = Dados.rdos.get(r.id);
      if (r.apagado) { if (l && !l.pend && !l.novo) { await this.solta('rdos', r.id); mexeu = true; } continue; }
      if (l && !l.novo && (l.versao || 0) >= r.versao) continue;
      if (l && (l.pend || l.novo || this.digitando?.(r.id))) { this.outra.set(r.id, r); continue; } // decide quando for enviar
      await this.poe('rdos', r); mexeu = true; this.chegou?.(r);
    }
    this.cursor = s.agora; this.chave = s.chave; await this.b.por('meta', { id: 'sinc', cursor: s.agora, chave: s.chave }); Dados.pronto = true; Dados.erro = '';
    if (mexeu) Dados.aoMudar();
  },
  async poe(c, o) { Dados[c].set(o.id, o); await this.b.por(c, o); }, async solta(c, id) { Dados[c].delete(id); await this.b.tirar(c, id); },

  /* Rascunho: grava no aparelho e tenta enviar. Resposta: 'enviado' ou 'local' (sem internet). */
  async gravarRdo(o) {
    const l = Dados.rdos.get(o.id); const r = { ...o, versao: l?.versao || 0, numero: l?.numero ?? o.numero, enviar: o.enviar ?? l?.enviar ?? false, pend: true }; delete r.novo;
    await this.poe('rdos', r); this.chip();
    try { await this.empurrar(o.id); return 'enviado'; } catch (e) { if (e.code === 'rede' || e.code === 'servidor') return 'local'; throw e; } finally { this.chip(); }
  },
  empurrarTudo() { for (const r of Dados.rdos.values()) if (r.pend && !this.curso.has(r.id) && !this.parados.has(r.id)) this.empurrar(r.id).then(() => { this.chip(); Dados.aoMudar(); }, e => { this.chip(); if (e.code !== 'rede' && e.code !== 'sessao') { this.parados.add(r.id); this.conflito?.(r.id, e.code); } }); },
  parados: new Set(),
  empurrar(id) {
    if (this.curso.has(id)) return this.curso.get(id).then(() => Dados.rdos.get(id)?.pend ? this.empurrar(id) : undefined);
    const p = (async () => {
      const r = Dados.rdos.get(id); if (!r?.pend) return;
      const { clima, chuva, ini, fim, efetivo, equip, ativ, ocor, mat, fotos, obs } = r;
      const n = await this.api('salvarRdo', { obra: r.obraId, data: r.data, versao: r.versao || 0, dados: { clima, chuva, ini, fim, efetivo, equip, ativ, ocor, mat, fotos, obs } });
      let a = Dados.rdos.get(id); await this.poe('rdos', { ...a, versao: n.versao, numero: n.numero, autor: n.autor, hist: n.hist }); // guarda a versão antes das fotos
      for (const f of fotos) {
        const g = await this.b.um('fotos', f.id); if (!g?.pend) continue;
        let x; try { x = await fetch(`${this.url}foto/${f.id}?rdo=${encodeURIComponent(id)}`, { method: 'PUT', headers: { authorization: 'Bearer ' + this.token }, body: g.blob }); } catch { this.rede(false); throw { code: 'rede' }; }
        if (!x.ok) throw { code: (await x.json().catch(() => ({}))).erro || 'servidor' };
        await this.b.por('fotos', { ...g, pend: false });
      }
      a = Dados.rdos.get(id);
      const igual = ['clima', 'chuva', 'ini', 'fim', 'efetivo', 'equip', 'ativ', 'ocor', 'mat', 'fotos', 'obs'].every(k => JSON.stringify(a[k]) === JSON.stringify(r[k]));
      if (!igual) return; // mudou durante o envio: continua pendente e vai de novo
      if (a.enviar) await this.poe('rdos', await this.api('mudarRdo', { id, acao: 'enviar', versao: a.versao }));
      else await this.poe('rdos', { ...a, pend: false });
    })().finally(() => this.curso.delete(id));
    this.curso.set(id, p); return p.then(() => Dados.rdos.get(id)?.pend ? this.empurrar(id) : undefined);
  },
  async mudar(r, acao, motivo, img) { const n = await this.api('mudarRdo', { id: r.id, acao, motivo, img, versao: r.versao }); await this.poe('rdos', n); return n; },
  async gravar(col, o) {
    if (col === 'rdos') return this.gravarRdo(o);
    if (col === 'obras') { const { id, versao, ...dados } = o; return this.poe('obras', await this.api('salvarObra', { id, versao: versao || 0, dados })); }
    return this.poe('config', { ...(await this.api('salvarEmpresa', { dados: o })), id: 'empresa' });
  },
  async apagar(col, id) {
    if (col === 'rdos') { const r = Dados.rdos.get(id); if (r?.versao) await this.api('apagarRdo', { id }); return this.solta('rdos', id); }
    await this.api('apagarObra', { id }); await this.solta('obras', id); for (const r of [...Dados.rdos.values()]) if (r.obraId === id) await this.solta('rdos', r.id);
  },
  async novaFoto(blob) { const id = novoId('f'); await this.b.por('fotos', { id, blob, pend: true }); return id; },
  async urlFoto(id) {
    if (urls.has(id)) return urls.get(id); let g = await this.b.um('fotos', id);
    if (!g) { const r = await fetch(this.url + 'foto/' + id, { headers: { authorization: 'Bearer ' + this.token } }); if (!r.ok) return ''; g = { id, blob: await r.blob(), pend: false }; await this.b.por('fotos', g); }
    urls.set(id, URL.createObjectURL(g.blob)); return urls.get(id);
  }
};
async function guarda() {
  const p = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), T = [...COLS, 'fotos', 'meta'];
  try {
    const ab = indexedDB.open('diario-servidor', 1); ab.onupgradeneeded = () => T.forEach(c => ab.result.createObjectStore(c, { keyPath: 'id' }));
    const b = await p(ab), t = (c, m) => b.transaction(c, m).objectStore(c); navigator.storage?.persist?.().catch(() => {});
    return { tudo: c => p(t(c, 'readonly').getAll()), um: (c, id) => p(t(c, 'readonly').get(id)), por: (c, o) => p(t(c, 'readwrite').put(o)), tirar: (c, id) => p(t(c, 'readwrite').delete(id)), limpar: () => Promise.all(T.map(c => p(t(c, 'readwrite').clear()))) };
  } catch { const m = {}, g = c => m[c] ??= new Map(); return { tudo: async c => [...g(c).values()], um: async (c, id) => g(c).get(id), por: async (c, o) => void g(c).set(o.id, o), tirar: async (c, id) => void g(c).delete(id), limpar: async () => T.forEach(c => g(c).clear()) }; }
}
if (Srv.ativo) Object.assign(Dados, {
  modo: 'servidor', motor: { um: async (c, id) => Dados[c].get(id) || null }, abrir: () => Srv.abrir(), gravar: (c, o) => Srv.gravar(c, o), apagar: (c, id) => Srv.apagar(c, id),
  novaFoto: b => Srv.novaFoto(b), urlFoto: id => Srv.urlFoto(id).catch(() => ''), apagarFoto: async id => { const g = await Srv.b.um('fotos', id); if (g?.pend) await Srv.b.tirar('fotos', id); }
});
/* O que cada perfil vê na tela. Sem servidor, quem escreve pode tudo. */
const PAPEIS = { gestor: 'Gestor', engenheiro: 'Engenheiro', encarregado: 'Encarregado', cliente: 'Cliente' };
const papelEm = (...l) => Srv.ativo ? l.includes(Srv.eu?.papel) : Dados.escreve;
const pode = { criarObra: () => papelEm('gestor'), editarObra: () => papelEm('gestor', 'engenheiro'), aprovar: () => papelEm('gestor', 'engenheiro'), empresa: () => papelEm('gestor'), excluirRdo: r => papelEm('gestor') || !(r.hist || []).length };
const ERROS = { rede: 'Sem internet. Tente de novo quando a conexão voltar.', permissao: 'Seu perfil não permite fazer isso.', conflito: 'Outra pessoa alterou isso agora há pouco. Os dados foram atualizados, confira e tente de novo.', travado: 'Este relatório já foi enviado e está travado.', entrada: 'Login ou senha incorretos.', espera: 'Muitas tentativas. Aguarde 15 minutos.', convite: 'Este link já foi usado ou venceu. Peça outro ao gestor.', login: 'Esse login já existe. Escolha outro.', senhafraca: 'Use uma senha com pelo menos 8 caracteres, diferente do login.', formato: 'Confira os campos preenchidos.', ultimogestor: 'O diário precisa de pelo menos um gestor ativo.', fotos: 'Ainda há fotos sendo enviadas. Aguarde um instante e envie de novo.', data: 'A data está fora do período da obra.', grande: 'O conteúdo é grande demais.', motivo: 'Escreva o motivo.', incompleto: 'Informe o clima e uma atividade ou ocorrência.', servidor: 'O servidor não respondeu. Tente de novo em instantes.' };

/* Telas de acesso: entrar, aceitar convite, conta e equipe. Só aparecem quando há servidor (config.js). */
const CENA_PORTA = () => CENA.replace('DIÁRIO EM DIA', 'ENTRADA');
const mostra = f => `<label class="olho"><input type="checkbox" id="${f}-olho" data-olho="${f}">Mostrar senha</label>`;
function telaEntrar() {
  capa.innerHTML = '<h1>Entrar</h1>';
  app.innerHTML = `<div class="corpo gut"><section class="porta"><form id="form-entrar" novalidate><label class="cp">Login<input id="en-login" name="login" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
  <label class="cp">Senha<input id="en-senha" name="senha" type="password" autocomplete="current-password" required></label>${mostra('form-entrar')}<p class="falha" id="en-falha" role="alert"></p><button class="bt pri gr" type="submit" data-a="entrar">Entrar</button>
  <p class="mudo peq">Primeiro acesso ou senha esquecida? Peça um link de convite ao gestor da empresa.</p></form>${CENA_PORTA()}</section></div>`;
}
async function telaConvite(cod) {
  capa.innerHTML = '<h1>Criar acesso</h1>'; app.innerHTML = '<div class="corpo gut"><p class="mudo" id="form-convite">Conferindo o convite…</p></div>';
  let u; try { u = await Srv.api('convite', { codigo: cod }); }
  catch (e) { return app.innerHTML = `<div class="corpo gut"><section class="painel" id="form-convite" style="display:grid;gap:14px;justify-items:start"><h2>Este convite não abriu</h2><p>${ERROS[e.code] || ERROS.servidor}</p><a class="bt" href="#obras">Ir para a entrada</a></section></div>`; }
  app.innerHTML = `<div class="corpo gut"><section class="porta"><form id="form-convite" data-cod="${esc(cod)}" novalidate><p>Você foi convidado como <strong>${esc(PAPEIS[u.papel])}</strong>. ${u.login ? 'Crie uma senha nova para voltar a entrar.' : 'Confira seu nome e escolha como vai entrar.'}</p>${Srv.token ? `<div class="aviso"><span>Este aparelho está na conta de ${esc(Srv.eu.nome)}. Criar este acesso sai dela.</span></div>` : ''}
  ${u.login ? `<label class="cp">Login<input id="co-login" name="login" value="${esc(u.login)}" autocomplete="username" readonly></label>` : `<label class="cp">Nome<input id="co-nome" name="nome" value="${esc(u.nome)}" autocomplete="name" required></label>
  <label class="cp">Login<input id="co-login" name="login" autocomplete="username" autocapitalize="none" spellcheck="false" required minlength="3" pattern="[A-Za-z0-9._@\\-]{3,80}" title="Use letras sem acento, números, ponto, traço ou e-mail"></label><p class="mudo peq">Pode ser seu e-mail ou um nome curto, como joao.silva.</p>`}
  <label class="cp">Senha<input id="co-senha" name="senha" type="password" autocomplete="new-password" required minlength="8"></label><p class="mudo peq">Pelo menos 8 caracteres.</p>${mostra('form-convite')}<p class="falha" id="co-falha" role="alert"></p><button class="bt pri gr" type="submit" data-a="aceitar">Criar acesso</button></form>${CENA_PORTA()}</section></div>`;
}
const cartaoConta = () => `<section class="sec"><header><h2>${esc(Srv.eu.nome)}</h2><span>${esc(PAPEIS[Srv.eu.papel])}</span></header><p class="mudo">Login ${esc(Srv.eu.login)}${Srv.eu.cargo ? `. ${esc(Srv.eu.cargo)}` : ''}</p><div class="acoes"><button class="bt" type="button" data-a="trocarSenha">Trocar senha</button><button class="bt" type="button" data-a="sair">Sair</button></div></section>`;

let GENTE = [];
async function telaEquipe() {
  capa.innerHTML = '<div class="linha"><h1>Equipe</h1><button class="bt pri" type="button" data-a="pessoa">Convidar pessoa</button></div>';
  app.innerHTML = `<div class="corpo gut" id="equipe"><section class="painel"><h2>Pessoas</h2><ul class="gente" id="gente" style="margin-top:12px"><li><span class="mudo">Carregando…</span></li></ul></section>
  <section class="painel"><h2>O que cada perfil faz</h2><div style="overflow-x:auto"><table class="perfis"><thead><tr><th>Perfil</th><th>Obras que vê</th><th>O que pode fazer</th></tr></thead><tbody>
  ${[['Gestor', 'Todas', 'Tudo: obras, equipe, dados da empresa, relatórios e aprovação'], ['Engenheiro', 'As liberadas', 'Editar a obra, preencher, aprovar, devolver e reabrir relatórios'], ['Encarregado', 'As liberadas', 'Preencher relatórios, anexar fotos e enviar para aprovação'], ['Cliente', 'As liberadas', 'Ler e baixar só os relatórios aprovados']].map(l => `<tr><td><strong>${l[0]}</strong></td><td>${l[1]}</td><td>${l[2]}</td></tr>`).join('')}</tbody></table></div></section></div>`;
  listarGente();
}
async function listarGente() {
  try { GENTE = await Srv.api('equipe'); } catch (e) { const g = $('#gente'); if (g) g.innerHTML = `<li><span class="falha">${ERROS[e.code] || ERROS.servidor}</span></li>`; return; }
  const g = $('#gente'); if (!g) return;
  g.innerHTML = GENTE.map(u => `<li class="${u.ativo ? '' : 'fora'}"><div><strong>${esc(u.nome)}</strong><br><span class="mudo">${esc([PAPEIS[u.papel], u.cargo].filter(Boolean).join(', '))}</span></div><div class="ob peq">${!u.ativo ? 'Desativado. ' : u.entrou ? '' : u.convite ? 'Ainda não abriu o convite. ' : 'Convite vencido. '}${u.papel === 'gestor' ? 'Todas as obras' : esc(u.obras.map(id => Dados.obras.get(id)?.nome).filter(Boolean).join(', ') || 'Nenhuma obra liberada')}</div><button class="bt" type="button" data-a="pessoa" data-id="${esc(u.id)}">Editar</button></li>`).join('');
}
async function linkConvite(nome, cod) {
  const link = `${location.origin}${location.pathname}#convite-${cod}`, texto = `${nome.split(' ')[0]}, este é o seu acesso ao diário de obras: ${link}`;
  dialogo(`<h2>Link de acesso de ${esc(nome)}</h2><p>Envie só para essa pessoa. O link serve uma vez e vence em 7 dias.</p><input id="link" readonly value="${esc(link)}" aria-label="Link de acesso"><div class="acoes"><button class="bt pri" type="button" id="copia">Copiar link</button><a class="bt" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(texto)}">Enviar por WhatsApp</a><button class="bt sim" type="button" data-r="nao">Fechar</button></div>`, {
    abre() { $('#copia').onclick = () => navigator.clipboard.writeText(link).then(() => $('#copia').textContent = 'Copiado', () => $('#link').select()); }
  });
}
async function noServidor(r, acao, motivo, img, aviso) {
  try { await Srv.mudar(r, acao, motivo, img); E = null; render(); scrollTo(0, 0); toast(aviso); }
  catch (e) { falhou(e); if (e.code === 'conflito') { await Srv.sincronizar(); render(); } }
}
/* Duas pessoas no mesmo rascunho: ninguém perde o que digitou sem escolher. */
Srv.digitando = id => typeof E !== 'undefined' && E?.id === id && !!tSalvar;
Srv.chegou = r => { if (E?.id === r.id) { E = null; $('#form-rdo')?.removeAttribute('id'); toast(`${r.status === 'rascunho' ? 'Rascunho atualizado' : 'Relatório enviado'} por ${r.autor}`); } };
Srv.conflito = async (id, code) => {
  if (code !== 'conflito' && code !== 'travado') { toast(ERROS[code] || ERROS.servidor); return false; }
  Srv.parados.add(id); if (dlg.open) return false; await Srv.sincronizar();
  let o = Srv.outra.get(id); if (!o) try { o = (await Srv.api('sincronizar')).rdos.find(x => x.id === id); } catch { }
  const minha = Dados.rdos.get(id); if (!o || !minha) { toast(ERROS.conflito); return false; }
  const aberto = o.status === 'rascunho', a = await dialogo(`<h2>${aberto ? 'Duas versões do mesmo dia' : 'Este relatório já foi enviado'}</h2><p>${aberto ? `${esc(o.autor)} também preencheu o relatório de ${dataBr(o.data)}. Escolha qual versão fica.` : `O relatório de ${dataBr(o.data)} foi enviado por ${esc(o.autor)}. O que você digitou depois disso não entrou.`}</p><div class="acoes">${aberto ? '<button class="bt pri" type="button" data-r="minha">Ficar com a minha</button>' : ''}<button class="bt" type="button" data-r="dela">${aberto ? `Usar a de ${esc(o.autor.split(' ')[0])}` : 'Ver o relatório enviado'}</button></div>`);
  if (!a?.op) return false; Srv.outra.delete(id); Srv.parados.delete(id); E = null; $('#form-rdo')?.removeAttribute('id');
  if (a.op === 'dela') await Srv.poe('rdos', o); else { await Srv.poe('rdos', { ...minha, versao: o.versao, numero: o.numero, pend: true }); Srv.empurrarTudo(); }
  Srv.chip(); render(); return a.op === 'minha';
};
const enviarForm = async (b, falhaEm, f) => { const t = b.textContent; b.disabled = true; b.textContent = 'Aguarde…'; $(falhaEm).textContent = ''; try { await f(); } catch (e) { if ($(falhaEm)) $(falhaEm).textContent = ERROS[e.code] || ERROS.servidor; } b.disabled = false; b.textContent = t; };
const ACESSO = {
  entrar(b) { const f = $('#form-entrar'); if (!f.reportValidity()) return; enviarForm(b, '#en-falha', async () => { const { token } = await Srv.api('entrar', Object.fromEntries(new FormData(f))); await Srv.entrou(token); if (rota()[0] === 'convite') ir('obras'); else render(); }); },
  aceitar(b) {
    const f = $('#form-convite'); if (!f.reportValidity()) return;
    enviarForm(b, '#co-falha', async () => { const { token } = await Srv.api('aceitar', { ...Object.fromEntries(new FormData(f)), codigo: f.dataset.cod }); history.replaceState(null, '', '#obras'); f.removeAttribute('id'); await Srv.entrou(token); render(); });
  },
  async sair() {
    const n = Srv.pendentes(); if (n && !await confirma('Sair e perder o que não foi enviado?', `${pl(n, 'rascunho ainda não chegou', 'rascunhos ainda não chegaram')} ao servidor. Se sair agora, isso se perde.`, 'Sair mesmo assim')) return;
    await Srv.sair(); ir('obras');
  },
  async trocarSenha() {
    const a = await dialogo(`<h2>Trocar senha</h2><input type="text" autocomplete="username" value="${esc(Srv.eu.login)}" hidden><label class="cp">Senha atual<input id="ts-atual" name="atual" type="password" autocomplete="current-password" required></label><label class="cp">Senha nova<input id="ts-nova" name="nova" type="password" autocomplete="new-password" required minlength="8"></label><p class="mudo peq">Os outros aparelhos em que você entrou vão pedir a senha nova.</p>${botoes('Trocar senha')}`);
    if (a) try { await Srv.api('trocarSenha', a); toast('Senha trocada'); } catch (e) { falhou(e); }
  },
  async pessoa(b) {
    const u = GENTE.find(x => x.id === b.dataset.id), os = obras();
    const a = await dialogo(`<h2>${u ? 'Editar pessoa' : 'Convidar pessoa'}</h2><label class="cp">Nome<input id="pe-nome" name="nome" required minlength="2" value="${esc(u?.nome)}"></label><label class="cp">Cargo ou CREA<input id="pe-cargo" name="cargo" value="${esc(u?.cargo)}" placeholder="Sai na aprovação dos relatórios"></label>
    <label class="cp">Perfil<select id="pe-papel" name="papel">${Object.entries(PAPEIS).map(([k, t]) => `<option value="${k}" ${(u?.papel || 'encarregado') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <div id="pe-obras"><strong>Obras liberadas</strong><div class="caixas">${os.map(o => `<label><input type="checkbox" data-obra="${esc(o.id)}" ${u ? (u.obras.includes(o.id) ? 'checked' : '') : os.length === 1 ? 'checked' : ''}>${esc(o.nome)}</label>`).join('') || '<span class="mudo">Nenhuma obra cadastrada ainda.</span>'}</div></div>
    ${u && u.id !== Srv.eu.id ? `<label class="olho"><input type="checkbox" name="ativo" id="pe-ativo" ${u.ativo ? 'checked' : ''}>Acesso ativo</label>` : ''}
    <div class="acoes"><button class="bt pri" type="button" data-r="ok">${u ? 'Salvar' : 'Criar convite'}</button>${u && u.ativo && u.id !== Srv.eu.id ? `<button class="bt" type="button" id="pe-link">${u.entrou ? 'Salvar e gerar link de nova senha' : 'Salvar e gerar outro link'}</button>` : ''}<button class="bt sim" type="button" data-r="nao">Cancelar</button></div>`, {
      abre(f) { const v = () => $('#pe-obras').hidden = $('#pe-papel').value === 'gestor'; v(); $('#pe-papel').onchange = v; if ($('#pe-link')) $('#pe-link').onclick = () => { this.conv = true; f.querySelector('[data-r=ok]').click(); }; },
      sai() { return { convidar: !!this.conv, ativo: $('#pe-ativo') ? $('#pe-ativo').checked : true, obras: [...dlg.querySelectorAll('[data-obra]:checked')].map(x => x.dataset.obra) }; }
    });
    if (!a) return; const { convidar, ...dados } = a;
    try { const r = await Srv.api('salvarPessoa', { id: u?.id, dados, convidar }); await listarGente(); if (r.convite) linkConvite(r.nome, r.convite); else toast('Alterações salvas'); if (r.id === Srv.eu.id) Srv.sincronizar(); } catch (e) { falhou(e); }
  }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled && ACESSO[b.dataset.a]) { e.preventDefault(); ACESSO[b.dataset.a](b); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('#form-entrar input:not([type=checkbox]), #form-convite input:not([type=checkbox])')) { e.preventDefault(); e.target.closest('form').querySelector('[data-a]').click(); } });
document.addEventListener('change', e => { const f = e.target.dataset.olho; if (f) document.getElementById(f).querySelectorAll('[name=senha]').forEach(i => i.type = e.target.checked ? 'text' : 'password'); });

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s), app = $('#app'), capa = $('#capa'), dlg = $('#dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dia = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d, 12); };
const hoje = () => iso(new Date()), mais = (s, n) => { const d = dia(s); d.setDate(d.getDate() + n); return iso(d); };
const dataBr = s => s ? s.split('-').reverse().join('/') : '', fmt = (d, o) => d.toLocaleDateString('pt-BR', o);
const dataLonga = s => fmt(dia(s), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const quando = s => { const d = new Date(s); return `${fmt(d)} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`; };
const num = n => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const soma = (l, k) => (l || []).reduce((a, x) => a + (Number(x[k]) || 0), 0);
const pl = (n, um, mais) => `${num(n)} ${n === 1 ? um : mais}`;
const etapaNome = (o, id) => o.etapas?.find(e => e.id === id)?.nome || 'Geral';
const mem = { ler(k) { try { return localStorage.getItem('do-' + k) || ''; } catch { return ''; } }, por(k, v) { try { localStorage.setItem('do-' + k, v); } catch { } } };
const copia = o => JSON.parse(JSON.stringify(o));
function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 4200); }

const IC = {
  sol: '<circle cx="12" cy="12" r="4.6"/><path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M4.8 19.2l2.1-2.1M17.1 6.9l2.1-2.1"/>',
  nublado: '<path d="M7 18.5a4.3 4.3 0 0 1-.4-8.6A5.8 5.8 0 0 1 17.8 11a3.8 3.8 0 0 1-.3 7.5z"/>',
  chuva: '<path d="M7 14.5a4 4 0 0 1-.4-8A5.8 5.8 0 0 1 17.8 7.500a3.6 3.6 0 0 1-.3 7z"/><path d="M8 18l-1 3M12.500 18l-1 3M17 18l-1 3"/>',
  impraticavel: '<path d="M7 13.500a4 4 0 0 1-.4-8A5.800 5.800 0 0 1 17.800 6.500a3.600 3.600 0 0 1-.3 7z"/><path d="M8.500 16.500l6 6M14.500 16.500l-6 6"/>'
};
const ic = k => IC[k] ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>` : '';
const piorClima = c => ['impraticavel', 'chuva', 'nublado', 'sol'].find(k => TURNOS.some(([t]) => c?.[t] === k)) || '';

const FUNCOES = ['Pedreiro', 'Servente', 'Carpinteiro', 'Armador', 'Mestre de obras', 'Encarregado', 'Eletricista', 'Encanador', 'Pintor', 'Operador', 'Engenheiro'];
const EQUIPS = ['Betoneira', 'Vibrador de concreto', 'Andaime', 'Retroescavadeira', 'Caminhão basculante', 'Serra circular', 'Guincho', 'Compactador'];
const OCORR = ['Falta de material', 'Falta de projeto ou definição', 'Falta de equipe', 'Equipamento quebrado', 'Chuva', 'Acidente', 'Paralisação', 'Visita ou fiscalização', 'Outra'];
const ETAPAS = ['Serviços preliminares', 'Fundação', 'Estrutura', 'Alvenaria', 'Cobertura', 'Instalações hidráulicas', 'Instalações elétricas', 'Revestimento', 'Pintura', 'Limpeza e entrega'];
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const FERIADO = { '01-01': 'Ano-Novo', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho', '09-07': 'Independência', '10-12': 'N. Sra. Aparecida', '11-02': 'Finados', '11-15': 'Proclamação da República', '11-20': 'Consciência Negra', '12-25': 'Natal' };

/* ---------- regras do diário ---------- */
const obras = () => [...Dados.obras.values()].sort((a, b) => (a.status !== 'andamento') - (b.status !== 'andamento') || a.nome.localeCompare(b.nome, 'pt-BR'));
const rdosDe = id => [...Dados.rdos.values()].filter(r => r.obraId === id).sort((a, b) => b.data.localeCompare(a.data));
const idRdo = (obraId, data) => `${obraId}-${data.replaceAll('-', '')}`;
function prazo(o, ate = hoje()) {
  if (!o.inicio || !o.fim) return null;
  const n = (a, b) => Math.round((dia(b) - dia(a)) / 864e5) + 1, tot = n(o.inicio, o.fim), dec = Math.max(0, n(o.inicio, ate));
  return { tot, dec, pct: Math.min(100, Math.max(0, dec / tot * 100)) };
}
/* Situação de um dia: status do RDO, falta (dia de trabalho passado sem registro), folga, hoje, livre ou fora do período. */
function situacao(o, data, ultimo) {
  const r = Dados.rdos.get(idRdo(o.id, data)), h = hoje(); if (r) return { s: r.status, r };
  if (Srv.ativo && papelEm('cliente')) return { s: 'fora' };
  if (data > h || (o.inicio && data < o.inicio)) return { s: 'fora' };
  const fer = FERIADO[data.slice(5)]; if (o.folgas?.includes(data) || fer) return { s: 'folga', t: fer || 'Sem expediente' };
  if (o.status !== 'andamento' && data > (ultimo ?? rdosDe(o.id)[0]?.data ?? '')) return { s: 'fora' };
  if (!(o.dias || [1, 2, 3, 4, 5]).includes(dia(data).getDay())) return { s: 'livre' };
  return { s: data === h ? 'hoje' : 'falta' };
}
function faltas(o, de, ate) { const l = []; for (let d = de; d <= ate; d = mais(d, 1)) if (situacao(o, d).s === 'falta') l.push(d); return l; }
const resumoRdo = r => [...(r.ativ || []).map(a => a.desc), ...(r.ocor || []).map(a => `${a.tipo}: ${a.desc}`), r.obs].filter(Boolean).join('. ') || 'Sem descrição ainda';

/* ---------- navegação ---------- */
let E = null, F = null, mesVisto = {}, busca = '', filtro = '', quantos = 15, baixar = null, promptInst = null, desk = null;
const rota = () => { const h = location.hash.slice(1) || 'obras', m = h.match(/^(obra|rdo|editar|convite)-(.+)$/); return m ? [m[1], m[2]] : [h]; };
const ir = h => { if (location.hash === '#' + h) render(); else location.hash = h; };
addEventListener('hashchange', () => { soltarEdicao(); quantos = 15; busca = filtro = ''; render(); scrollTo(0, 0); });

function render() {
  const foco = document.activeElement, fid = foco?.id, sel = foco?.selectionStart;
  const [v, id] = rota();
  menu(v);
  if (Srv.ativo && v === 'convite') return $('#form-convite') || telaConvite(id);
  if (Srv.ativo && !Srv.token) return $('#form-entrar') || telaEntrar();
  if (!Dados.pronto) return telaEspera();
  if (v === 'rdo' && E?.id === id && Dados.rdos.get(id)?.status === 'rascunho' && $('#form-rdo')) return; // não mexe no que está sendo digitado
  if ((v === 'nova-obra' || v === 'editar') && F && $('#form-obra')) return;
  const o = Dados.obras.get(id), r = Dados.rdos.get(id);
  if (v === 'obra' && o) telaObra(o);
  else if (v === 'rdo' && r && Dados.obras.get(r.obraId)) r.status === 'rascunho' && Dados.escreve ? telaForm(r) : telaRdo(r);
  else if ((v === 'nova-obra' && pode.criarObra()) || (v === 'editar' && o && pode.editarObra())) telaObraForm(o);
  else if (v === 'empresa') { if ($('#conta')?.contains(document.activeElement) && /INPUT/.test(document.activeElement.tagName)) return; telaEmpresa(); }
  else if (v === 'equipe' && papelEm('gestor') && Srv.ativo) { if (!$('#equipe')) telaEquipe(); }
  else telaObras();
  if (fid && document.activeElement?.id !== fid) { const e = document.getElementById(fid); if (e && app.contains(e)) { e.focus(); try { e.setSelectionRange(sel, sel); } catch { } } }
}
function menu(v) {
  const l = Srv.ativo ? (Srv.token ? [['obras', 'Obras'], ...(papelEm('gestor') ? [['equipe', 'Equipe']] : []), ['empresa', 'Conta']] : []) : [['obras', 'Obras'], ['empresa', 'Empresa']], n = $('.topo nav');
  n.innerHTML = l.map(([k, t]) => `<a href="#${k}" ${(k === 'obras' ? !['empresa', 'equipe'].includes(v) : k === v) ? 'aria-current="page"' : ''}>${t}</a>`).join(''); $('.topo').classList.toggle('servidor', l.length > 0 && Srv.ativo);
}
function telaEspera() {
  const e = Dados.erro; capa.innerHTML = '<div class="linha"><h1>Obras</h1></div>';
  app.innerHTML = `<div class="corpo gut"><p>${e === 'semacesso' ? 'Entre na sua conta para abrir o diário da empresa.' : e === 'lento' ? 'A conexão está demorando. O diário abre assim que os dados chegarem.' : e ? 'Não foi possível abrir os dados do diário. Recarregue a página para tentar de novo.' : '<span class="mudo">Abrindo o diário…</span>'}</p></div>`;
}

/* ---------- tela: obras ---------- */
const CENA = `<svg viewBox="0 0 560 360" role="img" aria-label="Obra em construção atrás de um tapume, com guindaste">
<rect width="560" height="360" rx="8" fill="#cfe0f7"/><circle cx="452" cy="82" r="34" fill="#fff"/><path d="M0 262l90-46 80 30 120-60 110 52 160-44v166H0z" fill="#a9c3ea"/>
<g fill="#8f8a86"><path d="M150 96h210v14H150zM150 156h210v14H150zM150 216h210v14H150z"/><path d="M158 96h14v200h-14zM222 96h14v200h-14zM286 96h14v200h-14zM346 96h14v200h-14z"/></g><g fill="#6f6a67"><path d="M168 110h4v46h-4zM232 110h4v46h-4zM296 110h4v46h-4zM168 170h4v46h-4zM232 170h4v46h-4zM296 170h4v46h-4z"/></g>
<path d="M172 170h50v46h-50zM236 230h50v60h-50z" fill="#c9764f"/><path d="M172 182h50M172 194h50M172 206h50M236 244h50M236 258h50M236 272h50" stroke="#e7b096" stroke-width="2"/><path d="M160 96V74M168 96V70M226 96V72M232 96V76M290 96V70M296 96V74M350 96V72M356 96V76" stroke="#574f4c" stroke-width="3"/>
<g stroke="#1b4fd1" stroke-width="7" fill="none"><path d="M428 300V44M452 300V44"/><path d="M300 44h220M440 14L320 44M440 14l70 30" stroke-width="5"/><path d="M428 70l24 26-24 26 24 26-24 26 24 26-24 26 24 26-24 26" stroke-width="3.500"/></g><path d="M440 14v30" stroke="#1b4fd1" stroke-width="7"/><path d="M328 44v28" stroke="#1f1716" stroke-width="2"/><path d="M304 72h48v8h-48z" fill="#1f1716"/><path d="M500 46h26v26h-26z" fill="#8f8a86"/>
<path d="M0 268h560v84a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8z" fill="#d9676b"/><path d="M0 268h560v7H0z" fill="#e88c8e"/><path d="M93 275v85M187 275v85M280 275v85M373 275v85M467 275v85" stroke="#b94b50" stroke-width="2.500"/>
<text x="280" y="331" text-anchor="middle" font-family="'Saira Stencil One',sans-serif" font-size="36" fill="#1f1716">DIÁRIO EM DIA</text></svg>`;

function telaObras() {
  const l = obras(), h = hoje(), ab = l.filter(o => o.status === 'andamento');
  const f = Object.fromEntries(l.map(o => [o.id, faltas(o, mais(h, -13) , h)])), pend = [...Dados.rdos.values()].filter(r => r.status === 'enviado').length;
  capa.innerHTML = `<div class="linha"><h1>Obras</h1>${l.length && pode.criarObra() ? '<a class="bt" href="#nova-obra">Cadastrar obra</a>' : ''}</div>
  ${l.length ? `<dl class="fatos"><div><dt>Hoje</dt><dd>${esc(fmt(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }))}</dd></div><div><dt>Em andamento</dt><dd>${pl(ab.length, 'obra', 'obras')}</dd></div>${Srv.ativo && papelEm('cliente') ? '' : `<div><dt>Esperando aprovação</dt><dd>${pl(pend, 'relatório', 'relatórios')}</dd></div>`}</dl>` : ''}`;
  if (!l.length) return app.innerHTML = `<div class="corpo gut"><section class="vazio"><div>${pode.criarObra() ? '<h2>Nenhuma obra cadastrada</h2><p>Cadastre a primeira obra para começar a registrar clima, equipe, serviços e fotos de cada dia.</p>' : '<h2>Nenhuma obra liberada para você</h2><p>Peça ao gestor para liberar as obras que você acompanha. Elas aparecem aqui sozinhas.</p>'}
    ${Srv.ativo ? (pode.criarObra() ? '<div class="acoes"><a class="bt pri" href="#nova-obra">Cadastrar obra</a><a class="bt" href="#equipe">Convidar a equipe</a></div>' : '') : Dados.escreve ? '<div class="acoes"><a class="bt pri" href="#nova-obra">Cadastrar obra</a><button class="bt" type="button" data-a="exemplo">Ver com dados de exemplo</button></div><p class="peq mudo">O exemplo cria duas obras fictícias, que você apaga com um clique.</p>' : ''}</div>${CENA}</section></div>`;
  app.innerHTML = `<div class="corpo gut">${avisoExemplo()}<div class="obras">${l.map(o => {
    const p = prazo(o), n = f[o.id].length, r = Dados.rdos.get(idRdo(o.id, h));
    return `<article class="obra"><div><h2><a href="#obra-${esc(o.id)}">${esc(o.nome)}</a></h2><p class="mudo">${esc([o.contratante, o.endereco].filter(Boolean).join(', '))}</p>
    ${p ? `<div class="prazo"><i style="width:${p.pct}%"></i></div><p class="peq">${o.status === 'concluida' ? 'Obra concluída' : o.status === 'paralisada' ? 'Obra paralisada' : p.dec > p.tot ? `Prazo vencido há ${pl(p.dec - p.tot, 'dia', 'dias')}` : `Dia ${num(p.dec)} de ${num(p.tot)}`}</p>` : ''}</div>
    <div><div class="trilha" role="img" aria-label="Últimos 14 dias">${Array.from({ length: 14 }, (_, i) => mais(h, i - 13)).map(d => `<i class="${situacao(o, d).s}" title="${dataBr(d)}"></i>`).join('')}</div>
    <p class="peq" style="margin-top:6px">${papelEm('cliente') && Srv.ativo ? 'Relatórios aprovados nas últimas duas semanas' : n ? `<strong>${pl(n, 'dia', 'dias')} sem registro</strong> nas últimas duas semanas` : 'Nenhuma falta nas últimas duas semanas'}</p></div>
    ${o.status === 'andamento' && Dados.escreve ? `<button class="bt ${r ? '' : 'pri'}" type="button" data-a="abrirDia" data-o="${esc(o.id)}" data-d="${h}">${r ? 'Abrir o de hoje' : 'Registrar hoje'}</button>` : `<a class="bt" href="#obra-${esc(o.id)}">Ver obra</a>`}</article>`;
  }).join('')}</div></div>`;
}
const avisoExemplo = () => [...Dados.obras.values()].some(o => o.exemplo) ? '<div class="aviso"><span>As obras fictícias são só para demonstração.</span><button class="lk" type="button" data-a="limparExemplo">Apagar exemplo</button></div>' : '';

/* ---------- tela: obra ---------- */
function telaObra(o) {
  const l = rdosDe(o.id), h = hoje(), p = prazo(o), rh = Dados.rdos.get(idRdo(o.id, h));
  const mes = mesVisto[o.id] ||= (l[0] && o.status !== 'andamento' ? l[0].data : h).slice(0, 7);
  capa.innerHTML = `<div><a class="volta" href="#obras">Todas as obras</a><div class="linha"><h1>${esc(o.nome)}</h1><div class="acoes">
    ${Dados.escreve ? `${pode.editarObra() ? `<a class="bt" href="#editar-${esc(o.id)}">Editar obra</a>` : ''}${o.status === 'andamento' ? `<button class="bt pri" type="button" data-a="abrirDia" data-o="${esc(o.id)}" data-d="${h}">${rh ? 'Abrir o de hoje' : 'Registrar hoje'}</button>` : ''}` : ''}</div></div></div>
    <dl class="fatos">${[['Contratante', o.contratante], ['Contrato', o.contrato], ['Responsável técnico', o.rt], ['Prazo', p ? (p.dec > p.tot ? `Vencido há ${pl(p.dec - p.tot, 'dia', 'dias')}` : `Dia ${num(p.dec)} de ${num(p.tot)}`) : ''], ['Situação', { andamento: '', paralisada: 'Paralisada', concluida: 'Concluída' }[o.status]]].filter(x => x[1]).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;
  const [a, m] = mes.split('-').map(Number), ult = new Date(a, m, 0).getDate(), pri = new Date(a, m - 1, 1).getDay();
  const dias = Array.from({ length: ult }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`).map(d => ({ d, ...situacao(o, d, l[0]?.data) }));
  const doMes = l.filter(r => r.data.startsWith(mes)), cont = s => dias.filter(x => x.s === s).length;
  const pess = doMes.filter(r => soma(r.efetivo, 'qtd')), etp = new Map(), hp = new Map();
  for (const r of [...l].reverse()) for (const x of r.ativ || []) if (x.etapa && x.pct !== '' && x.pct != null) etp.set(x.etapa, Number(x.pct));
  for (const r of l) for (const x of r.ocor || []) if (Number(x.horas)) hp.set(x.tipo, (hp.get(x.tipo) || 0) + Number(x.horas));
  const max = Math.max(1, ...hp.values());
  app.innerHTML = `<div class="corpo gut">${o.exemplo ? avisoExemplo() : ''}
  <section class="mes"><div class="painel"><div class="calcab"><h2>${esc(fmt(new Date(a, m - 1, 1), { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase()))}</h2>
    <button class="bt sim" type="button" data-a="mes" data-n="-1" aria-label="Mês anterior">‹</button><button class="bt sim" type="button" data-a="mes" data-n="1" aria-label="Próximo mês" ${mes >= h.slice(0, 7) ? 'disabled' : ''}>›</button>
    ${podeBaixar() ? `<button class="bt" type="button" data-a="pdfMes" ${doMes.length ? '' : 'disabled'}>PDF do mês</button>` : ''}</div>
    <div class="cal">${SEMANA.map(s => `<b>${s}</b>`).join('')}${'<span></span>'.repeat(pri)}${dias.map(x => celula(o, x)).join('')}</div>
    <div class="chave">${[['aprovado', 'aprovado', 'aprovados'], ['enviado', 'aguardando aprovação', 'aguardando aprovação'], ['rascunho', 'rascunho', 'rascunhos'], ['falta', 'dia sem registro', 'dias sem registro']].filter(([s]) => cont(s)).map(([s, u, v]) => `<span><i class="sw ${s}"></i>${pl(cont(s), u, v)}</span>`).join('') || '<span class="mudo">Nenhum registro neste mês.</span>'}</div></div>
  <div class="painel"><h2>Números do mês</h2><dl class="numeros">${[['Relatórios feitos', doMes.length], ['Média de pessoas por dia', pess.length ? pess.reduce((s, r) => s + soma(r.efetivo, 'qtd'), 0) / pess.length : 0], ['Dias com turno impraticável', doMes.filter(r => piorClima(r.clima) === 'impraticavel').length], ['Horas paradas', doMes.reduce((s, r) => s + soma(r.ocor, 'horas'), 0)], ['Fotos', doMes.reduce((s, r) => s + (r.fotos?.length || 0), 0)]].map(([t, n]) => `<div><dt>${t}</dt><dd>${num(n)}</dd></div>`).join('')}</dl></div></section>
  <div class="dupla"><section class="painel"><h2>Avanço por etapa</h2>${o.etapas?.length ? `<div class="barras">${o.etapas.map(e => `<div class="b"><span>${esc(e.nome)}<strong class="num">${etp.has(e.id) ? num(etp.get(e.id)) + '%' : 'não iniciada'}</strong></span><div class="t"><i style="width:${Math.min(100, etp.get(e.id) || 0)}%"></i></div></div>`).join('')}</div>` : `<p class="mudo" style="margin-top:10px">${pode.editarObra() ? 'Cadastre as etapas em Editar obra para acompanhar o avanço.' : 'As etapas desta obra ainda não foram cadastradas.'}</p>`}</section>
  <section class="painel"><h2>Horas paradas por motivo</h2>${hp.size ? `<p class="mudo">Desde o início da obra, somando as ocorrências dos relatórios.</p><div class="barras par">${[...hp].sort((x, y) => y[1] - x[1]).map(([t, n]) => `<div class="b"><span>${esc(t)}<strong class="num">${num(n)} h</strong></span><div class="t"><i style="width:${n / max * 100}%"></i></div></div>`).join('')}</div>` : '<p class="mudo" style="margin-top:10px">Nenhuma hora parada registrada.</p>'}</section></div>
  <section class="painel"><h2>Relatórios</h2><div class="filtro"><input id="busca" type="search" placeholder="Buscar serviço, ocorrência, material" aria-label="Buscar nos relatórios" value="${esc(busca)}"><select id="filtro" aria-label="Situação"><option value="">Todas as situações</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${filtro === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><ul class="lista" id="lista"></ul></section></div>`;
  listar(o);
}
function celula(o, { d, s, r, t }) {
  const n = `<span class="d">${Number(d.slice(8))}</span>`, eh = d === hoje() ? ' hoje' : '';
  if (r) { const c = piorClima(r.clima), q = soma(r.efetivo, 'qtd'); return `<a class="dia ${s}${eh}" href="#rdo-${esc(r.id)}" aria-label="${dataBr(d)}, ${STATUS[s]}, ${pl(q, 'pessoa', 'pessoas')}">${n}<span class="i">${ic(c) || '<span></span>'}<span class="t">${q || ''}</span></span></a>`; }
  if (s === 'fora' || !Dados.escreve) return `<div class="dia ${s === 'fora' ? 'fora' : s}">${n}</div>`;
  return `<button type="button" class="dia ${s === 'hoje' ? 'livre' : s}${eh}" data-a="${s === 'hoje' || s === 'livre' ? 'abrirDia' : 'diaVazio'}" data-o="${esc(o.id)}" data-d="${d}" aria-label="${dataBr(d)}, ${s === 'falta' ? 'sem registro' : t || 'registrar'}">${n}<span class="i"><span class="t">${esc(s === 'folga' ? (t === 'Sem expediente' ? 'Folga' : 'Feriado') : s === 'hoje' ? 'Registrar' : s === 'falta' ? 'Falta' : '')}</span></span></button>`;
}
function listar(o) {
  const q = busca.trim().toLowerCase(), l = rdosDe(o.id).filter(r => (!filtro || r.status === filtro) && (!q || (resumoRdo(r) + ' ' + JSON.stringify([r.mat, r.equip, r.efetivo, r.autor]) + dataBr(r.data) + ' nº ' + r.numero).toLowerCase().includes(q)));
  $('#lista').innerHTML = l.slice(0, quantos).map(r => `<li><a href="#rdo-${esc(r.id)}"><span class="n">${r.numero ? 'Nº ' + esc(r.numero) : 'Novo'}</span><span class="q num">${dataBr(r.data)}</span><span class="r">${esc(resumoRdo(r))}</span><span class="etq ${r.status}">${r.enviar ? 'Espera internet' : STATUS[r.status]}</span></a></li>`).join('') || `<li><p class="mudo" style="padding:16px 4px">${q || filtro ? 'Nenhum relatório com esse filtro.' : Dados.escreve ? 'Nenhum relatório ainda. Clique em um dia do calendário para registrar.' : 'Nenhum relatório aprovado ainda.'}</p></li>`;
  if (l.length > quantos) $('#lista').insertAdjacentHTML('beforeend', `<li style="padding-top:12px"><button class="bt sim" type="button" data-a="maisLista">Mostrar mais ${Math.min(30, l.length - quantos)} de ${l.length - quantos}</button></li>`);
}

/* ---------- tela: preencher RDO ---------- */
function telaForm(r) {
  if (!E || E.id !== r.id) { E = copia(r); if (Srv.ativo) E.autor = Srv.eu.nome; else if (!E.autor) E.autor = mem.ler('autor'); }
  const o = Dados.obras.get(E.obraId), dev = [...(E.hist || [])].reverse()[0], ant = rdosDe(o.id).find(x => x.data < E.data);
  capa.innerHTML = `<div><a class="volta" href="#obra-${esc(o.id)}">${esc(o.nome)}</a><div class="linha"><h1 id="tit">${E.numero ? 'Relatório nº ' + esc(E.numero) : 'Novo relatório'}</h1><span class="etq rascunho">Rascunho</span></div></div><dl class="fatos"><div><dt>Data</dt><dd>${esc(dataLonga(E.data))}</dd></div></dl>`;
  app.innerHTML = `<form id="form-rdo" class="corpo gut" style="padding-bottom:20px" novalidate><div class="form">
  ${dev?.acao === 'Devolvido' ? `<div class="aviso"><span><strong>Devolvido por ${esc(dev.quem)}:</strong> ${esc(dev.obs)}</span></div>` : ''}
  ${E.enviar ? '<div class="aviso"><span>Este relatório vai para aprovação sozinho quando a internet voltar.</span><button class="lk" type="button" data-a="cancelarEnvio">Cancelar envio</button></div>' : ''}
  <section class="sec" id="s-clima"></section>
  <section class="sec"><header><h2>Expediente</h2></header><div class="campos curto"><label class="cp">Início<input type="time" id="ini" data-p="ini" value="${esc(E.ini)}"></label><label class="cp">Fim<input type="time" id="fim" data-p="fim" value="${esc(E.fim)}"></label><label class="cp">Chuva (mm)<input type="number" min="0" step="0.1" inputmode="decimal" id="chuva" data-p="chuva" value="${esc(E.chuva)}"></label></div></section>
  <section class="sec" id="s-efetivo"></section><section class="sec" id="s-equip"></section><section class="sec" id="s-ativ"></section><section class="sec" id="s-ocor"></section><section class="sec" id="s-mat"></section><section class="sec" id="s-fotos"></section>
  <section class="sec"><header><h2>Observações</h2></header><textarea id="obs" data-p="obs" aria-label="Observações" placeholder="Orientações dadas, visitas, combinados com o cliente">${esc(E.obs)}</textarea>
  ${Srv.ativo ? `<p id="s-autor" class="mudo">Preenchido por ${esc(Srv.eu.nome)}</p>` : `<label class="cp" id="s-autor">Preenchido por<input id="autor" data-p="autor" value="${esc(E.autor)}" placeholder="Nome e função" autocomplete="name"></label>`}</section>
  ${!Srv.ativo || pode.excluirRdo(E) ? '<div class="acoes"><button class="lk" type="button" data-a="excluirRdo" style="color:var(--erro)">Excluir este relatório</button></div>' : ''}</div></form>
  <div class="rodape"><div class="gut"><span id="salvo" class="peq mudo" role="status">O rascunho é salvo sozinho.</span><button class="bt pri" type="button" data-a="enviar">Enviar para aprovação</button></div></div>`;
  E.temAnt = !!ant; ['clima', 'efetivo', 'equip', 'ativ', 'ocor', 'mat', 'fotos'].forEach(secao);
}
const xis = (l, i, n) => `<button class="x" type="button" data-a="tira" data-l="${l}" data-i="${i}" aria-label="Remover ${esc(n || 'item')}">×</button>`;
const passo = (l, i, q) => `<div class="passo"><button type="button" data-a="passo" data-l="${l}" data-i="${i}" data-n="-1" aria-label="Menos um">−</button><input id="${l}-${i}-qtd" data-p="${l}.${i}.qtd" type="number" min="0" inputmode="numeric" value="${esc(q)}" aria-label="Quantidade"><button type="button" data-a="passo" data-l="${l}" data-i="${i}" data-n="1" aria-label="Mais um">+</button></div>`;
const fichas = (l, ops, outro) => `<div class="fichas">${ops.filter(f => !E[l].some(e => e.nome === f)).map(f => `<button type="button" data-a="poe" data-l="${l}" data-v="${esc(f)}">+ ${esc(f)}</button>`).join('')}<button type="button" data-a="poe" data-l="${l}" data-v="">${outro}</button></div>`;
const SEC = {
  clima: () => `<header><h2>Clima</h2></header>${TURNOS.map(([k, t]) => `<div class="turno"><span>${t}</span><div class="seg" role="group" aria-label="${t}">${Object.entries(CLIMA).map(([c, n]) => `<button type="button" data-a="clima" data-k="${k}" data-v="${c}" aria-pressed="${E.clima[k] === c}">${ic(c)}${n}</button>`).join('')}</div></div>`).join('')}<p class="peq mudo">Turno sem trabalho fica sem marcação. Impraticável é o turno em que o tempo impediu o serviço.</p>`,
  efetivo: () => `<header><h2>Equipe</h2><strong>${pl(soma(E.efetivo, 'qtd'), 'pessoa', 'pessoas')}</strong></header>${E.temAnt && !E.efetivo.length ? '<div><button class="bt" type="button" data-a="copiar">Copiar equipe e equipamentos do último relatório</button></div>' : ''}${E.efetivo.map((e, i) => `<div class="item eq"><input id="efetivo-${i}-nome" data-p="efetivo.${i}.nome" value="${esc(e.nome)}" aria-label="Função" placeholder="Função">${passo('efetivo', i, e.qtd)}${xis('efetivo', i, e.nome)}</div>`).join('')}${fichas('efetivo', FUNCOES, '+ Outra função')}`,
  equip: () => `<header><h2>Equipamentos</h2></header>${E.equip.map((e, i) => `<div class="item mq"><input class="nm" id="equip-${i}-nome" data-p="equip.${i}.nome" value="${esc(e.nome)}" aria-label="Equipamento" placeholder="Equipamento"><select id="equip-${i}-sit" data-p="equip.${i}.sit" aria-label="Situação">${['Operando', 'Parado', 'Em manutenção'].map(s => `<option ${e.sit === s ? 'selected' : ''}>${s}</option>`).join('')}</select>${passo('equip', i, e.qtd)}${xis('equip', i, e.nome)}</div>`).join('')}${fichas('equip', EQUIPS, '+ Outro equipamento')}`,
  ativ: () => { const o = Dados.obras.get(E.obraId); return `<header><h2>Atividades executadas</h2></header>${E.ativ.map((a, i) => `<div class="item at"><label class="cp">Etapa<select id="ativ-${i}-etapa" data-p="ativ.${i}.etapa"><option value="">Geral</option>${(o.etapas || []).map(e => `<option value="${esc(e.id)}" ${a.etapa === e.id ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></label><label class="cp">Concluída (%)<input id="ativ-${i}-pct" type="number" min="0" max="100" inputmode="numeric" data-p="ativ.${i}.pct" value="${esc(a.pct)}"></label>${xis('ativ', i, 'atividade')}<textarea id="ativ-${i}-desc" data-p="ativ.${i}.desc" aria-label="O que foi feito" placeholder="O que foi feito e em que local">${esc(a.desc)}</textarea></div>`).join('')}<div><button class="bt" type="button" data-a="poe" data-l="ativ">Adicionar atividade</button></div>`; },
  ocor: () => `<header><h2>Ocorrências</h2></header>${E.ocor.map((a, i) => `<div class="item oc"><label class="cp">Tipo<select id="ocor-${i}-tipo" data-p="ocor.${i}.tipo">${OCORR.map(t => `<option ${a.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label class="cp">Horas paradas<input id="ocor-${i}-horas" type="number" min="0" max="24" step="0.5" inputmode="decimal" data-p="ocor.${i}.horas" value="${esc(a.horas)}"></label>${xis('ocor', i, 'ocorrência')}<textarea id="ocor-${i}-desc" data-p="ocor.${i}.desc" aria-label="O que aconteceu" placeholder="O que aconteceu, quem foi avisado e qual providência foi tomada">${esc(a.desc)}</textarea></div>`).join('')}<div><button class="bt" type="button" data-a="poe" data-l="ocor">Adicionar ocorrência</button></div>`,
  mat: () => `<header><h2>Materiais recebidos</h2></header>${E.mat.map((a, i) => `<div class="item mt"><input class="nm" id="mat-${i}-nome" data-p="mat.${i}.nome" value="${esc(a.nome)}" aria-label="Material" placeholder="Material e nota fiscal"><input id="mat-${i}-qtd" data-p="mat.${i}.qtd" value="${esc(a.qtd)}" inputmode="decimal" aria-label="Quantidade" placeholder="Qtd."><input id="mat-${i}-un" data-p="mat.${i}.un" value="${esc(a.un)}" aria-label="Unidade" placeholder="sc, m³"> ${xis('mat', i, a.nome)}</div>`).join('')}<div><button class="bt" type="button" data-a="poe" data-l="mat">Adicionar material</button></div>`,
  fotos: () => `<header><h2>Fotos</h2>${E.fotos.length ? `<strong>${E.fotos.length}</strong>` : ''}</header>${E.fotos.length ? `<div class="fotos">${E.fotos.map((f, i) => `<figure><img data-foto="${esc(f.id)}" alt="${esc(f.leg || 'Foto da obra')}">${xis('fotos', i, 'foto')}<input id="fotos-${i}-leg" data-p="fotos.${i}.leg" value="${esc(f.leg)}" placeholder="Legenda" aria-label="Legenda da foto"></figure>`).join('')}</div>` : ''}${Dados.enviaFoto ? '<div><label class="bt" for="arq">Adicionar fotos</label><input id="arq" type="file" accept="image/*" multiple style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0;border:0"></div>' : '<p class="mudo peq">Seu acesso não permite enviar fotos. Peça ao dono do diário o acesso de editor.</p>'}`
};
function secao(k) { const e = $('#s-' + k); if (!e) return; e.innerHTML = SEC[k](); pintarFotos(e); }
function pintarFotos(raiz) { raiz.querySelectorAll('img[data-foto]').forEach(async im => { const u = await Dados.urlFoto(im.dataset.foto).catch(() => ''); if (u) im.src = u; else im.alt = 'Foto não encontrada'; }); }

let tSalvar;
function mudou() { clearTimeout(tSalvar); $('#salvo') && ($('#salvo').textContent = 'Salvando…'); tSalvar = setTimeout(salvarE, 700); }
async function salvarE() {
  clearTimeout(tSalvar); tSalvar = 0; if (!E) return; const { temAnt, ...r } = E, id = E.id; r.alterado = new Date().toISOString(); if (E.autor) mem.por('autor', E.autor);
  try {
    const m = await Dados.gravar('rdos', r); if (E?.id !== id) return true; const n = Dados.rdos.get(id)?.numero;
    if (n && !E.numero) { E.numero = n; if ($('#tit')) $('#tit').textContent = 'Relatório nº ' + n; }
    if ($('#salvo') && !tSalvar) $('#salvo').textContent = m === 'local' ? 'Salvo neste aparelho. Vai para o servidor quando houver internet.' : `Salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`; return true;
  } catch (e) { console.warn(e); if (Srv.ativo) { if (ERROS[e.code] && $('#salvo')) $('#salvo').textContent = e.code === 'conflito' ? 'Há outra versão deste dia.' : ERROS[e.code]; return Srv.conflito(id, e.code); } if ($('#salvo')) $('#salvo').innerHTML = `<span style="color:var(--erro)">${e.code === 'quota_exceeded' ? 'O espaço do diário acabou.' : 'Não foi salvo. Confira a internet.'}</span> <button class="lk" type="button" data-a="salvarDeNovo">Tentar de novo</button>`; return false; }
}
function soltarEdicao() { if (E && tSalvar) salvarE(); else if (E && Dados.rdos.get(E.id)?.novo) Dados.rdos.delete(E.id); E = null; F = null; }

/* ---------- tela: ler RDO ---------- */
function telaRdo(r) {
  E = null; const o = Dados.obras.get(r.obraId), emp = Dados.config.get('empresa') || {}, l = rdosDe(o.id), i = l.findIndex(x => x.id === r.id), p = prazo(o, r.data);
  const w = pode.aprovar();
  capa.innerHTML = `<div><a class="volta" href="#obra-${esc(o.id)}">${esc(o.nome)}</a><div class="linha"><h1>Relatório nº ${esc(r.numero)}</h1><div class="acoes">
    ${w && r.status === 'enviado' ? '<button class="bt pri" type="button" data-a="aprovar">Aprovar</button><button class="bt" type="button" data-a="devolver">Devolver</button>' : ''}${podeBaixar() ? '<button class="bt" type="button" data-a="pdfRdo">Baixar PDF</button>' : ''}${navigator.canShare && !window.claude ? '<button class="bt" type="button" data-a="compartilhar">Compartilhar</button>' : ''}${w && r.status === 'aprovado' ? '<button class="bt" type="button" data-a="reabrir">Reabrir</button>' : ''}</div></div></div>
    <div class="acoes"><span class="etq ${r.status}">${STATUS[r.status]}</span>${l[i + 1] ? `<a class="volta" href="#rdo-${esc(l[i + 1].id)}">‹ ${dataBr(l[i + 1].data)}</a>` : ''}${l[i - 1] ? `<a class="volta" href="#rdo-${esc(l[i - 1].id)}">${dataBr(l[i - 1].data)} ›</a>` : ''}</div>`;
  const tab = (cab, lin, dir) => `<table><thead><tr>${cab.map((c, k) => `<th class="${dir === k ? 'dir' : ''}">${c}</th>`).join('')}</tr></thead><tbody>${lin.map(x => `<tr>${x.map((c, k) => `<td class="${dir === k ? 'dir num' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const bl = (t, h, ok = true) => ok ? `<section><h3>${t}</h3>${h}</section>` : '';
  app.innerHTML = `<div class="corpo gut"><article class="rdo"><header><div>${emp.logo ? `<img class="logo" src="${esc(emp.logo)}" alt="">` : ''}<strong>${esc(emp.nome || o.nome)}</strong>${emp.cnpj ? `<br><span class="peq mudo">CNPJ ${esc(emp.cnpj)}</span>` : ''}</div><div style="text-align:right"><h2>Relatório diário nº ${esc(r.numero)}</h2><span>${esc(dataLonga(r.data))}</span></div></header>
  <dl class="fatos">${[['Contratante', o.contratante], ['Contrato', o.contrato], ['Endereço', o.endereco], ['Responsável técnico', [o.rt, o.crea].filter(Boolean).join(', ')], ['ART', o.art], ['Prazo decorrido', p ? `${num(p.dec)} de ${num(p.tot)} dias` : ''], ['Expediente', r.ini ? `${r.ini} às ${r.fim || '…'}` : '']].filter(x => x[1]).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
  ${bl('Clima', `<div class="tempo">${TURNOS.map(([k, t]) => `<div><span class="peq mudo">${t}</span><br>${ic(r.clima?.[k])} <strong>${CLIMA[r.clima?.[k]] || 'Sem trabalho'}</strong></div>`).join('')}</div>${r.chuva ? `<p style="margin-top:8px">Chuva medida: ${num(r.chuva)} mm</p>` : ''}`)}
  ${bl(`Equipe: ${pl(soma(r.efetivo, 'qtd'), 'pessoa', 'pessoas')}`, tab(['Função', 'Quantidade'], (r.efetivo || []).map(e => [e.nome, e.qtd]), 1), r.efetivo?.length)}
  ${bl('Equipamentos', tab(['Equipamento', 'Situação', 'Quantidade'], (r.equip || []).map(e => [e.nome, e.sit, e.qtd]), 2), r.equip?.length)}
  ${bl('Atividades executadas', tab(['Etapa', 'Descrição', 'Concluída'], (r.ativ || []).map(a => [etapaNome(o, a.etapa), a.desc, a.pct === '' || a.pct == null ? '' : a.pct + '%']), 2), r.ativ?.length)}
  ${bl('Ocorrências', tab(['Tipo', 'Descrição', 'Horas paradas'], (r.ocor || []).map(a => [a.tipo, a.desc, a.horas ? num(a.horas) : '']), 2), r.ocor?.length)}
  ${bl('Materiais recebidos', tab(['Material', 'Quantidade'], (r.mat || []).map(m => [m.nome, `${m.qtd} ${m.un}`]), 1), r.mat?.length)}
  ${bl('Observações', `<p class="pre">${esc(r.obs)}</p>`, r.obs)}
  ${bl('Fotos', `<div class="fotos">${(r.fotos || []).map(f => `<figure><img data-foto="${esc(f.id)}" alt="${esc(f.leg || 'Foto da obra')}">${f.leg ? `<figcaption class="peq">${esc(f.leg)}</figcaption>` : ''}</figure>`).join('')}</div>`, r.fotos?.length)}
  ${r.assina ? bl('Aprovação', `<div class="assina">${r.assina.img ? `<img src="${esc(r.assina.img)}" alt="Assinatura de ${esc(r.assina.nome)}">` : ''}<strong>${esc(r.assina.nome)}</strong>${r.assina.cargo ? `, ${esc(r.assina.cargo)}` : ''}<br><span class="peq mudo">Aprovado em ${quando(r.assina.em)}</span></div>`) : ''}
  ${bl('Histórico', `<ul class="hist">${(r.hist || []).map(h => `<li><strong>${esc(h.acao)}</strong> por ${esc(h.quem || 'não informado')} em ${quando(h.em)}${h.obs ? `: ${esc(h.obs)}` : ''}</li>`).join('')}</ul>`, r.hist?.length)}</article></div>`;
  pintarFotos(app);
}

/* ---------- tela: cadastro da obra ---------- */
function telaObraForm(o) {
  F ||= o ? copia(o) : { id: novoId('o'), nome: '', endereco: '', contratante: '', contrato: '', rt: '', crea: '', art: '', inicio: hoje(), fim: '', dias: [1, 2, 3, 4, 5], status: 'andamento', folgas: [], etapas: ETAPAS.map((n, i) => ({ id: 'e' + (i + 1), nome: n })), criado: new Date().toISOString() };
  capa.innerHTML = `<div><a class="volta" href="#${o ? 'obra-' + esc(o.id) : 'obras'}">Voltar sem salvar</a><h1>${o ? 'Editar obra' : 'Cadastrar obra'}</h1></div>`;
  const c = (k, t, a = '') => `<label class="cp">${t}<input id="o-${k}" data-p="${k}" value="${esc(F[k])}" ${a}></label>`;
  app.innerHTML = `<form id="form-obra" class="corpo gut" novalidate><div class="form"><section class="sec"><h2>Identificação</h2><div class="campos"><div class="tudo">${c('nome', 'Nome da obra', 'required')}</div><div class="tudo">${c('endereco', 'Endereço')}</div>${c('contratante', 'Contratante')}${c('contrato', 'Número do contrato')}${c('rt', 'Responsável técnico')}${c('crea', 'CREA ou CAU')}${c('art', 'ART ou RRT')}</div></section>
  <section class="sec"><h2>Prazo e jornada</h2><div class="campos">${c('inicio', 'Início', 'type="date"')}${c('fim', 'Término previsto', 'type="date"')}<label class="cp">Situação<select id="o-status" data-p="status">${[['andamento', 'Em andamento'], ['paralisada', 'Paralisada'], ['concluida', 'Concluída']].map(([k, v]) => `<option value="${k}" ${F.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
  <div class="acoes" role="group" aria-label="Dias de trabalho"><span style="font-weight:600">Dias de trabalho</span>${SEMANA.map((s, i) => `<label style="display:inline-flex;gap:7px;align-items:center;min-height:44px"><input type="checkbox" id="o-dia${i}" data-dia="${i}" ${F.dias.includes(i) ? 'checked' : ''}>${s}</label>`).join('')}</div><p class="peq mudo">Dia de trabalho sem relatório aparece no calendário como falta. Feriados nacionais já ficam de fora.</p></section>
  <section class="sec" id="s-etapas"></section><div class="acoes"><button class="bt pri gr" type="button" data-a="salvarObra">Salvar obra</button>${o && pode.criarObra() ? '<button class="lk" type="button" data-a="excluirObra" style="color:var(--erro)">Excluir obra</button>' : ''}</div></div></form>`;
  secao('etapas');
}
SEC.etapas = () => `<header><h2>Etapas</h2></header>${F.etapas.map((e, i) => `<div style="display:flex;gap:8px"><input id="etapas-${i}" data-p="etapas.${i}.nome" value="${esc(e.nome)}" aria-label="Nome da etapa">${xis('etapas', i, e.nome)}</div>`).join('')}<div><button class="bt" type="button" data-a="poe" data-l="etapas">Adicionar etapa</button></div>`;

/* ---------- tela: empresa ---------- */
function telaEmpresa() {
  const e = Dados.config.get('empresa') || {}, w = pode.empresa();
  capa.innerHTML = `<h1>${Srv.ativo ? 'Conta' : 'Empresa'}</h1>`;
  app.innerHTML = `<div class="corpo gut" id="conta"><div class="form">${avisoExemplo()}${Srv.ativo ? cartaoConta() : ''}${Srv.ativo && !w ? '' : `<section class="sec"><h2>Cabeçalho dos relatórios</h2><div class="campos"><label class="cp">Nome da empresa<input id="e-nome" value="${esc(e.nome)}" ${w ? '' : 'disabled'}></label><label class="cp">CNPJ<input id="e-cnpj" value="${esc(e.cnpj)}" inputmode="numeric" ${w ? '' : 'disabled'}></label></div>
  <div class="acoes">${e.logo ? `<img src="${esc(e.logo)}" alt="Logotipo atual" style="height:54px;background:#fff;border-radius:4px">` : ''}${w ? `<label class="bt" for="logo">${e.logo ? 'Trocar logotipo' : 'Adicionar logotipo'}</label><input id="logo" type="file" accept="image/*" style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0;border:0"><button class="bt pri" type="button" data-a="salvarEmpresa">Salvar</button>` : ''}</div></section>`}
  ${instalado() ? '' : '<section class="sec"><h2>Instalar no celular</h2><p>O diário vira um ícone na tela inicial e abre como aplicativo.</p><div><button class="bt" type="button" data-a="instalar">Instalar</button></div></section>'}
  ${Srv.ativo && !w ? '' : `<section class="sec"><h2>Cópia de segurança</h2><p>${Srv.ativo ? 'Os dados ficam no servidor. A cópia traz obras, relatórios e fotos em um arquivo só.' : Dados.modo === 'nuvem' ? 'Os dados ficam guardados nesta página e aparecem para todos que têm acesso a ela.' : 'Os dados ficam neste aparelho. Baixe uma cópia com frequência ou para levar a outro aparelho.'}</p><div class="acoes">${podeBaixar() ? '<button class="bt" type="button" data-a="backup">Baixar cópia</button>' : ''}${w && !Srv.ativo ? '<label class="bt" for="restaura">Restaurar cópia</label><input id="restaura" type="file" accept=".json,application/json" style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0;border:0">' : ''}</div></section>`}</div></div>`;
}

/* ---------- diálogo ---------- */
function dialogo(html, prep) {
  dlg.innerHTML = `<form novalidate>${html}</form>`; const f = dlg.firstChild; let res = null;
  const ok = () => { if (!f.reportValidity()) return; res = Object.fromEntries(new FormData(f)); res = { ...res, ...(prep?.sai?.() || {}) }; dlg.close(); };
  f.onsubmit = e => { e.preventDefault(); ok(); };
  f.onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; b.dataset.r === 'ok' ? ok() : b.dataset.r === 'nao' ? dlg.close() : (res = { op: b.dataset.r }, dlg.close()); };
  dlg.showModal(); prep?.abre?.(f);
  return new Promise(r => dlg.onclose = () => r(res));
}
const botoes = (ok, c = 'pri') => `<div class="acoes"><button class="bt ${c}" type="button" data-r="ok">${ok}</button><button class="bt sim" type="button" data-r="nao">Cancelar</button></div>`;
const confirma = (t, p, ok) => dialogo(`<h2>${t}</h2><p>${p}</p>${botoes(ok, 'per')}`);
function assinatura() { // quadro para assinar com o dedo ou o mouse
  let c, x, usou = false, ult;
  return {
    abre() {
      c = $('#pad'); const b = c.getBoundingClientRect(); c.width = b.width * 2; c.height = b.height * 2; x = c.getContext('2d'); x.scale(2, 2); x.lineWidth = 2.4; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#16245e';
      const p = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      c.onpointerdown = e => { c.setPointerCapture(e.pointerId); ult = p(e); usou = true; e.preventDefault(); };
      c.onpointermove = e => { if (!ult) return; const n = p(e); x.beginPath(); x.moveTo(...ult); x.lineTo(...n); x.stroke(); ult = n; };
      c.onpointerup = c.onpointercancel = () => ult = null; $('#limpa').onclick = () => { x.clearRect(0, 0, c.width, c.height); usou = false; };
    },
    sai() { if (!usou) return { img: '' }; const m = document.createElement('canvas'); m.width = 420; m.height = Math.round(420 * c.height / c.width); m.getContext('2d').drawImage(c, 0, 0, m.width, m.height); return { img: m.toDataURL('image/png') }; }
  };
}

/* ---------- ações ---------- */
const novoRdo = (o, data) => ({ id: idRdo(o.id, data), obraId: o.id, data, numero: Math.max(0, ...rdosDe(o.id).map(r => Number(r.numero) || 0)) + 1, status: 'rascunho', clima: {}, chuva: '', ini: '07:00', fim: '17:00', efetivo: [], equip: [], ativ: [], ocor: [], mat: [], fotos: [], obs: '', autor: mem.ler('autor'), hist: [], criado: new Date().toISOString() });
const falhou = e => { console.warn(e); if (Srv.ativo && e?.code === 'conflito') Srv.sincronizar(); toast(Srv.ativo ? ERROS[e?.code] || ERROS.servidor : e?.code === 'quota_exceeded' ? 'O espaço do diário acabou.' : 'Não foi possível salvar. Confira a internet e tente de novo.'); };
async function mudarStatus(r, status, acao, quem, obs, extra = {}) {
  const n = { ...copia(r), status, ...extra }; n.hist = [...(n.hist || []), { acao, quem, em: new Date().toISOString(), obs: obs || '' }]; n.alterado = new Date().toISOString();
  try { await Dados.gravar('rdos', n); E = null; render(); return true; } catch (e) { falhou(e); }
}
const ACOES = {
  async abrirDia(b) {
    const o = Dados.obras.get(b.dataset.o), id = idRdo(o.id, b.dataset.d);
    if (!Dados.rdos.has(id)) {
      try { const ja = await Dados.motor.um?.('rdos', id); if (ja) Dados.rdos.set(id, ja); else if (Srv.ativo) Dados.rdos.set(id, { ...novoRdo(o, b.dataset.d), numero: null, novo: true }); else { const r = novoRdo(o, b.dataset.d); if (o.exemplo) r.exemplo = true; await Dados.gravar('rdos', r); } } catch (e) { return falhou(e); }
    }
    ir('rdo-' + id);
  },
  async diaVazio(b) {
    const o = Dados.obras.get(b.dataset.o), d = b.dataset.d, folga = o.folgas?.includes(d);
    const r = await dialogo(`<h2>${esc(dataLonga(d))}</h2><p>${folga ? 'Este dia está marcado como sem expediente.' : FERIADO[d.slice(5)] ? `Feriado: ${esc(FERIADO[d.slice(5)])}.` : 'Este dia de trabalho está sem relatório.'}</p><div class="acoes"><button class="bt pri" type="button" data-r="abrir">Fazer relatório</button>${FERIADO[d.slice(5)] || !pode.editarObra() ? '' : `<button class="bt" type="button" data-r="folga">${folga ? 'Voltar a ser dia de trabalho' : 'Marcar sem expediente'}</button>`}<button class="bt sim" type="button" data-r="nao">Cancelar</button></div>`);
    if (r?.op === 'abrir') ACOES.abrirDia(b);
    if (r?.op === 'folga') { const n = copia(o); n.folgas = folga ? n.folgas.filter(x => x !== d) : [...(n.folgas || []), d]; Dados.gravar('obras', n).catch(falhou).finally(render); if (!Srv.ativo) render(); }
  },
  maisLista() { quantos += 30; listar(Dados.obras.get(rota()[1])); },
  mes(b) { const id = rota()[1], [a, m] = mesVisto[id].split('-').map(Number); mesVisto[id] = iso(new Date(a, m - 1 + Number(b.dataset.n), 1, 12)).slice(0, 7); render(); },
  clima(b) { const { k, v } = b.dataset; E.clima[k] = E.clima[k] === v ? '' : v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === E.clima[k])); mudou(); },
  poe(b) {
    const { l, v } = b.dataset, n = { efetivo: { nome: v, qtd: 1 }, equip: { nome: v, qtd: 1, sit: 'Operando' }, ativ: { etapa: E?.ativ.at(-1)?.etapa || '', desc: '', pct: '' }, ocor: { tipo: OCORR[0], desc: '', horas: '' }, mat: { nome: '', qtd: '', un: '' }, etapas: { id: novoId('e'), nome: '' } }[l], alvo = l === 'etapas' ? F : E;
    alvo[l].push(n); secao(l); const i = alvo[l].length - 1; if (l !== 'etapas') mudou();
    if (!v) ($(`#${l}-${i}-desc`) || $(`#${l}-${i}-nome`) || $(`#${l}-${i}`))?.focus();
  },
  tira(b) { const { l, i } = b.dataset, alvo = l === 'etapas' ? F : E, [x] = alvo[l].splice(i, 1); secao(l); if (l !== 'etapas') mudou(); if (l === 'fotos') Dados.apagarFoto(x.id); },
  passo(b) { const { l, i, n } = b.dataset, x = E[l][i]; x.qtd = Math.max(0, (Number(x.qtd) || 0) + Number(n)); $(`#${l}-${i}-qtd`).value = x.qtd; totalEquipe(); mudou(); },
  copiar() { const a = rdosDe(E.obraId).find(x => x.data < E.data); E.efetivo = copia(a.efetivo || []); E.equip = copia(a.equip || []); secao('efetivo'); secao('equip'); mudou(); toast(`Copiado do relatório nº ${a.numero}`); },
  async cancelarEnvio(b) { E.enviar = false; b.closest('.aviso').remove(); mudou(); },
  salvarDeNovo() { $('#salvo').textContent = 'Salvando…'; salvarE(); },
  async enviar() {
    const falta = [[!TURNOS.some(([t]) => E.clima[t]), 'o clima de pelo menos um turno', 's-clima'], [![...E.ativ, ...E.ocor].some(a => a.desc.trim()), 'uma atividade ou ocorrência descrita', 's-ativ'], [!Srv.ativo && !E.autor.trim(), 'quem preencheu', 's-autor']].filter(x => x[0]);
    if (falta.length) { toast('Falta informar ' + falta.map(x => x[1]).join(', ') + '.'); return document.getElementById(falta[0][2]).scrollIntoView({ block: 'center' }); }
    clearTimeout(tSalvar); tSalvar = 0; const { temAnt, ...r } = E; mem.por('autor', E.autor);
    for (const k of ['efetivo', 'equip', 'mat']) r[k] = r[k].filter(x => x.nome.trim()); for (const k of ['ativ', 'ocor']) r[k] = r[k].filter(x => x.desc.trim() || Number(x.horas));
    if (Srv.ativo) {
      const bt = $('[data-a=enviar]'); bt.disabled = true; $('#salvo').textContent = r.fotos.length ? 'Enviando relatório e fotos…' : 'Enviando…';
      try { const m = await Srv.gravarRdo({ ...r, enviar: true }); E = null; if (m === 'local') { ir('obra-' + r.obraId); toast('Sem internet. O relatório vai para aprovação sozinho quando a conexão voltar.'); } else { render(); scrollTo(0, 0); toast('Relatório enviado para aprovação'); } }
      catch (e) { bt.disabled = false; $('#salvo').textContent = ERROS[e.code] || ERROS.servidor; const l = Dados.rdos.get(r.id); if (l) await Srv.poe('rdos', { ...l, enviar: false }); Srv.conflito(r.id, e.code); }
      return;
    }
    if (await mudarStatus(r, 'enviado', 'Enviado para aprovação', E?.autor || r.autor)) { scrollTo(0, 0); toast('Relatório enviado para aprovação'); }
  },
  async aprovar() {
    const r = Dados.rdos.get(rota()[1]), a = await dialogo(`<h2>Aprovar relatório nº ${esc(r.numero)}</h2>${Srv.ativo ? `<p>Em nome de <strong>${esc(Srv.eu.nome)}</strong>${Srv.eu.cargo ? `, ${esc(Srv.eu.cargo)}` : ''}.</p>` : `<label class="cp">Nome<input id="ap-nome" name="nome" required value="${esc(mem.ler('aprova'))}"></label><label class="cp">Cargo ou CREA<input id="ap-cargo" name="cargo" value="${esc(mem.ler('cargo'))}"></label>`}<div><div class="acoes" style="justify-content:space-between"><strong>Assinatura (opcional)</strong><button class="lk" type="button" id="limpa">Limpar</button></div><canvas id="pad" aria-label="Quadro de assinatura"></canvas></div><p class="peq mudo">Depois de aprovado, o relatório fica travado. Reabrir exige motivo e fica no histórico.</p>${botoes('Aprovar')}`, assinatura());
    if (!a) return; if (Srv.ativo) return noServidor(r, 'aprovar', '', a.img, 'Relatório aprovado');
    mem.por('aprova', a.nome); mem.por('cargo', a.cargo);
    if (await mudarStatus(r, 'aprovado', 'Aprovado', a.nome, '', { assina: { nome: a.nome, cargo: a.cargo, img: a.img, em: new Date().toISOString() } })) toast('Relatório aprovado');
  },
  async devolver() { await comMotivo('Devolver para correção', 'O que precisa ser corrigido', 'Devolver', 'Devolvido'); },
  async reabrir() { await comMotivo('Reabrir relatório aprovado', 'Motivo da reabertura', 'Reabrir', 'Reaberto'); },
  async excluirRdo() {
    if (!await confirma(`Excluir o relatório nº ${esc(E.numero)}?`, 'As informações e as fotos deste dia serão apagadas. Não dá para desfazer.', 'Excluir')) return;
    clearTimeout(tSalvar); tSalvar = 0; const r = E; E = null; r.fotos.forEach(f => Dados.apagarFoto(f.id)); Dados.apagar('rdos', r.id).catch(falhou); ir('obra-' + r.obraId);
  },
  async salvarObra() {
    if (!F.nome.trim()) { toast('Dê um nome para a obra.'); return $('#o-nome').focus(); }
    if (F.inicio && F.fim && F.fim < F.inicio) { toast('O término previsto está antes do início.'); return $('#o-fim').focus(); }
    const o = { ...F, etapas: F.etapas.filter(e => e.nome.trim()) };
    try { await Dados.gravar('obras', o); F = null; ir('obra-' + o.id); toast('Obra salva'); }
    catch (e) { if (e.code !== 'conflito') return falhou(e); await Srv.sincronizar(); F.versao = Dados.obras.get(o.id)?.versao || 0; toast('Outra pessoa alterou esta obra. Toque em Salvar de novo para ficar com a sua versão.'); }
  },
  async excluirObra() {
    const l = rdosDe(F.id); if (!await confirma(`Excluir ${esc(F.nome)}?`, `A obra e ${pl(l.length, 'relatório', 'relatórios')} serão apagados. Não dá para desfazer.`, 'Excluir')) return;
    const id = F.id; if (Srv.ativo) try { await Dados.apagar('obras', id); } catch (e) { return falhou(e); } else apagarObra(id); F = null; ir('obras');
  },
  async salvarEmpresa() { const e = { ...(Dados.config.get('empresa') || {}), id: 'empresa', nome: $('#e-nome').value.trim(), cnpj: $('#e-cnpj').value.trim() }; try { await Dados.gravar('config', e); toast('Dados da empresa salvos'); } catch (x) { falhou(x); } },
  async pdfRdo() { const r = Dados.rdos.get(rota()[1]); await entregar(r, false); },
  async compartilhar() { const r = Dados.rdos.get(rota()[1]); await entregar(r, true); },
  async pdfMes(b) {
    const o = Dados.obras.get(rota()[1]), mes = mesVisto[o.id], l = rdosDe(o.id).filter(r => r.data.startsWith(mes)).reverse(), [a, m] = mes.split('-').map(Number), fim = `${mes}-${new Date(a, m, 0).getDate()}`;
    b.disabled = true; toast('Montando o PDF…');
    try {
      const nm = fmt(new Date(a, m - 1, 1), { month: 'long', year: 'numeric' }), ps = l.filter(r => soma(r.efetivo, 'qtd'));
      const { blob, semFoto } = await gerarPdf(o, l, nm, { faltas: faltas(o, mes + '-01', fim), caixa: [['Relatórios', String(l.length)], ['Média de pessoas por dia', num(ps.reduce((s, r) => s + soma(r.efetivo, 'qtd'), 0) / (ps.length || 1))], ['Horas paradas', num(l.reduce((s, r) => s + soma(r.ocor, 'horas'), 0))]] });
      await salvarArquivo(`Diario-${mes}-${slug(o.nome)}.pdf`, blob); toast(semFoto ? `${pl(semFoto, 'foto não entrou', 'fotos não entraram')} no PDF.` : 'PDF pronto');
    } catch (e) { erroArquivo(e); } b.disabled = false;
  },
  async backup(b) {
    b.disabled = true; toast('Montando a cópia…');
    try {
      const c = { app: 'diario-de-obras', versao: 1, em: new Date().toISOString(), config: [...Dados.config.values()], obras: [...Dados.obras.values()], rdos: [...Dados.rdos.values()], fotos: {} };
      for (const r of c.rdos) for (const f of r.fotos || []) try { c.fotos[f.id] = await fotoDataUrl(f.id); } catch { }
      await salvarArquivo(`diario-de-obras-${hoje()}.json`, new Blob([JSON.stringify(c)], { type: 'application/json' }));
    } catch (e) { erroArquivo(e); } b.disabled = false;
  },
  async exemplo(b) { b.disabled = true; toast('Criando as obras de exemplo…'); try { const x = dadosExemplo(); for (const o of x.obras) await Dados.gravar('obras', o); for (let i = 0; i < x.rdos.length; i += 5) await Promise.all(x.rdos.slice(i, i + 5).map(r => Dados.gravar('rdos', r))); toast('Exemplo pronto'); } catch (e) { falhou(e); } render(); },
  async limparExemplo() { if (!await confirma('Apagar as obras de exemplo?', 'Só as obras fictícias saem. O que você cadastrou continua.', 'Apagar')) return; for (const o of obras().filter(o => o.exemplo)) apagarObra(o.id); ir('obras'); },
  async instalar() {
    if (promptInst) { promptInst.prompt(); const r = await promptInst.userChoice.catch(() => 0); if (r?.outcome === 'accepted') promptInst = null; return; }
    if (desk) return desk.install.request().catch(() => {});
    const ua = navigator.userAgent, ios = /iPhone|iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1), cel = ios || /Android/.test(ua);
    const p = ios ? ['Abra este endereço no Safari.', 'Toque em Compartilhar.', 'Escolha Adicionar à Tela de Início.'] : cel ? ['Abra este endereço no Chrome.', 'Toque no menu de três pontos.', 'Escolha Adicionar à tela inicial ou Instalar aplicativo.'] : ['No celular, abra este mesmo endereço no navegador.', 'No Android, toque no menu de três pontos. No iPhone, em Compartilhar.', 'Escolha Adicionar à tela inicial.'];
    dialogo(`<h2>Instalar no celular</h2><ol>${p.map(x => `<li>${x}</li>`).join('')}</ol><div><button class="bt pri" type="button" data-r="nao">Entendi</button></div>`);
  }
};
async function comMotivo(t, rotulo, ok, acao) {
  const r = Dados.rdos.get(rota()[1]), a = await dialogo(`<h2>${t}</h2>${Srv.ativo ? '' : `<label class="cp">Seu nome<input id="mo-nome" name="nome" required value="${esc(mem.ler('aprova'))}"></label>`}<label class="cp">${rotulo}<textarea id="mo-obs" name="obs" required></textarea></label>${botoes(ok)}`);
  if (!a) return; if (Srv.ativo) return noServidor(r, acao === 'Devolvido' ? 'devolver' : 'reabrir', a.obs, '', acao === 'Devolvido' ? 'Relatório devolvido para correção' : 'Relatório reaberto como rascunho');
  mem.por('aprova', a.nome); if (await mudarStatus(r, 'rascunho', acao, a.nome, a.obs, { assina: null })) toast(acao === 'Devolvido' ? 'Relatório devolvido para correção' : 'Relatório reaberto como rascunho');
}
function apagarObra(id) { for (const r of rdosDe(id)) { (r.fotos || []).forEach(f => Dados.apagarFoto(f.id)); Dados.apagar('rdos', r.id).catch(falhou); } Dados.apagar('obras', id).catch(falhou); }
function totalEquipe() { const s = $('#s-efetivo header strong'); if (s && E) s.textContent = pl(soma(E.efetivo, 'qtd'), 'pessoa', 'pessoas'); }

/* ---------- arquivos ---------- */
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
const podeBaixar = () => !window.claude || !!baixar;
async function salvarArquivo(nome, blob) {
  if (window.claude) return await baixar.save({ filename: nome, data: blob });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function erroArquivo(e) { console.warn(e); if (e?.code === 'declined' || e?.name === 'AbortError') return; toast(e?.code === 'host_unavailable' ? 'Este aplicativo não salva arquivos. Abra o diário no navegador.' : 'Não foi possível gerar o arquivo. Tente de novo.'); }
async function entregar(r, compartilhar) {
  const o = Dados.obras.get(r.obraId); toast('Montando o PDF…');
  try {
    const { blob, semFoto } = await gerarPdf(o, [r], ''), nome = `RDO-${String(r.numero).padStart(3, '0')}-${r.data}-${slug(o.nome)}.pdf`, arq = new File([blob], nome, { type: 'application/pdf' });
    if (compartilhar && navigator.canShare({ files: [arq] })) await navigator.share({ files: [arq], title: nome }); else await salvarArquivo(nome, blob);
    toast(semFoto ? `${pl(semFoto, 'foto não entrou', 'fotos não entraram')} no PDF.` : 'PDF pronto');
  } catch (e) { erroArquivo(e); }
}

/* ---------- eventos ---------- */
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) ACOES[b.dataset.a]?.(b); });
document.addEventListener('submit', e => e.preventDefault());
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.p) { const alvo = t.closest('#form-obra') ? F : E; if (!alvo) return; const c = t.dataset.p.split('.'), k = c.pop(), x = c.reduce((a, b) => a[b], alvo); x[k] = t.type === 'number' && t.value !== '' ? Number(t.value) : t.value; if (alvo === E) { if (k === 'qtd') totalEquipe(); mudou(); } }
  if (t.dataset.dia) { const n = Number(t.dataset.dia); F.dias = t.checked ? [...F.dias, n].sort() : F.dias.filter(x => x !== n); }
  if (t.id === 'busca') { busca = t.value; listar(Dados.obras.get(rota()[1])); }
  if (t.id === 'filtro') { filtro = t.value; listar(Dados.obras.get(rota()[1])); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'arq') {
    const l = [...t.files], alvo = E; t.value = ''; let ruins = 0;
    for (const [i, a] of l.entries()) { toast(`Enviando foto ${i + 1} de ${l.length}…`); try { alvo.fotos.push({ id: await Dados.novaFoto(await reduzirFoto(a)), leg: '', em: new Date().toISOString() }); if (E === alvo) { secao('fotos'); mudou(); } else { const { temAnt, ...r } = alvo; await Dados.gravar('rdos', r); } } catch (x) { console.warn(x); ruins++; } }
    toast(ruins ? `${pl(ruins, 'foto não foi enviada', 'fotos não foram enviadas')}. Use JPG ou PNG.` : pl(l.length, 'foto adicionada', 'fotos adicionadas'));
  }
  if (t.id === 'logo' && t.files[0]) try { const b = await reduzirFoto(t.files[0], 420, .88), f = new FileReader(); f.onload = async () => { const e0 = { ...(Dados.config.get('empresa') || {}), id: 'empresa', nome: $('#e-nome').value.trim(), cnpj: $('#e-cnpj').value.trim(), logo: f.result }; try { await Dados.gravar('config', e0); render(); toast('Logotipo salvo'); } catch (x) { falhou(x); } }; f.readAsDataURL(b); } catch { toast('Não consegui ler essa imagem. Use JPG ou PNG.'); }
  if (t.id === 'restaura' && t.files[0]) {
    let c; try { c = JSON.parse(await t.files[0].text()); if (c.app !== 'diario-de-obras') throw 0; } catch { return toast('Esse arquivo não é uma cópia do diário.'); } finally { t.value = ''; }
    if (!await dialogo(`<h2>Restaurar cópia de ${esc(quando(c.em))}?</h2><p>${pl(c.obras.length, 'obra', 'obras')} e ${pl(c.rdos.length, 'relatório', 'relatórios')}. O que tiver a mesma data e obra será substituído pela versão da cópia.</p>${botoes('Restaurar')}`)) return;
    toast('Restaurando…');
    try {
      const novo = {}; for (const [id, u] of Object.entries(c.fotos || {})) if (u.startsWith('data:image/')) { const [cab, b64] = u.split(','); novo[id] = await Dados.novaFoto(new Blob([Uint8Array.from(atob(b64), x => x.charCodeAt(0))], { type: cab.slice(5).split(';')[0] })); }
      for (const x of c.config) await Dados.gravar('config', x); for (const x of c.obras) await Dados.gravar('obras', x);
      for (const r of c.rdos) await Dados.gravar('rdos', { ...r, fotos: (r.fotos || []).map(f => ({ ...f, id: novo[f.id] || f.id })) }); render(); toast('Cópia restaurada');
    } catch (x) { falhou(x); }
  }
});

/* ---------- dados de exemplo (fictícios) ---------- */
function dadosExemplo() {
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, h = hoje(), um = l => l[Math.floor(rnd() * l.length)];
  const mk = (id, nome, contratante, endereco, contrato, ini, dur, dias, ets) => ({ id, nome, contratante, endereco, contrato, rt: 'Marina Duarte', crea: '', art: '', inicio: mais(h, -ini), fim: mais(h, dur - ini), dias, status: 'andamento', folgas: [], etapas: ets.map((n, i) => ({ id: 'e' + (i + 1), nome: n })), criado: new Date().toISOString(), exemplo: true });
  const A = mk('ex1', 'Residencial Ipê, bloco A', 'Incorporadora Modelo', 'Quadra 14, Setor Central', '012/2026', 58, 240, [1, 2, 3, 4, 5], ['Fundação', 'Estrutura', 'Alvenaria', 'Instalações hidráulicas', 'Instalações elétricas', 'Cobertura', 'Revestimento']);
  const B = mk('ex2', 'Reforma do galpão de estoque', 'Distribuidora Fictícia', 'Rodovia de acesso, km 3', '027/2026', 24, 75, [1, 2, 3, 4, 5, 6], ['Demolição', 'Piso industrial', 'Cobertura metálica', 'Pintura']);
  const T = {
    ex1: [['e1', 'Concretagem dos blocos de fundação B7 a B12', 70], ['e1', 'Desforma e cura das vigas baldrame', 88], ['e1', 'Impermeabilização das vigas baldrame com manta líquida', 100], ['e2', 'Armação dos pilares do térreo, eixos 1 a 4', 12], ['e2', 'Fôrma e escoramento da laje do 1º pavimento', 24], ['e2', 'Concretagem da laje do 1º pavimento, 32 m³', 35], ['e2', 'Cura úmida da laje e desforma lateral', 38], ['e3', 'Marcação e primeira fiada da alvenaria do térreo', 8], ['e3', 'Elevação da alvenaria do térreo, eixos A e B', 22], ['e4', 'Passagem dos tubos de esgoto sob o contrapiso', 10], ['e3', 'Elevação da alvenaria e vergas das janelas', 34]],
    ex2: [['e1', 'Demolição do piso antigo e remoção do entulho', 60], ['e1', 'Fim da demolição e regularização da base', 100], ['e2', 'Compactação da base e colocação da tela soldada', 25], ['e2', 'Concretagem do piso, faixas 1 e 2', 55], ['e3', 'Troca das terças danificadas', 20], ['e3', 'Montagem das telhas da água norte', 45]]
  };
  const rdos = [];
  for (const [o, faltam, eq] of [[A, [4, 13], [['Pedreiro', 5], ['Servente', 6], ['Carpinteiro', 3], ['Armador', 2], ['Mestre de obras', 1]]], [B, [2, 5, 6], [['Pedreiro', 2], ['Servente', 3], ['Operador', 1], ['Encarregado', 1]]]]) {
    const ds = []; for (let d = o.inicio; d < h; d = mais(d, 1)) if (o.dias.includes(dia(d).getDay()) && !FERIADO[d.slice(5)]) ds.push(d);
    const fica = ds.filter((_, i) => !faltam.includes(ds.length - 1 - i));
    fica.forEach((d, i) => {
      const t = T[o.id][Math.min(T[o.id].length - 1, Math.floor(i / fica.length * T[o.id].length))], rest = fica.length - 1 - i, x = rnd(), cl = x < .5 ? 'sol' : x < .74 ? 'nublado' : x < .9 ? 'chuva' : 'impraticavel', ocor = [];
      if (cl === 'impraticavel') ocor.push({ tipo: 'Chuva', desc: 'Chuva forte à tarde. Serviço externo suspenso e equipe liberada mais cedo.', horas: 4 });
      else if (rnd() < .06) ocor.push({ tipo: 'Falta de material', desc: 'Entrega do aço atrasou. Fornecedor avisado por telefone.', horas: 3 });
      else if (rnd() < .07) ocor.push({ tipo: 'Falta de projeto ou definição', desc: 'Aguardando detalhe do projeto para liberar a frente de serviço.', horas: 2 });
      const st = rest === 0 ? 'enviado' : rest === 1 && o === A ? 'enviado' : 'aprovado', em = dia(d); em.setHours(17, 20 + i % 30); const env = em.toISOString(), apr = new Date(+em + 15 * 36e5).toISOString();
      rdos.push({
        id: idRdo(o.id, d), obraId: o.id, data: d, numero: i + 1, status: st, clima: { m: cl === 'impraticavel' ? 'nublado' : um(['sol', 'nublado', cl]), t: cl, n: '' }, chuva: cl === 'impraticavel' ? 38 : cl === 'chuva' ? 9 : '', ini: '07:00', fim: cl === 'impraticavel' ? '13:00' : '17:00',
        efetivo: eq.map(([nome, q]) => ({ nome, qtd: Math.max(1, q - (rnd() < .3 ? 1 : 0)) })), equip: [{ nome: 'Betoneira', qtd: 1, sit: 'Operando' }, { nome: o === A ? 'Vibrador de concreto' : 'Retroescavadeira', qtd: 1, sit: rnd() < .85 ? 'Operando' : 'Parado' }],
        ativ: [{ etapa: t[0], desc: t[1], pct: t[2] }], ocor, mat: rnd() < .3 ? [um([{ nome: 'Cimento CP II', qtd: 80, un: 'sc' }, { nome: 'Areia média', qtd: 12, un: 'm³' }, { nome: 'Bloco cerâmico 14x19x29', qtd: 2400, un: 'un' }])] : [], fotos: [], obs: i % 6 === 3 ? 'Diálogo de segurança pela manhã sobre uso do cinto no trabalho em altura.' : '', autor: o === A ? 'Paulo Nunes, mestre de obras' : 'Lia Prado, encarregada',
        hist: [{ acao: 'Enviado para aprovação', quem: o === A ? 'Paulo Nunes' : 'Lia Prado', em: env, obs: '' }, ...(st === 'aprovado' ? [{ acao: 'Aprovado', quem: 'Marina Duarte', em: apr, obs: '' }] : [])], ...(st === 'aprovado' ? { assina: { nome: 'Marina Duarte', cargo: 'Engenheira civil', img: '', em: apr } } : {}), criado: env, exemplo: true
      });
    });
  }
  return { obras: [A, B], rdos };
}

/* ---------- instalação e partida ---------- */
const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const botaoInst = () => $('#instalar').hidden = instalado();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptInst = e; });
addEventListener('appinstalled', () => { promptInst = null; $('#instalar').hidden = true; toast('Diário instalado'); });
botaoInst();
Dados.aoMudar = () => render();
function comecar(volta) {
  Dados.abrir().then(() => {
    if (Dados.erro === 'memoria') toast('Este navegador não guarda dados. Use uma janela normal.');
    if (volta?.E && rota()[1] === volta.E.id) { E = volta.E; render(); }
    if (volta?.F) { F = volta.F; render(); }
  }).catch(e => { console.warn(e); Dados.erro = 'falha'; render(); });
}
if (window.claude?.use) {
  claude.use('downloads').then(d => { baixar = d; if (Dados.pronto) render(); }).catch(() => {});
  claude.use('desktop').then(async d => { if (await d?.install?.state() === 'available') desk = d; }).catch(() => {});
  claude.hot?.snapshot?.(() => ({ E, F }));
} else if ('serviceWorker' in navigator && /^http/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
window.claude?.hot?.ready ? claude.hot.ready(comecar) : comecar(window.claude?.hot?.data);

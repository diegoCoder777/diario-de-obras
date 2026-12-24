/* Relatório em PDF (A4) com jsPDF. Recebe uma lista de RDOs da mesma obra; com mais de um, abre com a folha de resumo. */
const CLIMA = { sol: 'Sol', nublado: 'Nublado', chuva: 'Chuva', impraticavel: 'Impraticável' };
const TURNOS = [['m', 'Manhã'], ['t', 'Tarde'], ['n', 'Noite']];
const STATUS = { rascunho: 'Rascunho', enviado: 'Aguardando aprovação', aprovado: 'Aprovado' };
const tx = s => String(s ?? '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/…/g, '...').replace(/•/g, '-').replace(/[^\n\x20-\x7e\xa0-\xff]/g, '');

async function gerarPdf(obra, rdos, titulo, resumo) {
  const d = new jspdf.jsPDF({ unit: 'mm', format: 'a4' }), M = 15, L = 180, FIM = 280, emp = Dados.config.get('empresa') || {};
  let y = M, topo = '';
  const fonte = (t = 10, b = 0, cor = 30) => { d.setFont('helvetica', b ? 'bold' : 'normal'); d.setFontSize(t); d.setTextColor(cor); };
  const cabe = h => { if (y + h > FIM) { d.addPage(); y = M; fonte(8.5, 0, 110); d.text(tx(topo), M, y); y += 3; d.setDrawColor(170); d.line(M, y, M + L, y); y += 7; } };
  const secao = t => { cabe(18); y += 4; fonte(11.5, 1); d.text(tx(t), M, y); y += 1.8; d.setDrawColor(60); d.setLineWidth(.35); d.line(M, y, M + L, y); d.setLineWidth(.15); y += 5; };
  const paragrafo = (t, w = L, x = M) => { fonte(10); for (const l of d.splitTextToSize(tx(t), w)) { cabe(5); d.text(l, x, y); y += 4.7; } };
  const tabela = (cab, linhas, larg, dir = []) => {
    const px = i => M + larg.slice(0, i).reduce((a, b) => a + b, 0);
    const cel = (t, i, yy) => dir.includes(i) ? d.text(t, px(i) + larg[i] - (i === larg.length - 1 ? 1 : 7), yy, { align: 'right' }) : d.text(t, px(i), yy);
    cabe(12); fonte(8.5, 0, 110); cab.forEach((c, i) => cel(tx(c), i, y)); y += 2; d.setDrawColor(200);
    for (const l of linhas) {
      fonte(10); const q = l.map((c, i) => d.splitTextToSize(tx(c), larg[i] - 3)), n = Math.max(...q.map(a => a.length));
      cabe(Math.min(n * 4.6 + 4, 200)); d.setDrawColor(210); d.line(M, y, M + L, y); y += 4.7; fonte(10);
      for (let k = 0; k < n; k++) { if (y > FIM) { cabe(20); fonte(10); } q.forEach((a, i) => a[k] && cel(a[k], i, y)); y += 4.6; } y -= 2.4;
    }
    y += 3;
  };
  const caixa = (pares, col = 3) => {
    const w = L / col; fonte(10);
    for (let i = 0; i < pares.length; i += col) {
      const fila = pares.slice(i, i + col).map(([a, b]) => [a, d.splitTextToSize(tx(b || '-'), w - 4)]), n = Math.max(...fila.map(f => f[1].length));
      cabe(n * 4.6 + 6);
      fila.forEach(([a, b], k) => { fonte(8.5, 0, 110); d.text(tx(a), M + k * w, y); fonte(10, 1); d.text(b, M + k * w, y + 4.5); }); y += n * 4.6 + 5;
    }
  };
  const cabecalho = (t, sub) => {
    let x = M;
    if (emp.logo) try { const p = d.getImageProperties(emp.logo), h = 14, w = Math.min(45, p.width / p.height * h); d.addImage(emp.logo, M, y - 2, w, w * p.height / p.width); x = M + w + 5; } catch (e) { console.warn(e); }
    fonte(11, 1); d.text(tx(emp.nome || ''), x, y + 3); fonte(9, 0, 110); if (emp.cnpj) d.text(tx('CNPJ ' + emp.cnpj), x, y + 8);
    fonte(15, 1); d.text(tx(t), M + L, y + 3, { align: 'right' }); fonte(10, 0, 70); d.text(tx(sub), M + L, y + 9, { align: 'right' });
    y += 15; d.setDrawColor(30); d.setLineWidth(.6); d.line(M, y, M + L, y); d.setLineWidth(.15); y += 6;
  };
  const dadosObra = extra => caixa([['Obra', obra.nome], ['Contratante', obra.contratante], ['Contrato', obra.contrato], ['Endereço', obra.endereco], ['Responsável técnico', [obra.rt, obra.crea].filter(Boolean).join(' - ')], ['ART', obra.art], ...extra]);

  if (resumo) {
    topo = `${obra.nome} - ${titulo}`; cabecalho('Diário de obra', titulo);
    dadosObra(resumo.caixa); secao('Relatórios do período');
    tabela(['Nº', 'Data', 'Clima (manhã / tarde / noite)', 'Equipe', 'Horas paradas', 'Situação'],
      rdos.map(r => [String(r.numero), dataBr(r.data), TURNOS.map(([k]) => CLIMA[r.clima?.[k]] || '-').join(' / '), String(soma(r.efetivo, 'qtd')), soma(r.ocor, 'horas') ? num(soma(r.ocor, 'horas')) : '-', STATUS[r.status]]), [14, 25, 58, 20, 27, 36], [3, 4]);
    if (resumo.faltas.length) { secao('Dias de trabalho sem registro'); paragrafo(resumo.faltas.map(dataBr).join(', ')); }
  }
  let semFoto = 0;
  for (const [n, r] of rdos.entries()) {
    if (n || resumo) { d.addPage(); y = M; }
    topo = `${obra.nome} - RDO nº ${r.numero} - ${dataBr(r.data)}`;
    cabecalho(`Relatório diário nº ${r.numero}`, `${dataLonga(r.data)}${r.status === 'aprovado' ? '' : ' - ' + STATUS[r.status].toUpperCase()}`);
    const p = prazo(obra, r.data);
    dadosObra([['Prazo decorrido', p ? `${p.dec} de ${p.tot} dias` : ''], ['Expediente', r.ini ? `${r.ini} às ${r.fim || '-'}` : ''], ['Preenchido por', r.autor]]);
    secao('Clima'); caixa([...TURNOS.map(([k, t]) => [t, CLIMA[r.clima?.[k]] || 'Sem trabalho'])]);
    if (r.chuva) paragrafo(`Chuva medida no dia: ${num(r.chuva)} mm`);
    if (r.efetivo?.length) { secao(`Equipe: ${soma(r.efetivo, 'qtd')} pessoas`); tabela(['Função', 'Quantidade'], r.efetivo.map(e => [e.nome, String(e.qtd)]), [140, 40], [1]); }
    if (r.equip?.length) { secao('Equipamentos'); tabela(['Equipamento', 'Situação', 'Quantidade'], r.equip.map(e => [e.nome, e.sit, String(e.qtd)]), [100, 45, 35], [2]); }
    if (r.ativ?.length) { secao('Atividades executadas'); tabela(['Etapa', 'Descrição', 'Etapa concluída'], r.ativ.map(a => [etapaNome(obra, a.etapa), a.desc, a.pct === '' || a.pct == null ? '-' : a.pct + '%']), [48, 104, 28], [2]); }
    if (r.ocor?.length) { secao('Ocorrências'); tabela(['Tipo', 'Descrição', 'Horas paradas'], r.ocor.map(a => [a.tipo, a.desc, a.horas ? num(a.horas) : '-']), [48, 104, 28], [2]); }
    if (r.mat?.length) { secao('Materiais recebidos'); tabela(['Material', 'Quantidade'], r.mat.map(m => [m.nome, `${m.qtd} ${m.un}`]), [140, 40], [1]); }
    if (r.obs) { secao('Observações'); paragrafo(r.obs); }
    if (r.fotos?.length) {
      cabe(100); secao('Fotos'); const w = 87; let col = 0, alt = 0;
      for (const f of r.fotos) {
        let img; try { img = await fotoDataUrl(f.id); } catch (e) { semFoto++; continue; }
        const pr = d.getImageProperties(img), h = Math.min(70, w * pr.height / pr.width), lw = h * pr.width / pr.height; fonte(9);
        const leg = d.splitTextToSize(tx(f.leg || ''), w - 2).slice(0, 3);
        if (!col) cabe(78 + leg.length * 4);
        d.addImage(img, 'JPEG', M + col * (w + 6), y, lw, h); fonte(9); d.text(leg, M + col * (w + 6), y + h + 4.5);
        alt = Math.max(alt, h + 8 + leg.length * 4); if (col) { y += alt; alt = 0; } col = 1 - col;
      }
      if (col) y += alt;
    }
    cabe(42); y += 24; d.setDrawColor(60); const a = r.assina;
    if (a?.img) try { d.addImage(a.img, 'PNG', M + 99, y - 21, 60, 20); } catch (e) { console.warn(e); }
    d.line(M, y, M + 80, y); d.line(M + 97, y, M + L, y); fonte(10); d.text(tx(r.autor || ''), M, y + 5); d.text(tx(a?.nome || ''), M + 97, y + 5);
    fonte(8.5, 0, 110); d.text('Preenchido por', M, y + 9.5); d.text(tx(a ? `${a.cargo ? a.cargo + ' - ' : ''}aprovado em ${quando(a.em)}` : 'Aprovação'), M + 97, y + 9.5); y += 14;
  }
  const tot = d.getNumberOfPages();
  for (let i = 1; i <= tot; i++) { d.setPage(i); fonte(8.5, 0, 110); d.text(tx(topoRodape(obra)), M, 290); d.text(`Página ${i} de ${tot}`, M + L, 290, { align: 'right' }); }
  return { blob: d.output('blob'), semFoto };
}
const topoRodape = o => [Dados.config.get('empresa')?.nome, o.nome].filter(Boolean).join(' - ');

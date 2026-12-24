/* Armazenamento do diário.
   - Dentro do Claude: banco compartilhado da página (todos que têm acesso veem os mesmos dados).
   - Hospedado em outro lugar (GitHub Pages, servidor próprio): IndexedDB do aparelho, funciona sem internet.
   O app só conversa com Dados.*; para ligar um servidor próprio, basta escrever outro "motor" com as mesmas funções. */
const COLS = ['obras', 'rdos', 'config'];
const Dados = {
  modo: 'local', escreve: true, enviaFoto: true, pronto: false, erro: '',
  obras: new Map(), rdos: new Map(), config: new Map(),
  aoMudar() {}, motor: null,

  async abrir() {
    if (window.claude?.use) {
      this.modo = 'nuvem';
      const limite = setTimeout(() => { if (!this.pronto) { this.erro = 'lento'; this.aoMudar(); } }, 10000);
      const db = await window.claude.use('db');
      if (!db) { clearTimeout(limite); this.erro = 'semacesso'; this.escreve = false; return this.aoMudar(); }
      window.claude.use('user').then(async u => { if (u && await u.can('data.write') === false) { this.escreve = false; this.aoMudar(); } }).catch(() => {});
      this.enviaFoto = false;
      window.claude.use('assets').then(a => { this.assets = a; this.enviaFoto = !!a; this.aoMudar(); }).catch(() => {});
      this.motor = motorNuvem(db);
      const falta = new Set(COLS);
      for (const c of COLS) db.collection(c).onSnapshot(snap => {
        const m = new Map(snap.docs.map(d => [d.id, d.data()]));
        for (const [k, v] of fila) if (v.col === c) v.apagar ? m.delete(v.id) : m.set(v.id, v.obj); // gravação ainda em curso prevalece
        this[c] = m;
        if (!snap.metadata.fromCache || snap.size) falta.delete(c);
        if (!falta.size) { this.pronto = true; this.erro = ''; clearTimeout(limite); }
        this.aoMudar();
      }, e => { clearTimeout(limite); this.erro = e.code; this.aoMudar(); });
    } else {
      this.motor = await motorLocal();
      for (const c of COLS) this[c] = new Map((await this.motor.tudo(c)).map(o => [o.id, o]));
      this.pronto = true; this.aoMudar();
    }
  },

  /* Uma gravação por documento de cada vez; se mudar durante o envio, manda a última versão depois. */
  async gravar(col, obj) {
    const antes = this[col].get(obj.id); this[col].set(obj.id, obj);
    try { await enfileirar({ col, id: obj.id, obj: JSON.parse(JSON.stringify(obj)) }); }
    catch (e) { if (this[col].get(obj.id) === obj) antes ? this[col].set(obj.id, antes) : this[col].delete(obj.id); throw e; } // não mostra como salvo o que não foi
  },
  apagar(col, id) { this[col].delete(id); return enfileirar({ col, id, apagar: true }); },

  async novaFoto(blob) {
    if (this.modo === 'nuvem') return (await this.assets.upload(blob)).id;
    const id = novoId('f'); await this.motor.por('fotos', { id, blob }); return id;
  },
  async urlFoto(id) {
    if (this.modo === 'nuvem') return '/_blob/' + encodeURIComponent(id);
    if (urls.has(id)) return urls.get(id);
    const f = await this.motor.um('fotos', id); if (!f) return '';
    urls.set(id, URL.createObjectURL(f.blob)); return urls.get(id);
  },
  async apagarFoto(id) {
    try { this.modo === 'nuvem' ? await this.assets?.delete(id) : await this.motor.tirar('fotos', id); } catch (e) { console.warn(e); }
  }
};
const urls = new Map(), fila = new Map();
const novoId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function enfileirar(item) {
  const k = item.col + '/' + item.id, em = fila.get(k);
  if (em) { Object.assign(em, { obj: item.obj, apagar: item.apagar, suja: true }); return em.fim; }
  fila.set(k, item);
  item.fim = (async () => {
    try {
      do {
        item.suja = false;
        for (let t = 0; ; t++) try {
          item.apagar ? await Dados.motor.tirar(item.col, item.id) : await Dados.motor.por(item.col, item.obj); break;
        } catch (e) { if (t || (e.code && e.code !== 'unavailable')) throw e; await new Promise(r => setTimeout(r, 600 + Math.random() * 900)); }
      } while (item.suja);
    } finally { fila.delete(k); }
  })();
  return item.fim;
}

function motorNuvem(db) {
  return { um: async (c, id) => { const s = await db.doc(c + '/' + id).get(); return s.exists ? s.data() : null; }, por: (c, o) => db.doc(c + '/' + o.id).set(o), tirar: (c, id) => db.doc(c + '/' + id).delete() };
}

async function motorLocal() {
  const p = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  try {
    const ab = indexedDB.open('diario-de-obras', 1);
    ab.onupgradeneeded = () => [...COLS, 'fotos'].forEach(c => ab.result.createObjectStore(c, { keyPath: 'id' }));
    const b = await p(ab), t = (c, m) => b.transaction(c, m).objectStore(c);
    navigator.storage?.persist?.().catch(() => {});
    return { tudo: c => p(t(c, 'readonly').getAll()), um: (c, id) => p(t(c, 'readonly').get(id)), por: (c, o) => p(t(c, 'readwrite').put(o)), tirar: (c, id) => p(t(c, 'readwrite').delete(id)) };
  } catch (e) { // navegador sem IndexedDB (aba anônima restrita): segue em memória e avisa
    Dados.erro = 'memoria'; const m = {}; const g = c => m[c] ??= new Map();
    return { tudo: async c => [...g(c).values()], um: async (c, id) => g(c).get(id), por: async (c, o) => void g(c).set(o.id, o), tirar: async (c, id) => void g(c).delete(id) };
  }
}

/* Foto do celular vira JPEG de no máximo 1600 px: legível no relatório e leve para enviar. */
async function reduzirFoto(arq, lado = 1600, q = .8) {
  const u = URL.createObjectURL(arq), im = new Image();
  try {
    im.src = u; await im.decode();
    const k = Math.min(1, lado / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(r, 'image/jpeg', q));
  } finally { URL.revokeObjectURL(u); }
}
async function fotoDataUrl(id) {
  const r = await fetch(await Dados.urlFoto(id)); if (!r.ok) throw Error('foto');
  const b = await r.blob(); return await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); });
}

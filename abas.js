/* Leva os dados do app para as abas da planilha e traz de volta.
   Só funções puras: nada aqui fala com a internet. Por isso dá para testar sozinho. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(require('./engine.js')); else root.Abas = f(root.Motor); })(this, function (M) {
  'use strict';
  const vazio = v => v === null || v === undefined || v === '';
  const PESSOAS = [0, 1, 2, 3];

  // ---------- 1. Dados do app <-> lista plana de itens ----------
  // Cada item tem uma chave ("pagos.o3", "contrato.juros"). É por item que se juntam mudanças de dois aparelhos.
  function plano(S) {
    const P = {}, poe = (k, v) => { if (!vazio(v)) P[k] = v; }, c = S.contrato || {};
    for (const k of Object.keys(c)) if (k !== 'pessoas') poe('contrato.' + k, c[k]);
    PESSOAS.forEach(i => { const p = (c.pessoas || [])[i] || {}; poe(`contrato.pessoas.${i}.nome`, p.nome); poe(`contrato.pessoas.${i}.pct`, p.pct); });
    for (const t of ['obra', 'amort']) ((S.oficial || {})[t] || []).forEach((l, i) => { if (l && l.some(v => !vazio(v))) P[`oficial.${t}.${i}`] = [0, 1, 2, 3, 4].map(j => vazio(l[j]) ? null : l[j]); });
    for (const [id, p] of Object.entries(S.pagos || {})) if (p) P['pagos.' + id] = { data: p.data || '', valor: vazio(p.valor) ? null : p.valor, quem: p.quem || '', div: p.div && p.div.some(v => !vazio(v)) ? PESSOAS.map(i => vazio(p.div[i]) ? null : p.div[i]) : null };
    for (const x of S.extras || []) P['extras.' + x.id] = { data: x.data || '', desc: x.desc || '', valor: vazio(x.valor) ? null : x.valor, quem: x.quem || '' };
    const s = S.sim || {}; for (const k of ['aporte', 'cada', 'de', 'ate']) poe('sim.' + k, s[k]);
    const av = (s.avulsos || []).filter(a => !vazio(a.n) || !vazio(a.v)).map(a => ({ n: vazio(a.n) ? null : a.n, v: vazio(a.v) ? null : a.v })); if (av.length) P['sim.avulsos'] = av;
    const n = S.inv || {}; for (const k of Object.keys(n)) if (k !== 'taxas') poe('inv.' + k, n[k]);
    for (const [k, l] of Object.entries(n.taxas || {})) l.forEach((v, i) => poe(`inv.taxas.${k}.${i}`, v));
    const f = S.feriados || {}, meus = (f.meus || []).map(x => ({ data: x.data || '', nome: x.nome || '', tipo: x.tipo || '', adia: x.adia !== false })); if (meus.length) P['feriados.meus'] = meus;
    for (const [d, v] of Object.entries(f.troca || {})) P['feriados.troca.' + d] = !!v;
    poe('visual.tema', (S.visual || {}).tema);
    return P;
  }
  function inteiro(P) {
    const S = { contrato: { pessoas: PESSOAS.map(() => ({ nome: '', pct: null })) }, oficial: { obra: [], amort: [] }, pagos: {}, extras: [], sim: { avulsos: [] }, inv: { taxas: {} }, feriados: { meus: [], troca: {} }, visual: {} };
    const copia = v => v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v;
    for (const k of Object.keys(P)) {
      const v = copia(P[k]), q = k.split('.');
      if (q[0] === 'contrato') { if (q[1] === 'pessoas') S.contrato.pessoas[+q[2]][q[3]] = v; else S.contrato[q[1]] = v; }
      else if (q[0] === 'oficial') S.oficial[q[1]][+q[2]] = v;
      else if (q[0] === 'pagos') S.pagos[q[1]] = v;
      else if (q[0] === 'extras') S.extras.push({ id: k.slice(7), ...v });
      else if (q[0] === 'sim') S.sim[q[1]] = v;
      else if (q[0] === 'inv') { if (q[1] === 'taxas') (S.inv.taxas[q[2]] = S.inv.taxas[q[2]] || [])[+q[3]] = v; else S.inv[q[1]] = v; }
      else if (q[0] === 'feriados') { if (q[1] === 'meus') S.feriados.meus = v; else S.feriados.troca[q[2]] = v; }
      else if (q[0] === 'visual') S.visual[q[1]] = v;
    }
    for (const t of ['obra', 'amort']) for (let i = 0; i < S.oficial[t].length; i++) if (!S.oficial[t][i]) S.oficial[t][i] = [null, null, null, null, null];
    S.extras.sort((a, b) => (a.data || '9').localeCompare(b.data || '9') || a.id.localeCompare(b.id));
    return S;
  }
  // Compara com folga de meio centésimo de milésimo, porque a planilha pode devolver 0,30000000000000004
  const igual = (a, b) => { if (a === b) return true; if (vazio(a) && vazio(b)) return true; if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));
    if (a && b && typeof a === 'object' && typeof b === 'object') { const k = new Set([...Object.keys(a), ...Object.keys(b)]); for (const x of k) if (!igual(a[x], b[x])) return false; return true; } return false; };
  const mudancas = (A, B) => [...new Set([...Object.keys(A), ...Object.keys(B)])].filter(k => !igual(A[k], B[k]));

  // ---------- 2. Junta: base = última vez que tudo estava igual ----------
  // Mudou só aqui: vale daqui. Mudou só na planilha: vale de lá. Mudou nos dois: vale este aparelho, que sincronizou por último.
  function junta(base, aqui, la) {
    const R = {}; for (const k of new Set([...Object.keys(base), ...Object.keys(aqui), ...Object.keys(la)])) { const v = igual(aqui[k], base[k]) ? la[k] : aqui[k]; if (!vazio(v)) R[k] = v; }
    return R;
  }

  // ---------- 3. Dados <-> linhas das abas ----------
  const CONTRATO = [['nome', 'Nome / unidade', 'txt'], ['valor', 'Valor financiado', 'brl'], ['juros', 'Juros nominais ao ano', 'pct'], ['sistema', 'Sistema de amortização (PRICE ou SAC)', 'txt'], ['prazo', 'Prazo de amortização em meses', 'int'], ['obra', 'Meses de obra', 'int'], ['data1', 'Data do 1º boleto da obra', 'data'],
    ['taxa', 'Taxa de administração por mês', 'brl'], ['dfi', 'Seguro DFI por mês', 'brl'], ['mipObra', 'Seguro MIP durante a obra, por mês', 'brl'], ['tr', 'TR estimada ao mês', 'pct'], ['liberado', 'Parte já liberada no 1º boleto', 'pct'], ['cet', 'CET ao ano', 'pct'], ['b1', '1º boleto da obra (total)', 'brl'], ['bUlt', 'Último boleto da obra (total)', 'brl'],
    ['prest1', '1ª prestação da amortização', 'brl'], ['mip1', 'Seguro MIP na 1ª parcela da amortização', 'brl'], ['bol1', '1º boleto da amortização (total)', 'brl'], ['compra', 'Valor de compra e venda', 'brl'], ['proprios', 'Recursos próprios', 'brl'], ['fgts', 'FGTS usado', 'brl'], ['subsidio', 'Subsídio', 'brl'], ['avaliacao', 'Valor de avaliação do imóvel', 'brl'], ['assinatura', 'Data da assinatura', 'data'], ['n', 'Quantas pessoas', 'int']]
    .map(x => ['contrato.' + x[0], x[1], x[2]]).concat(PESSOAS.flatMap(i => [[`contrato.pessoas.${i}.nome`, `Pessoa ${i + 1}: nome`, 'txt'], [`contrato.pessoas.${i}.pct`, `Pessoa ${i + 1}: parte`, 'pct']]));
  const CEN = ['Hoje', 'Queda moderada', 'Queda forte'];
  const AJ = [['sim.aporte', 'Simulador: valor de cada aporte', 'brl'], ['sim.cada', 'Simulador: a cada quantos meses', 'int'], ['sim.de', 'Simulador: a partir da parcela', 'int'], ['sim.ate', 'Simulador: até a parcela', 'int'],
    ['inv.dinheiro', 'Investir: dinheiro disponível', 'brl'], ['inv.anos', 'Investir: por quantos anos', 'int'], ['inv.cenario', 'Investir: cenário mostrado', 'txt'], ['inv.cdb', 'Investir: CDB, % do CDI', 'pct'], ['inv.lci', 'Investir: LCI/LCA, % do CDI', 'pct'], ['inv.admSimples', 'Investir: taxa do Fundo Simples', 'pct'], ['inv.admDI', 'Investir: taxa do Fundo DI', 'pct'], ['inv.custodia', 'Investir: custódia B3', 'pct']]
    .concat([['selic', 'Selic'], ['cdi', 'CDI'], ['ipca', 'IPCA'], ['tr', 'TR'], ['pre', 'Tesouro Prefixado'], ['real', 'Tesouro IPCA+']].flatMap(t => CEN.map((c, i) => [`inv.taxas.${t[0]}.${i}`, `Taxa ${t[1]}, ${c}`, 'pct'])), [['visual.tema', 'Visual do app', 'txt']]);
  const TIPO = Object.fromEntries([...CONTRATO, ...AJ].map(x => [x[0], x[2]]));
  const serie = iso => { const d = M.deISO(iso); return d == null ? null : d + 25569; };
  const cel = (v, t) => ({ v: vazio(v) ? null : t === 'data' ? serie(v) : t === 'bool' ? (v ? 'Sim' : 'Não') : v, t });
  const T = v => cel(v, 'txt'), nomeId = id => (id[0] === 'o' ? 'Obra ' : 'Parcela ') + id.slice(1);
  const ordem = id => (id[0] === 'o' ? 0 : 1e4) + +id.slice(1);
  const CAB = { Contrato: ['Campo', 'Valor', 'Código (não mexa)'], Pagamentos: ['Parcela', 'Vencimento', 'Pago em', 'Valor pago', 'Quem pagou'], Extras: ['Data', 'Descrição', 'Valor', 'Quem pagou', 'Código (não mexa)'], 'Tabela oficial': ['Parcela', 'Prestação', 'MIP', 'DFI', 'Taxa', 'Saldo devedor'], Ajustes: ['Campo', 'Valor', 'Código (não mexa)'] };
  const ORDEM = ['Resumo', 'Contrato', 'Pagamentos', 'Extras', 'Tabela oficial', 'Ajustes'], COLUNAS = { Resumo: 2, Contrato: 3, Pagamentos: 10, Extras: 5, 'Tabela oficial': 6, Ajustes: 3 };

  // R = resultado do motor (para o Resumo, o vencimento e o valor previsto)
  function paraAbas(P, R) {
    const A = {}, c = CONTRATO.map(x => [T(x[1]), cel(P[x[0]], x[2]), T(x[0])]), linhas = R && R.pronto ? new Map(R.pg.linhas.map(l => [l.id, l])) : new Map(), g = R && R.pronto ? R.pg.total : null, px = g && R.pg.prox;
    const iso = d => M.paraISO(d);
    A.Resumo = [[T('Só para olhar. O app preenche esta aba e nunca lê dela.'), T('')], [T('Imóvel'), T(P['contrato.nome'])]].concat(g ? [[T('Falta pagar'), cel(g.falta, 'brl')], [T('Total pago'), cel(g.pago, 'brl')], [T('Boletos pagos'), cel(g.nPagos, 'int')], [T('Boletos no total'), cel(g.n, 'int')],
      [T('Próximo vencimento'), px ? cel(iso(px.d), 'data') : T('nenhum')], [T('Valor do próximo boleto'), cel(px ? px.total : null, 'brl')], [T('Pagar até'), px ? cel(iso(px.ate), 'data') : T('')], [T('Vencidos sem marcar'), cel(g.qtd, 'int')], [T('Valor dos vencidos sem marcar'), cel(g.vencido, 'brl')]] : [[T('Falta preencher o contrato no app'), T('')]]);
    A.Contrato = [CAB.Contrato.map(T), ...c];
    const nomes = PESSOAS.map(i => 'Parte de ' + (P[`contrato.pessoas.${i}.nome`] || 'pessoa ' + (i + 1)));
    A.Pagamentos = [[...CAB.Pagamentos, ...nomes, 'Valor previsto'].map(T), ...Object.keys(P).filter(k => k.startsWith('pagos.')).map(k => k.slice(6)).sort((a, b) => ordem(a) - ordem(b)).map(id => { const p = P['pagos.' + id], l = linhas.get(id);
      return [T(nomeId(id)), cel(l ? iso(l.d) : '', 'data'), cel(p.data, 'data'), cel(p.valor === null ? (l ? l.total : null) : p.valor, 'brl'), T(p.quem), ...PESSOAS.map(i => cel(p.div ? p.div[i] : null, 'brl')), cel(l ? l.total : null, 'brl')]; })];
    const ex = inteiro(Object.fromEntries(Object.entries(P).filter(e => e[0].startsWith('extras.')))).extras;
    A.Extras = [CAB.Extras.map(T), ...ex.map(x => [cel(x.data, 'data'), T(x.desc), cel(x.valor, 'brl'), T(x.quem), T(x.id)])];
    A['Tabela oficial'] = [CAB['Tabela oficial'].map(T)]; for (const [t, n] of [['obra', 60], ['amort', 420]]) for (let i = 0; i < n; i++) { const l = P[`oficial.${t}.${i}`]; if (l) A['Tabela oficial'].push([T((t === 'obra' ? 'Obra ' : 'Parcela ') + (i + 1)), ...l.map(v => cel(v, 'brl'))]); }
    const aj = AJ.map(x => [T(x[1]), cel(P[x[0]], x[2]), T(x[0])]);
    (P['sim.avulsos'] || []).forEach((a, i) => aj.push([T(`Aporte avulso ${i + 1}: parcela`), cel(a.n, 'int'), T(`sim.avulsos.${i}.n`)], [T(`Aporte avulso ${i + 1}: valor`), cel(a.v, 'brl'), T(`sim.avulsos.${i}.v`)]));
    (P['feriados.meus'] || []).forEach((f, i) => aj.push([T(`Meu feriado ${i + 1}: data`), cel(f.data, 'data'), T(`feriados.meus.${i}.data`)], [T(`Meu feriado ${i + 1}: nome`), T(f.nome), T(`feriados.meus.${i}.nome`)], [T(`Meu feriado ${i + 1}: tipo`), T(f.tipo), T(`feriados.meus.${i}.tipo`)], [T(`Meu feriado ${i + 1}: adia o boleto`), cel(f.adia, 'bool'), T(`feriados.meus.${i}.adia`)]));
    Object.keys(P).filter(k => k.startsWith('feriados.troca.')).sort().forEach(k => aj.push([T('Feriado de ' + k.slice(15).split('-').reverse().join('/') + ': adia o boleto'), cel(P[k], 'bool'), T(k)]));
    A.Ajustes = [CAB.Ajustes.map(T), ...aj];
    return A;
  }

  // Lê um valor da planilha. Devolve undefined quando não dá para entender (alguém digitou outra coisa).
  function leia(v, t) {
    if (vazio(v)) return null; if (t === 'txt') return String(v).trim();
    if (t === 'bool') { const s = String(v).trim().toLowerCase(); return s === 'sim' || v === true ? true : s === 'não' || s === 'nao' || v === false ? false : undefined; }
    if (t === 'data') { if (typeof v === 'number') return v > 20000 && v < 80000 ? M.paraISO(Math.floor(v) - 25569) : undefined; let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(v).trim()); if (m) v = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return M.deISO(String(v)) != null && M.paraISO(M.deISO(String(v))) === v ? v : undefined; }
    if (typeof v === 'number') return t === 'int' ? Math.round(v) : v;
    let s = String(v).replace(/[R$\s ]/g, ''), p = s.endsWith('%'); if (p) s = s.slice(0, -1); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const n = Number(s); return s === '' || !isFinite(n) ? undefined : p ? n / 100 : n;
  }
  // V = { 'Contrato': [[...], ...] } como a planilha devolve. base = usada no lugar do que não deu para ler.
  // Coloca as colunas na ordem do app, achando cada uma pelo nome do cabeçalho. Falta alguma? Devolve null (aba estragada).
  function arruma(a, L) {
    const cab = ((L || [])[0] || []).map(v => String(v ?? '').trim()), ix = CAB[a].map(n => cab.indexOf(n)); if (ix.includes(-1)) return null;
    if (a === 'Pagamentos') { const q = ix[4]; ix.push(q + 1, q + 2, q + 3, q + 4, cab.indexOf('Valor previsto')); }
    return L.map(l => ix.map(i => l[i]));
  }
  function deAbas(bruto, base) {
    const V = {}, P = {}, ruins = [], faltam = ORDEM.slice(1).filter(a => !(V[a] = arruma(a, bruto[a]))), tem = a => !faltam.includes(a);
    const B = base || {}, volta = (k, onde) => { ruins.push(onde); if (!vazio(B[k])) P[k] = B[k]; };
    // aba apagada ou sem cabeçalho: fica o que o app já sabia
    const dono = { Contrato: 'contrato.', Pagamentos: 'pagos.', Extras: 'extras.', 'Tabela oficial': 'oficial.' }; faltam.forEach(a => { for (const k in B) if (a === 'Ajustes' ? /^(sim|inv|feriados|visual)\./.test(k) : k.startsWith(dono[a])) P[k] = B[k]; });
    const lista = {}, vistas = new Set();
    for (const a of ['Contrato', 'Ajustes']) if (tem(a)) V[a].slice(1).forEach((l, i) => { const k = String(l[2] || '').trim(), onde = `${a}, linha ${i + 2}`; if (!k) return; vistas.add(k);
      const m = /^(sim\.avulsos|feriados\.meus)\.(\d+)\.(\w+)$/.exec(k); if (m) { const t = { n: 'int', v: 'brl', data: 'data', nome: 'txt', tipo: 'txt', adia: 'bool' }[m[3]], v = leia(l[1], t); if (v === undefined) { ruins.push(onde); return; } const L = lista[m[1]] = lista[m[1]] || []; (L[+m[2]] = L[+m[2]] || {})[m[3]] = v; return; }
      const t = k.startsWith('feriados.troca.') ? 'bool' : TIPO[k]; if (!t) return; let v = leia(l[1], t); if (k === 'contrato.sistema' && v !== null) { v = String(v).toUpperCase(); if (v !== 'SAC' && v !== 'PRICE') v = undefined; }
      if (v === undefined) volta(k, onde); else if (!vazio(v)) P[k] = v; });
    for (const [a, L] of [['Contrato', CONTRATO], ['Ajustes', AJ]]) if (tem(a)) for (const [k] of L) if (!vistas.has(k) && !vazio(B[k])) volta(k, `${a}: falta a linha de código ${k}`);
    const av = (lista['sim.avulsos'] || []).filter(Boolean).map(a => ({ n: a.n ?? null, v: a.v ?? null })); if (av.length) P['sim.avulsos'] = av;
    const me = (lista['feriados.meus'] || []).filter(f => f && f.data).map(f => ({ data: f.data, nome: f.nome || '', tipo: f.tipo || '', adia: f.adia !== false })); if (me.length) P['feriados.meus'] = me;
    const idDe = v => { const m = /^(obra|parcela)\s*(\d+)$/i.exec(String(v || '').trim()); return m ? [m[1].toLowerCase() === 'obra' ? 'o' : 'a', +m[2]] : null; };
    if (tem('Pagamentos')) V.Pagamentos.slice(1).forEach((l, i) => { if (!l.some(v => !vazio(v))) return; const q = idDe(l[0]), onde = `Pagamentos, linha ${i + 2}`; if (!q) { ruins.push(onde); return; } const k = 'pagos.' + q.join(''), data = leia(l[2], 'data'), valor = leia(l[3], 'brl'), prev = leia(l[9], 'brl'), div = [5, 6, 7, 8].map(j => leia(l[j], 'brl'));
      if (data === undefined || valor === undefined || div.includes(undefined)) return volta(k, onde);
      P[k] = { data: data || '', valor: valor === null || (typeof prev === 'number' && Math.abs(valor - prev) < .005) ? null : valor, quem: leia(l[4], 'txt') || '', div: div.some(v => v !== null) ? div : null }; });
    if (tem('Extras')) V.Extras.slice(1).forEach((l, i) => { if (!l.some(v => !vazio(v))) return; const id = String(l[4] || '').trim() || 'p' + (i + 2) + '-' + String(l[0] || '') + '-' + String(l[2] || ''), k = 'extras.' + id.replace(/[^\w-]/g, '_'), data = leia(l[0], 'data'), valor = leia(l[2], 'brl'); if (data === undefined || valor === undefined) return volta(k, `Extras, linha ${i + 2}`);
      P[k] = { data: data || '', desc: leia(l[1], 'txt') || '', valor, quem: leia(l[3], 'txt') || '' }; });
    if (tem('Tabela oficial')) V['Tabela oficial'].slice(1).forEach((l, i) => { if (!l.some(v => !vazio(v))) return; const q = idDe(l[0]), v = [1, 2, 3, 4, 5].map(j => leia(l[j], 'brl')), onde = `Tabela oficial, linha ${i + 2}`; if (!q) { ruins.push(onde); return; } const k = `oficial.${q[0] === 'o' ? 'obra' : 'amort'}.${q[1] - 1}`; if (q[1] < 1 || q[1] > (q[0] === 'o' ? 60 : 420)) { ruins.push(onde); return; } if (v.includes(undefined)) return volta(k, onde); if (v.some(x => x !== null)) P[k] = v; });
    return { P, ruins, faltam };
  }
  // A aba já está igual ao que o app escreveria? (evita gravar à toa)
  const limpa = L => { const r = L.map(l => { const x = l.map(v => v && typeof v === 'object' ? v.v : v).map(v => vazio(v) ? null : v); while (x.length && x[x.length - 1] === null) x.pop(); return x; }); while (r.length && !r[r.length - 1].length) r.pop(); return r; };
  const mesma = (linhas, valores, cols) => { const a = limpa(linhas), b = limpa((valores || []).map(l => l.slice(0, cols))); return a.length === b.length && a.every((l, i) => l.length === b[i].length && l.every((v, j) => igual(v, b[i][j]))); };
  return { ORDEM, COLUNAS, plano, inteiro, junta, igual, mudancas, paraAbas, deAbas, mesma, limpa };
});

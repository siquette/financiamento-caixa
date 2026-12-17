/* Motor de cálculo: mesmas contas da planilha, sem tela.
   Datas = dias inteiros desde 1970 (UTC), para não ter erro de fuso. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.Motor = f(); })(this, function () {
  'use strict';
  const DIA = 864e5, SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const deISO = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / DIA : null; };
  const paraISO = d => d == null ? '' : new Date(d * DIA).toISOString().slice(0, 10);
  const ano = d => new Date(d * DIA).getUTCFullYear();
  const semana = d => new Date(d * DIA).getUTCDay();
  const num = x => typeof x === 'number' && isFinite(x) ? x : 0;
  const tem = x => typeof x === 'number' && isFinite(x);
  const soma = (l, f) => l.reduce((a, x) => a + num(f ? f(x) : x), 0);

  // EDATE do Excel: soma meses e, se o dia não existe no mês, usa o último dia
  function maisMeses(d, n) {
    const t = new Date(d * DIA), y = t.getUTCFullYear(), m = t.getUTCMonth() + n;
    const ult = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return Date.UTC(y, m, Math.min(t.getUTCDate(), ult)) / DIA;
  }
  // PMT e NPER do Excel, já com sinal positivo
  const pmt = (i, n, pv) => n <= 0 ? 0 : i === 0 ? pv / n : pv * i / (1 - Math.pow(1 + i, -n));
  const nper = (i, p, pv) => i === 0 ? pv / p : Math.log(p / (p - pv * i)) / Math.log(1 + i);

  // ---------- Feriados ----------
  function pascoa(y) { // algoritmo de Meeus/Butcher
    const a = y % 19, b = y / 100 | 0, c = y % 100, d = b >> 2, e = b % 4, f = (b + 8) / 25 | 0, g = (b - f + 1) / 3 | 0,
      h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = (a + 11 * h + 22 * l) / 451 | 0,
      q = h + l - 7 * m + 114;
    return Date.UTC(y, (q / 31 | 0) - 1, q % 31 + 1) / DIA;
  }
  const FIXOS = [['01-01', 'Confraternização Universal', 'Nacional', 1], ['01-25', 'Aniversário de São Paulo', 'Municipal', 0],
    ['04-21', 'Tiradentes', 'Nacional', 1], ['05-01', 'Dia do Trabalho', 'Nacional', 1], ['07-09', 'Revolução Constitucionalista (SP)', 'Estadual', 0],
    ['09-07', 'Independência', 'Nacional', 1], ['10-12', 'Nossa Senhora Aparecida', 'Nacional', 1], ['11-02', 'Finados', 'Nacional', 1],
    ['11-15', 'Proclamação da República', 'Nacional', 1], ['11-20', 'Consciência Negra', 'Nacional', 1], ['12-25', 'Natal', 'Nacional', 1],
    ['12-31', 'Último dia do ano (bancos sem atendimento)', 'Bancário', 1]];
  const MOVEIS = [[-48, 'Carnaval (segunda)', 'Bancário'], [-47, 'Carnaval (terça)', 'Bancário'], [-2, 'Sexta-feira Santa', 'Nacional'], [60, 'Corpus Christi', 'Bancário']];
  function feriadosDoAno(y) {
    const p = pascoa(y);
    return FIXOS.map(f => ({ d: deISO(y + '-' + f[0]), nome: f[1], tipo: f[2], adia: !!f[3] }))
      .concat(MOVEIS.map(f => ({ d: p + f[0], nome: f[1], tipo: f[2], adia: true }))).sort((a, b) => a.d - b.d);
  }
  // fer = { meus:[{data,nome,tipo,adia}], troca:{'2026-01-25':true} }
  function calendario(fer, de, ate) {
    const m = new Map(), troca = (fer && fer.troca) || {};
    for (const x of (fer && fer.meus) || []) { const d = deISO(x.data); if (d != null && x.adia !== false && !m.has(d)) m.set(d, x.tipo || ''); }
    for (let y = de; y <= ate; y++) for (const x of feriadosDoAno(y)) {
      const t = troca[paraISO(x.d)], adia = t === undefined ? x.adia : t;
      if (adia && !m.has(x.d)) m.set(x.d, x.tipo);
    }
    return m;
  }
  const caiEm = (d, cal) => { const s = semana(d); return s === 6 ? 'Sábado' : s === 0 ? 'Domingo' : cal.has(d) ? (cal.get(d) === 'Bancário' ? 'Sem banco' : 'Feriado') : 'Dia útil'; };
  const pagarAte = (d, cal) => { while (semana(d) === 0 || semana(d) === 6 || cal.has(d)) d++; return d; };

  // ---------- Contrato ----------
  function contrato(c) {
    const V = num(c.valor), j = num(c.juros), n = num(c.prazo), sac = c.sistema === 'SAC';
    const r = { mipPct: V > 0 ? num(c.mip1) / V : 0, dataAmort: deISO(c.data1) == null ? null : maisMeses(deISO(c.data1), num(c.obra)) };
    r.prestCalc = n > 0 ? (sac ? V / n + V * j / 12 : pmt(j / 12, n, V)) : 0;
    r.difPrest = tem(c.prest1) ? c.prest1 - r.prestCalc : 0;
    r.bolCalc = r.prestCalc + num(c.mip1) + num(c.dfi) + num(c.taxa);
    r.difBol = tem(c.bol1) ? c.bol1 - r.bolCalc : 0;
    r.sobra = num(c.compra) - V - num(c.proprios) - num(c.fgts) - num(c.subsidio);
    const ps = (c.pessoas || []).slice(0, num(c.n)), algum = (c.pessoas || []).some(p => tem(p.pct));
    r.somaPct = algum ? soma(ps, p => p.pct) : 1;
    return r;
  }

  function oficialBate(c, of, k) { // mesma regra da célula B20
    const O = (of && of.obra) || [], A = (of && of.amort) || [], o0 = O[0] || [], a0 = A[0] || [], oz = O[num(c.obra) - 1] || [];
    const q = (l) => l.filter(x => x && tem(x[0])).length, perto = (a, b, t) => Math.abs(num(a) - num(b)) < t, V = num(c.valor);
    return q(A) === num(c.prazo) && q(O) === num(c.obra) && num(c.prazo) > 0 &&
      Math.abs(num(a0[4]) + num(a0[0]) - V * num(c.juros) / 12 - V) < 1 && perto(a0[0], k.prestCalc, .05) && perto(a0[1], c.mip1, .005) &&
      perto(a0[2], c.dfi, .005) && perto(a0[3], c.taxa, .005) && perto(o0[1], c.mipObra, .005) && perto(o0[2], c.dfi, .005) && perto(o0[3], c.taxa, .005) &&
      perto(oz[4], V, 1) && (!tem(c.b1) || Math.abs(soma(o0.slice(0, 4)) - c.b1) < .01) && (!tem(c.bUlt) || Math.abs(soma(oz.slice(0, 4)) - c.bUlt) < .01) && num(c.tr) === 0;
  }

  function obraCalc(c, i) { // boleto estimado da obra nº i+1
    const V = num(c.valor), m = Math.max(1, num(c.obra) - 1);
    return num(c.b1) > 0 && num(c.bUlt) > 0 ? c.b1 + (c.bUlt - c.b1) * i / m
      : V * (num(c.liberado) + (1 - num(c.liberado)) * i / m) * num(c.juros) / 12 + num(c.mipObra) + num(c.dfi) + num(c.taxa);
  }
  function amortCalc(c, k, i) { const V = num(c.valor), n = num(c.prazo); return c.sistema === 'SAC' ? V / n + (V - V / n * i) * num(c.juros) / 12 : k.prestCalc; }

  function tabelas(c, of, cal, k) {
    const usa = oficialBate(c, of, k), V = num(c.valor), j = num(c.juros), tr = num(c.tr), N = num(c.prazo), nO = num(c.obra), d1 = deISO(c.data1);
    const ext = num(c.mipObra) + num(c.dfi) + num(c.taxa), OB = [], AM = [];
    const lib = num(c.b1) > 0 ? Math.min(1, (c.b1 - ext) / (V * j / 12)) : num(c.liberado);
    const linha = (n, tipo, d, p, mip, dfi, taxa, saldo) => ({ n, tipo, id: (tipo === 'obra' ? 'o' : 'a') + n, d, cai: caiEm(d, cal), ate: pagarAte(d, cal), prest: p, mip, dfi, seg: mip + dfi, taxa, total: p + mip + dfi + taxa, saldo });
    for (let i = 0; i < nO; i++) {
      const o = usa && of.obra[i], d = maisMeses(d1, i);
      OB.push(o ? linha(i + 1, 'obra', d, num(o[0]), num(o[1]), num(o[2]), num(o[3]), num(o[4]))
        : linha(i + 1, 'obra', d, obraCalc(c, i) - ext, num(c.mipObra), num(c.dfi), num(c.taxa), V * (lib + (1 - lib) * (nO > 1 ? i / Math.max(1, nO - 1) : 1))));
    }
    let s = V;
    for (let i = 0; i < N; i++) {
      const o = usa && of.amort[i], base = s * (1 + tr), jur = base * j / 12;
      const p = o ? num(o[0]) : c.sistema === 'SAC' ? base / (N - i) + jur : pmt(j / 12, N - i, base);
      const am = p - jur, sal = o ? num(o[4]) : Math.max(0, base - am);
      const l = linha(i + 1, 'amort', maisMeses(k.dataAmort, i), p, o ? num(o[1]) : base * k.mipPct, o ? num(o[2]) : num(c.dfi), o ? num(o[3]) : num(c.taxa), sal);
      l.juros = jur; l.amort = am; AM.push(l); s = sal;
    }
    return { usa, obra: OB, amort: AM };
  }
  const totais = l => ({ prest: soma(l, x => x.prest), mip: soma(l, x => x.mip), dfi: soma(l, x => x.dfi), seg: soma(l, x => x.seg), taxa: soma(l, x => x.taxa), total: soma(l, x => x.total), juros: soma(l, x => x.juros), amort: soma(l, x => x.amort) });

  // ---------- Resumo ----------
  function resumo(t) {
    const tO = totais(t.obra), tA = totais(t.amort), anos = new Map();
    for (const x of t.obra.concat(t.amort)) { const y = ano(x.d), a = anos.get(y) || { ano: y, total: 0, n: 0 }; a.total += x.total; a.n++; anos.set(y, a); }
    const porAno = new Map();
    for (const x of t.amort) { const y = ano(x.d), a = porAno.get(y) || { ano: y, amort: 0, juros: 0, outros: 0, saldo: 0 }; a.amort += x.amort; a.juros += x.juros; a.outros += x.seg + x.taxa; a.saldo = x.saldo; porAno.set(y, a); }
    return { obra: tO, amort: tA, geral: tO.total + tA.total, anos: [...anos.values()], amortAno: [...porAno.values()],
      destino: [['Parcelas na obra', tO.total], ['Devolução do valor financiado', tA.amort], ['Juros', tA.juros], ['Seguros MIP + DFI', tA.seg], ['Taxa de administração', tA.taxa]] };
  }

  // ---------- Pagamentos ----------
  function pagamentos(t, pagos, c, hoje) {
    const nomes = (c.pessoas || []).map(p => p.nome || ''), um = num(c.n) === 1;
    const linhas = t.obra.concat(t.amort).map(x => {
      const p = (pagos || {})[x.id] || null, ok = !!p, div = p && p.div && p.div.some(tem) ? p.div : null, entra = ok ? (tem(p.valor) ? p.valor : x.total) : 0;
      return { ...x, p, ok, entra, sit: ok ? 'Pago' : x.ate < hoje ? 'Vencido: conferir' : x.ate <= hoje + 30 ? 'Vence em 30 dias' : 'A vencer',
        modo: div ? 'manual' : p && p.quem ? p.quem : um ? nomes[0] || '' : '', div, divOk: !div ? '' : Math.abs(soma(div) - entra) < .01 ? 'ok' : 'Soma não bate' };
    });
    const g = (nome, tipo) => { const l = linhas.filter(x => x.tipo === tipo), f = l.filter(x => !x.ok), v = f.filter(x => x.sit.startsWith('Vencido'));
      return { nome, previsto: soma(l, x => x.total), pago: soma(l, x => x.entra), falta: soma(f, x => x.total), vencido: soma(v, x => x.total), qtd: v.length, n: l.length, nPagos: l.length - f.length }; };
    const gs = [g('CAIXA: obra', 'obra'), g('CAIXA: amortização', 'amort')], tot = { nome: 'Total' };
    for (const k of ['previsto', 'pago', 'falta', 'vencido', 'qtd', 'n', 'nPagos']) tot[k] = gs[0][k] + gs[1][k];
    return { linhas, grupos: gs, total: tot, prox: linhas.find(x => !x.ok && x.ate >= hoje) || null };
  }

  function quemPagou(c, pg, extras) {
    const ex = extras || [], um = num(c.n) === 1, nomes = (c.pessoas || []).map(p => p.nome || ''), algum = (c.pessoas || []).some(p => tem(p.pct));
    const geral = pg.total.pago + soma(ex, x => x.valor), dono = x => num(x.valor) === 0 ? '' : x.quem || (um ? nomes[0] : '') || '';
    const ps = [];
    for (let i = 0; i < num(c.n); i++) {
      const nome = nomes[i]; if (!nome) continue;
      const parte = algum ? num(c.pessoas[i].pct) : 1 / c.n;
      const pagou = soma(pg.linhas.filter(x => x.ok && x.div), x => x.div[i]) + soma(pg.linhas.filter(x => x.modo === nome && !x.div), x => x.entra) + soma(ex.filter(x => dono(x) === nome), x => x.valor);
      ps.push({ nome, parte, pagou, pct: geral ? pagou / geral : 0, seria: parte * geral, acerto: pagou - parte * geral, pctPrev: pg.total.previsto ? pagou / pg.total.previsto : 0 });
    }
    return { pessoas: ps, geral, semDono: Math.round((geral - soma(ps, p => p.pagou)) * 100) / 100 };
  }

  // ---------- Simulador ----------
  const EPS = .005;
  function simular(c, k, sim) {
    const N = num(c.prazo), i = num(c.juros) / 12, tr = num(c.tr), V = num(c.valor), sac = c.sistema === 'SAC', L = [];
    const fixo = num(c.taxa) + num(c.dfi), cada = num(sim.cada), de = num(sim.de), ate = num(sim.ate);
    const aporte = n => soma((sim.avulsos || []).filter(a => a.n === n), a => a.v) + (cada > 0 && n >= de && n <= ate && (n - de) % cada === 0 ? num(sim.aporte) : 0);
    let a = V, b = V, m = V, rest = N;
    for (let n = 1; n <= 420; n++) {
      const l = { n, d: maisMeses(k.dataAmort, n - 1), ap: aporte(n) };
      const par = s => s > EPS && n <= N ? (sac ? s / (N - n + 1) + s * i : pmt(i, N - n + 1, s)) : 0;
      l.sA = a * (1 + tr); l.pA = par(l.sA); l.fA = l.pA === 0 ? 0 : Math.max(0, l.sA * (1 + i) - l.pA);
      l.rB = rest; l.sB = b * (1 + tr);
      l.pB = l.sB <= EPS || rest <= 0 ? 0 : rest <= 1 ? l.sB * (1 + i) : sac ? l.sB / rest + l.sB * i : pmt(i, rest, l.sB);
      l.aB = l.pB === 0 ? 0 : Math.min(l.ap, Math.max(0, l.sB * (1 + i) - l.pB));
      l.fB = l.pB === 0 ? 0 : Math.max(0, l.sB * (1 + i) - l.pB - l.aB);
      l.rB2 = l.fB <= EPS ? 0 : l.aB > 0 ? (sac ? l.fB / (l.sB / rest) : nper(i, l.pB, l.fB)) : rest - 1;
      l.sC = m * (1 + tr); l.pC = par(l.sC);
      l.aC = l.pC === 0 ? 0 : Math.min(l.ap, Math.max(0, l.sC * (1 + i) - l.pC));
      l.fC = l.pC === 0 ? 0 : Math.max(0, l.sC * (1 + i) - l.pC - l.aC);
      L.push(l); a = l.fA; b = l.fB; m = l.fC; rest = l.rB2;
    }
    const prim = (L.find(l => l.ap > 0) || { n: 0 }).n;
    const res = (S, P, A) => { const qtd = L.filter(l => l[P] > EPS).length, parcelas = soma(L, l => l[P]), aportes = A ? soma(L, l => l[A]) : 0;
      return { qtd, ult: L[Math.max(0, qtd - 1)].d, nova: prim === 0 ? L[0][P] : prim >= 420 ? 0 : L[prim][P], parcelas, aportes, juros: soma(L, l => l[S]) * i, fixo: qtd * fixo, total: parcelas + aportes + qtd * fixo }; };
    const R = [res('sA', 'pA'), res('sB', 'pB', 'aB'), res('sC', 'pC', 'aC')];
    R.forEach(r => { r.menos = R[0].qtd - r.qtd; r.reduz = r.nova === 0 ? 0 : R[0].nova - r.nova; r.ecoJuros = R[0].juros - r.juros; r.eco = R[0].total - r.total; });
    return { linhas: L, res: R, prim };
  }

  // ---------- Investir x amortizar ----------
  const CEN = ['Hoje', 'Queda moderada', 'Queda forte'];
  const OPC = ['Tesouro Selic', 'Tesouro Prefixado', 'Tesouro IPCA+', 'CDB', 'LCI/LCA já aplicada até 31/12/2026', 'LCI/LCA comprada de 2027 em diante', 'Fundo Simples', 'Fundo Referenciado DI', 'Poupança'];
  const ir = a => { const d = a * 365; return d <= 180 ? .225 : d <= 360 ? .2 : d <= 720 ? .175 : .15; };
  function investir(c, k, v) {
    const X = num(v.dinheiro), Y = num(v.anos), mip = k.mipPct * 12, cu = v.custodia, ce = CEN.map((_, z) => {
      const g = n => num(v.taxas[n][z]), selic = g('selic'), cdi = g('cdi'), ipca = g('ipca'), tr = g('tr');
      const custo = Math.pow(1 + num(c.juros) / 12, 12) * (1 + tr) - 1 + mip;
      const bruto = [selic - cu * Math.max(0, X - 10000) / (X || 1), g('pre') - cu, (1 + ipca) * (1 + g('real')) - 1 - cu, cdi * v.cdb, cdi * v.lci, cdi * v.lci, cdi - v.admSimples, cdi - v.admDI,
        selic > .085 ? Math.pow(1.005 * Math.pow(1 + tr, 1 / 12), 12) - 1 : (1 + .7 * selic) * (1 + tr) - 1];
      const vira = (b, o, a) => o === 8 ? X * Math.pow(1 + b, a) : o >= 6 ? X * (1 + (Math.pow(1 + .85 * (Math.sqrt(1 + b) - 1), 2 * a) - 1) * (1 - (ir(a) - .15) / .85))
        : X * (1 + (Math.pow(1 + b, a) - 1) * (1 - (o === 4 ? 0 : o === 5 ? .05 : ir(a))));
      const fim = bruto.map((b, o) => vira(b, o, Y)), liq = fim.map(f => Math.pow(f / (X || 1), 1 / Y) - 1);
      return { custo, bruto, fim, liq, vira };
    });
    const z = Math.max(0, CEN.indexOf(v.cenario)), e = ce[z], am = X * Math.pow(1 + e.custo, Y);
    const opcoes = OPC.map((nome, o) => ({ nome, bruto: e.bruto[o], liq: e.liq[o], fim: e.fim[o], amort: am, dif: e.fim[o] - am, ganha: e.fim[o] - am > 0 ? 'Investir' : 'Amortizar',
      empate: o >= 6 ? null : Math.pow((Math.pow(1 + e.custo, Y) - 1) / (1 - (o === 4 ? 0 : o === 5 ? .05 : ir(Y))) + 1, 1 / Y) - 1 }));
    const anos = []; for (let a = 0; a <= 10; a++) anos.push({ ano: a, amort: X * Math.pow(1 + e.custo, a), cdb: a ? e.vira(e.bruto[3], 3, a) : X, ipca: a ? e.vira(e.bruto[2], 2, a) : X, poup: X * Math.pow(1 + e.bruto[8], a) });
    return { cen: ce, opcoes, anos, ganham: opcoes.filter(o => o.dif > 0).length, mip };
  }

  // ---------- O que é obrigatório ----------
  // Sem estes dados a conta não existe ou sai errada sem ninguém perceber (sem juros, o total caía pela metade).
  // Um 0 digitado vale como resposta. Vazio, não.
  const exigidos = c => [['valor', 'Valor financiado', num(c.valor) > 0], ['juros', 'Juros nominais ao ano', tem(c.juros)], ['prazo', 'Prazo de amortização', num(c.prazo) > 0], ['obra', 'Meses de obra', tem(c.obra)], ['data1', 'Data do 1º boleto', deISO(c.data1) != null]].map(([k, rot, ok]) => ({ k, rot, ok }));
  // Não impedem a conta, mas sem eles o boleto estimado sai diferente do real. Com a tabela oficial, não fazem falta.
  const ajudam = (c, usa) => (usa ? [] : [['taxa', 'Taxa de administração', tem(c.taxa)], ['dfi', 'Seguro DFI', tem(c.dfi)], ['mip1', 'Seguro MIP na amortização', tem(c.mip1)], ...(num(c.obra) > 0 ? [['b1', '1º boleto da obra', tem(c.b1)], ['bUlt', 'Último boleto da obra', tem(c.bUlt)]] : [])]).concat(semNome(c)).filter(x => !x[2]).map(([k, rot, , gente]) => ({ k, rot, gente: !!gente }));
  const semNome = c => num(c.n) > 1 ? (c.pessoas || []).slice(0, num(c.n)).map((p, i) => [`pessoas.${i}.nome`, `Nome da pessoa ${i + 1}`, !!(p && p.nome), true]) : [];

  // ---------- Junta tudo ----------
  // opc.aceita: faz a conta mesmo com dado faltando, como o Excel faz. Só para conferir contra a planilha.
  function calcular(S, hoje, opc) {
    const c = S.contrato, falta = exigidos(c).filter(x => !x.ok), pronto = opc && opc.aceita ? num(c.valor) > 0 && num(c.prazo) > 0 && deISO(c.data1) != null : !falta.length, k = contrato(c);
    if (!pronto) return { pronto, k, falta, ajuda: [] };
    const y = ano(deISO(c.data1)), cal = calendario(S.feriados, y - 1, y + Math.ceil((num(c.obra) + num(c.prazo)) / 12) + 1);
    const t = tabelas(c, S.oficial, cal, k), r = resumo(t), pg = pagamentos(t, S.pagos, c, hoje);
    return { pronto, k, cal, t, r, pg, q: quemPagou(c, pg, S.extras), falta, ajuda: ajudam(c, t.usa) };
  }
  return { SEM, CEN, OPC, deISO, paraISO, ano, semana, maisMeses, num, tem, soma, feriadosDoAno, calendario, caiEm, pagarAte, contrato, obraCalc, amortCalc, tabelas, totais, resumo, pagamentos, quemPagou, simular, investir, exigidos, calcular };
});

/* Lê a planilha .xlsx (modelo ou preenchida) e devolve os dados no formato do app. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.Importa = f(); })(this, function () {
  'use strict';
  return function (wb) {
    const W = n => wb.Sheets[n] || null, cel = (s, a) => s && s[a] ? s[a] : null;
    const n = (s, a) => { const c = cel(s, a); return c && typeof c.v === 'number' && c.t === 'n' ? c.v : null; };
    const t = (s, a) => { const c = cel(s, a); return c && c.v != null && c.t !== 'e' ? String(c.v).trim() : ''; };
    const d = (s, a) => { const v = n(s, a); return v && v > 20000 ? new Date(Math.round(v - 25569) * 864e5).toISOString().slice(0, 10) : ''; };
    const D = W('Dados do contrato');
    if (!D || !W('Pagamentos') || !W('Dados oficiais CAIXA')) throw new Error('modelo');
    const C = { nome: t(D, 'B3'), sistema: t(D, 'B6').toUpperCase() === 'SAC' ? 'SAC' : 'PRICE', data1: d(D, 'B9'), assinatura: d(D, 'B35') };
    for (const [k, a] of Object.entries({ valor: 'B4', juros: 'B5', prazo: 'B7', obra: 'B8', taxa: 'B11', dfi: 'B12', mipObra: 'B14', tr: 'B15', liberado: 'B16', cet: 'B17', b1: 'B23', bUlt: 'B24', prest1: 'B25', mip1: 'B26', bol1: 'B27', compra: 'B30', proprios: 'B31', fgts: 'B32', subsidio: 'B33', avaliacao: 'B34', n: 'B47' })) C[k] = n(D, a);
    C.n = C.n || 1;
    C.pessoas = [49, 50, 51, 52].map(r => ({ nome: t(D, 'A' + r), pct: n(D, 'B' + r) }));
    const O = W('Dados oficiais CAIXA'), le = (cols, max) => { const l = []; for (let r = 15; r < 15 + max; r++) l.push([...cols].map(c => n(O, c + r))); while (l.length && l[l.length - 1].every(x => x === null)) l.pop(); return l; };
    const oficial = { obra: le('CDEFG', 60), amort: le('NOPQR', 420) };
    const P = W('Pagamentos'), pagos = {}; let h = 1; while (h < 40 && t(P, 'A' + h) !== 'Vencimento') h++;
    for (let i = 1; i <= 480; i++) {
      const r = h + i; if (t(P, 'H' + r) !== 'Sim') continue;
      const div = [...'OPQR'].map(c => n(P, c + r)), x = { data: d(P, 'I' + r), valor: n(P, 'K' + r), quem: t(P, 'N' + r) };
      if (div.some(v => v !== null)) x.div = div;
      pagos[i <= (C.obra || 0) ? 'o' + i : 'a' + (i - (C.obra || 0))] = x;
    }
    const Q = W('Quem pagou'), extras = [];
    for (let r = 16; r <= 45; r++) if (n(Q, 'C' + r) !== null || t(Q, 'B' + r)) extras.push({ id: 'x' + r, data: d(Q, 'A' + r), desc: t(Q, 'B' + r), valor: n(Q, 'C' + r), quem: t(Q, 'D' + r) });
    const Z = W('Simulador'), sim = { aporte: n(Z, 'B11') || 0, cada: n(Z, 'B12') || 0, de: n(Z, 'B13') || 0, ate: n(Z, 'B14') || 0, avulsos: [] };
    for (let r = 17; r <= 28; r++) if (n(Z, 'A' + r)) sim.avulsos.push({ n: n(Z, 'A' + r), v: n(Z, 'B' + r) || 0 });
    const I = W('Investir x Amortizar'), tr3 = r => ['B', 'C', 'D'].map(c => n(I, c + r) || 0);
    const inv = I ? { dinheiro: n(I, 'B4') || 0, anos: n(I, 'B6') || 5, cenario: t(I, 'B7') || 'Hoje', cdb: n(I, 'B9') || 0, lci: n(I, 'B10') || 0, admSimples: n(I, 'B11') || 0, admDI: n(I, 'B12') || 0, custodia: n(I, 'B13') || 0,
      taxas: { selic: tr3(16), cdi: tr3(17), ipca: tr3(18), tr: tr3(19), pre: tr3(20), real: tr3(21) } } : null;
    const F = W('Feriados'), feriados = { meus: [], troca: {} }, padrao = { Municipal: false, Estadual: false };
    if (F) {
      for (let r = 6; r <= 15; r++) if (d(F, 'A' + r)) feriados.meus.push({ data: d(F, 'A' + r), nome: t(F, 'B' + r), tipo: t(F, 'C' + r), adia: t(F, 'D' + r) !== 'Não' });
      for (let r = 16; r <= 900; r++) { const q = d(F, 'A' + r); if (!q) continue; const sim2 = t(F, 'D' + r) !== 'Não', pd = padrao[t(F, 'C' + r)] !== false; if (sim2 !== pd) feriados.troca[q] = sim2; }
    }
    return { contrato: C, oficial, pagos, extras, sim, inv, feriados };
  };
});

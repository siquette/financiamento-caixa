/* Gráficos desenhados na largura real da tela. Todos devolvem texto HTML/SVG. */
(function () {
  'use strict';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const passo = (max, n) => { const b = max / n, p = Math.pow(10, Math.floor(Math.log10(b || 1))), q = b / p; return (q <= 1 ? 1 : q <= 2 ? 2 : q <= 2.5 ? 2.5 : q <= 5 ? 5 : 10) * p; };
  const curto = v => { const a = Math.abs(v); return a >= 1e6 ? (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : a >= 1e3 ? (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : v.toLocaleString('pt-BR', { maximumFractionDigits: 0 }); };
  const legenda = s => '<div class="leg">' + s.map(x => `<span><i style="background:${x.cor}"></i>${esc(x.nome)}</span>`).join('') + '</div>';
  function eixoY(max, h, w, e, topo) { const p = passo(max, 4), m = Math.ceil(max / p - 1e-9) * p || 1, y = v => topo + (h - topo) * (1 - v / m); let s = '';
    for (let v = 0; v <= m + 1e-9; v += p) s += `<line class="ei" x1="${e}" x2="${w}" y1="${y(v)}" y2="${y(v)}"/><text x="${e - 6}" y="${y(v) + 4}" text-anchor="end">${curto(v)}</text>`; return { y, s, m }; }
  // colunas (simples ou empilhadas): dados=[{x,v:[...],t}]
  function colunas(dados, o) {
    const w = o.w, H = o.h || 210, e = 52, h = H - 22, max = Math.max(1, ...dados.map(d => d.v.reduce((a, b) => a + Math.max(0, b), 0))), E = eixoY(max, h, w, e, 8), n = dados.length, cw = (w - e) / n, g = cw > 8 ? 2 : 1, bw = Math.min(28, cw - g), cada = Math.ceil(n / Math.max(2, Math.floor((w - e) / 46)));
    let s = E.s;
    dados.forEach((d, i) => { const x = e + i * cw + (cw - bw) / 2; let y = E.y(0); const u = d.v.reduce((a, b, j) => b > 0 ? j : a, 0);
      d.v.forEach((v, j) => { if (v <= 0) return; const al = E.y(0) - E.y(v), esp = j && al > 4 ? 1.5 : 0, r = j === u ? Math.min(4, bw / 2, al) : 0, t = y - al, b = y - esp;
        s += `<path fill="${o.cores[j]}" d="M${x} ${b}V${t + r}Q${x} ${t} ${x + r} ${t}H${x + bw - r}Q${x + bw} ${t} ${x + bw} ${t + r}V${b}Z"/>`; y = t; });
      if (i % cada === 0) s += `<text x="${e + i * cw + cw / 2}" y="${H - 4}" text-anchor="middle">${esc(d.x)}</text>`;
      s += `<rect x="${e + i * cw}" y="0" width="${cw}" height="${h}" fill="transparent" data-t="${esc(d.t)}"/>`; });
    return `<svg viewBox="0 0 ${w} ${H}" height="${H}" role="img" aria-label="${esc(o.alt)}">${s}</svg>`;
  }
  const LIN = {};
  // linhas: series=[{nome,cor,p:[...]}], xs = rótulos
  function linhas(id, series, o) {
    const w = o.w, H = o.h || 220, e = 52, h = H - 22, n = o.xs.length, max = Math.max(1, ...series.flatMap(s => s.p.filter(v => v != null))), E = eixoY(max, h, w - 8, e, 8), X = i => e + (w - 8 - e) * i / Math.max(1, n - 1);
    let s = E.s; const k = Math.max(2, Math.min(n - 1, Math.floor((w - e) / 70)));
    for (let j = 0; j <= k; j++) { const i = Math.round((n - 1) * j / k); s += `<text x="${X(i)}" y="${H - 4}" text-anchor="${j === k ? 'end' : j ? 'middle' : 'start'}">${esc(o.xs[i])}</text>`; }
    series.forEach((q, z) => { let d = '', on = false; q.p.forEach((v, i) => { if (v == null) { on = false; return; } d += (on ? 'L' : 'M') + X(i).toFixed(1) + ' ' + E.y(v).toFixed(1); on = true; }); s += `<path d="${d}" fill="none" stroke="${q.cor}" stroke-width="2.2" stroke-linejoin="round"${q.tr ? ` stroke-dasharray="${q.tr}"` : ''}/>`; });
    LIN[id] = { X, y: E.y, n, series, xs: o.xt || o.xs, f: o.f, w, h };
    s += `<g data-mira="${id}"></g><rect x="${e}" y="0" width="${w - e}" height="${h}" fill="transparent" data-lin="${id}" style="touch-action:pan-y"/>`;
    return `<svg viewBox="0 0 ${w} ${H}" height="${H}" role="img" aria-label="${esc(o.alt)}">${s}</svg>`;
  }
  // barras deitadas: itens=[{n,v,t?,cor?}]
  const deitadas = (itens, f, cor) => { const m = Math.max(1e-9, ...itens.map(i => Math.abs(i.v))); return '<div class="bh">' + itens.map(i => `<div class="r"><div class="t"><span>${esc(i.n)}</span><b>${esc(f(i.v))}</b></div><div class="tr"><i style="left:0;width:${100 * Math.abs(i.v) / m}%;background:${i.cor || cor}"></i></div></div>`).join('') + '</div>'; };
  // barras para os dois lados do zero
  const duplas = (itens, f, pos, neg) => { const a = Math.max(0, ...itens.map(i => i.v)), b = Math.max(0, ...itens.map(i => -i.v)), T = a + b || 1, z = 100 * b / T; return '<div class="bh">' + itens.map(i => `<div class="r"><div class="t"><span>${esc(i.n)}</span><b>${esc(f(i.v))}</b></div><div class="tr"><i style="${i.v >= 0 ? `left:${z}%;width:${100 * i.v / T}%;background:${pos}` : `right:${100 - z}%;width:${-100 * i.v / T}%;background:${neg};border-radius:4px 0 0 4px`}"></i><i style="left:${z}%;width:1px;background:var(--ink);border-radius:0"></i></div></div>`).join('') + '</div>'; };
  const grupos = (itens, series, f) => { const m = Math.max(1e-9, ...itens.flatMap(i => i.v)); return '<div class="bh">' + itens.map(i => `<div class="r"><div class="t"><span>${esc(i.n)}</span></div>${i.v.map((v, j) => `<div style="display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:10px;align-items:center"><div class="tr fi"><i style="left:0;width:${100 * Math.max(0, v) / m}%;background:${series[j].cor}"></i></div><span style="font-size:14px;text-align:right;font-variant-numeric:tabular-nums">${esc(f(v))}</span></div>`).join('')}</div>`).join('') + '</div>'; };

  // Balão de leitura, por mouse ou toque
  const dica = () => document.getElementById('dica');
  function mostra(txt, x, y) { const d = dica(); d.textContent = txt; d.hidden = false; const r = d.getBoundingClientRect(); d.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x - r.width / 2)) + 'px'; d.style.top = (y - r.height - 14 < 8 ? y + 18 : y - r.height - 14) + 'px'; }
  function some() { dica().hidden = true; document.querySelectorAll('[data-mira]').forEach(g => { g.innerHTML = ''; }); }
  function mexe(ev) {
    const a = ev.target.closest && ev.target.closest('[data-t],[data-lin]'); if (!a) return some();
    if (a.dataset.t) return mostra(a.dataset.t, ev.clientX, ev.clientY);
    const L = LIN[a.dataset.lin]; if (!L) return; const b = a.ownerSVGElement.getBoundingClientRect(), px = (ev.clientX - b.left) * L.w / b.width, x0 = L.X(0), x1 = L.X(L.n - 1), i = Math.max(0, Math.min(L.n - 1, Math.round((px - x0) / (x1 - x0) * (L.n - 1))));
    const g = a.ownerSVGElement.querySelector('[data-mira]'); g.innerHTML = `<line x1="${L.X(i)}" x2="${L.X(i)}" y1="0" y2="${L.h}" stroke="var(--mut)"/>` + L.series.map(s => s.p[i] == null ? '' : `<circle cx="${L.X(i)}" cy="${L.y(s.p[i])}" r="4.5" fill="${s.cor}" stroke="var(--bg)" stroke-width="2"/>`).join('');
    mostra(L.xs[i] + '\n' + L.series.filter(s => s.p[i] != null).map(s => s.nome + ': ' + L.f(s.p[i])).join('\n'), ev.clientX, ev.clientY);
  }
  document.addEventListener('pointermove', mexe); document.addEventListener('pointerdown', mexe); addEventListener('scroll', some, { passive: true });
  window.Graf = { esc, colunas, linhas, deitadas, duplas, grupos, legenda, curto };
})();

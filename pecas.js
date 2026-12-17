/* Peças do sistema visual. O arquivo é o mesmo nos dois apps: aqui se monta, no sistema.css se dá a aparência.
   Todo texto que chega é tratado como texto puro. Só "corpo" recebe HTML pronto. */
(function () {
  'use strict';
  const esc = window.Graf.esc, abertas = new Set();
  const miolo = (tit, apoio, valor, o) => `<span>${o.alerta ? '<i class="bola"></i>' : ''}<span class="tit${o.forte ? ' forte' : ''}">${esc(tit)}</span>${apoio ? `<span class="ap">${esc(apoio)}</span>` : ''}</span><span class="v">${esc(valor || '')}</span>`;

  // Linha que abre: já mostra o número principal. O app lembra quais estão abertas ao marcar um pagamento
  const linha = (id, tit, apoio, valor, corpo, o = {}) => `<details class="ln" data-ln="${id}"${abertas.has(id) ? ' open' : ''}><summary><span class="li">${miolo(tit, apoio, valor, o)}</span></summary><div class="dentro">${corpo}</div></details>`;
  // Linha que leva a outro lugar
  const atalho = (acao, tit, apoio, valor, o = {}) => `<button class="li" data-a="${acao}"${o.ir ? ` data-ir="${esc(o.ir)}"` : ''}>${miolo(tit, apoio, valor, o)}</button>`;
  const linhas = l => { l = l.filter(Boolean); return l.length ? `<div class="linhas">${l.join('')}</div>` : ''; };

  // Boleto: o círculo marca, o resto abre os detalhes. b = { id, nome, apoio, valor, pago, venceu }
  const boleto = b => `<li><button class="marca${b.venceu ? ' venceu' : ''}" data-a="paga" data-id="${esc(b.id)}" aria-pressed="${!!b.pago}" aria-label="${b.pago ? 'Desmarcar' : 'Marcar como pago'}: ${esc(b.nome)}"><i></i></button><button class="diz" data-a="abre" data-id="${esc(b.id)}"><span>${esc(b.nome)}<span class="ap">${b.alerta ? '<i class="bola"></i>' : ''}${esc(b.apoio)}</span></span><span class="v">${esc(b.valor)}</span></button></li>`;
  const boletos = l => `<ul class="bos">${l.map(boleto).join('')}</ul>`;

  // Cartão do próximo vencimento. c = { diz, valor, data, ate, id } com um boleto, ou com lista no lugar de id quando são vários no mesmo dia
  const cartao = c => { const t = `<span class="ap">${esc(c.diz)}</span><span class="num">${esc(c.valor)}</span><span>${esc(c.data)}</span>${c.ate ? `<span>${esc(c.ate)}</span>` : ''}`;
    return `<div class="cartao">${c.lista ? `<div class="diz">${t}</div>${boletos(c.lista)}` : `<div class="topo"><button class="diz" data-a="abre" data-id="${esc(c.id)}">${t}</button><button class="b1" data-a="paga" data-id="${esc(c.id)}">Paguei</button></div>`}</div>`; };

  // Filtro: l = [[valor, nome, quantos]]. A bolinha só aparece quando há algo vencido
  const conta = (nome, n) => `${n ? '<i class="bola"></i>' : ''}${esc(nome)}${n ? ' ' + n : ''}`;
  const filtro = (l, atual, nome) => `<div class="sel" role="group" aria-label="${esc(nome)}">${l.map(x => `<button data-a="filtro" data-v="${x[0]}" aria-pressed="${x[0] === atual}">${conta(x[1], x[2])}</button>`).join('')}</div>`;

  // Janelas: l = [{ e: 'pago' | 'venceu' | '', parte: 0 a 1, prox, t: balão }]. A primeira fica embaixo, à esquerda
  const janelas = (tit, conta, l, diz) => { const and = []; for (let i = 0; i < l.length; i += 12) and.unshift([...l.slice(i, i + 12), ...Array(Math.max(0, 12 - (l.length - i))).fill(null)]);
    return `<div class="obra"><div class="tit"><span>${esc(tit)}</span><span class="ap">${esc(conta)}</span></div><div class="janelas" id="janelas" role="img" aria-label="${esc(diz)}">${and.flat().map(x => x ? `<i class="${x.e || (x.parte ? 'parte' : '')}${x.prox ? ' prox' : ''}"${x.parte && !x.e ? ` style="--p:${Math.round(100 * x.parte)}%"` : ''} data-t="${esc(x.t)}"></i>` : '<i class="vazia"></i>').join('')}</div></div>`; };

  document.addEventListener('toggle', e => { const id = e.target.dataset && e.target.dataset.ln; if (id) abertas[e.target.open ? 'add' : 'delete'](id); }, true);
  window.Pecas = { linha, atalho, linhas, boleto, boletos, cartao, conta, filtro, janelas, fechaTudo: () => abertas.clear() };
})();

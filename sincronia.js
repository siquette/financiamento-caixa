/* Login do Google e conversa com a planilha.
   O app salva primeiro no celular. Aqui a gente leva as mudanças para a planilha e traz as de lá. */
(function () {
  'use strict';
  const A = window.Abas, ID = (window.CONFIG || {}).CLIENT_ID || '', ESCOPO = 'https://www.googleapis.com/auth/drive.file';
  const SH = 'https://sheets.googleapis.com/v4/spreadsheets/', DR = 'https://www.googleapis.com/drive/v3/', MARCA = 'financiamento-caixa';
  const CM = 'financiamento-sincronia-v1', CT = 'financiamento-acesso', CE = 'financiamento-estado-login';
  const lê = (a, k) => { try { return JSON.parse(a.getItem(k)); } catch { return null; } }, guarda = (a, k, v) => { try { v == null ? a.removeItem(k) : a.setItem(k, JSON.stringify(v)); } catch { } };
  // meta = { email, id (planilha), base (última versão igual nos dois lados), quando }
  let meta = lê(localStorage, CM) || {}, acesso = lê(sessionStorage, CT), rodando = false, outraVez = false, relogio, H, cliente, conferida = '', situacao = '', adiada = false, falhas = 0, voltas = 0;
  const salvaMeta = () => guarda(localStorage, CM, meta), vale = () => !!acesso && acesso.ate > Date.now();
  const erro = (tipo, extra) => Object.assign(new Error(tipo), { tipo, extra });

  // ---------- login ----------
  let gis; const carrega = () => gis || (gis = new Promise((ok, no) => { if (window.google && google.accounts) return ok(); const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok; s.onerror = () => { gis = null; no(erro('rede')); }; document.head.append(s); }));
  function recebe(r) {
    if (r.error) return H.avisa(r.error === 'access_denied' ? 'Você não deu a permissão. Sem ela, os dados ficam só neste celular.' : 'O Google não deixou entrar. Tente de novo.');
    if (!String(r.scope || '').split(' ').includes(ESCOPO)) return H.avisa('Faltou marcar a permissão da planilha. Tente de novo e deixe a caixa marcada.');
    acesso = { v: r.access_token, ate: Date.now() + (Number(r.expires_in || 3600) - 60) * 1000 }; guarda(sessionStorage, CT, acesso); conferida = ''; sincroniza(true);
  }
  function entrar() { // precisa acontecer dentro do toque, senão o navegador bloqueia a janela
    if (!ID) return H.semConfig(); if (!navigator.onLine) return H.avisa('Sem internet agora. Seus dados continuam salvos no celular.');
    if (!(window.google && google.accounts)) { carrega().then(() => H.avisa('Pronto. Toque de novo para entrar.'), () => H.avisa('Não consegui falar com o Google.')); return; }
    cliente = cliente || google.accounts.oauth2.initTokenClient({ client_id: ID, scope: ESCOPO, callback: recebe, error_callback: e => { if (e && e.type === 'popup_failed_to_open') H.janelaBloqueada(); else H.avisa('A janela do Google fechou antes de terminar.'); } });
    cliente.requestAccessToken(meta.email ? { prompt: '', login_hint: meta.email } : { prompt: 'select_account' });
  }
  // Plano B, só para quando o celular não deixa abrir a janela do Google: vai e volta na mesma tela.
  const aqui = () => location.origin + location.pathname.replace(/index\.html$/, '');
  function entrarNaTela() { const e = crypto.randomUUID(); guarda(localStorage, CE, e); location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: ID, redirect_uri: aqui(), response_type: 'token', scope: ESCOPO, state: e, include_granted_scopes: 'true', ...(meta.email ? { login_hint: meta.email } : {}) }); }
  function voltaDoGoogle() { const h = location.hash.slice(1); if (!/(^|&)(access_token|error)=/.test(h)) return; const p = Object.fromEntries(new URLSearchParams(h)), e = lê(localStorage, CE); history.replaceState(null, '', aqui()); guarda(localStorage, CE, null); if (!e || p.state !== e) return; return p; }

  // ---------- conversa com o Google ----------
  async function api(url, method = 'GET', body) {
    if (!vale()) { acesso = null; throw erro('login'); } let r;
    try { r = await fetch(url, { method, headers: { Authorization: 'Bearer ' + acesso.v, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }); } catch { throw erro('rede'); }
    if (r.ok) return r.status === 204 ? null : r.json(); const t = await r.text();
    if (r.status === 401) { acesso = null; guarda(sessionStorage, CT, null); throw erro('login'); } if (r.status === 404) throw erro('sumiu'); if (r.status === 429 || /rateLimit|RATE_LIMIT/.test(t)) throw erro('limite');
    if (r.status === 403) throw erro(/SERVICE_DISABLED|accessNotConfigured/.test(t) ? 'api' : 'permissao'); throw erro('google', r.status);
  }
  const procura = async () => (await api(DR + 'files?' + new URLSearchParams({ q: `appProperties has { key='app' and value='${MARCA}' } and trashed = false`, orderBy: 'modifiedTime desc', fields: 'files(id,name)', pageSize: '10' }))).files || [];
  const cria = async nome => (await api(DR + 'files?fields=id', 'POST', { name: nome, mimeType: 'application/vnd.google-apps.spreadsheet', appProperties: { app: MARCA } })).id;
  const faixa = (a, p) => `'${a}'!A1:${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.min(26, p.gridProperties.columnCount) - 1]}`;
  async function leTudo(id) {
    const s = (await api(SH + id + '?fields=sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))')).sheets.map(x => x.properties), tem = A.ORDEM.filter(a => s.some(p => p.title === a)), V = {};
    if (tem.length) { const q = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER' }); tem.forEach(a => q.append('ranges', faixa(a, s.find(p => p.title === a)))); ((await api(SH + id + '/values:batchGet?' + q)).valueRanges || []).forEach((v, i) => { V[tem[i]] = v.values || []; }); }
    return { s, V };
  }
  const FMT = { brl: { type: 'CURRENCY', pattern: '"R$ "#,##0.00' }, pct: { type: 'PERCENT', pattern: '0.00##%' }, int: { type: 'NUMBER', pattern: '0' }, data: { type: 'DATE', pattern: 'dd/mm/yyyy' } };
  const celula = c => { const o = {}; if (c.v !== null) o.userEnteredValue = typeof c.v === 'number' ? { numberValue: c.v } : { stringValue: String(c.v) }; if (FMT[c.t]) o.userEnteredFormat = { numberFormat: FMT[c.t] }; return o; };
  const LARG = { Resumo: [320, 200], Contrato: [300, 180, 190], Pagamentos: [110, 110, 110, 120, 140, 130, 130, 130, 130, 130], Extras: [110, 260, 120, 140, 150], 'Tabela oficial': [110, 120, 100, 100, 100, 140], Ajustes: [330, 180, 190] };
  // Uma gravação só, com tudo dentro: ou entra inteira ou não entra nada. Assim a planilha nunca fica pela metade.
  async function grava(id, atual, P, R, criada) {
    const ab = A.paraAbas(P, R), q = [], soltas = atual.s.filter(p => !A.ORDEM.includes(p.title));
    A.ORDEM.forEach((a, i) => {
      const L = ab[a], nc = A.COLUNAS[a]; let p = atual.s.find(x => x.title === a), linhas = p ? p.gridProperties.rowCount : Math.max(60, L.length + 30); if (p && A.mesma(L, atual.V[a], nc)) return;
      if (!p) { const s = Math.floor(Math.random() * 1.9e9) + 1e4; p = { sheetId: s }; const cor = { red: .07, green: .32, blue: .36 }, um = { sheetId: s, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: nc };
        q.push({ addSheet: { properties: { sheetId: s, title: a, index: i, gridProperties: { rowCount: linhas, columnCount: nc + 2, frozenRowCount: 1 } } } },
          { repeatCell: { range: um, cell: { userEnteredFormat: { backgroundColor: cor, textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } } } }, fields: 'userEnteredFormat(backgroundColor,textFormat)' } },
          { addProtectedRange: { protectedRange: { range: { sheetId: s }, description: a === 'Resumo' ? 'O app preenche esta aba sozinho.' : 'Esta aba é do app de financiamento. Dá para editar, com cuidado.', warningOnly: true } } });
        LARG[a].forEach((w, c) => q.push({ updateDimensionProperties: { range: { sheetId: s, dimension: 'COLUMNS', startIndex: c, endIndex: c + 1 }, properties: { pixelSize: w }, fields: 'pixelSize' } })); }
      if (linhas < L.length) { linhas = L.length + 30; q.push({ updateSheetProperties: { properties: { sheetId: p.sheetId, gridProperties: { rowCount: linhas } }, fields: 'gridProperties.rowCount' } }); }
      const colunas = p.gridProperties ? p.gridProperties.columnCount : nc + 2; if (colunas < nc) q.push({ updateSheetProperties: { properties: { sheetId: p.sheetId, gridProperties: { columnCount: nc } }, fields: 'gridProperties.columnCount' } });
      q.push({ updateCells: { range: { sheetId: p.sheetId, startRowIndex: 0, endRowIndex: linhas, startColumnIndex: 0, endColumnIndex: nc }, rows: L.map(l => ({ values: l.map(celula) })), fields: 'userEnteredValue,userEnteredFormat.numberFormat' } });
    });
    if (criada && soltas.length === 1) q.push({ deleteSheet: { sheetId: soltas[0].sheetId } }); // a "Página1" vazia de uma planilha que acabou de nascer. Nunca apaga aba da pessoa.
    if (q.length) await api(SH + id + ':batchUpdate', 'POST', { requests: q }); return q.length;
  }

  // ---------- sincronizar ----------
  const temContrato = P => !!P['contrato.valor'], crus = ab => Object.fromEntries(A.ORDEM.map(a => [a, A.limpa(ab[a]).map(l => l.map(v => v === null ? '' : v))]));
  const padrao = P => { const R = H.calcula(P); return A.deAbas(crus(A.paraAbas(P, R)), {}).P; }; // mesma forma que a planilha devolve
  // O que sumiu da planilha de uma vez só: pode ser engano, então o app pergunta antes de apagar aqui.
  const sumiram = (base, la) => { const n = (P, c) => Object.keys(P).filter(k => k.startsWith(c)).length, r = []; if (temContrato(base) && !temContrato(la)) r.push('os dados do contrato'); if (n(base, 'pagos.') > 2 && !n(la, 'pagos.')) r.push('os pagamentos'); if (n(base, 'oficial.') && !n(la, 'oficial.')) r.push('a tabela oficial'); return r; };
  async function sincroniza(pedido) {
    if (!ID || !H) return; if (pedido) adiada = false; if (adiada) return mostra(); if (rodando) { outraVez = true; return; } if (!vale()) { acesso = null; return mostra(); } if (!navigator.onLine) { if (pedido) H.avisa('Sem internet agora. Vai sozinho quando voltar.'); return mostra(); }
    rodando = true; situacao = ''; mostra(); const depois = t => { adiada = true; situacao = t; };
    try {
      let outra = false;
      if (!conferida) { const u = (await api(DR + 'about?fields=user(emailAddress)')).user.emailAddress; if (meta.email && meta.email !== u) { meta = {}; outra = true; } meta.email = u; conferida = u; salvaMeta(); }
      let id = meta.id, novo = false, usado = H.le(); const temAqui = () => H.real() && temContrato(usado);
      if (id) { let f = null; try { f = await api(DR + 'files/' + id + '?fields=id,trashed'); } catch (e) { if (e.tipo !== 'sumiu') throw e; } if (!f || f.trashed) { id = null; meta = { email: meta.email, base: meta.base, perdida: true }; salvaMeta(); } }
      if (!id) { const l = await procura(); if (l.length) id = l[0].id; }
      if (!id) {
        if (!temAqui()) { situacao = 'Conectado'; return; }
        if (meta.perdida && !(await H.escolhe('A planilha não está mais no seu Drive', 'Ela foi apagada ou está na lixeira. Seus dados continuam neste celular. Quer criar outra planilha com eles?', 'Criar outra'))) return depois('Planilha não encontrada');
        if (outra && !(await H.escolhe('Você entrou com outra conta', `${meta.email} ainda não tem planilha do app. Quer criar uma nela com os dados deste celular?`, 'Criar nesta conta'))) return depois('Esperando sua escolha');
        id = await cria('Meu financiamento CAIXA (app)'); novo = true;
      }
      const atual = await leTudo(id), la = A.deAbas(atual.V, meta.base || {}); usado = H.le(); let final;
      if (novo) final = usado;
      else if (!meta.base) {
        const vaziaLa = !temContrato(la.P);
        if (!temAqui()) { if (vaziaLa) { situacao = 'Conectado'; return; } final = la.P; }
        else if (vaziaLa || !A.mudancas(padrao(usado), la.P).length) final = usado;
        else { const r = await H.escolhe('Já existe uma planilha nesta conta', `Nela está “${la.P['contrato.nome'] || 'sem nome'}”. Este celular também tem dados. Quais você quer manter? Os outros serão substituídos.`, 'Usar os da planilha', 'Usar os deste celular'); if (!r) return depois('Esperando sua escolha'); usado = H.le(); final = r === 1 ? la.P : usado; }
      } else {
        final = A.junta(meta.base, usado, la.P); const foi = sumiram(meta.base, la.P).filter(() => temContrato(usado));
        if (foi.length) { const r = await H.escolhe('Sumiram dados da planilha', `Na planilha não estão mais ${foi.join(' e ')}. Pode ter sido sem querer. O que você quer fazer?`, 'Devolver para a planilha', 'Apagar aqui também'); if (!r) return depois('Esperando sua escolha'); usado = H.le(); final = r === 1 ? { ...A.junta(meta.base, usado, la.P), ...usado } : A.junta(meta.base, usado, la.P); }
      }
      final = padrao(final); await grava(id, atual, final, H.calcula(final), novo);
      // se a pessoa mexeu no app enquanto a internet trabalhava, essas mudanças ficam
      const agora = H.le(), fica = H.real() ? A.junta(usado, agora, final) : final; meta = { email: meta.email, id, base: final, quando: Date.now() }; salvaMeta(); if (!H.real() || A.mudancas(agora, fica).length) H.aplica(fica);
      falhas = 0; if (esperando() && ++voltas < 4) outraVez = true; else voltas = 0;
      if (la.ruins.length && !novo) H.avisa(`Não entendi ${la.ruins.length === 1 ? 'uma linha' : la.ruins.length + ' linhas'} da planilha (${la.ruins.slice(0, 2).join('; ')}). Mantive o que o app já sabia.`);
    } catch (e) {
      const M = { login: '', rede: 'Sem internet', limite: 'O Google pediu para esperar', api: 'Falta ligar a API no Google', permissao: 'Sem permissão na planilha', sumiu: 'Planilha não encontrada' }; situacao = e.tipo in M ? M[e.tipo] : 'Não consegui sincronizar'; if (!(e.tipo in M)) console.error(e);
      if (['limite', 'google', 'rede'].includes(e.tipo)) agenda(Math.min(6e5, 3e4 * 2 ** falhas++)); if (e.tipo === 'login' && pedido) H.avisa('O Google não aceitou o acesso. Toque para entrar de novo.'); if (e.tipo === 'api') H.avisa('Falta ativar a API do Planilhas ou do Drive no seu projeto do Google. Veja o LEIA-ME, passo 2.');
    } finally { rodando = false; mostra(); if (outraVez) { outraVez = false; agenda(800); } }
  }
  const agenda = ms => { clearTimeout(relogio); relogio = setTimeout(() => sincroniza(), ms); };
  const esperando = () => H.real() ? A.mudancas(meta.base || {}, padrao(H.le())).length : 0;
  function mostra() {
    if (!H) return; const n = esperando(), ligado = !!meta.id, txt = n > 99 ? 'Muitas mudanças esperando' : n === 1 ? '1 mudança esperando' : n + ' mudanças esperando';
    const curto = rodando ? 'Sincronizando…' : !H.real() ? (vale() ? 'Conectado' : 'Exemplo') : !ligado ? 'Só neste celular' : situacao && n ? situacao + ', ' + (n > 99 ? 'muitas' : n) + ' esperando' : situacao || (n ? txt : 'Tudo na planilha');
    H.estado({ curto, n, txt, ligado, conectado: vale(), email: meta.email || '', quando: meta.quando || 0, rodando, link: meta.id ? 'https://docs.google.com/spreadsheets/d/' + meta.id + '/edit' : '', temConfig: !!ID });
  }
  window.Sincronia = {
    liga(h) { H = h; if (ID && navigator.onLine) carrega().catch(() => { }); const p = voltaDoGoogle(); if (p) recebe(p); else if (vale()) sincroniza(); mostra(); addEventListener('online', () => { if (ID) carrega().catch(() => { }); agenda(500); }); addEventListener('offline', mostra); addEventListener('storage', e => { if (e.key === CM) { meta = lê(localStorage, CM) || {}; mostra(); } }); document.addEventListener('visibilitychange', () => { if (!document.hidden && vale()) agenda(300); }); },
    mudou() { mostra(); if (vale()) agenda(1200); }, entrar, entrarNaTela, sincroniza, mostra,
    // Sair só esquece a conta neste celular. Não cancela a permissão no Google, senão o app deixaria de achar a própria planilha depois.
    sair() { clearTimeout(relogio); acesso = null; guarda(sessionStorage, CT, null); meta = {}; conferida = ''; situacao = ''; adiada = false; salvaMeta(); mostra(); }
  };
})();

/* global MLFees, chrome */
(function () {
  const F = MLFees;
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  const $ = (id) => document.getElementById(id);

  if (!hasChrome) document.body.classList.add('page');

  // ---------- armazenamento (extensão ou página comum) ----------
  const store = {
    async get(keys) {
      if (hasChrome) return chrome.storage.local.get(keys);
      const o = {};
      for (const k of keys) { try { const v = localStorage.getItem('mlc_' + k); if (v) o[k] = JSON.parse(v); } catch (e) { /* sem storage */ } }
      return o;
    },
    async set(obj) {
      if (hasChrome) return chrome.storage.local.set(obj);
      for (const k in obj) { try { localStorage.setItem('mlc_' + k, JSON.stringify(obj[k])); } catch (e) { /* sem storage */ } }
    },
    async remove(k) {
      if (hasChrome) return chrome.storage.local.remove(k);
      try { localStorage.removeItem('mlc_' + k); } catch (e) { /* sem storage */ }
    }
  };

  let baseRules = F.cloneRules(F.DEFAULT_RULES);
  let customCats = [];
  let rules = F.withCustom(baseRules, customCats);
  const mergeRules = () => { rules = F.withCustom(baseRules, customCats); };
  let taxMode = 'pct';
  let adType = 'C';

  const num = (id) => { const v = F.parseBRL($(id).value); return isNaN(v) ? 0 : v; };
  const brl = F.fmtBRL;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtIn = (n) => (n == null || isNaN(n)) ? '' : String(n).replace('.', ',');

  // ---------- abas ----------
  document.querySelectorAll('.tab').forEach(btn => btn.addEventListener('click', () => showTab(btn.dataset.tab)));
  function showTab(name) {
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
    store.set({ lastTab: name });
  }

  // ---------- categorias ----------
  function renderCatOptions() {
    const cur = $('catKey').value;
    $('catKey').innerHTML = rules.categories.map(c =>
      `<option value="${esc(c.key)}">${esc(c.label)} — ${F.fmtPct(c.c)} / ${F.fmtPct(c.p)}</option>`).join('') +
      '<option value="custom">Outra categoria (digitar %)</option>';
    if (cur && [...$('catKey').options].some(o => o.value === cur)) $('catKey').value = cur;
  }

  // ---------- calculadora ----------
  const calcInputs = ['price', 'qty', 'catKey', 'customC', 'customP', 'customDisc', 'shipMode', 'rep', 'ownShip', 'weight', 'dimC', 'dimL', 'dimA', 'fast', 'taxValue', 'cost', 'otherCost', 'adsPct', 'targetMargin'];

  function readOpts() {
    return {
      price: num('price'),
      qty: parseInt($('qty').value, 10) || 1,
      catKey: $('catKey').value,
      customC: num('customC'), customP: num('customP'), customDisc: $('customDisc').checked,
      type: adType,
      shipMode: $('shipMode').value,
      rep: $('rep').value,
      ownShip: num('ownShip'),
      weight: num('weight'), dimC: num('dimC'), dimL: num('dimL'), dimA: num('dimA'),
      fast: $('fast').checked,
      taxMode,
      taxValue: num('taxValue'),
      cost: num('cost'),
      otherCost: num('otherCost'),
      adsPct: num('adsPct')
    };
  }

  function row(label, value, cls = '', neg = false) {
    return `<tr class="${cls}"><td>${label}</td><td class="${neg && value > 0 ? 'neg' : ''}">${neg && value > 0 ? '− ' : ''}${brl(value)}</td></tr>`;
  }

  function syncVisibility(o) {
    $('customBox').hidden = o.catKey !== 'custom';
    const own = o.shipMode === 'own';
    $('meBox').hidden = own; $('repBox').hidden = own; $('ownBox').hidden = !own;
    $('fastBox').hidden = !(o.price > 0 && o.price < rules.shipping.freeFrom);
  }

  function renderCalc() {
    const o = readOpts();
    syncVisibility(o);
    const r0 = F.calculate({ ...o, price: o.price || 1 }, rules);
    $('weightHint').textContent = o.shipMode === 'own' ? '' :
      (r0.weightCubic ? `Peso cubado ${fmtIn(F.round2(r0.weightCubic))} kg · ` : '') + `Faixa de peso usada: ${r0.weightLabel}`;
    const out = $('result');
    if (!o.price) {
      out.className = 'result empty';
      out.textContent = 'Digite o preço de venda para ver o cálculo.';
      return;
    }
    const r = F.calculate(o, rules);
    const other = F.calculate({ ...o, type: adType === 'C' ? 'P' : 'C' }, rules);
    const typeName = F.TYPES[r.type];
    const discTag = r.discPp ? ` <span class="tag">−${fmtIn(r.discPp)}pp (R$150–700)</span>` : '';
    const shipLabel = r.shipMode === 'own'
      ? 'Envio Flex / próprio'
      : `Custo de envio <span class="tag">${r.weightLabel}${r.shipFast ? ' · frete rápido' : ''}${r.shipCapped ? ' · metade do preço' : ''}</span>`;

    let html = `<div class="hero"><div><div class="lbl">Valor final que você recebe${r.qty > 1 ? ' (' + r.qty + ' un.)' : ''}</div>
      <div class="lbl">${o.taxValue ? 'após tarifas, envio e imposto' : 'após tarifas e envio'}</div></div>
      <div class="val">${brl(r.net)}</div></div>
      <table class="lines">
        ${row('Valor da venda' + (r.qty > 1 ? ` (${r.qty} × ${brl(r.price)})` : ''), r.gross)}
        ${row(`Tarifa de venda ${typeName} <span class="tag">${F.fmtPct(r.feePct)}</span>${discTag}`, r.fee, 'sub', true)}
        ${r.shipMode === 'me' ? row(shipLabel, r.ship, 'sub', true) : ''}
        ${row(`Total Mercado Livre <span class="tag">${F.fmtPct(r.effectivePct)}</span>`, r.mlTotal, '', true)}
        ${row('Repasse do Mercado Livre', r.payout, 'total')}
        ${r.shipMode === 'own' && r.ship ? row(shipLabel, r.ship, 'sub', true) : ''}
        ${o.taxValue ? row(`Imposto${taxMode === 'pct' ? ` <span class="tag">${F.fmtPct(o.taxValue, 2)} de ${brl(r.gross)}</span>` : ''}`, r.tax, 'sub', true) : ''}
        ${r.ads ? row('Mercado Ads', r.ads, 'sub', true) : ''}
        ${row('Valor final recebido', r.net, 'total')}
        ${r.hasCost ? (r.cost ? row('Custo do produto', r.cost, 'sub', true) : '') + (r.otherCost ? row('Embalagem/outros', r.otherCost, 'sub', true) : '')
          + `<tr class="total"><td>Lucro <span class="tag">${F.fmtPct(r.margin)} de margem</span></td><td class="${r.profit >= 0 ? 'pos' : 'neg'}">${brl(r.profit)}</td></tr>` : ''}
      </table>`;

    const diff = other.net - r.net;
    html += `<div class="box">No <b>${F.TYPES[other.type]}</b> (${F.fmtPct(other.feePct)}) você receberia <b>${brl(other.net)}</b> (${diff >= 0 ? '+' : '−'}${brl(Math.abs(diff))}).
      ${r.type === 'P' && r.installments ? ` No Premium você oferece até ${r.installments.other}x sem juros (${r.installments.mp}x no cartão Mercado Pago) nesse preço.` : ''}</div>`;

    const target = $('targetMargin').value.trim();
    if (target !== '') {
      const sp = F.suggestPrice(o, F.parseBRL(target), rules);
      html += `<div class="box">${sp
        ? `Para ter <b>${F.fmtPct(F.parseBRL(target))}</b> de margem no ${typeName}, venda por no mínimo <b>${brl(sp)}</b>. <button class="link" id="useSuggested">Usar este preço</button>`
        : 'Não existe preço que alcance essa margem com esses custos.'}</div>`;
    }

    const warn = stepWarning(o, r);
    if (warn) html += `<div class="note warn">${warn}</div>`;
    if (o.catKey !== 'custom') {
      const c = F.findCategory(o.catKey, rules);
      if (c && c.fallback) html += '<div class="note">Tarifa de "Outros": algumas subcategorias desse grupo pagam 0,5 ponto a menos. Confira a sua na página de tarifas.</div>';
    }

    out.className = 'result';
    out.innerHTML = html;
    const use = $('useSuggested');
    if (use) use.addEventListener('click', () => { $('price').value = fmtIn(F.suggestPrice(o, F.parseBRL(target), rules)); onCalcChange(); });
  }

  /** Avisos de degrau: logo acima de R$79 o envio fica bem mais caro; acima de R$700 acaba o desconto. */
  function stepWarning(o, r) {
    if (o.shipMode !== 'me') return '';
    const lim = rules.shipping.freeFrom;
    if (o.price >= lim && o.price < lim * 1.4 && !o.fast) {
      const below = F.calculate({ ...o, price: lim - 0.01, qty: 1 }, rules).net;
      const here = F.calculate({ ...o, qty: 1 }, rules).net;
      if (below >= here) return `Atenção: a partir de R$79 o envio sobe para ${brl(r.ship / r.qty)}. Vendendo a ${brl(lim - 0.01)} você receberia ${brl(below)}, mais do que a ${brl(o.price)} (${brl(here)}).`;
    }
    const dmax = rules.discount.max;
    if (o.price > dmax && o.price < dmax * 1.06) {
      const at = F.calculate({ ...o, price: dmax, qty: 1 }, rules).net;
      const here = F.calculate({ ...o, qty: 1 }, rules).net;
      if (at >= here) return `Atenção: acima de ${brl(dmax)} acaba o desconto na tarifa. A ${brl(dmax)} você receberia ${brl(at)}, mais do que a ${brl(o.price)} (${brl(here)}).`;
    }
    return '';
  }

  let saveTimer;
  function onCalcChange() {
    renderCalc();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const s = {};
      calcInputs.forEach(id => { const el = $(id); s[id] = el.type === 'checkbox' ? el.checked : el.value; });
      s.taxMode = taxMode; s.adType = adType;
      store.set({ calc: s });
    }, 250);
  }

  calcInputs.forEach(id => { $(id).addEventListener('input', onCalcChange); $(id).addEventListener('change', onCalcChange); });
  $('taxMode').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    setTaxMode(b.dataset.v); onCalcChange();
  });
  $('typeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    setType(b.dataset.v); onCalcChange();
  });
  function setType(t) {
    adType = t === 'P' ? 'P' : 'C';
    $('typeSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === adType));
  }
  function setTaxMode(m) {
    taxMode = m === 'brl' ? 'brl' : 'pct';
    $('taxMode').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === taxMode));
    $('taxHint').textContent = taxMode === 'pct'
      ? 'Percentual sobre o valor da nota fiscal (ex.: Simples Nacional).'
      : 'Valor do imposto em reais por unidade vendida.';
  }

  // ---------- análise de produto ----------
  function setStatus(el, msg, kind) { el.textContent = msg || ''; el.className = 'status' + (kind ? ' ' + kind : ''); }

  function normalizeUrl(raw) {
    let s = (raw || '').trim();
    if (!s) return null;
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    try {
      const u = new URL(s);
      if (!/(^|\.)mercadolivre\.com\.br$/i.test(u.hostname) && !/^meli\.la$/i.test(u.hostname)) return null;
      u.protocol = 'https:';
      return u.toString();
    } catch (e) { return null; }
  }

  async function runExtract(tabId) {
    const res = await chrome.scripting.executeScript({ target: { tabId }, files: ['extract.js'] });
    return res && res[0] ? res[0].result : null;
  }

  function waitComplete(tabId, timeout = 25000) {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; chrome.tabs.onUpdated.removeListener(l); resolve(); } };
      const l = (id, info) => { if (id === tabId && info.status === 'complete') finish(); };
      chrome.tabs.onUpdated.addListener(l);
      chrome.tabs.get(tabId).then(t => { if (t.status === 'complete') finish(); }).catch(finish);
      setTimeout(finish, timeout);
    });
  }

  async function pollExtract(tabId, tries = 15) {
    let last = null;
    for (let i = 0; i < tries; i++) {
      try { last = await runExtract(tabId); } catch (e) { last = { ok: false, error: e.message }; }
      if (last && last.ok) return last;
      await new Promise(r => setTimeout(r, 1000));
    }
    return last;
  }

  async function analyzeUrl() {
    const st = $('prodStatus');
    if (!hasChrome) { setStatus(st, 'A análise de links funciona apenas com a extensão instalada no Chrome.', 'err'); return; }
    const url = normalizeUrl($('url').value);
    if (!url) { setStatus(st, 'Cole um link válido do Mercado Livre (mercadolivre.com.br).', 'err'); return; }
    $('analyze').disabled = true;
    setStatus(st, 'Abrindo o produto em segundo plano…');
    let tab;
    try {
      tab = await chrome.tabs.create({ url, active: false });
      await waitComplete(tab.id);
      setStatus(st, 'Lendo o preço…');
      const data = await pollExtract(tab.id);
      if (data && data.ok) {
        chrome.tabs.remove(tab.id).catch(() => {});
        await showProduct(data);
        setStatus(st, '');
      } else {
        setStatus(st, (data && data.error) || 'Não consegui ler o produto. Abra o link e use "analisar a aba aberta agora".', 'err');
        chrome.tabs.update(tab.id, { active: true });
      }
    } catch (e) {
      setStatus(st, 'Erro: ' + e.message, 'err');
    } finally {
      $('analyze').disabled = false;
    }
  }

  async function analyzeActiveTab() {
    const st = $('prodStatus');
    if (!hasChrome) { setStatus(st, 'Disponível apenas com a extensão instalada.', 'err'); return; }
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !/^https:\/\/([a-z0-9-]+\.)*mercadolivre\.com\.br\//i.test(tab.url || '')) {
      setStatus(st, 'Abra uma página de produto do Mercado Livre nesta janela e tente de novo.', 'err'); return;
    }
    setStatus(st, 'Lendo o preço…');
    try {
      const data = await pollExtract(tab.id, 5);
      if (data && data.ok) { await showProduct(data); setStatus(st, ''); }
      else setStatus(st, (data && data.error) || 'Não consegui ler o preço desta página.', 'err');
    } catch (e) { setStatus(st, 'Erro: ' + e.message, 'err'); }
  }

  function cmpTable(d, weight, catKey) {
    const base = { price: d.price, rep: $('rep').value, shipMode: 'me', weight, catKey };
    const rs = ['C', 'P'].map(t => F.calculate({ ...base, type: t }, rules));
    const tr = (label, key, cls = '') => `<tr class="${cls}"><td>${label}</td>${rs.map(r => `<td>${brl(r[key])}</td>`).join('')}</tr>`;
    const on = (t) => d.listingType === t ? 'on' : '';
    return `<table class="cmp">
      <thead><tr><th>Preço ${brl(d.price)}</th><th class="${on('C')}">Clássico${d.listingType === 'C' ? ' ✓' : ''}</th><th class="${on('P')}">Premium${d.listingType === 'P' ? ' ✓' : ''}</th></tr></thead>
      <tbody>
        <tr><td>Tarifa</td>${rs.map(r => `<td>${F.fmtPct(r.feePct)}</td>`).join('')}</tr>
        ${tr('Tarifa de venda', 'fee')}
        ${tr('Envio (' + rs[0].weightLabel + ')', 'ship')}
        ${tr('Total Mercado Livre', 'mlTotal')}
        ${tr('Vendedor recebe', 'payout', 'total')}
      </tbody></table>`;
  }

  let curProduct = null, curWeight = null;
  async function showProduct(d, fromStorage) {
    if (!fromStorage) { await store.set({ lastProduct: d }); curWeight = null; }
    curProduct = d;
    const m = F.matchBreadcrumb(d.breadcrumb, rules);
    const catKey = m ? m.cat.key : null;
    const weight = curWeight != null ? curWeight : (d.weight || 1);
    const meta = [];
    if (d.seller) meta.push('Vendedor: ' + esc(d.seller));
    if (d.sold) meta.push(esc(d.sold) + ' vendidos');
    if (d.listingType) meta.push('Anúncio ' + F.TYPES[d.listingType]);
    let priceInfo = `Preço anunciado: <b>${brl(d.price)}</b>`;
    if (d.original) priceInfo += ` · de ${brl(d.original)}`;
    const catInfo = m
      ? `Categoria: ${esc(m.cat.label)} (${F.fmtPct(m.cat.c)} / ${F.fmtPct(m.cat.p)})${m.estimated ? ', estimada pelo grupo' : ''}`
      : `Categoria não está na tabela; usando ${F.fmtPct(rules.defaultRate.c)} / ${F.fmtPct(rules.defaultRate.p)}`;

    $('prodResult').innerHTML = `<div class="prod-card">
      <h3>${esc(d.title || 'Produto')}</h3>
      <div class="meta">${meta.join(' · ')}</div>
      <div>${priceInfo}</div>
      <div class="meta">${catInfo}${d.breadcrumb && d.breadcrumb.length ? '<br>' + esc(d.breadcrumb.join(' › ')) : ''}</div>
      <div class="w">Peso para o frete (kg) <input id="prodWeight" type="text" inputmode="decimal" value="${fmtIn(weight)}">
        <span class="hint">${d.weight && curWeight == null ? esc(d.weightSource) : (d.weight ? '' : 'peso não encontrado na página')}</span></div>
      ${cmpTable(d, weight, catKey)}
      <div class="note">Valores por unidade, antes de impostos, anúncios e custo do produto. Envio pela tabela de reputação "${esc(rules.reputation[$('rep').value].label)}" (Coleta, Agência ou Full); a página não mostra a reputação de quem vende nem o peso exato da embalagem.${d.fromJsonLd ? ' Preço lido dos dados estruturados da página.' : ''}</div>
      <div class="row-btns"><button class="primary" id="toCalc">Usar na calculadora</button></div>
    </div>`;
    $('prodWeight').addEventListener('change', () => { const v = F.parseBRL($('prodWeight').value); curWeight = isNaN(v) ? null : v; showProduct(curProduct, true); });
    $('toCalc').addEventListener('click', () => {
      $('price').value = fmtIn(d.price);
      $('weight').value = fmtIn(weight);
      if (catKey) $('catKey').value = catKey;
      if (d.listingType) setType(d.listingType);
      $('shipMode').value = 'me';
      showTab('calc'); onCalcChange();
    });
  }

  $('analyze').addEventListener('click', analyzeUrl);
  $('url').addEventListener('keydown', (e) => { if (e.key === 'Enter') analyzeUrl(); });
  $('analyzeTab').addEventListener('click', analyzeActiveTab);

  // ---------- regras ----------
  function renderRules() {
    $('rulesBody').innerHTML = rules.categories.map(c =>
      `<tr class="${c.custom ? 'mine' : ''}"><td>${esc(c.custom ? c.label.replace(/^Minhas categorias — /, '') + ' (sua)' : c.label)}${c.custom ? ` <button class="del" type="button" data-del="${esc(c.key)}" title="Remover">×</button>` : ''}</td>
        <td><input type="text" inputmode="decimal" data-key="${esc(c.key)}" data-k="c" value="${fmtIn(c.c)}"></td>
        <td><input type="text" inputmode="decimal" data-key="${esc(c.key)}" data-k="p" value="${fmtIn(c.p)}"></td></tr>`).join('');
    $('r_defC').value = fmtIn(baseRules.defaultRate.c);
    $('r_defP').value = fmtIn(baseRules.defaultRate.p);
    $('r_discC').value = fmtIn(baseRules.discount.c);
    $('r_discP').value = fmtIn(baseRules.discount.p);
    renderCatOptions();
  }
  const pctOk = (v) => !isNaN(v) && v >= 0 && v <= 50;
  $('saveRules').addEventListener('click', async () => {
    const r = F.cloneRules(baseRules);
    const cc = customCats.map(c => ({ ...c }));
    let bad = false;
    document.querySelectorAll('#rulesBody input').forEach(inp => {
      const v = F.parseBRL(inp.value); if (!pctOk(v)) { bad = true; return; }
      const k = inp.dataset.key;
      const t = cc.find(c => c.key === k) || r.categories.find(c => c.key === k);
      if (t) t[inp.dataset.k] = v;
    });
    const g = (id) => { const v = F.parseBRL($(id).value); if (!pctOk(v)) bad = true; return v; };
    r.defaultRate.c = g('r_defC'); r.defaultRate.p = g('r_defP');
    r.discount.c = g('r_discC'); r.discount.p = g('r_discP');
    if (bad) { setStatus($('rulesStatus'), 'Confira os valores: use apenas números entre 0 e 50.', 'err'); return; }
    baseRules = r; customCats = cc; mergeRules();
    await store.set({ rules: baseRules, customCats, autoUpdate: false });
    $('autoUpdate').checked = false;
    renderCatOptions();
    setStatus($('rulesStatus'), 'Regras salvas. A atualização automática foi desligada para não apagar suas alterações.', 'ok'); renderCalc();
  });
  $('resetRules').addEventListener('click', async () => {
    baseRules = F.cloneRules(F.DEFAULT_RULES); mergeRules(); await store.remove('rules'); await store.set({ autoUpdate: true }); $('autoUpdate').checked = true;
    renderRules(); renderCalc(); setStatus($('rulesStatus'), 'Taxas padrão restauradas. Suas categorias cadastradas foram mantidas.', 'ok');
  });

  // ---------- categorias cadastradas pelo usuário ----------
  $('nc_add').addEventListener('click', async () => {
    const name = $('nc_name').value.replace(/\s+/g, ' ').trim();
    const c = F.parseBRL($('nc_c').value), p = F.parseBRL($('nc_p').value);
    if (!name) { setStatus($('nc_status'), 'Digite o nome da categoria.', 'err'); return; }
    if (!pctOk(c) || !pctOk(p)) { setStatus($('nc_status'), 'Informe os percentuais do Clássico e do Premium (entre 0 e 50).', 'err'); return; }
    if (customCats.length >= 200) { setStatus($('nc_status'), 'Limite de 200 categorias cadastradas.', 'err'); return; }
    const same = customCats.find(x => F.norm(x.label) === F.norm(name));
    if (same) { same.c = c; same.p = p; same.disc = $('nc_disc').checked; }
    else customCats.push({ key: 'u' + Date.now().toString(36), label: name, c, p, disc: $('nc_disc').checked });
    await store.set({ customCats });
    mergeRules(); renderRules();
    const k = (same || customCats[customCats.length - 1]).key;
    $('catKey').value = k;
    $('nc_name').value = ''; $('nc_c').value = ''; $('nc_p').value = '';
    setStatus($('nc_status'), same ? `Categoria "${name}" atualizada.` : `Categoria "${name}" cadastrada e já selecionada na calculadora.`, 'ok');
    onCalcChange();
  });
  $('rulesBody').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-del]'); if (!b) return;
    const removed = customCats.find(x => x.key === b.dataset.del);
    customCats = customCats.filter(x => x.key !== b.dataset.del);
    await store.set({ customCats });
    mergeRules(); renderRules(); renderCalc();
    setStatus($('nc_status'), removed ? `Categoria "${removed.label}" removida.` : '', 'ok');
  });

  // ---------- atualização automática ----------
  function fmtDate(ts) { return ts ? new Date(ts).toLocaleDateString('pt-BR') : '—'; }
  function renderUpd(meta) {
    meta = meta || {};
    const parts = [];
    parts.push('Última verificação: ' + fmtDate(meta.lastCheck));
    if (meta.version) parts.push('versão das taxas: ' + esc(meta.version));
    if (meta.lastChange) parts.push('última mudança: ' + fmtDate(meta.lastChange));
    if (meta.error) parts.push('<span class="neg">erro na última tentativa: ' + esc(meta.error) + '</span>');
    $('updInfo').innerHTML = parts.join(' · ');
  }
  if (!hasChrome) document.querySelector('.upd').hidden = true;
  $('autoUpdate').addEventListener('change', () => store.set({ autoUpdate: $('autoUpdate').checked }));
  $('checkNow').addEventListener('click', async () => {
    setStatus($('rulesStatus'), 'Verificando…');
    const r = await chrome.runtime.sendMessage({ type: 'checkRulesNow' });
    const s = await store.get(['rules', 'rulesMeta']);
    if (s.rules && s.rules.categories) { baseRules = s.rules; mergeRules(); }
    renderRules(); renderCalc(); renderUpd(s.rulesMeta);
    if (r && r.ok) setStatus($('rulesStatus'), r.changed ? 'Taxas atualizadas para a versão ' + r.version + '.' : 'As taxas já estão em dia.', 'ok');
    else setStatus($('rulesStatus'), 'Não consegui verificar agora: ' + ((r && r.error) || 'sem resposta'), 'err');
  });
  $('showPanel').addEventListener('change', () => store.set({ showPanel: $('showPanel').checked }));
  $('showSearch').addEventListener('change', () => store.set({ showSearch: $('showSearch').checked }));
  $('openPanel').addEventListener('click', (e) => {
    e.preventDefault();
    if (hasChrome) chrome.runtime.sendMessage({ type: 'openPanel' }); else location.href = 'painel.html';
  });
  if (window.self !== window.top) { document.body.classList.add('embedded'); }

  // ---------- inicialização ----------
  (async function init() {
    const s = await store.get(['calc', 'rules', 'customCats', 'lastTab', 'lastProduct', 'showPanel', 'showSearch', 'autoUpdate', 'rulesMeta', 'pendingProduct']);
    if (s.rules && s.rules.categories) baseRules = s.rules;
    if (Array.isArray(s.customCats)) customCats = s.customCats;
    mergeRules();
    $('autoUpdate').checked = s.autoUpdate !== false;
    renderUpd(s.rulesMeta);
    renderRules();
    if (hasChrome) {
      try { chrome.runtime.sendMessage({ type: 'clearBadge' }); } catch (e) { /* ignora */ }
      if (s.rulesMeta && s.rulesMeta.lastChange && Date.now() - s.rulesMeta.lastChange < 7 * 864e5) {
        setStatus($('rulesStatus'), 'As taxas foram atualizadas em ' + fmtDate(s.rulesMeta.lastChange) + '.', 'ok');
      }
    }
    if (s.calc) {
      calcInputs.forEach(id => { if (s.calc[id] === undefined) return; const el = $(id); if (el.type === 'checkbox') el.checked = !!s.calc[id]; else el.value = s.calc[id]; });
      if (![...$('catKey').options].some(o => o.value === $('catKey').value)) $('catKey').selectedIndex = 0;
      setTaxMode(s.calc.taxMode);
      setType(s.calc.adType);
    }
    $('showPanel').checked = s.showPanel !== false;
    $('showSearch').checked = s.showSearch !== false;
    if (s.pendingProduct) {
      const q = s.pendingProduct; store.remove('pendingProduct');
      $('price').value = fmtIn(q.price); if (q.weight) $('weight').value = fmtIn(q.weight);
      if (q.catKey && [...$('catKey').options].some(o => o.value === q.catKey)) $('catKey').value = q.catKey;
      if (q.type) setType(q.type); $('shipMode').value = 'me'; showTab('calc');
    } else if (s.lastTab) showTab(s.lastTab);
    if (s.lastProduct && s.lastProduct.ok) showProduct(s.lastProduct, true);
    renderCalc();
    if (hasChrome) {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && /^https:\/\/([a-z0-9-]+\.)*mercadolivre\.com\.br\/.*MLB/i.test(tab.url || '')) $('url').value = tab.url.split('?')[0].split('#')[0];
      } catch (e) { /* ignora */ }
    }
  })();
})();

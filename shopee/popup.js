/* global ShopeeFees, chrome */
(function () {
  const F = ShopeeFees;
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  const $ = (id) => document.getElementById(id);

  if (!hasChrome) document.body.classList.add('page');

  // ---------- armazenamento (extensão ou página comum) ----------
  const store = {
    async get(keys) {
      if (hasChrome) return chrome.storage.local.get(keys);
      const o = {};
      for (const k of keys) { try { const v = localStorage.getItem('sc_' + k); if (v) o[k] = JSON.parse(v); } catch (e) { /* sem storage */ } }
      return o;
    },
    async set(obj) {
      if (hasChrome) return chrome.storage.local.set(obj);
      for (const k in obj) { try { localStorage.setItem('sc_' + k, JSON.stringify(obj[k])); } catch (e) { /* sem storage */ } }
    },
    async remove(k) {
      if (hasChrome) return chrome.storage.local.remove(k);
      try { localStorage.removeItem('sc_' + k); } catch (e) { /* sem storage */ }
    }
  };

  let rules = F.cloneRules(F.DEFAULT_RULES);
  let taxMode = 'pct';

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

  // ---------- calculadora ----------
  const calcInputs = ['price', 'qty', 'sellerType', 'taxValue', 'pix', 'cost', 'otherCost', 'adsPct', 'targetMargin'];

  function readOpts() {
    return {
      price: num('price'),
      qty: parseInt($('qty').value, 10) || 1,
      sellerType: $('sellerType').value,
      taxMode,
      taxValue: num('taxValue'),
      pix: $('pix').checked,
      cost: num('cost'),
      otherCost: num('otherCost'),
      adsPct: num('adsPct')
    };
  }

  function row(label, value, cls = '', neg = false) {
    return `<tr class="${cls}"><td>${label}</td><td class="${neg && value > 0 ? 'neg' : ''}">${neg && value > 0 ? '− ' : ''}${brl(value)}</td></tr>`;
  }

  function renderCalc() {
    const o = readOpts();
    const out = $('result');
    if (!o.price) {
      out.className = 'result empty';
      out.textContent = 'Digite o preço de venda para ver o cálculo.';
      return;
    }
    const r = F.calculate(o, rules);
    const fixedLabel = r.lowPrice
      ? `Taxa fixa por item <span class="tag">${rules.lowPriceFixedPct}% do preço</span>`
      : `Taxa fixa por item <span class="tag">${brl(r.tierFixed)}${r.qty > 1 ? ' × ' + r.qty : ''}</span>`;

    let html = `<div class="hero"><div><div class="lbl">Valor final que você recebe${r.qty > 1 ? ' (' + r.qty + ' un.)' : ''}</div>
      <div class="lbl">${o.taxValue ? 'após taxas e imposto' : 'após taxas'}</div></div>
      <div class="val">${brl(r.net)}</div></div>
      <table class="lines">
        ${row('Valor da venda' + (r.qty > 1 ? ` (${r.qty} × ${brl(r.price)})` : ''), r.gross)}
        ${row(`Comissão <span class="tag">${r.tierPct}%</span>`, r.commission, 'sub', true)}
        ${row(fixedLabel, r.fixedFee, 'sub', true)}
        ${r.sellerType === 'cpf450' ? row(`Adicional CPF${r.cpfLow ? ' <span class="tag">abaixo de R$12</span>' : ''}`, r.cpfSurcharge, 'sub', true) : ''}
        ${row(`Total de taxas Shopee <span class="tag">${F.fmtPct(r.effectiveFeePct)}</span>`, r.shopeeTotal, '', true)}
        ${row('Repasse da Shopee', r.payout, 'total')}
        ${o.taxValue ? row(`Imposto${taxMode === 'pct' ? ` <span class="tag">${F.fmtPct(o.taxValue, 2)} de ${brl(r.invoice)}</span>` : ''}`, r.tax, 'sub', true) : ''}
        ${r.ads ? row('Ads/afiliados', r.ads, 'sub', true) : ''}
        ${row('Valor final recebido', r.net, 'total')}
        ${r.hasCost ? (r.cost ? row('Custo do produto', r.cost, 'sub', true) : '') + (r.otherCost ? row('Embalagem/outros', r.otherCost, 'sub', true) : '')
          + `<tr class="total"><td>Lucro <span class="tag">${F.fmtPct(r.margin)} de margem</span></td><td class="${r.profit >= 0 ? 'pos' : 'neg'}">${brl(r.profit)}</td></tr>` : ''}
      </table>`;

    if (r.pixPct > 0) {
      html += `<div class="box">${r.pixApplies
        ? `<b>Pix:</b> o comprador paga ${brl(r.buyerPays)} (${r.pixPct}% de desconto) e a Shopee cobre ${brl(r.pixSubsidy)}. Seu repasse não muda; a nota fiscal sai por ${brl(r.invoice)}.`
        : `No Pix o comprador vê ${brl(r.price * (1 - r.pixPct / 100))} (${r.pixPct}% de subsídio da Shopee). Seu repasse é o mesmo.`}</div>`;
    }

    const target = $('targetMargin').value.trim();
    if (target !== '') {
      const sp = F.suggestPrice(o, F.parseBRL(target), rules);
      html += `<div class="box">${sp
        ? `Para ter <b>${F.fmtPct(F.parseBRL(target))}</b> de margem, venda por no mínimo <b>${brl(sp)}</b>. <button class="link" id="useSuggested">Usar este preço</button>`
        : 'Não existe preço que alcance essa margem com esses custos.'}</div>`;
    }

    const tierNear = nearTierWarning(r.price);
    if (tierNear) html += `<div class="note">${tierNear}</div>`;

    out.className = 'result';
    out.innerHTML = html;
    const use = $('useSuggested');
    if (use) use.addEventListener('click', () => { $('price').value = fmtIn(F.suggestPrice(o, F.parseBRL(target), rules)); onCalcChange(); });
  }

  function nearTierWarning(price) {
    // Dica: preço logo acima de uma mudança de faixa pode render menos que um pouco abaixo dela.
    for (const t of rules.tiers) {
      if (!t.max) continue;
      if (price >= t.max && price < t.max * 1.15) {
        const below = F.calculate({ price: t.max - 0.01, sellerType: $('sellerType').value }, rules).payout;
        const here = F.calculate({ price, sellerType: $('sellerType').value }, rules).payout;
        if (below >= here) return `Atenção: vendendo a ${brl(t.max - 0.01)} você receberia ${brl(below)} de repasse, mais do que a ${brl(price)} (${brl(here)}), por causa da mudança de faixa.`;
      }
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
      s.taxMode = taxMode;
      store.set({ calc: s });
    }, 250);
  }

  calcInputs.forEach(id => { $(id).addEventListener('input', onCalcChange); $(id).addEventListener('change', onCalcChange); });
  $('taxMode').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    setTaxMode(b.dataset.v); onCalcChange();
  });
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
      if (!/(^|\.)shopee\.com\.br$/i.test(u.hostname) && !/^shope\.ee$/i.test(u.hostname)) return null;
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
      if (last && (last.ok || last.captcha)) return last;
      await new Promise(r => setTimeout(r, 1000));
    }
    return last;
  }

  async function analyzeUrl() {
    const st = $('prodStatus');
    if (!hasChrome) { setStatus(st, 'A análise de links funciona apenas com a extensão instalada no Chrome.', 'err'); return; }
    const url = normalizeUrl($('url').value);
    if (!url) { setStatus(st, 'Cole um link válido da Shopee Brasil (shopee.com.br).', 'err'); return; }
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
      } else if (data && data.captcha) {
        setStatus(st, 'A Shopee pediu uma verificação. Abri a aba: resolva o quebra-cabeça e depois clique em "analisar a aba aberta agora".', 'err');
        chrome.tabs.update(tab.id, { active: true });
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
    if (!tab || !/^https:\/\/([a-z0-9-]+\.)*shopee\.com\.br\//i.test(tab.url || '')) {
      setStatus(st, 'Abra uma página de produto da Shopee nesta janela e tente de novo.', 'err'); return;
    }
    setStatus(st, 'Lendo o preço…');
    try {
      const data = await pollExtract(tab.id, 5);
      if (data && data.ok) { await showProduct(data); setStatus(st, ''); }
      else setStatus(st, (data && data.error) || 'Não consegui ler o preço desta página.', 'err');
    } catch (e) { setStatus(st, 'Erro: ' + e.message, 'err'); }
  }

  function cmpTable(price) {
    const types = ['cnpj', 'cpf', 'cpf450'];
    const rs = types.map(t => F.calculate({ price, sellerType: t }, rules));
    const tr = (label, key, cls = '') => `<tr class="${cls}"><td>${label}</td>${rs.map(r => `<td>${brl(r[key])}</td>`).join('')}</tr>`;
    return `<table class="cmp">
      <thead><tr><th>Preço ${brl(price)}</th><th>CNPJ</th><th>CPF</th><th>CPF +450</th></tr></thead>
      <tbody>
        ${tr(`Comissão (${rs[0].tierPct}%)`, 'commission')}
        ${tr('Taxa fixa', 'fixedFee')}
        ${tr('Adicional CPF', 'cpfSurcharge')}
        ${tr('Total Shopee', 'shopeeTotal')}
        ${tr('Vendedor recebe', 'payout', 'total')}
      </tbody></table>`;
  }

  async function showProduct(d, fromStorage) {
    if (!fromStorage) await store.set({ lastProduct: d });
    const pr = (a, b) => (b != null && Math.abs(b - a) > 0.001) ? `${brl(a)} – ${brl(b)}` : brl(a);
    let meta = [];
    if (d.shop) meta.push('Loja: ' + esc(d.shop));
    if (d.sold) meta.push(esc(d.sold) + ' vendidos');
    let priceInfo = `Preço anunciado: <b>${pr(d.priceMin, d.priceMax)}</b>`;
    if (d.pixShown && d.pixMin) priceInfo += ` · no Pix ${pr(d.pixMin, d.pixMax)}`;
    if (d.origMin) priceInfo += ` · de ${pr(d.origMin, d.origMax)}${d.discount ? ` (−${d.discount}%)` : ''}`;

    let html = `<div class="prod-card">
      <h3>${esc(d.title || 'Produto')}</h3>
      <div class="meta">${meta.join(' · ')}</div>
      <div>${priceInfo}</div>
      ${cmpTable(d.priceMin)}
      ${d.isRange ? cmpTable(d.priceMax) : ''}
      <div class="note">Valores por unidade, antes de impostos, anúncios e custo do produto. A página não informa se o vendedor é CPF ou CNPJ${d.isRange ? '; o preço varia conforme a variação escolhida' : ''}.
      ${d.pixShown ? ' No Pix o desconto é pago pela Shopee e o vendedor recebe o mesmo valor.' : ''}
      ${d.estimatedFromPix ? ' Preço sem Pix estimado a partir do preço no Pix.' : ''}
      ${d.fromJsonLd ? ' Preço lido dos dados estruturados da página.' : ''}</div>
      <div class="row-btns"><button class="primary" id="toCalc">Usar este preço na calculadora</button></div>
    </div>`;
    $('prodResult').innerHTML = html;
    $('toCalc').addEventListener('click', () => {
      $('price').value = fmtIn(d.priceMin);
      showTab('calc'); onCalcChange();
    });
  }

  $('analyze').addEventListener('click', analyzeUrl);
  $('url').addEventListener('keydown', (e) => { if (e.key === 'Enter') analyzeUrl(); });
  $('analyzeTab').addEventListener('click', analyzeActiveTab);

  // ---------- regras ----------
  function tierLabel(i) {
    const t = rules.tiers[i];
    const lo = i === 0 ? 0 : rules.tiers[i - 1].max;
    if (i === 0) return `Até ${brl(t.max - 0.01)}`;
    if (!t.max) return `A partir de ${brl(lo)}`;
    return `${brl(lo)} a ${brl(t.max - 0.01)}`;
  }
  function renderRules() {
    $('rulesBody').innerHTML = rules.tiers.map((t, i) =>
      `<tr><td>${tierLabel(i)}</td>
        <td><input type="text" inputmode="decimal" data-i="${i}" data-k="pct" value="${fmtIn(t.pct)}"></td>
        <td><input type="text" inputmode="decimal" data-i="${i}" data-k="fixed" value="${fmtIn(t.fixed)}"></td></tr>`).join('');
    $('r_cpf').value = fmtIn(rules.cpfSurcharge);
    $('r_cpfLow').value = fmtIn(rules.cpfLowPriceSurcharge);
    $('r_pix1').value = fmtIn(rules.pix[0].pct);
    $('r_pix2').value = fmtIn(rules.pix[1].pct);
  }
  $('saveRules').addEventListener('click', async () => {
    const r = F.cloneRules(rules);
    let bad = false;
    document.querySelectorAll('#rulesBody input').forEach(inp => {
      const v = F.parseBRL(inp.value); if (isNaN(v) || v < 0) bad = true;
      r.tiers[+inp.dataset.i][inp.dataset.k] = v;
    });
    const g = (id) => { const v = F.parseBRL($(id).value); if (isNaN(v) || v < 0) bad = true; return v; };
    r.cpfSurcharge = g('r_cpf'); r.cpfLowPriceSurcharge = g('r_cpfLow');
    r.pix[0].pct = g('r_pix1'); r.pix[1].pct = g('r_pix2');
    if (bad) { setStatus($('rulesStatus'), 'Confira os valores: use apenas números.', 'err'); return; }
    rules = r; await store.set({ rules, autoUpdate: false });
    $('autoUpdate').checked = false;
    setStatus($('rulesStatus'), 'Regras salvas. A atualização automática foi desligada para não apagar suas alterações.', 'ok'); renderCalc();
  });
  $('resetRules').addEventListener('click', async () => {
    rules = F.cloneRules(F.DEFAULT_RULES); await store.remove('rules'); await store.set({ autoUpdate: true }); $('autoUpdate').checked = true;
    renderRules(); renderCalc(); setStatus($('rulesStatus'), 'Regras padrão restauradas.', 'ok');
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
    if (s.rules && s.rules.tiers) rules = s.rules;
    renderRules(); renderCalc(); renderUpd(s.rulesMeta);
    if (r && r.ok) setStatus($('rulesStatus'), r.changed ? 'Taxas atualizadas para a versão ' + r.version + '.' : 'As taxas já estão em dia.', 'ok');
    else setStatus($('rulesStatus'), 'Não consegui verificar agora: ' + ((r && r.error) || 'sem resposta'), 'err');
  });
  $('showPanel').addEventListener('change', () => store.set({ showPanel: $('showPanel').checked }));

  // ---------- inicialização ----------
  (async function init() {
    const s = await store.get(['calc', 'rules', 'lastTab', 'lastProduct', 'showPanel', 'pendingPrice', 'autoUpdate', 'rulesMeta']);
    if (s.rules && s.rules.tiers) rules = s.rules;
    $('autoUpdate').checked = s.autoUpdate !== false;
    renderUpd(s.rulesMeta);
    if (hasChrome) {
      try { chrome.runtime.sendMessage({ type: 'clearBadge' }); } catch (e) { /* ignora */ }
      if (s.rulesMeta && s.rulesMeta.lastChange && Date.now() - s.rulesMeta.lastChange < 7 * 864e5) {
        setStatus($('rulesStatus'), 'As taxas foram atualizadas em ' + fmtDate(s.rulesMeta.lastChange) + '.', 'ok');
      }
    }
    if (s.calc) {
      calcInputs.forEach(id => { if (s.calc[id] === undefined) return; const el = $(id); if (el.type === 'checkbox') el.checked = !!s.calc[id]; else el.value = s.calc[id]; });
      setTaxMode(s.calc.taxMode);
    }
    $('showPanel').checked = s.showPanel !== false;
    renderRules();
    if (s.pendingPrice) { $('price').value = fmtIn(s.pendingPrice); store.remove('pendingPrice'); showTab('calc'); }
    else if (s.lastTab) showTab(s.lastTab);
    if (s.lastProduct && s.lastProduct.ok) showProduct(s.lastProduct, true);
    renderCalc();
    if (hasChrome) {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && /^https:\/\/shopee\.com\.br\//.test(tab.url || '')) $('url').value = tab.url.split('?')[0];
      } catch (e) { /* ignora */ }
    }
  })();
})();

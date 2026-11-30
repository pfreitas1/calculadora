/*
 * Regras de tarifas do Mercado Livre Brasil — foco em materiais de construção.
 * Fontes (conferidas em 26/11/2026):
 * - "Tarifas de venda" (vendedores.mercadolivre.com.br/landing/custos-de-venda/tarifas-de-venda):
 *   percentual por categoria, consultado na busca de categorias.
 * - "Categorias com desconto na tarifa de venda" (ajuda/51251): Construção e Ferramentas
 *   têm −3pp no Premium e −1pp no Clássico para produtos de R$150 a R$700.
 * - "Custos dos Envios no Mercado Livre para MercadoLíder, reputação verde ou sem
 *   reputação" (ajuda/40538): custo de envio cobrado em TODA venda feita por
 *   Coleta, Agências ou Full, por peso x preço. Não há mais custo fixo por unidade.
 *   Abaixo de R$19 o envio é no máximo metade do preço.
 * - Reputação amarela e laranja/vermelha: fatores tirados das tabelas oficiais
 *   (abaixo de R$79: ÷0,875 e ÷0,7; a partir de R$79: ×1,2 e ×2).
 */
(function (root) {
  const SHIP_TABLE = [
    [5.65, 6.85, 8.15, 12.95, 14.95, 16.95, 19.05, 21.65],
    [5.95, 6.95, 8.25, 13.85, 16.15, 18.15, 20.45, 23.25],
    [6.05, 7.15, 8.45, 14.45, 16.85, 19.05, 21.35, 24.45],
    [6.15, 7.35, 8.65, 14.75, 17.15, 19.45, 21.75, 25.45],
    [6.25, 7.45, 8.75, 15.05, 17.65, 19.85, 22.25, 25.55],
    [6.35, 8.65, 9.15, 16.45, 19.15, 21.65, 24.35, 27.05],
    [6.45, 8.75, 9.75, 17.85, 20.75, 23.35, 26.35, 29.25],
    [6.55, 8.85, 10.25, 19.75, 22.85, 26.05, 29.25, 32.45],
    [6.65, 8.95, 10.35, 25.95, 29.15, 33.35, 36.45, 40.85],
    [6.75, 9.05, 10.45, 27.55, 31.65, 36.75, 40.85, 45.25],
    [6.85, 9.25, 10.55, 29.45, 34.35, 39.25, 44.15, 49.35],
    [6.95, 9.35, 10.65, 30.25, 35.25, 40.35, 45.35, 50.75],
    [7.05, 9.45, 10.85, 38.25, 45.05, 51.95, 58.75, 65.85],
    [7.05, 9.65, 11.05, 41.65, 48.55, 55.45, 62.35, 69.35],
    [7.15, 10.05, 11.45, 42.55, 49.75, 56.85, 63.85, 70.95],
    [7.25, 10.25, 11.65, 45.55, 52.95, 60.55, 68.15, 75.65],
    [7.35, 10.45, 11.85, 48.95, 56.55, 64.05, 71.35, 79.35],
    [7.45, 10.65, 12.05, 55.15, 64.35, 73.55, 82.75, 91.95],
    [7.65, 11.05, 12.25, 64.55, 75.75, 85.45, 96.25, 106.85],
    [7.75, 11.25, 12.45, 66.45, 76.05, 86.25, 97.15, 107.85],
    [7.85, 11.45, 12.65, 68.35, 79.65, 89.75, 100.05, 107.95],
    [7.95, 11.65, 12.85, 70.95, 81.85, 92.85, 103.45, 111.65],
    [8.05, 11.85, 13.05, 75.55, 87.25, 99.05, 110.25, 119.05],
    [8.15, 12.05, 13.25, 80.95, 93.75, 105.95, 118.05, 127.45],
    [8.25, 12.25, 13.45, 84.65, 97.95, 110.75, 123.35, 133.15],
    [8.35, 12.45, 13.65, 94.05, 108.35, 122.95, 136.95, 147.85],
    [8.45, 12.65, 13.85, 107.45, 124.85, 140.45, 156.45, 168.85],
    [8.55, 12.85, 14.05, 120.15, 138.95, 156.95, 174.85, 188.85],
    [8.65, 12.85, 14.25, 127.45, 147.05, 166.55, 185.55, 200.35],
    [8.75, 12.85, 14.45, 167.05, 193.35, 218.45, 243.45, 262.85]
  ];

  // m = nomes como aparecem no caminho de categorias do anúncio (sem acento, minúsculas)
  const CAT = (key, label, c, m, fb) => ({ key, label, c, p: Math.round((c + 5) * 10) / 10, disc: true, match: m, fallback: !!fb });
  const DEFAULT_RULES = {
    version: '2026-11b',
    categories: [
      CAT('torneiras', 'Louças e metais — Torneiras (banheiro e cozinha)', 11.5, ['torneiras convencionais']),
      CAT('misturadores', 'Louças e metais — Misturadores e monocomandos', 11.5, ['misturadores']),
      CAT('torneiras_eletricas', 'Louças e metais — Torneiras elétricas', 11.5, ['torneiras eletricas']),
      CAT('sets_torneiras', 'Louças e metais — Kits de torneiras', 11.5, ['sets de torneiras', 'kits de chuveiro e torneira']),
      CAT('chuveiros', 'Louças e metais — Chuveiros e duchas', 11.5, ['chuveiros', 'paineis de chuveiro']),
      CAT('ducha_higienica', 'Louças e metais — Ducha higiênica', 11.5, ['chuveiros higienicos']),
      CAT('cubas', 'Louças e metais — Cubas e pias', 11.5, ['cubas para banheiro', 'cubas e pias para banheiro', 'cubas e pias']),
      CAT('vasos', 'Louças e metais — Vasos sanitários', 11.5, ['vasos sanitarios']),
      CAT('kits_sanitarios', 'Louças e metais — Kits sanitário + torneira', 11.5, ['sets de sanitarios e torneiras', 'kits de sanitarios e torneiras']),
      CAT('assentos', 'Louças e metais — Assentos sanitários', 11.5, ['assentos e tampas', 'assento sanitario']),
      CAT('descarga', 'Louças e metais — Válvulas e caixas de descarga', 11.5, ['valvulas de descarga', 'caixa de descarga']),
      CAT('sifoes', 'Louças e metais — Sifões e adaptadores', 11.5, ['sifoes', 'sifoes de drenagem']),
      CAT('boxes', 'Louças e metais — Boxes para banheiro', 11.5, ['boxes para banheiro']),
      CAT('fichas', 'Elétrica — Conectores e fichas (ex.: Wago)', 11.5, ['fichas eletricas']),
      CAT('valvulas_esfera', 'Encanamento — Registros e válvulas de esfera', 11.5, ['valvulas de esfera']),
      CAT('cimento', 'Obra grossa — Cimento', 11.5, ['cimento', 'cimentos']),
      CAT('argamassas', 'Obra grossa — Argamassas', 11.5, ['argamassas', 'argamassa']),
      CAT('areia', 'Obra grossa — Areia', 11.5, ['areia']),
      CAT('tijolos', 'Obra grossa — Tijolos', 11.5, ['tijolos']),
      CAT('blocos', 'Obra grossa — Blocos de concreto', 11.5, ['blocos de concreto']),
      CAT('telhas', 'Obra grossa — Telhas', 11.5, ['telhas']),
      CAT('gesso', 'Obra grossa — Gesso', 11.5, ['gesso']),
      CAT('chapas', 'Materiais de obra — Chapas', 11.5, ['chapas']),
      CAT('tubos', 'Materiais de obra — Tubos', 11.5, ['tubos']),
      CAT('selantes', 'Materiais de obra — Selantes e silicones', 11.5, ['selantes e silicones']),
      CAT('ferros', 'Materiais de obra — Ferros para construção', 12, ['ferros para construcao', 'ferros']),
      CAT('fixacoes', 'Materiais de obra — Parafusos e fixações', 12, ['fixacoes', 'parafusos de fenda']),
      CAT('porcelanato', 'Pisos — Porcelanato', 11.5, ['pisos porcelanato']),
      CAT('ceramico', 'Pisos — Cerâmico', 11.5, ['pisos ceramico']),
      CAT('vinilico', 'Pisos — Vinílico', 11.5, ['pisos vinilicos']),
      CAT('azulejos', 'Pisos — Azulejos e pastilhas', 11.5, ['azulejos e pastilhas']),
      CAT('conexoes', 'Encanamento — Conexões', 12, ['conexoes']),
      CAT('caixas', "Encanamento — Caixas d'água", 11.5, ["caixas d'agua", 'tanques']),
      CAT('bombas', 'Encanamento — Bombas', 11.5, ['bombas']),
      CAT('cabos', 'Energia — Cabos e acessórios', 11.5, ['cabos e acessorios']),
      CAT('tomadas', 'Energia — Tomadas e interruptores', 12, ['tomadas e interruptores']),
      CAT('tintas', 'Tintas — Esmaltes, látex e acrílicas', 11.5, ['tintas']),
      CAT('carrinhos', 'Acessórios — Carrinhos de mão', 12, ['carros de mao', 'carrinhos']),
      CAT('portas', 'Aberturas — Portas', 11.5, ['portas']),
      CAT('banheiro', 'Banheiro — Mobiliário e acessórios (outros)', 11.5, ['mobiliario para banheiros', 'banheiros'], true),
      CAT('cozinha', 'Cozinha — Mobiliário (outros)', 11.5, ['mobiliario para cozinhas', 'mobiliario de cozinha'], true),
      CAT('obra_outros', 'Materiais de obra — Outros', 12, ['materiais de obra'], true),
      CAT('pisos_outros', 'Pisos e rejuntes — Outros', 11.5, ['pisos e rejuntes'], true),
      CAT('encan_outros', 'Encanamento — Outros', 12, ['encanamento'], true),
      CAT('energia_outros', 'Energia — Outros', 11.5, ['energia'], true),
      CAT('tintas_outros', 'Tintas — Outros', 11.5, ['loja das tintas'], true),
      CAT('aberturas_outros', 'Aberturas — Outros', 12, ['aberturas'], true),
      CAT('construcao_outros', 'Construção — Outros', 12, ['construcao'], true)
    ],
    defaultRate: { c: 12, p: 17 },
    discount: { min: 150, max: 700, c: 1, p: 3 },
    shipping: {
      weights: [0.3, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 125, 150, null],
      prices: [19, 49, 79, 100, 120, 150, 200, null],
      table: SHIP_TABLE,
      freeFrom: 79,          // a partir daqui o vendedor oferece frete grátis rápido
      halfBelow: 19,         // abaixo disso o envio é no máximo metade do preço
      cubicDivisor: 6000
    },
    reputation: {
      g: { label: 'Verde, MercadoLíder ou sem reputação', low: 1, high: 1 },
      y: { label: 'Amarela', low: 1 / 0.875, high: 1.2 },
      r: { label: 'Laranja ou vermelha', low: 1 / 0.7, high: 2 }
    }
  };

  const TYPES = { C: 'Clássico', P: 'Premium' };
  const INSTALLMENTS = [[30, 1, 1], [60, 4, 2], [100, 5, 3], [150, 6, 4], [180, 7, 5], [300, 8, 6], [350, 8, 6], [400, 9, 7], [450, 10, 8], [500, 11, 9], [Infinity, 12, 10]];

  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  function findCategory(key, rules) { return rules.categories.find(c => c.key === key) || null; }

  /** Acha a categoria pelo caminho do anúncio (ex.: Construção > Materiais de Obra > Obra Grossa > Argamassas). */
  function matchBreadcrumb(path, rules) {
    const segs = (path || []).map(norm).reverse(); // mais específico primeiro
    for (const s of segs) {
      const exact = rules.categories.find(c => !c.fallback && c.match.some(m => norm(m) === s));
      if (exact) return { cat: exact, estimated: false };
    }
    for (const s of segs) {
      const fb = rules.categories.find(c => c.fallback && c.match.some(m => norm(m) === s));
      if (fb) return { cat: fb, estimated: true };
    }
    return null;
  }

  /** rates: { c, p, disc } a partir de opts.catKey ou opts.customC/customP */
  function ratesFor(opts, rules) {
    if (opts.catKey && opts.catKey !== 'custom') {
      const c = findCategory(opts.catKey, rules);
      if (c) return { c: c.c, p: c.p, disc: c.disc !== false };
    }
    if (opts.catKey === 'custom') return { c: Number(opts.customC) || 0, p: Number(opts.customP) || 0, disc: !!opts.customDisc };
    return { c: rules.defaultRate.c, p: rules.defaultRate.p, disc: true };
  }

  function feePctFor(price, type, rates, rules) {
    let f = type === 'P' ? rates.p : rates.c;
    let disc = 0;
    if (rates.disc && price >= rules.discount.min && price <= rules.discount.max) {
      disc = type === 'P' ? rules.discount.p : rules.discount.c;
      f -= disc;
    }
    return { pct: Math.max(0, f), disc };
  }

  function weightFor(opts, rules) {
    const real = Math.max(0, Number(opts.weight) || 0);
    const c = Number(opts.dimC) || 0, l = Number(opts.dimL) || 0, a = Number(opts.dimA) || 0;
    const cubic = c && l && a ? c * l * a / rules.shipping.cubicDivisor : 0;
    return { real, cubic, used: Math.max(real, cubic) };
  }

  function weightIndex(w, rules) {
    const ws = rules.shipping.weights;
    for (let i = 0; i < ws.length; i++) if (ws[i] === null || w <= ws[i]) return i;
    return ws.length - 1;
  }

  function weightLabel(i, rules) {
    const ws = rules.shipping.weights, f = (n) => String(n).replace('.', ',');
    if (i === 0) return 'até ' + f(ws[0]) + ' kg';
    if (ws[i] === null) return 'mais de ' + f(ws[i - 1]) + ' kg';
    return f(ws[i - 1]) + ' a ' + f(ws[i]) + ' kg';
  }

  function priceCol(price, rules) {
    const ps = rules.shipping.prices;
    for (let i = 0; i < ps.length; i++) if (ps[i] === null || price < ps[i]) return i;
    return ps.length - 1;
  }

  /** Custo de envio Mercado Envios por unidade. */
  function shippingFor(price, wIdx, rep, fast, rules) {
    const sh = rules.shipping;
    let col = priceCol(price, rules);
    let high = price >= sh.freeFrom;
    const fastUsed = !high && !!fast;
    if (fastUsed) { col = priceCol(sh.freeFrom, rules); high = true; }
    const row = sh.table[Math.min(wIdx, sh.table.length - 1)];
    const f = rules.reputation[rep] || rules.reputation.g;
    let v = row[Math.min(col, row.length - 1)] * (high ? f.high : f.low);
    v = round2(v);
    let capped = false;
    if (!fastUsed && price < sh.halfBelow && v > price / 2) { v = round2(price / 2); capped = true; }
    return { value: v, fast: fastUsed, capped };
  }

  /**
   * opts: { price, qty, catKey, customC, customP, customDisc, type 'C'|'P', rep 'g'|'y'|'r',
   *         shipMode 'me'|'own', ownShip, weight, dimC, dimL, dimA, fast,
   *         taxMode 'pct'|'brl', taxValue, cost, otherCost, adsPct }
   */
  function calculate(opts, rules) {
    rules = rules || DEFAULT_RULES;
    const price = Math.max(0, Number(opts.price) || 0);
    const qty = Math.max(1, Math.floor(Number(opts.qty) || 1));
    const type = opts.type === 'P' ? 'P' : 'C';
    const rates = ratesFor(opts, rules);
    const fp = feePctFor(price, type, rates, rules);
    const feeUnit = price * fp.pct / 100;

    const w = weightFor(opts, rules);
    const wIdx = weightIndex(w.used, rules);
    let shipUnit = 0, shipInfo = { fast: false, capped: false };
    if (opts.shipMode === 'own') shipUnit = Math.max(0, Number(opts.ownShip) || 0);
    else { shipInfo = shippingFor(price, wIdx, opts.rep || 'g', opts.fast, rules); shipUnit = shipInfo.value; }

    const mlUnit = feeUnit + (opts.shipMode === 'own' ? 0 : shipUnit);
    const payoutUnit = price - mlUnit;
    const ownShipUnit = opts.shipMode === 'own' ? shipUnit : 0;

    const taxValue = Math.max(0, Number(opts.taxValue) || 0);
    const taxUnit = opts.taxMode === 'brl' ? taxValue : price * taxValue / 100;
    const adsUnit = price * Math.max(0, Number(opts.adsPct) || 0) / 100;
    const costUnit = Math.max(0, Number(opts.cost) || 0);
    const otherUnit = Math.max(0, Number(opts.otherCost) || 0);

    const netUnit = payoutUnit - ownShipUnit - taxUnit - adsUnit;
    const profitUnit = netUnit - costUnit - otherUnit;
    const m = (v) => round2(v * qty);
    const inst = INSTALLMENTS.find(x => price < x[0]);
    return {
      price, qty, type, rates,
      feePct: fp.pct, discPp: fp.disc,
      gross: m(price), fee: m(feeUnit),
      ship: m(shipUnit), shipMode: opts.shipMode === 'own' ? 'own' : 'me', shipFast: shipInfo.fast, shipCapped: shipInfo.capped,
      weightReal: w.real, weightCubic: w.cubic, weightUsed: w.used, weightIdx: wIdx, weightLabel: weightLabel(wIdx, rules),
      mlTotal: m(mlUnit), payout: m(payoutUnit),
      tax: m(taxUnit), ads: m(adsUnit), net: m(netUnit),
      cost: m(costUnit), otherCost: m(otherUnit), hasCost: costUnit > 0 || otherUnit > 0,
      profit: m(profitUnit),
      margin: price > 0 ? profitUnit / price * 100 : 0,
      effectivePct: price > 0 ? mlUnit / price * 100 : 0,
      installments: inst ? { mp: inst[1], other: inst[2] } : null
    };
  }

  /** Menor preço com a margem desejada (margem sobre o preço de venda). */
  function suggestPrice(opts, targetMarginPct, rules) {
    rules = rules || DEFAULT_RULES;
    const tgt = (Number(targetMarginPct) || 0) / 100;
    const bps = new Set([0.01, rules.discount.min, rules.discount.max + 0.01, rules.shipping.halfBelow]);
    rules.shipping.prices.forEach(p => { if (p) bps.add(p); });
    const pts = [...bps].sort((a, b) => a - b);
    pts.push(Infinity);
    const type = opts.type === 'P' ? 'P' : 'C';
    const rates = ratesFor(opts, rules);
    const taxV = Math.max(0, Number(opts.taxValue) || 0);
    const ads = Math.max(0, Number(opts.adsPct) || 0) / 100;
    const cost = Math.max(0, Number(opts.cost) || 0) + Math.max(0, Number(opts.otherCost) || 0);
    const wIdx = weightIndex(weightFor(opts, rules).used, rules);

    for (let i = 0; i < pts.length - 1; i++) {
      const lo = pts[i], hi = pts[i + 1];
      const mid = hi === Infinity ? lo + 1 : (lo + hi) / 2;
      const f = feePctFor(mid, type, rates, rules).pct / 100;
      let coef = 1 - f - ads - tgt;
      let k = cost;
      if (opts.taxMode === 'brl') k += taxV; else coef -= taxV / 100;
      const tries = [];
      if (opts.shipMode === 'own') tries.push({ k: k + Math.max(0, Number(opts.ownShip) || 0), coef });
      else {
        const sh = shippingFor(hi === Infinity ? lo : Math.max(lo, 0.01), wIdx, opts.rep || 'g', opts.fast, rules);
        if (lo < rules.shipping.halfBelow && !sh.fast) {
          // envio = menor valor entre a tabela e metade do preço
          const raw = round2(rules.shipping.table[Math.min(wIdx, rules.shipping.table.length - 1)][priceCol(lo, rules)] * (rules.reputation[opts.rep || 'g'] || rules.reputation.g).low);
          tries.push({ k: k + raw, coef }, { k, coef: coef - 0.5 });
        } else tries.push({ k: k + sh.value, coef });
      }
      let best = null;
      for (const t of tries) {
        if (t.coef <= 0) continue;
        const exact = Math.ceil(t.k / t.coef * 100) / 100;
        if (!(exact >= lo && exact < hi)) continue;
        let p = Math.max(Math.ceil(lo * 100) / 100, round2(exact - 0.05));
        for (let n = 0; n < 200 && p < hi; n++, p = round2(p + 0.01)) { // ajusta arredondamentos de centavos
          if (calculate({ ...opts, price: p, qty: 1 }, rules).margin >= tgt * 100 - 1e-9) { if (best === null || p < best) best = p; break; }
        }
      }
      if (best !== null) return best;
    }
    return null;
  }

  function parseBRL(str) {
    if (str === null || str === undefined) return NaN;
    if (typeof str === 'number') return str;
    let s = String(str).replace(/[^\d.,-]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    return parseFloat(s);
  }
  function fmtBRL(n) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  function fmtPct(n, d = 1) {
    if (isNaN(n)) return '—';
    return n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d }) + '%';
  }
  function cloneRules(r) { return JSON.parse(JSON.stringify(r)); }

  /** Confere um arquivo de regras baixado antes de usar. */
  function validateRules(r) {
    const okNum = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
    if (!r || typeof r !== 'object' || !Array.isArray(r.categories) || r.categories.length < 1 || r.categories.length > 500) return false;
    for (const c of r.categories) {
      if (!c || typeof c.key !== 'string' || typeof c.label !== 'string' || !okNum(c.c, 0, 50) || !okNum(c.p, 0, 50) || !Array.isArray(c.match)) return false;
      if (c.match.some(m => typeof m !== 'string' || m.length > 80)) return false;
    }
    if (!r.defaultRate || !okNum(r.defaultRate.c, 0, 50) || !okNum(r.defaultRate.p, 0, 50)) return false;
    const d = r.discount;
    if (!d || !okNum(d.min, 0, 1e6) || !okNum(d.max, 0, 1e6) || !okNum(d.c, 0, 20) || !okNum(d.p, 0, 20)) return false;
    const s = r.shipping;
    if (!s || !Array.isArray(s.weights) || !Array.isArray(s.prices) || !Array.isArray(s.table)) return false;
    if (s.table.length !== s.weights.length || s.table.some(row => !Array.isArray(row) || row.length !== s.prices.length || row.some(v => !okNum(v, 0, 5000)))) return false;
    if (!okNum(s.freeFrom, 0, 1e5) || !okNum(s.halfBelow, 0, 1e5) || !okNum(s.cubicDivisor, 1000, 10000)) return false;
    for (const k of ['g', 'y', 'r']) { const f = r.reputation && r.reputation[k]; if (!f || !okNum(f.low, 0.1, 10) || !okNum(f.high, 0.1, 10)) return false; }
    return true;
  }

  function sanitizeRules(r) {
    return {
      version: String(r.version || '').slice(0, 40),
      categories: r.categories.map(c => ({ key: String(c.key).slice(0, 40), label: String(c.label).slice(0, 80), c: c.c, p: c.p, disc: c.disc !== false, match: c.match.map(m => String(m).slice(0, 80)), fallback: !!c.fallback })),
      defaultRate: { c: r.defaultRate.c, p: r.defaultRate.p },
      discount: { min: r.discount.min, max: r.discount.max, c: r.discount.c, p: r.discount.p },
      shipping: { weights: r.shipping.weights.slice(), prices: r.shipping.prices.slice(), table: r.shipping.table.map(x => x.slice()), freeFrom: r.shipping.freeFrom, halfBelow: r.shipping.halfBelow, cubicDivisor: r.shipping.cubicDivisor },
      reputation: ['g', 'y', 'r'].reduce((o, k) => { o[k] = { label: String((r.reputation[k] && r.reputation[k].label) || k).slice(0, 60), low: r.reputation[k].low, high: r.reputation[k].high }; return o; }, {})
    };
  }


  /** Junta as categorias cadastradas pelo usuário (customCats) às regras. */
  function withCustom(rules, customCats) {
    const r = cloneRules(rules);
    const list = Array.isArray(customCats) ? customCats : [];
    const ok = list.filter(c => c && typeof c.key === 'string' && typeof c.label === 'string' &&
      typeof c.c === 'number' && isFinite(c.c) && c.c >= 0 && c.c <= 50 && typeof c.p === 'number' && isFinite(c.p) && c.p >= 0 && c.p <= 50)
      .slice(0, 200)
      .map(c => ({ key: c.key.slice(0, 40), label: 'Minhas categorias — ' + c.label.slice(0, 60), c: c.c, p: c.p, disc: c.disc !== false, match: [c.label.slice(0, 60)], fallback: false, custom: true }));
    const keys = new Set(ok.map(c => c.key));
    r.categories = ok.concat(r.categories.filter(c => !keys.has(c.key)));
    return r;
  }

  root.MLFees = {
    DEFAULT_RULES, TYPES, calculate, suggestPrice, matchBreadcrumb, findCategory, ratesFor, feePctFor, shippingFor,
    weightIndex, weightLabel, parseBRL, fmtBRL, fmtPct, round2, cloneRules, validateRules, sanitizeRules, norm, withCustom
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

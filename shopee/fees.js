/*
 * Regras de comissão Shopee Brasil (conforme Centro de Educação do Vendedor,
 * artigo "Confira a Política de Comissão para vendedores CNPJ e CPF",
 * última atualização 01/10/2026, e "Como funciona a Política de Comissão para
 * vendedores CPF?", atualizado em 21/10/2026).
 *
 * - A comissão já inclui a taxa de transação.
 * - A comissão é cobrada só sobre o valor do produto (frete não entra).
 * - Produtos abaixo de R$9: a taxa fixa por item é metade do preço.
 * - CPF com mais de 450 pedidos em 90 dias: +R$3 por item. Abaixo de R$12 o
 *   adicional é regressivo (exemplos oficiais: R$10 -> taxa R$6,50 e
 *   R$8 -> taxa R$6,00, o que equivale a um adicional de R$2).
 * - Subsídio Pix: 5% (R$80 a R$499,99) e até 8% (R$500+). O desconto é pago
 *   pela Shopee: o comprador paga menos e o vendedor recebe o mesmo valor.
 */
(function (root) {
  const DEFAULT_RULES = {
    version: '2026-10',
    tiers: [
      { max: 80, pct: 20, fixed: 4.5 },
      { max: 100, pct: 14, fixed: 16 },
      { max: 200, pct: 14, fixed: 20 },
      { max: null, pct: 14, fixed: 26 } // null = sem limite
    ],
    lowPriceLimit: 9,          // abaixo disso a taxa fixa = preço x lowPriceFixedPct
    lowPriceFixedPct: 50,
    cpfSurcharge: 3,           // CPF com +450 pedidos/90 dias
    cpfLowPriceLimit: 12,      // abaixo disso o adicional CPF é regressivo
    cpfLowPriceSurcharge: 2,   // estimado a partir dos exemplos oficiais
    pix: [
      { min: 80, max: 500, pct: 5 },
      { min: 500, max: null, pct: 8 }
    ]
  };

  const SELLER_TYPES = {
    cnpj: 'CNPJ',
    cpf: 'CPF (até 450 pedidos/90 dias)',
    cpf450: 'CPF (mais de 450 pedidos/90 dias)'
  };

  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

  function tierFor(price, rules) {
    for (const t of rules.tiers) {
      if (t.max === null || t.max === undefined || price < t.max) return t;
    }
    return rules.tiers[rules.tiers.length - 1];
  }

  /** Parâmetros constantes por faixa: commission = pct*p, fixed = fixedConst + fixedRate*p */
  function feeParams(price, sellerType, rules) {
    const tier = tierFor(price, rules);
    let fixedConst = tier.fixed;
    let fixedRate = 0;
    let lowPrice = false;
    if (price < rules.lowPriceLimit) {
      fixedConst = 0;
      fixedRate = rules.lowPriceFixedPct / 100;
      lowPrice = true;
    }
    let surcharge = 0;
    let cpfLow = false;
    if (sellerType === 'cpf450') {
      if (price < rules.cpfLowPriceLimit) { surcharge = rules.cpfLowPriceSurcharge; cpfLow = true; }
      else surcharge = rules.cpfSurcharge;
    }
    return { tier, pct: tier.pct / 100, fixedConst, fixedRate, surcharge, lowPrice, cpfLow };
  }

  function pixPctFor(price, rules) {
    for (const r of rules.pix) {
      if (price >= r.min && (r.max === null || r.max === undefined || price < r.max)) return r.pct;
    }
    return 0;
  }

  /**
   * opts: { price, qty, sellerType, taxMode: 'pct'|'brl', taxValue, pix (bool),
   *         cost, otherCost, adsPct }  (cost/otherCost por unidade)
   */
  function calculate(opts, rules) {
    rules = rules || DEFAULT_RULES;
    const price = Math.max(0, Number(opts.price) || 0);
    const qty = Math.max(1, Math.floor(Number(opts.qty) || 1));
    const p = feeParams(price, opts.sellerType || 'cnpj', rules);

    const commissionUnit = price * p.pct;
    const fixedUnit = p.fixedConst + p.fixedRate * price;
    const surchargeUnit = p.surcharge;
    const shopeeUnit = commissionUnit + fixedUnit + surchargeUnit;
    const payoutUnit = price - shopeeUnit; // repasse da Shopee

    const pixPct = pixPctFor(price, rules);
    const pixApplies = !!opts.pix && pixPct > 0;
    const buyerPaysUnit = pixApplies ? price * (1 - pixPct / 100) : price;
    const pixSubsidyUnit = price - buyerPaysUnit;
    const invoiceUnit = buyerPaysUnit; // valor na nota fiscal

    let taxUnit = 0;
    const taxValue = Math.max(0, Number(opts.taxValue) || 0);
    if (opts.taxMode === 'brl') taxUnit = taxValue; // R$ por unidade
    else taxUnit = invoiceUnit * taxValue / 100;

    const adsUnit = price * Math.max(0, Number(opts.adsPct) || 0) / 100;
    const costUnit = Math.max(0, Number(opts.cost) || 0);
    const otherUnit = Math.max(0, Number(opts.otherCost) || 0);

    const netUnit = payoutUnit - taxUnit - adsUnit;
    const profitUnit = netUnit - costUnit - otherUnit;

    const m = (v) => round2(v * qty);
    return {
      price, qty, sellerType: opts.sellerType || 'cnpj',
      tierPct: p.tier.pct, tierFixed: p.tier.fixed, lowPrice: p.lowPrice, cpfLow: p.cpfLow,
      gross: m(price),
      commission: m(commissionUnit),
      fixedFee: m(fixedUnit),
      cpfSurcharge: m(surchargeUnit),
      shopeeTotal: m(shopeeUnit),
      payout: m(payoutUnit),
      pixPct, pixApplies,
      buyerPays: m(buyerPaysUnit),
      pixSubsidy: m(pixSubsidyUnit),
      invoice: m(invoiceUnit),
      tax: m(taxUnit),
      ads: m(adsUnit),
      net: m(netUnit),
      cost: m(costUnit),
      otherCost: m(otherUnit),
      hasCost: costUnit > 0 || otherUnit > 0,
      profit: m(profitUnit),
      margin: price > 0 ? profitUnit / price * 100 : 0,
      effectiveFeePct: price > 0 ? shopeeUnit / price * 100 : 0
    };
  }

  /**
   * Preço mínimo para atingir uma margem de lucro desejada (sobre o preço).
   * Resolve linearmente em cada segmento de preço onde os parâmetros são constantes.
   */
  function suggestPrice(opts, targetMarginPct, rules) {
    rules = rules || DEFAULT_RULES;
    const bps = new Set([0, rules.lowPriceLimit, rules.cpfLowPriceLimit]);
    rules.tiers.forEach(t => { if (t.max) bps.add(t.max); });
    for (const r of rules.pix) { bps.add(r.min); if (r.max) bps.add(r.max); }
    const pts = [...bps].sort((a, b) => a - b);
    pts.push(Infinity);
    const m = (Number(targetMarginPct) || 0) / 100;
    const cost = Math.max(0, Number(opts.cost) || 0) + Math.max(0, Number(opts.otherCost) || 0);
    const ads = Math.max(0, Number(opts.adsPct) || 0) / 100;
    const taxV = Math.max(0, Number(opts.taxValue) || 0);

    for (let i = 0; i < pts.length - 1; i++) {
      const lo = pts[i], hi = pts[i + 1];
      const mid = hi === Infinity ? lo + 1 : (lo + hi) / 2;
      const p = feeParams(mid, opts.sellerType || 'cnpj', rules);
      const pixPct = opts.pix ? pixPctFor(mid, rules) / 100 : 0;
      // lucro = p - pct p - (fc + fr p) - s - tax - ads p - cost ; margem sobre o preço anunciado
      let coef = 1 - p.pct - p.fixedRate - ads - m;
      let konst = p.fixedConst + p.surcharge + cost;
      if (opts.taxMode === 'brl') konst += taxV;
      else coef -= (taxV / 100) * (1 - pixPct);
      if (coef <= 0) continue;
      const price = konst / coef;
      if (price >= lo && price < hi) {
        return Math.ceil(price * 100) / 100;
      }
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

  /** Confere se um arquivo de regras baixado da internet é válido antes de usar. */
  function validateRules(r) {
    const okNum = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
    if (!r || typeof r !== 'object' || !Array.isArray(r.tiers) || r.tiers.length < 1 || r.tiers.length > 10) return false;
    let prev = 0;
    for (let i = 0; i < r.tiers.length; i++) {
      const t = r.tiers[i];
      if (!t || !okNum(t.pct, 0, 100) || !okNum(t.fixed, 0, 1000)) return false;
      const last = i === r.tiers.length - 1;
      if (last ? t.max !== null : !(okNum(t.max, 0.01, 1e7) && t.max > prev)) return false;
      if (!last) prev = t.max;
    }
    if (!okNum(r.lowPriceLimit, 0, 1000) || !okNum(r.lowPriceFixedPct, 0, 100)) return false;
    if (!okNum(r.cpfSurcharge, 0, 1000) || !okNum(r.cpfLowPriceLimit, 0, 1000) || !okNum(r.cpfLowPriceSurcharge, 0, 1000)) return false;
    if (!Array.isArray(r.pix) || r.pix.length !== 2) return false;
    for (const p of r.pix) {
      if (!p || !okNum(p.min, 0, 1e7) || !okNum(p.pct, 0, 100) || !(p.max === null || okNum(p.max, 0, 1e7))) return false;
    }
    return true;
  }

  /** Mantém só os campos conhecidos (evita guardar qualquer coisa extra vinda da internet). */
  function sanitizeRules(r) {
    return {
      version: String(r.version || '').slice(0, 40),
      tiers: r.tiers.map(t => ({ max: t.max, pct: t.pct, fixed: t.fixed })),
      lowPriceLimit: r.lowPriceLimit, lowPriceFixedPct: r.lowPriceFixedPct,
      cpfSurcharge: r.cpfSurcharge, cpfLowPriceLimit: r.cpfLowPriceLimit, cpfLowPriceSurcharge: r.cpfLowPriceSurcharge,
      pix: r.pix.map(p => ({ min: p.min, max: p.max, pct: p.pct }))
    };
  }

  root.ShopeeFees = {
    DEFAULT_RULES, SELLER_TYPES, calculate, suggestPrice, feeParams, pixPctFor,
    parseBRL, fmtBRL, fmtPct, round2, cloneRules, validateRules, sanitizeRules
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

(function (global) {
  const OPS_KEY = 'fedebes_operations';
  const SETTINGS_KEY = 'fedebes_settings';
  const ACTIVITY_KEY = 'fedebes_activity';

  const ENTRY_CATEGORIES = [
    'Revenu locatif',
    'Revenu transport maritime',
    'Approvisionnement caisse',
  ];

  const DEFAULT_SETTINGS = {
    company: 'FEDEBES',
    cashName: 'Caisse principale',
    cashierName: 'Caissière',
    /** Taux indicatif seulement — FC et USD sont deux caisses indépendantes */
    usdToFcRate: 600,
  };

  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'op-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function loadOps() {
    try {
      const raw = localStorage.getItem(OPS_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.map(normalizeStoredOp) : [];
    } catch {
      return [];
    }
  }

  /** Montant comptable dans la devise de l’opération (deux caisses séparées). */
  function normalizeStoredOp(op) {
    const currency = op.currency === 'USD' ? 'USD' : 'FC';
    let amount;
    if (currency === 'USD' && op.amountOriginal != null) {
      // Anciennes ops USD : amount était en FC converti — on garde le prix dollar
      amount = normalizeAmount(op.amountOriginal);
    } else if (op.amountOriginal != null && currency === 'FC') {
      amount = normalizeAmount(op.amountOriginal);
    } else {
      amount = normalizeAmount(op.amount);
    }
    if (Number.isNaN(amount)) amount = 0;
    return {
      ...op,
      currency,
      amount,
      amountOriginal: amount,
    };
  }

  function opCurrency(op) {
    return op?.currency === 'USD' ? 'USD' : 'FC';
  }

  function opAmount(op) {
    return Number(op?.amount) || 0;
  }

  function saveOps(ops) {
    localStorage.setItem(OPS_KEY, JSON.stringify(ops));
  }

  function getSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings(partial) {
    const next = { ...getSettings(), ...partial };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    return next;
  }

  function sortChronological(ops) {
    return [...ops].sort((a, b) => {
      const da = `${a.date}T${a.time || '00:00'}`;
      const db = `${b.date}T${b.time || '00:00'}`;
      if (da === db) return (a.createdAt || '').localeCompare(b.createdAt || '');
      return da.localeCompare(db);
    });
  }

  function recalculateBalances(ops) {
    let balanceFc = 0;
    let balanceUsd = 0;
    return sortChronological(ops).map((op) => {
      const currency = opCurrency(op);
      const amount = opAmount(op);
      if (currency === 'USD') {
        if (op.type === 'entree') balanceUsd += amount;
        else balanceUsd -= amount;
      } else {
        if (op.type === 'entree') balanceFc += amount;
        else balanceFc -= amount;
      }
      const balanceAfterFc = Math.round(balanceFc * 100) / 100;
      const balanceAfterUsd = Math.round(balanceUsd * 100) / 100;
      return {
        ...op,
        currency,
        balanceAfterFc,
        balanceAfterUsd,
        balanceAfter: currency === 'USD' ? balanceAfterUsd : balanceAfterFc,
      };
    });
  }

  function getBalances(ops) {
    const list = ops || loadOps();
    if (!list.length) return { FC: 0, USD: 0 };
    const sorted = recalculateBalances(list);
    const last = sorted[sorted.length - 1];
    return {
      FC: last.balanceAfterFc != null ? last.balanceAfterFc : 0,
      USD: last.balanceAfterUsd != null ? last.balanceAfterUsd : 0,
    };
  }

  function getBalance(opsOrCurrency, currency) {
    let ops = null;
    let curr = 'FC';
    if (typeof opsOrCurrency === 'string') {
      curr = opsOrCurrency === 'USD' ? 'USD' : 'FC';
    } else if (Array.isArray(opsOrCurrency)) {
      ops = opsOrCurrency;
      curr = currency === 'USD' ? 'USD' : 'FC';
    } else if (opsOrCurrency == null && currency) {
      curr = currency === 'USD' ? 'USD' : 'FC';
    }
    const bal = getBalances(ops);
    return bal[curr];
  }

  function totals(ops) {
    const list = ops || loadOps();
    let entries = 0;
    let exits = 0;
    let entriesUsd = 0;
    let exitsUsd = 0;
    list.forEach((op) => {
      const amount = opAmount(op);
      const currency = opCurrency(op);
      if (currency === 'USD') {
        if (op.type === 'entree') entriesUsd += amount;
        else exitsUsd += amount;
      } else if (op.type === 'entree') entries += amount;
      else exits += amount;
    });
    const bal = getBalances(list);
    return {
      entries: Math.round(entries * 100) / 100,
      exits: Math.round(exits * 100) / 100,
      balance: Math.round(bal.FC * 100) / 100,
      entriesUsd: Math.round(entriesUsd * 100) / 100,
      exitsUsd: Math.round(exitsUsd * 100) / 100,
      balanceUsd: Math.round(bal.USD * 100) / 100,
      count: list.length,
    };
  }

  function startOfDay(d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  function parseOpDate(op) {
    return new Date(`${op.date}T${op.time || '00:00'}:00`);
  }

  function opDateKey(op) {
    return String(op?.date || '').slice(0, 10);
  }

  function todayKey(d) {
    const x = d ? new Date(d) : new Date();
    const y = x.getFullYear();
    const m = String(x.getMonth() + 1).padStart(2, '0');
    const day = String(x.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function filterByPeriod(ops, period) {
    const now = new Date();
    const today = todayKey(now);
    if (period === 'all') return ops;

    return ops.filter((op) => {
      const key = opDateKey(op);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
      if (period === 'today') return key === today;
      if (period === 'week') {
        const weekStart = new Date(now);
        weekStart.setHours(0, 0, 0, 0);
        const day = weekStart.getDay();
        const diff = day === 0 ? 6 : day - 1;
        weekStart.setDate(weekStart.getDate() - diff);
        const startKey = todayKey(weekStart);
        return key >= startKey && key <= today;
      }
      if (period === 'month') {
        const prefix = today.slice(0, 7); // YYYY-MM
        return key.startsWith(prefix);
      }
      return true;
    });
  }

  function searchOps(ops, query) {
    const q = String(query || '')
      .trim()
      .toLowerCase();
    if (!q) return ops;
    return ops.filter(
      (op) =>
        (op.person || '').toLowerCase().includes(q) ||
        (op.label || '').toLowerCase().includes(q) ||
        (op.category || '').toLowerCase().includes(q)
    );
  }

  function todayCount(ops) {
    return filterByPeriod(ops || loadOps(), 'today').length;
  }

  function recentOps(limit) {
    return [...recalculateBalances(loadOps())].reverse().slice(0, limit || 5);
  }

  function loadActivity() {
    try {
      const raw = localStorage.getItem(ACTIVITY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveActivity(list) {
    localStorage.setItem(ACTIVITY_KEY, JSON.stringify(list.slice(0, 100)));
  }

  function logActivity(action, op, extra) {
    const list = loadActivity();
    list.unshift({
      id: uid(),
      action,
      opId: op?.id || null,
      type: op?.type || null,
      category: op?.category || '',
      person: op?.person || '',
      label: op?.label || '',
      amount: op?.amount != null ? Number(op.amount) : null,
      amountOriginal:
        op?.amountOriginal != null ? Number(op.amountOriginal) : null,
      currency: op?.currency === 'USD' ? 'USD' : op?.currency ? 'FC' : null,
      at: new Date().toISOString(),
      extra: extra || null,
    });
    saveActivity(list);
  }

  function ensureActivityFromOps() {
    const ops = loadOps();
    if (!ops.length) return;
    const activity = loadActivity();
    const loggedIds = new Set(activity.map((a) => a.opId).filter(Boolean));
    const missing = ops.filter((op) => !loggedIds.has(op.id));
    if (!missing.length) return;

    const seeded = missing.map((op) => ({
      id: uid(),
      action: 'create',
      opId: op.id,
      type: op.type,
      category: op.category || '',
      person: op.person || '',
      label: op.label || '',
      amount: op.amount != null ? Number(op.amount) : null,
      amountOriginal:
        op.amountOriginal != null ? Number(op.amountOriginal) : null,
      currency: op.currency === 'USD' ? 'USD' : 'FC',
      at: op.createdAt || `${op.date}T${op.time || '00:00'}:00`,
      extra: { seeded: true },
    }));

    const merged = [...activity, ...seeded].sort((a, b) =>
      String(b.at || '').localeCompare(String(a.at || ''))
    );
    saveActivity(merged);
  }

  function recentActivity(limit) {
    ensureActivityFromOps();
    return loadActivity().slice(0, limit || 8);
  }

  function hasNegativeBalance(ops) {
    let balanceFc = 0;
    let balanceUsd = 0;
    for (const op of sortChronological(ops)) {
      const amount = opAmount(op);
      const currency = opCurrency(op);
      if (currency === 'USD') {
        if (op.type === 'entree') balanceUsd += amount;
        else balanceUsd -= amount;
        if (balanceUsd < -0.001) return true;
      } else {
        if (op.type === 'entree') balanceFc += amount;
        else balanceFc -= amount;
        if (balanceFc < -0.001) return true;
      }
    }
    return false;
  }

  function normalizeAmount(value) {
    const amount = Math.round(Number(String(value).replace(/\s/g, '').replace(',', '.')) * 100) / 100;
    return amount;
  }

  function getRate() {
    const rate = Number(getSettings().usdToFcRate);
    return rate > 0 ? rate : DEFAULT_SETTINGS.usdToFcRate;
  }

  function setRate(rate) {
    const value = Math.round(Number(String(rate).replace(/\s/g, '').replace(',', '.')) * 10000) / 10000;
    if (!value || value <= 0 || Number.isNaN(value)) {
      return { ok: false, error: 'Le taux doit être un nombre supérieur à 0.' };
    }
    saveSettings({ usdToFcRate: value });
    return { ok: true, rate: value };
  }

  function toFc(amount, currency, rate) {
    const n = normalizeAmount(amount);
    if (Number.isNaN(n)) return NaN;
    const r = rate > 0 ? rate : getRate();
    if (currency === 'USD') return Math.round(n * r * 100) / 100;
    return n;
  }

  function fromFc(amountFc, currency, rate) {
    const n = normalizeAmount(amountFc);
    if (Number.isNaN(n)) return NaN;
    const r = rate > 0 ? rate : getRate();
    if (currency === 'USD') return Math.round((n / r) * 100) / 100;
    return n;
  }

  function convertAmount(amount, fromCurrency, toCurrency, rate) {
    if (fromCurrency === toCurrency) return normalizeAmount(amount);
    const inFc = toFc(amount, fromCurrency, rate);
    return fromFc(inFc, toCurrency, rate);
  }

  function validatePayload(payload) {
    const category = String(payload.category || '').trim();
    const person = String(payload.person || '').trim();
    const label = String(payload.label || '').trim();
    const currency = payload.currency === 'USD' ? 'USD' : 'FC';
    const amount = normalizeAmount(payload.amount);

    if (!payload.type || !['entree', 'sortie'].includes(payload.type)) {
      return { ok: false, error: "Type d'opération invalide." };
    }
    if (!category) return { ok: false, error: 'Le type / catégorie est obligatoire.', field: 'op-category' };
    if (!person) {
      return {
        ok: false,
        error: payload.type === 'entree' ? 'Le nom du dépositaire est obligatoire.' : 'Le nom du bénéficiaire est obligatoire.',
        field: 'op-person',
      };
    }
    if (!label) return { ok: false, error: 'Le libellé est obligatoire.', field: 'op-label' };
    if (Number.isNaN(amount) || amount <= 0) {
      return { ok: false, error: 'Le montant doit être un nombre supérieur à 0.', field: 'op-amount' };
    }
    if (!payload.date) return { ok: false, error: 'La date est obligatoire.', field: 'op-date' };

    return {
      ok: true,
      category,
      person,
      label,
      currency,
      amountOriginal: amount,
      amount,
      rateUsed: null,
    };
  }

  function addOperation(payload) {
    const check = validatePayload(payload);
    if (!check.ok) return check;

    const ops = loadOps();
    const balances = getBalances(ops);
    const available = check.currency === 'USD' ? balances.USD : balances.FC;
    const unit = check.currency === 'USD' ? 'USD' : 'FC';

    if (payload.type === 'sortie' && check.amount > available) {
      return {
        ok: false,
        error: `Solde insuffisant en ${unit}. Disponible : ${available.toLocaleString('fr-FR')} ${unit}.`,
        field: 'op-amount',
      };
    }

    const now = new Date();
    const dateStr = payload.date || now.toISOString().slice(0, 10);
    const timeStr =
      payload.time ||
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const op = {
      id: uid(),
      type: payload.type,
      category: check.category,
      person: check.person,
      label: check.label,
      currency: check.currency,
      amountOriginal: check.amountOriginal,
      amount: check.amount,
      rateUsed: check.rateUsed,
      date: dateStr,
      time: timeStr,
      createdAt: now.toISOString(),
      balanceAfter: 0,
      balanceAfterFc: 0,
      balanceAfterUsd: 0,
    };

    const next = recalculateBalances([...ops, op]);
    if (hasNegativeBalance(next)) {
      return {
        ok: false,
        error: `Impossible : cette sortie rendrait le solde ${unit} négatif.`,
        field: 'op-amount',
      };
    }

    saveOps(next);
    const saved = next.find((o) => o.id === op.id);
    logActivity('create', saved);
    return { ok: true, operation: saved, balances: getBalances(next), balance: getBalance(next, check.currency) };
  }

  function updateOperation(id, payload) {
    const check = validatePayload(payload);
    if (!check.ok) return check;

    const ops = loadOps();
    const idx = ops.findIndex((o) => o.id === id);
    if (idx === -1) return { ok: false, error: 'Opération introuvable.' };

    const current = ops[idx];
    const updated = {
      ...current,
      type: payload.type,
      category: check.category,
      person: check.person,
      label: check.label,
      currency: check.currency,
      amountOriginal: check.amountOriginal,
      amount: check.amount,
      rateUsed: check.rateUsed,
      date: payload.date || current.date,
      time: payload.time || current.time,
    };

    const nextList = [...ops];
    nextList[idx] = updated;
    const next = recalculateBalances(nextList);

    if (hasNegativeBalance(next)) {
      return {
        ok: false,
        error: 'Impossible : cette modification rendrait un solde négatif.',
        field: 'op-amount',
      };
    }

    saveOps(next);
    const saved = next.find((o) => o.id === id);
    logActivity('update', saved, {
      beforeAmount: current.amount,
      beforeLabel: current.label,
      beforeCurrency: current.currency,
    });
    return { ok: true, operation: saved, balances: getBalances(next), balance: getBalance(next, check.currency) };
  }

  function getOperation(id) {
    return loadOps().find((o) => o.id === id) || null;
  }

  function deleteOperation(id) {
    const ops = loadOps();
    const current = ops.find((o) => o.id === id);
    if (!current) return { ok: false, error: 'Opération introuvable.' };
    const next = recalculateBalances(ops.filter((o) => o.id !== id));
    saveOps(next);
    logActivity('delete', current);
    return { ok: true, balances: getBalances(next), balance: getBalances(next).FC };
  }

  function resetData() {
    localStorage.removeItem(OPS_KEY);
    localStorage.removeItem(ACTIVITY_KEY);
  }

  function report(period) {
    const ops = recalculateBalances(filterByPeriod(loadOps(), period));
    let entryCountFc = 0;
    let entryCountUsd = 0;
    let exitCountFc = 0;
    let exitCountUsd = 0;
    let totalIn = 0;
    let totalOut = 0;
    let totalInUsd = 0;
    let totalOutUsd = 0;
    ops.forEach((op) => {
      const amount = opAmount(op);
      const currency = opCurrency(op);
      if (op.type === 'entree') {
        if (currency === 'USD') {
          entryCountUsd += 1;
          totalInUsd += amount;
        } else {
          entryCountFc += 1;
          totalIn += amount;
        }
      } else if (currency === 'USD') {
        exitCountUsd += 1;
        totalOutUsd += amount;
      } else {
        exitCountFc += 1;
        totalOut += amount;
      }
    });
    const balance = Math.round((totalIn - totalOut) * 100) / 100;
    const balanceUsd = Math.round((totalInUsd - totalOutUsd) * 100) / 100;
    return {
      entryCount: entryCountFc + entryCountUsd,
      exitCount: exitCountFc + exitCountUsd,
      entryCountFc,
      entryCountUsd,
      exitCountFc,
      exitCountUsd,
      totalIn: Math.round(totalIn * 100) / 100,
      totalOut: Math.round(totalOut * 100) / 100,
      totalInUsd: Math.round(totalInUsd * 100) / 100,
      totalOutUsd: Math.round(totalOutUsd * 100) / 100,
      balance,
      balanceUsd,
      ops,
    };
  }

  function lastUpdated() {
    const ops = loadOps();
    if (!ops.length) return null;
    const sorted = [...ops].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return sorted[0].createdAt;
  }

  global.Caisse = {
    ENTRY_CATEGORIES,
    loadOps,
    getSettings,
    saveSettings,
    getRate,
    setRate,
    toFc,
    fromFc,
    convertAmount,
    getBalance,
    getBalances,
    totals,
    todayCount,
    recentOps,
    recentActivity,
    filterByPeriod,
    searchOps,
    recalculateBalances,
    addOperation,
    updateOperation,
    getOperation,
    deleteOperation,
    resetData,
    report,
    lastUpdated,
  };
})(window);

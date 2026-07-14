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
    /** 1 USD = usdToFcRate FC — compte unique en FC */
    usdToFcRate: 600,
  };

  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'op-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function loadOps() {
    try {
      const raw = localStorage.getItem(OPS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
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
    let balance = 0;
    return sortChronological(ops).map((op) => {
      if (op.type === 'entree') balance += Number(op.amount) || 0;
      else balance -= Number(op.amount) || 0;
      return { ...op, balanceAfter: Math.round(balance * 100) / 100 };
    });
  }

  function getBalance(ops) {
    const list = ops || loadOps();
    if (!list.length) return 0;
    const sorted = recalculateBalances(list);
    return sorted[sorted.length - 1].balanceAfter;
  }

  function totals(ops) {
    const list = ops || loadOps();
    let entries = 0;
    let exits = 0;
    list.forEach((op) => {
      const amount = Number(op.amount) || 0;
      if (op.type === 'entree') entries += amount;
      else exits += amount;
    });
    return {
      entries: Math.round(entries * 100) / 100,
      exits: Math.round(exits * 100) / 100,
      balance: getBalance(list),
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

  function filterByPeriod(ops, period) {
    const now = new Date();
    const today = startOfDay(now);
    if (period === 'all') return ops;

    return ops.filter((op) => {
      const d = parseOpDate(op);
      if (period === 'today') return startOfDay(d).getTime() === today.getTime();
      if (period === 'week') {
        const weekStart = new Date(today);
        const day = weekStart.getDay();
        const diff = day === 0 ? 6 : day - 1;
        weekStart.setDate(weekStart.getDate() - diff);
        return d >= weekStart;
      }
      if (period === 'month') {
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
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
    let balance = 0;
    for (const op of sortChronological(ops)) {
      const amount = Number(op.amount) || 0;
      if (op.type === 'entree') balance += amount;
      else balance -= amount;
      if (balance < -0.001) return true;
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
    const amountOriginal = normalizeAmount(payload.amount);
    const rate = getRate();
    const amountFc = toFc(amountOriginal, currency, rate);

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
    if (Number.isNaN(amountOriginal) || amountOriginal <= 0) {
      return { ok: false, error: 'Le montant doit être un nombre supérieur à 0.', field: 'op-amount' };
    }
    if (Number.isNaN(amountFc) || amountFc <= 0) {
      return { ok: false, error: 'Conversion impossible. Vérifiez le taux de change.', field: 'op-amount' };
    }
    if (!payload.date) return { ok: false, error: 'La date est obligatoire.', field: 'op-date' };

    return {
      ok: true,
      category,
      person,
      label,
      currency,
      amountOriginal,
      amount: amountFc,
      rateUsed: rate,
    };
  }

  function addOperation(payload) {
    const check = validatePayload(payload);
    if (!check.ok) return check;

    const ops = loadOps();
    const balance = getBalance(ops);

    if (payload.type === 'sortie' && check.amount > balance) {
      return {
        ok: false,
        error: `Solde insuffisant. Disponible : ${balance.toLocaleString('fr-FR')} FC.`,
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
    };

    const next = recalculateBalances([...ops, op]);
    if (hasNegativeBalance(next)) {
      return {
        ok: false,
        error: 'Impossible : cette sortie rendrait le solde négatif.',
        field: 'op-amount',
      };
    }

    saveOps(next);
    const saved = next.find((o) => o.id === op.id);
    logActivity('create', saved);
    return { ok: true, operation: saved, balance: getBalance(next) };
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
        error: 'Impossible : cette modification rendrait le solde négatif.',
        field: 'op-amount',
      };
    }

    saveOps(next);
    const saved = next.find((o) => o.id === id);
    logActivity('update', saved, {
      beforeAmount: current.amount,
      beforeLabel: current.label,
    });
    return { ok: true, operation: saved, balance: getBalance(next) };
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
    return { ok: true, balance: getBalance(next) };
  }

  function resetData() {
    localStorage.removeItem(OPS_KEY);
    localStorage.removeItem(ACTIVITY_KEY);
  }

  function report(period) {
    const ops = recalculateBalances(filterByPeriod(loadOps(), period));
    let entryCount = 0;
    let exitCount = 0;
    let totalIn = 0;
    let totalOut = 0;
    ops.forEach((op) => {
      if (op.type === 'entree') {
        entryCount += 1;
        totalIn += op.amount;
      } else {
        exitCount += 1;
        totalOut += op.amount;
      }
    });
    return {
      entryCount,
      exitCount,
      totalIn: Math.round(totalIn * 100) / 100,
      totalOut: Math.round(totalOut * 100) / 100,
      balance: getBalance(loadOps()),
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

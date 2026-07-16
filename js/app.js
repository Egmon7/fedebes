(function () {
  let session = Auth.requireAuth();
  if (!session) return;

  const ADMIN_VIEWS = ['dashboard', 'journal', 'solde', 'rapport', 'parametres'];
  const CAISSIERE_VIEWS = ['dashboard', 'operation', 'journal', 'solde', 'rapport', 'profil'];

  const state = {
    view: 'dashboard',
    journalPeriod: 'today',
    journalQuery: '',
    reportPeriod: 'today',
    opType: null,
    editingId: null,
    formCurrency: 'FC',
  };

  const moneyFc = (n) => {
    const safe = Number.isFinite(Number(n)) ? Number(n) : 0;
    return new Intl.NumberFormat('fr-FR').format(Math.round(safe * 100) / 100) + ' FC';
  };

  const moneyUsd = (n) => {
    const safe = Number.isFinite(Number(n)) ? Number(n) : 0;
    return (
      new Intl.NumberFormat('fr-FR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Math.round(safe * 100) / 100) + ' USD'
    );
  };

  /** Affiche le montant dans la devise saisie (FC ou USD) — caisses indépendantes. */
  function formatOpMoney(op, item) {
    let source = op || item || {};
    if (
      !op &&
      item?.opId &&
      (item.currency == null || item.amountOriginal == null)
    ) {
      const found = Caisse.getOperation(item.opId);
      if (found) {
        source = {
          ...item,
          currency: found.currency || item.currency,
          amountOriginal:
            found.amountOriginal != null
              ? found.amountOriginal
              : item.amountOriginal,
          amount: found.amount != null ? found.amount : item.amount,
        };
      }
    }
    const currency = source.currency === 'USD' ? 'USD' : 'FC';
    const original =
      source.amountOriginal != null
        ? Number(source.amountOriginal)
        : Number(source.amount) || 0;
    if (currency === 'USD') return { main: moneyUsd(original), sub: null };
    return { main: moneyFc(original), sub: null };
  }

  const money = moneyFc;

  const formatDate = (isoOrYmd) => {
    if (!isoOrYmd) return '—';
    if (isoOrYmd.includes('T')) {
      const d = new Date(isoOrYmd);
      return d.toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    const [y, m, d] = isoOrYmd.split('-');
    return `${d}/${m}/${y}`;
  };

  function allowedViews() {
    const views = Auth.isAdmin(session) ? [...ADMIN_VIEWS] : [...CAISSIERE_VIEWS];
    if (state.editingId && !views.includes('operation')) views.push('operation');
    return views;
  }

  function showToast(message, type) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.className =
      'fixed top-20 z-[60] px-4 py-3 rounded-xl text-sm font-medium shadow-lg toast-show ' +
      (type === 'error' ? 'bg-red-600 text-white' : 'bg-cta text-white');
    el.classList.remove('hidden');
    void el.offsetWidth;
    el.classList.add('toast-show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), 3800);
  }

  function clearFieldErrors() {
    ['op-category', 'op-person', 'op-label', 'op-amount', 'op-date'].forEach((id) => {
      document.getElementById(id)?.classList.remove('field-error', 'shake-error');
    });
    const form = document.getElementById('op-form');
    form?.classList.remove('shake-error');
  }

  function showFormError(result) {
    const err = document.getElementById('op-form-error');
    const form = document.getElementById('op-form');
    clearFieldErrors();
    if (err) {
      err.textContent = result.error || 'Une erreur est survenue.';
      err.classList.remove('hidden');
    }
    if (result.field) {
      const field = document.getElementById(result.field);
      if (field) {
        field.classList.add('field-error', 'shake-error');
        field.focus();
      }
    }
    form?.classList.add('shake-error');
    showToast(result.error || 'Une erreur est survenue.', 'error');
  }

  function applyRoleVisibility() {
    const admin = Auth.isAdmin(session);
    document.querySelectorAll('.admin-only').forEach((el) => {
      el.classList.toggle('hidden', !admin);
    });
    document.querySelectorAll('.caissiere-only').forEach((el) => {
      el.classList.toggle('hidden', admin);
    });
  }

  function fillUser() {
    session = Auth.getSession() || session;
    document.querySelectorAll('[data-user-name]').forEach((el) => {
      el.textContent = session.name;
    });
    document.querySelectorAll('[data-user-role]').forEach((el) => {
      el.textContent = session.roleLabel;
    });
    document.querySelectorAll('[data-user-initials]').forEach((el) => {
      el.textContent = session.initials;
    });
    document.body.dataset.role = session.role;
    applyRoleVisibility();
  }

  function setActiveNav(view) {
    document.querySelectorAll('#sidebar [data-nav]').forEach((btn) => {
      const active = btn.dataset.nav === view;
      btn.classList.toggle('bg-btn', active);
      btn.classList.toggle('text-white', active);
      btn.classList.toggle('text-white/60', !active);
    });
  }

  function showView(view) {
    if (!allowedViews().includes(view)) {
      view = 'dashboard';
    }
    state.view = view;
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('hidden', sec.id !== 'view-' + view);
    });
    setActiveNav(view);
    closeSidebar();
    closeUserMenu();
    refreshView(view);
  }

  function refreshView(view) {
    if (view === 'dashboard') renderDashboard();
    if (view === 'journal') renderJournal();
    if (view === 'solde') renderSolde();
    if (view === 'rapport') renderRapport();
    if (view === 'parametres') renderSettings();
    if (view === 'profil') renderProfil();
    if (view === 'operation') {
      if (Auth.isAdmin(session) && !state.editingId) {
        showView('dashboard');
        return;
      }
      if (!state.editingId) resetOpForm();
    }
  }

  function updateDashCurrencyButtons() {
    const label = 'Deux caisses indépendantes · FC et USD';
    document.querySelectorAll('.currency-rate-label').forEach((el) => {
      el.textContent = label;
    });
  }

  function renderDashboard() {
    const todayOps = Caisse.filterByPeriod(Caisse.loadOps(), 'today');
    const t = Caisse.totals(todayOps);
    const entryCountFc = todayOps.filter((o) => o.type === 'entree' && o.currency !== 'USD').length;
    const entryCountUsd = todayOps.filter((o) => o.type === 'entree' && o.currency === 'USD').length;
    const exitCountFc = todayOps.filter((o) => o.type === 'sortie' && o.currency !== 'USD').length;
    const exitCountUsd = todayOps.filter((o) => o.type === 'sortie' && o.currency === 'USD').length;
    const todayCount = todayOps.length;
    const admin = Auth.isAdmin(session);

    updateDashCurrencyButtons();
    document.getElementById('dash-solde').textContent = moneyFc(t.balance);
    document.getElementById('dash-entrees').textContent = moneyFc(t.entries);
    document.getElementById('dash-sorties').textContent = moneyFc(t.exits);
    document.getElementById('dash-solde-usd').textContent = moneyUsd(t.balanceUsd);
    document.getElementById('dash-entrees-usd').textContent = moneyUsd(t.entriesUsd);
    document.getElementById('dash-sorties-usd').textContent = moneyUsd(t.exitsUsd);
    document.getElementById('dash-today-count').textContent = String(todayCount);

    const adminStats = document.getElementById('dash-admin-stats');
    if (admin) {
      adminStats.classList.remove('hidden');
      document.getElementById('dash-nb-entrees').textContent = String(entryCountFc);
      document.getElementById('dash-nb-entrees-usd').textContent = String(entryCountUsd);
      document.getElementById('dash-nb-sorties').textContent = String(exitCountFc);
      document.getElementById('dash-nb-sorties-usd').textContent = String(exitCountUsd);
    } else {
      adminStats.classList.add('hidden');
    }

    const box = document.getElementById('dash-recent');
    const recent = [...todayOps].reverse().slice(0, admin ? 10 : 6);
    if (!recent.length) {
      box.innerHTML =
        '<p class="text-sm text-gray-400 text-center py-4">Aucune opération aujourd’hui.</p>';
      return;
    }

    box.innerHTML = recent
      .map((op) => {
        const isIn = op.type === 'entree';
        const typeLabel = isIn ? 'Entrée' : 'Sortie';
        const amt = formatOpMoney(op);
        return `
        <div class="flex items-center justify-between p-3 bg-gray-50 rounded-xl gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap mb-1">
              <span class="text-xs text-gray-400">${typeLabel}</span>
            </div>
            <p class="text-sm font-medium text-cta truncate">${escapeHtml(op.label || 'Sans libellé')}</p>
            <p class="text-xs text-gray-400">${formatDate(op.date)} · ${escapeHtml(op.time || '')}${op.person ? ' · ' + escapeHtml(op.person) : ''}</p>
          </div>
          <span class="text-sm font-semibold shrink-0 text-right ${isIn ? 'text-green-600' : 'text-red-600'}">
            ${isIn ? '+' : '−'} ${amt.main}
          </span>
        </div>`;
      })
      .join('');
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function resetOpForm() {
    state.editingId = null;
    document.getElementById('op-type-choice').classList.remove('hidden');
    document.getElementById('op-form-wrap').classList.add('hidden');
    document.getElementById('op-form').reset();
    document.getElementById('op-edit-id').value = '';
    document.getElementById('op-form-error').classList.add('hidden');
    document.getElementById('op-submit-btn').textContent = 'Enregistrer';
    document.getElementById('op-balance-hint').classList.add('hidden');
    document.getElementById('op-currency').value = 'FC';
    state.formCurrency = 'FC';
    clearFieldErrors();
    document.getElementById('op-date').value = new Date().toISOString().slice(0, 10);
    state.opType = null;
    refreshRateHints();
  }

  function formatAmountDisplay(value) {
    const n = Number(value);
    if (Number.isNaN(n)) return '';
    return String(Math.round(n * 100) / 100);
  }

  function refreshRateHints() {
    const rateHint = document.getElementById('op-rate-hint');
    if (rateHint) {
      rateHint.textContent = 'Les montants FC et USD sont indépendants (deux caisses).';
    }
    updateConvertHint();
  }

  function updateConvertHint() {
    const hint = document.getElementById('op-convert-hint');
    const currency = document.getElementById('op-currency')?.value || 'FC';
    if (!hint) return;
    hint.textContent =
      currency === 'USD'
        ? 'Enregistrement dans la caisse dollar uniquement'
        : 'Enregistrement dans la caisse franc uniquement';
  }

  function onCurrencyChange() {
    const select = document.getElementById('op-currency');
    if (!select) return;
    state.formCurrency = select.value === 'USD' ? 'USD' : 'FC';
    refreshRateHints();
    if (state.opType) updateBalanceHint(state.opType);
  }

  function updateBalanceHint(type) {
    const hint = document.getElementById('op-balance-hint');
    if (!hint) return;
    if (type === 'sortie') {
      const currency =
        document.getElementById('op-currency')?.value === 'USD' ? 'USD' : 'FC';
      const available = Caisse.getBalance(currency);
      hint.textContent =
        currency === 'USD'
          ? `Solde disponible (USD) : ${moneyUsd(available)}`
          : `Solde disponible (FC) : ${moneyFc(available)}`;
      hint.classList.remove('hidden');
    } else {
      hint.classList.add('hidden');
    }
  }

  function openRateModal() {
    const modal = document.getElementById('rate-modal');
    const input = document.getElementById('rate-input');
    const err = document.getElementById('rate-form-error');
    if (input) input.value = String(Caisse.getRate());
    if (err) err.classList.add('hidden');
    modal?.classList.remove('hidden');
    document.body.classList.add('overflow-hidden');
    input?.focus();
  }

  function closeRateModal() {
    document.getElementById('rate-modal')?.classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
  }

  function openOpForm(type) {
    if (Auth.isAdmin(session) && !state.editingId) return;
    state.opType = type;
    state.editingId = null;
    document.getElementById('op-edit-id').value = '';
    document.getElementById('op-type').value = type;
    document.getElementById('op-type-choice').classList.add('hidden');
    document.getElementById('op-form-wrap').classList.remove('hidden');
    document.getElementById('op-form-title').textContent = type === 'entree' ? 'Nouvelle entrée' : 'Nouvelle sortie';
    document.getElementById('op-person-label').textContent =
      type === 'entree' ? 'Nom du dépositaire' : 'Nom du bénéficiaire';
    document.getElementById('op-category').placeholder =
      type === 'entree' ? 'Ex. Revenu locatif' : 'Ex. Achat fournitures';
    document.getElementById('op-category-field').classList.remove('hidden');
    document.getElementById('op-date').value = new Date().toISOString().slice(0, 10);
    document.getElementById('op-form-error').classList.add('hidden');
    document.getElementById('op-submit-btn').textContent = 'Enregistrer';
    document.getElementById('op-currency').value = 'FC';
    state.formCurrency = 'FC';
    clearFieldErrors();
    updateBalanceHint(type);
    refreshRateHints();
  }

  function openEditOperation(id) {
    const op = Caisse.getOperation(id);
    if (!op) {
      showToast('Opération introuvable.', 'error');
      return;
    }
    state.editingId = id;
    state.opType = op.type;
    showView('operation');
    document.getElementById('op-type-choice').classList.add('hidden');
    document.getElementById('op-form-wrap').classList.remove('hidden');
    document.getElementById('op-edit-id').value = id;
    document.getElementById('op-type').value = op.type;
    document.getElementById('op-form-title').textContent =
      op.type === 'entree' ? 'Modifier une entrée' : 'Modifier une sortie';
    document.getElementById('op-person-label').textContent =
      op.type === 'entree' ? 'Nom du dépositaire' : 'Nom du bénéficiaire';
    document.getElementById('op-category').value = op.category || '';
    document.getElementById('op-person').value = op.person || '';
    document.getElementById('op-label').value = op.label || '';
    const currency = op.currency === 'USD' ? 'USD' : 'FC';
    document.getElementById('op-currency').value = currency;
    state.formCurrency = currency;
    const displayAmount =
      op.amountOriginal != null ? op.amountOriginal : op.amount;
    document.getElementById('op-amount').value = formatAmountDisplay(displayAmount);
    document.getElementById('op-date').value = op.date || '';
    document.getElementById('op-submit-btn').textContent = 'Mettre à jour';
    document.getElementById('op-form-error').classList.add('hidden');
    clearFieldErrors();
    updateBalanceHint(op.type);
    refreshRateHints();
  }

  function renderJournal() {
    let ops = Caisse.recalculateBalances(Caisse.loadOps());
    ops = Caisse.filterByPeriod(ops, state.journalPeriod);
    ops = Caisse.searchOps(ops, state.journalQuery);
    ops = [...ops].reverse();

    const body = document.getElementById('journal-body');
    const mobile = document.getElementById('journal-mobile');
    const empty = document.getElementById('journal-empty');

    if (!ops.length) {
      if (body) body.innerHTML = '';
      if (mobile) mobile.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    const editIcon = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>`;
    const deleteIcon = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>`;

    if (body) {
      body.innerHTML = ops
        .map((op) => {
          const isIn = op.type === 'entree';
          const amt = formatOpMoney(op);
          const cell = `${amt.main}${amt.sub ? `<div class="text-[10px] text-gray-400 font-normal">${amt.sub}</div>` : ''}`;
          return `
          <tr class="hover:bg-gray-50/80">
            <td class="px-4 py-3 whitespace-nowrap">${formatDate(op.date)}</td>
            <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(op.time)}</td>
            <td class="px-4 py-3">
              <span class="inline-flex px-2 py-0.5 rounded-lg text-xs font-medium ${isIn ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}">
                ${isIn ? 'Entrée' : 'Sortie'}
              </span>
            </td>
            <td class="px-4 py-3">${escapeHtml(op.category)}</td>
            <td class="px-4 py-3">${escapeHtml(op.person)}</td>
            <td class="px-4 py-3">${escapeHtml(op.label)}</td>
            <td class="px-4 py-3 text-right text-green-600 font-medium">
              ${isIn ? cell : '—'}
            </td>
            <td class="px-4 py-3 text-right text-red-600 font-medium">
              ${!isIn ? cell : '—'}
            </td>
            <td class="px-4 py-3">
              <div class="flex items-center gap-1">
                <button type="button" data-edit-op="${op.id}" class="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-cta" title="Modifier" aria-label="Modifier">
                  ${editIcon}
                </button>
                <button type="button" data-delete-op="${op.id}" class="p-2 rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600" title="Supprimer" aria-label="Supprimer">
                  ${deleteIcon}
                </button>
              </div>
            </td>
          </tr>`;
        })
        .join('');
    }

    if (mobile) {
      mobile.innerHTML = ops
        .map((op) => {
          const isIn = op.type === 'entree';
          const amt = formatOpMoney(op);
          const currBadge =
            op.currency === 'USD'
              ? '<span class="inline-flex ml-1 px-2 py-0.5 rounded-lg text-xs font-medium bg-gray-100 text-gray-600">USD</span>'
              : '<span class="inline-flex ml-1 px-2 py-0.5 rounded-lg text-xs font-medium bg-gray-100 text-gray-600">FC</span>';
          return `
          <div class="rounded-xl border border-gray-100 bg-gray-50 p-4">
            <div class="flex items-start justify-between gap-3 mb-2">
              <div class="min-w-0">
                <span class="inline-flex px-2 py-0.5 rounded-lg text-xs font-medium ${isIn ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}">
                  ${isIn ? 'Entrée' : 'Sortie'}
                </span>
                ${currBadge}
                <p class="mt-2 text-sm font-semibold text-cta break-words">${escapeHtml(op.label)}</p>
                <p class="text-xs text-gray-400 mt-1">${formatDate(op.date)} · ${escapeHtml(op.time)}</p>
              </div>
              <div class="text-right shrink-0">
                <p class="text-sm font-bold ${isIn ? 'text-green-600' : 'text-red-600'}">${isIn ? '+' : '−'} ${amt.main}</p>
                ${amt.sub ? `<p class="text-[10px] text-gray-400">${amt.sub}</p>` : ''}
              </div>
            </div>
            <p class="text-xs text-gray-500"><span class="font-medium text-gray-600">Cat.</span> ${escapeHtml(op.category)}</p>
            <p class="text-xs text-gray-500 mt-1"><span class="font-medium text-gray-600">Nom</span> ${escapeHtml(op.person)}</p>
            <div class="flex items-center gap-2 mt-3 pt-3 border-t border-gray-200">
              <button type="button" data-edit-op="${op.id}" class="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium text-cta bg-white border border-gray-200">
                ${editIcon} Modifier
              </button>
              <button type="button" data-delete-op="${op.id}" class="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium text-red-600 bg-white border border-red-100">
                ${deleteIcon} Supprimer
              </button>
            </div>
          </div>`;
        })
        .join('');
    }
  }

  function renderSolde() {
    updateDashCurrencyButtons();
    const t = Caisse.totals();
    document.getElementById('solde-actuel').textContent = moneyFc(t.balance);
    document.getElementById('solde-entrees').textContent = moneyFc(t.entries);
    document.getElementById('solde-sorties').textContent = moneyFc(t.exits);
    document.getElementById('solde-actuel-usd').textContent = moneyUsd(t.balanceUsd);
    document.getElementById('solde-entrees-usd').textContent = moneyUsd(t.entriesUsd);
    document.getElementById('solde-sorties-usd').textContent = moneyUsd(t.exitsUsd);
    const updated = Caisse.lastUpdated();
    document.getElementById('solde-updated').textContent = updated ? formatDate(updated) : 'Aucune opération';
  }

  function reportPeriodLabel(period) {
    if (period === 'today') return 'Rapport journalier';
    if (period === 'week') return 'Rapport hebdomadaire';
    if (period === 'month') return 'Rapport mensuel';
    return 'Rapport';
  }

  function reportPeriodDateText(period) {
    const now = new Date();
    const opts = { day: '2-digit', month: 'long', year: 'numeric' };
    if (period === 'today') {
      return `Date : ${now.toLocaleDateString('fr-FR', opts)}`;
    }
    if (period === 'week') {
      const start = new Date(now);
      const day = start.getDay();
      const diff = day === 0 ? 6 : day - 1;
      start.setDate(start.getDate() - diff);
      start.setHours(0, 0, 0, 0);
      return `Période : du ${start.toLocaleDateString('fr-FR', opts)} au ${now.toLocaleDateString('fr-FR', opts)}`;
    }
    if (period === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return `Période : du ${start.toLocaleDateString('fr-FR', opts)} au ${now.toLocaleDateString('fr-FR', opts)}`;
    }
    return `Date : ${now.toLocaleDateString('fr-FR', opts)}`;
  }

  function formatPlainAmount(n) {
    const safe = Number.isFinite(Number(n)) ? Number(n) : 0;
    return new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Math.round(safe * 100) / 100);
  }

  function logoCandidates() {
    const base = window.location.href.replace(/[^/]*$/, '');
    return [
      base + 'images/logo.png',
      base + 'images/logo1.jpeg',
      'images/logo.png',
      'images/logo1.jpeg',
    ];
  }

  function ensureRapportLogo() {
    const img = document.getElementById('rapport-logo');
    if (!img) return Promise.resolve();

    img.classList.remove('hidden');
    img.style.display = 'block';
    img.style.visibility = 'visible';

    if (img.dataset.embedded === '1' && img.src.startsWith('data:')) {
      return Promise.resolve();
    }

    const tryEmbed = (src) =>
      new Promise((resolve) => {
        const probe = new Image();
        probe.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = probe.naturalWidth || 320;
            canvas.height = probe.naturalHeight || 120;
            canvas.getContext('2d').drawImage(probe, 0, 0);
            img.src = canvas.toDataURL('image/png');
            img.dataset.embedded = '1';
            resolve(true);
          } catch {
            img.src = src;
            resolve(true);
          }
        };
        probe.onerror = () => resolve(false);
        probe.src = src;
      });

    const chain = logoCandidates().reduce(
      (p, src) => p.then((ok) => (ok ? true : tryEmbed(src))),
      Promise.resolve(false)
    );

    return chain.then((ok) => {
      if (!ok) {
        img.src = 'images/logo.png';
        img.onerror = () => {
          img.src = 'images/logo1.jpeg';
        };
      }
    });
  }

  function renderRapport() {
    const settings = Caisse.getSettings();
    const r = Caisse.report(state.reportPeriod);
    const ops = [...(r.ops || [])].reverse();

    document.getElementById('rapport-company').textContent = settings.company || 'FEDEBES';
    ensureRapportLogo();
    document.getElementById('rapport-cash-name').textContent = settings.cashName
      ? `Caisse : ${settings.cashName}`
      : '';
    document.getElementById('rapport-title').textContent = reportPeriodLabel(state.reportPeriod);
    document.getElementById('rapport-date').textContent = reportPeriodDateText(state.reportPeriod);
    document.getElementById('rapport-meta').textContent =
      `Émis le ${new Date().toLocaleString('fr-FR')} · ${session.name || ''} (${session.roleLabel || ''})`;

    document.getElementById('rapport-nb-entrees').textContent = String(r.entryCountFc);
    document.getElementById('rapport-nb-entrees-usd').textContent = String(r.entryCountUsd);
    document.getElementById('rapport-nb-sorties').textContent = String(r.exitCountFc);
    document.getElementById('rapport-nb-sorties-usd').textContent = String(r.exitCountUsd);
    document.getElementById('rapport-total-in').textContent = moneyFc(r.totalIn);
    document.getElementById('rapport-total-in-usd').textContent = moneyUsd(r.totalInUsd);
    document.getElementById('rapport-total-out').textContent = moneyFc(r.totalOut);
    document.getElementById('rapport-total-out-usd').textContent = moneyUsd(r.totalOutUsd);
    document.getElementById('rapport-solde').textContent = moneyFc(r.balance);
    document.getElementById('rapport-solde-usd').textContent = moneyUsd(r.balanceUsd);

    const body = document.getElementById('rapport-ops-body');
    const empty = document.getElementById('rapport-ops-empty');
    if (!ops.length) {
      if (body) body.innerHTML = '';
      empty?.classList.remove('hidden');
      return;
    }
    empty?.classList.add('hidden');
    if (body) {
      body.innerHTML = ops
        .map((op) => {
          const isIn = op.type === 'entree';
          const currency = op.currency === 'USD' ? 'USD' : 'FC';
          const amt = formatOpMoney(op);
          return `
          <tr>
            <td class="px-3 py-2 whitespace-nowrap">${formatDate(op.date)}</td>
            <td class="px-3 py-2 whitespace-nowrap">${escapeHtml(op.time || '')}</td>
            <td class="px-3 py-2">${isIn ? 'Entrée' : 'Sortie'}</td>
            <td class="px-3 py-2">${escapeHtml(op.category)}</td>
            <td class="px-3 py-2">${escapeHtml(op.person)}</td>
            <td class="px-3 py-2">${escapeHtml(op.label)}</td>
            <td class="px-3 py-2">${currency}</td>
            <td class="px-3 py-2 text-right num">${isIn ? amt.main : '—'}</td>
            <td class="px-3 py-2 text-right num">${!isIn ? amt.main : '—'}</td>
          </tr>`;
        })
        .join('');
    }
  }

  function csvEscape(value) {
    const s = String(value ?? '');
    if (/[;"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function exportRapportExcel() {
    const settings = Caisse.getSettings();
    const r = Caisse.report(state.reportPeriod);
    const ops = [...(r.ops || [])].reverse();
    const title = reportPeriodLabel(state.reportPeriod);
    const period = reportPeriodDateText(state.reportPeriod);
    const sep = ';';

    const lines = [
      [settings.company || 'FEDEBES'].map(csvEscape).join(sep),
      [settings.cashName ? `Caisse : ${settings.cashName}` : ''].map(csvEscape).join(sep),
      [title].map(csvEscape).join(sep),
      [period].map(csvEscape).join(sep),
      [`Émis le ${new Date().toLocaleString('fr-FR')}`].map(csvEscape).join(sep),
      '',
      ['Synthèse'].map(csvEscape).join(sep),
      ['Indicateur', 'Franc (FC)', 'Dollar (USD)'].map(csvEscape).join(sep),
      ['Nombre d’entrées', r.entryCountFc, r.entryCountUsd].map(csvEscape).join(sep),
      ['Nombre de sorties', r.exitCountFc, r.exitCountUsd].map(csvEscape).join(sep),
      ['Total encaissé', formatPlainAmount(r.totalIn), formatPlainAmount(r.totalInUsd)].map(csvEscape).join(sep),
      ['Total dépensé', formatPlainAmount(r.totalOut), formatPlainAmount(r.totalOutUsd)].map(csvEscape).join(sep),
      ['Solde de la période', formatPlainAmount(r.balance), formatPlainAmount(r.balanceUsd)].map(csvEscape).join(sep),
      '',
      ['Détail des opérations'].map(csvEscape).join(sep),
      [
        'Date',
        'Heure',
        'Type',
        'Catégorie',
        'Personne',
        'Libellé',
        'Devise',
        'Entrée',
        'Sortie',
      ]
        .map(csvEscape)
        .join(sep),
    ];

    ops.forEach((op) => {
      const isIn = op.type === 'entree';
      const currency = op.currency === 'USD' ? 'USD' : 'FC';
      const amount =
        op.amountOriginal != null ? Number(op.amountOriginal) : Number(op.amount) || 0;
      lines.push(
        [
          formatDate(op.date),
          op.time || '',
          isIn ? 'Entrée' : 'Sortie',
          op.category || '',
          op.person || '',
          op.label || '',
          currency,
          isIn ? formatPlainAmount(amount) : '',
          !isIn ? formatPlainAmount(amount) : '',
        ]
          .map(csvEscape)
          .join(sep)
      );
    });

    if (!ops.length) {
      lines.push(['Aucune opération sur cette période'].map(csvEscape).join(sep));
    }

    const bom = '\uFEFF';
    const blob = new Blob([bom + lines.join('\r\n')], {
      type: 'application/vnd.ms-excel;charset=utf-8;',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${rapportFileBase()}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showToast('Excel téléchargé.');
  }

  function rapportFileBase() {
    const stamp = new Date().toISOString().slice(0, 10);
    const periodKey =
      state.reportPeriod === 'today'
        ? 'journalier'
        : state.reportPeriod === 'week'
          ? 'hebdo'
          : 'mensuel';
    return `rapport-caisse-${periodKey}-${stamp}`;
  }

  function closeDownloadMenu() {
    const menu = document.getElementById('download-menu');
    const btn = document.getElementById('btn-download-report');
    menu?.classList.add('hidden');
    btn?.setAttribute('aria-expanded', 'false');
  }

  function toggleDownloadMenu() {
    const menu = document.getElementById('download-menu');
    const btn = document.getElementById('btn-download-report');
    if (!menu || !btn) return;
    const open = menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function downloadRapportPdf() {
    renderRapport();
    const el = document.getElementById('rapport-content');
    if (!el) return;
    if (typeof html2pdf === 'undefined') {
      showToast('Bibliothèque PDF indisponible. Réessayez.', 'error');
      return;
    }
    showToast('Génération du PDF…');
    ensureRapportLogo().then(() => {
      const opt = {
        margin: [10, 10, 10, 10],
        filename: `${rapportFileBase()}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, allowTaint: true, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'] },
      };
      return html2pdf().set(opt).from(el).save();
    })
      .then(() => showToast('PDF téléchargé.'))
      .catch(() => showToast('Échec du téléchargement PDF.', 'error'));
  }

  function printRapport() {
    closeDownloadMenu();
    renderRapport();
    ensureRapportLogo().then(() => {
      setTimeout(() => window.print(), 150);
    });
  }

  function renderSettings() {
    if (!Auth.isAdmin(session)) return;
    const s = Caisse.getSettings();
    document.getElementById('settings-company').value = s.company;
    document.getElementById('settings-cash').value = s.cashName;
    document.getElementById('settings-cashier').value = s.cashierName;
    const rate = Caisse.getRate();
    const rateInput = document.getElementById('settings-rate');
    const rateCurrent = document.getElementById('settings-rate-current');
    const rateErr = document.getElementById('settings-rate-error');
    if (rateInput) rateInput.value = String(rate);
    if (rateCurrent) rateCurrent.textContent = `Taux indicatif : 1 USD = ${rate.toLocaleString('fr-FR')} FC (sans conversion auto)`;
    rateErr?.classList.add('hidden');
  }

  function renderProfil() {
    const user = Auth.getUserById(session.id) || session;
    document.getElementById('profil-name').value = user.name || '';
    document.getElementById('profil-email').value = user.email || '';
    document.getElementById('profil-password').value = '';
    document.getElementById('profil-role').value = user.roleLabel || session.roleLabel;
  }

  function openSidebar() {
    document.getElementById('sidebar').classList.remove('-translate-x-full');
    document.getElementById('sidebar-overlay').classList.remove('hidden');
    document.body.classList.add('overflow-hidden');
  }

  function closeSidebar() {
    document.getElementById('sidebar').classList.add('-translate-x-full');
    document.getElementById('sidebar-overlay').classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
  }

  function closeUserMenu() {
    const dd = document.getElementById('user-menu-dropdown');
    const btn = document.getElementById('user-menu-btn');
    if (dd) dd.classList.add('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  // Events
  document.getElementById('menu-btn')?.addEventListener('click', openSidebar);
  document.getElementById('sidebar-overlay')?.addEventListener('click', closeSidebar);

  document.getElementById('user-menu-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const dd = document.getElementById('user-menu-dropdown');
    const open = dd.classList.contains('hidden');
    dd.classList.toggle('hidden', !open);
    document.getElementById('user-menu-btn').setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#user-menu')) closeUserMenu();
  });

  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      showView(el.dataset.nav);
    });
  });

  document.querySelectorAll('[data-logout]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      Auth.logout();
      window.location.href = 'login.html';
    });
  });

  document.getElementById('btn-choose-entree')?.addEventListener('click', () => openOpForm('entree'));
  document.getElementById('btn-choose-sortie')?.addEventListener('click', () => openOpForm('sortie'));

  document.getElementById('btn-op-back')?.addEventListener('click', () => {
    if (state.editingId) {
      state.editingId = null;
      showView('journal');
      return;
    }
    resetOpForm();
  });

  ['op-category', 'op-person', 'op-label', 'op-amount', 'op-date'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', () => {
      document.getElementById(id)?.classList.remove('field-error', 'shake-error');
      const err = document.getElementById('op-form-error');
      if (err && !err.classList.contains('hidden')) err.classList.add('hidden');
    });
  });

  document.getElementById('op-amount')?.addEventListener('input', (e) => {
    e.target.value = e.target.value.replace(/[^\d.,\s]/g, '');
    updateConvertHint();
  });

  document.getElementById('op-currency')?.addEventListener('change', onCurrencyChange);
  document.getElementById('btn-open-rate')?.addEventListener('click', openRateModal);
  document.getElementById('btn-close-rate')?.addEventListener('click', closeRateModal);
  document.getElementById('rate-modal-overlay')?.addEventListener('click', closeRateModal);

  function syncRateEverywhere(rate) {
    refreshRateHints();
    updateDashCurrencyButtons();
    const settingsRate = document.getElementById('settings-rate');
    const settingsCurrent = document.getElementById('settings-rate-current');
    const rateInput = document.getElementById('rate-input');
    if (settingsRate) settingsRate.value = String(rate);
    if (settingsCurrent) {
      settingsCurrent.textContent = `Taux indicatif : 1 USD = ${rate.toLocaleString('fr-FR')} FC (sans conversion auto)`;
    }
    if (rateInput) rateInput.value = String(rate);
    if (state.view === 'dashboard') renderDashboard();
    else if (state.view === 'solde') renderSolde();
  }

  document.getElementById('rate-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const err = document.getElementById('rate-form-error');
    const result = Caisse.setRate(document.getElementById('rate-input').value);
    if (!result.ok) {
      if (err) {
        err.textContent = result.error;
        err.classList.remove('hidden');
      }
      showToast(result.error, 'error');
      return;
    }
    err?.classList.add('hidden');
    closeRateModal();
    syncRateEverywhere(result.rate);
    showToast(`Taux enregistré : 1 USD = ${result.rate.toLocaleString('fr-FR')} FC`);
  });

  document.getElementById('op-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (Auth.isAdmin(session) && !state.editingId) return;

    const type = document.getElementById('op-type').value;
    const editId = document.getElementById('op-edit-id').value || state.editingId;
    const amountRaw = String(document.getElementById('op-amount').value || '')
      .replace(/\s/g, '')
      .replace(',', '.');
    const payload = {
      type,
      category: document.getElementById('op-category').value.trim(),
      person: document.getElementById('op-person').value,
      label: document.getElementById('op-label').value,
      amount: amountRaw,
      currency: document.getElementById('op-currency').value,
      date: document.getElementById('op-date').value,
    };

    const result = editId ? Caisse.updateOperation(editId, payload) : Caisse.addOperation(payload);
    if (!result.ok) {
      showFormError(result);
      return;
    }

    clearFieldErrors();
    document.getElementById('op-form-error').classList.add('hidden');
    showToast(editId ? 'Opération mise à jour.' : 'Opération enregistrée.');
    state.editingId = null;
    showView('journal');
  });

  document.querySelectorAll('#journal-filters [data-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.journalPeriod = btn.dataset.period;
      document.querySelectorAll('#journal-filters .period-btn').forEach((b) => {
        const on = b.dataset.period === state.journalPeriod;
        b.className =
          'period-btn px-3 py-1.5 text-xs font-medium rounded-lg ' +
          (on ? 'bg-btn text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200');
      });
      renderJournal();
    });
  });

  document.getElementById('journal-search')?.addEventListener('input', (e) => {
    state.journalQuery = e.target.value;
    renderJournal();
  });

  document.getElementById('journal-body')?.addEventListener('click', handleJournalAction);
  document.getElementById('journal-mobile')?.addEventListener('click', handleJournalAction);

  function handleJournalAction(e) {
    const editBtn = e.target.closest('[data-edit-op]');
    if (editBtn) {
      openEditOperation(editBtn.dataset.editOp);
      return;
    }

    const delBtn = e.target.closest('[data-delete-op]');
    if (!delBtn) return;
    if (!confirm('Supprimer cette opération ? Le solde sera recalculé.')) return;
    const result = Caisse.deleteOperation(delBtn.dataset.deleteOp);
    if (!result.ok) {
      showToast(result.error || 'Suppression impossible.', 'error');
      return;
    }
    showToast('Opération supprimée.');
    renderJournal();
    renderDashboard();
  }

  document.querySelectorAll('#rapport-filters [data-report]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.reportPeriod = btn.dataset.report;
      document.querySelectorAll('#rapport-filters .report-btn').forEach((b) => {
        const on = b.dataset.report === state.reportPeriod;
        b.className =
          'report-btn w-full sm:w-auto px-4 py-2.5 text-sm font-medium rounded-xl ' +
          (on ? 'bg-btn text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200');
      });
      renderRapport();
    });
  });

  document.getElementById('btn-print-report')?.addEventListener('click', printRapport);

  document.getElementById('btn-download-report')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleDownloadMenu();
  });
  document.getElementById('btn-download-pdf')?.addEventListener('click', () => {
    closeDownloadMenu();
    downloadRapportPdf();
  });
  document.getElementById('btn-download-excel')?.addEventListener('click', () => {
    closeDownloadMenu();
    exportRapportExcel();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#download-menu-wrap')) closeDownloadMenu();
  });

  document.getElementById('settings-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
  });

  document.getElementById('cash-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!Auth.isAdmin(session)) return;
    Caisse.saveSettings({
      cashName: document.getElementById('settings-cash').value.trim(),
      cashierName: document.getElementById('settings-cashier').value.trim(),
    });
    showToast('Caisse mise à jour.');
  });

  document.getElementById('settings-rate-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!Auth.isAdmin(session)) return;
    const err = document.getElementById('settings-rate-error');
    const result = Caisse.setRate(document.getElementById('settings-rate').value);
    if (!result.ok) {
      if (err) {
        err.textContent = result.error;
        err.classList.remove('hidden');
      }
      showToast(result.error, 'error');
      return;
    }
    err?.classList.add('hidden');
    syncRateEverywhere(result.rate);
    showToast(`Taux enregistré : 1 USD = ${result.rate.toLocaleString('fr-FR')} FC`);
  });

  document.getElementById('profil-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (Auth.isAdmin(session)) return;
    const payload = {
      name: document.getElementById('profil-name').value.trim(),
      email: document.getElementById('profil-email').value.trim(),
    };
    const pwd = document.getElementById('profil-password').value.trim();
    if (pwd) payload.password = pwd;
    const result = Auth.updateUser(session.id, payload);
    if (!result.ok) {
      showToast(result.error, 'error');
      return;
    }
    fillUser();
    showToast('Profil mis à jour.');
    renderProfil();
  });

  document.getElementById('btn-reset')?.addEventListener('click', () => {
    if (!Auth.isAdmin(session)) return;
    if (!confirm('Réinitialiser toutes les données de caisse ?')) return;
    Caisse.resetData();
    showToast('Données réinitialisées.');
    showView('dashboard');
  });

  // Default journal filter: admin sees all, caissière sees today
  if (Auth.isAdmin(session)) {
    state.journalPeriod = 'all';
    document.querySelectorAll('#journal-filters .period-btn').forEach((b) => {
      const on = b.dataset.period === 'all';
      b.className =
        'period-btn px-3 py-1.5 text-xs font-medium rounded-lg ' +
        (on ? 'bg-btn text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200');
    });
  }

  fillUser();
  showView('dashboard');
})();

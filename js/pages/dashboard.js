(function () {
  const { session, moneyFc, moneyUsd, formatOpMoney, formatDate, escapeHtml } = AppCommon;
  const ops = Caisse.filterByPeriod(Caisse.loadOps(), 'today');
  const t = Caisse.totals(ops);
  const set = (id, value) => { document.getElementById(id).textContent = value; };
  document.querySelectorAll('.currency-rate-label').forEach((el) => { el.textContent = 'Deux caisses indépendantes · FC et USD'; });
  set('dash-solde', moneyFc(t.balance)); set('dash-entrees', moneyFc(t.entries)); set('dash-sorties', moneyFc(t.exits));
  set('dash-solde-usd', moneyUsd(t.balanceUsd)); set('dash-entrees-usd', moneyUsd(t.entriesUsd)); set('dash-sorties-usd', moneyUsd(t.exitsUsd)); set('dash-today-count', ops.length);
  if (Auth.isAdmin(session)) {
    document.getElementById('dash-admin-stats').classList.remove('hidden');
    set('dash-nb-entrees', ops.filter((o) => o.type === 'entree' && o.currency !== 'USD').length); set('dash-nb-entrees-usd', ops.filter((o) => o.type === 'entree' && o.currency === 'USD').length);
    set('dash-nb-sorties', ops.filter((o) => o.type === 'sortie' && o.currency !== 'USD').length); set('dash-nb-sorties-usd', ops.filter((o) => o.type === 'sortie' && o.currency === 'USD').length);
  }
  const box = document.getElementById('dash-recent'), recent = [...ops].reverse();
  if (!recent.length) box.innerHTML = '<p class="text-sm text-gray-400 text-center py-4">Aucune opération aujourd’hui.</p>';
  else box.innerHTML = recent.map((op) => { const income = op.type === 'entree', amount = formatOpMoney(op); return `<div class="flex items-center justify-between p-3 bg-gray-50 rounded-xl gap-3"><div class="min-w-0"><span class="text-xs text-gray-400">${income ? 'Entrée' : 'Sortie'}</span><p class="text-sm font-medium text-cta truncate">${escapeHtml(op.label || 'Sans libellé')}</p><p class="text-xs text-gray-400">${formatDate(op.date)} · ${escapeHtml(op.time || '')}${op.person ? ' · ' + escapeHtml(op.person) : ''}</p></div><span class="text-sm font-semibold ${income ? 'text-green-600' : 'text-red-600'}">${income ? '+' : '−'} ${amount.main}</span></div>`; }).join('');
})();

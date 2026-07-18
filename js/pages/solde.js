(function () {
  const { moneyFc, moneyUsd, formatDate } = AppCommon, t = Caisse.totals();
  [['solde-actuel',moneyFc(t.balance)],['solde-entrees',moneyFc(t.entries)],['solde-sorties',moneyFc(t.exits)],['solde-actuel-usd',moneyUsd(t.balanceUsd)],['solde-entrees-usd',moneyUsd(t.entriesUsd)],['solde-sorties-usd',moneyUsd(t.exitsUsd)],['solde-updated',Caisse.lastUpdated()?formatDate(Caisse.lastUpdated()):'Aucune opération']].forEach(([id,value]) => document.getElementById(id).textContent=value);
  document.querySelectorAll('.currency-rate-label').forEach((el) => el.textContent='Deux caisses indépendantes · FC et USD');
})();

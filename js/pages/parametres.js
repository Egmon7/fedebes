(function () {
  const { session, showToast } = AppCommon;
  if (!Auth.isAdmin(session)) return;
  const $=(id)=>document.getElementById(id), s=Caisse.getSettings();
  $('settings-company').value=s.company; $('settings-cash').value=s.cashName; $('settings-cashier').value=s.cashierName; $('settings-rate').value=Caisse.getRate(); $('settings-rate-current').textContent=`Taux indicatif : 1 USD = ${Caisse.getRate().toLocaleString('fr-FR')} FC (sans conversion auto)`;
  $('cash-form').addEventListener('submit',(e)=>{e.preventDefault();Caisse.saveSettings({cashName:$('settings-cash').value.trim(),cashierName:$('settings-cashier').value.trim()});showToast('Caisse mise à jour.');});
  $('settings-rate-form').addEventListener('submit',(e)=>{e.preventDefault();const r=Caisse.setRate($('settings-rate').value);if(!r.ok){$('settings-rate-error').textContent=r.error;$('settings-rate-error').classList.remove('hidden');showToast(r.error,'error');return;}$('settings-rate-error').classList.add('hidden');$('settings-rate-current').textContent=`Taux indicatif : 1 USD = ${r.rate.toLocaleString('fr-FR')} FC (sans conversion auto)`;showToast(`Taux enregistré : 1 USD = ${r.rate.toLocaleString('fr-FR')} FC`);});
  $('btn-reset').addEventListener('click',()=>{if(confirm('Réinitialiser toutes les données de caisse ?')){Caisse.resetData();showToast('Données réinitialisées.');window.location.href='dashboard.html';}});
})();

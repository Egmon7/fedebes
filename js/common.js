(function (global) {
  const PAGE_ACCESS = {
    admin: ['dashboard', 'journal', 'solde', 'rapport', 'parametres'],
    caissiere: ['dashboard', 'operation', 'journal', 'solde', 'rapport', 'profil'],
  };
  let session = Auth.requireAuth();

  function moneyFc(n) {
    const safe = Number.isFinite(Number(n)) ? Number(n) : 0;
    return new Intl.NumberFormat('fr-FR').format(Math.round(safe * 100) / 100) + ' FC';
  }
  function moneyUsd(n) {
    const safe = Number.isFinite(Number(n)) ? Number(n) : 0;
    return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.round(safe * 100) / 100) + ' USD';
  }
  function formatOpMoney(op, item) {
    let source = op || item || {};
    if (!op && item?.opId && (item.currency == null || item.amountOriginal == null)) {
      const found = Caisse.getOperation(item.opId);
      if (found) source = { ...item, ...found };
    }
    const amount = source.amountOriginal != null ? Number(source.amountOriginal) : Number(source.amount) || 0;
    return { main: source.currency === 'USD' ? moneyUsd(amount) : moneyFc(amount), sub: null };
  }
  function formatDate(value) {
    if (!value) return '—';
    if (value.includes('T')) return new Date(value).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const [y, m, d] = value.split('-');
    return `${d}/${m}/${y}`;
  }
  function escapeHtml(value) {
    return String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  }
  function showToast(message, type) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.className = 'fixed top-20 z-[60] px-4 py-3 rounded-xl text-sm font-medium shadow-lg toast-show ' + (type === 'error' ? 'bg-red-600 text-white' : 'bg-cta text-white');
    el.classList.remove('hidden');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => el.classList.add('hidden'), 3800);
  }
  function applyRoleVisibility() {
    const admin = Auth.isAdmin(session);
    document.querySelectorAll('.admin-only').forEach((el) => el.classList.toggle('hidden', !admin));
    document.querySelectorAll('.caissiere-only').forEach((el) => el.classList.toggle('hidden', admin));
  }
  function fillUser() {
    session = Auth.getSession() || session;
    if (!session) return;
    document.querySelectorAll('[data-user-name]').forEach((el) => { el.textContent = session.name; });
    document.querySelectorAll('[data-user-role]').forEach((el) => { el.textContent = session.roleLabel; });
    document.querySelectorAll('[data-user-initials]').forEach((el) => { el.textContent = session.initials; });
    document.body.dataset.role = session.role;
    applyRoleVisibility();
  }
  function setActiveNav() {
    const page = document.body.dataset.page;
    document.querySelectorAll('[data-nav]').forEach((el) => {
      const active = el.dataset.nav === page;
      el.classList.toggle('bg-btn', active);
      el.classList.toggle('text-white', active);
      el.classList.toggle('text-white/60', !active);
    });
  }
  function closeSidebar() {
    document.getElementById('sidebar')?.classList.add('-translate-x-full');
    document.getElementById('sidebar-overlay')?.classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
  }
  function initShell() {
    if (!session) return;
    const page = document.body.dataset.page;
    const allowed = PAGE_ACCESS[session.role] || PAGE_ACCESS.caissiere;
    if (!allowed.includes(page)) {
      window.location.replace('dashboard.html');
      return;
    }
    fillUser();
    setActiveNav();
    document.getElementById('menu-btn')?.addEventListener('click', () => {
      document.getElementById('sidebar')?.classList.remove('-translate-x-full');
      document.getElementById('sidebar-overlay')?.classList.remove('hidden');
      document.body.classList.add('overflow-hidden');
    });
    document.getElementById('sidebar-overlay')?.addEventListener('click', closeSidebar);
    const menuBtn = document.getElementById('user-menu-btn');
    const dropdown = document.getElementById('user-menu-dropdown');
    menuBtn?.addEventListener('click', (event) => {
      event.stopPropagation();
      const open = dropdown?.classList.contains('hidden');
      dropdown?.classList.toggle('hidden', !open);
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (event) => {
      if (!event.target.closest('#user-menu')) dropdown?.classList.add('hidden');
    });
    document.querySelectorAll('[data-logout]').forEach((el) => el.addEventListener('click', (event) => {
      event.preventDefault();
      Auth.logout();
      window.location.href = 'login.html';
    }));
  }
  global.AppCommon = { PAGE_ACCESS, get session() { return session; }, moneyFc, moneyUsd, formatOpMoney, formatDate, escapeHtml, showToast, fillUser, applyRoleVisibility, setActiveNav, closeSidebar, initShell };
})(window);

(function () {
  const content = document.querySelector('[data-page-content]');
  if (!content) return;
  const nav = [
    ['dashboard', 'dashboard.html', 'Tableau de bord', ''],
    ['operation', 'operations.html', 'Opérations', 'caissiere-only'],
    ['journal', 'journal.html', 'Journal', ''],
    ['solde', 'solde.html', 'Solde', ''],
    ['rapport', 'rapports.html', 'Rapports', ''],
    ['parametres', 'parametres.html', 'Paramètres', 'admin-only hidden'],
    ['profil', 'profil.html', 'Profil', 'caissiere-only'],
  ].map(([id, href, label, role]) => `<a href="${href}" data-nav="${id}" class="nav-link ${role} w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl text-white/60 hover:bg-btn hover:text-white font-medium text-sm transition-colors">${label}</a>`).join('');
  const shell = document.createElement('div');
  shell.className = 'flex min-h-screen';
  shell.innerHTML = `
    <div id="sidebar-overlay" class="fixed inset-0 bg-black/40 z-40 hidden lg:hidden"></div>
    <aside id="sidebar" class="fixed lg:static inset-y-0 left-0 z-50 w-[min(17rem,85vw)] sm:w-64 bg-cta text-white border-r border-white/10 flex flex-col transform -translate-x-full lg:translate-x-0 transition-transform duration-200">
      <div class="h-16 flex items-center px-4 sm:px-6 border-b border-white/10"><a href="index.html"><img src="images/logo.png" alt="FEDEBES" class="h-11 w-auto brightness-110"></a></div>
      <nav class="flex-1 px-4 py-4 space-y-1 overflow-y-auto">${nav}</nav>
      <div class="px-4 py-4 border-t border-white/10 text-xs text-white/40">Système de gestion de caisse</div>
    </aside>
    <div class="flex-1 flex flex-col min-w-0">
      <header class="app-header h-16 bg-white border-b border-gray-100 flex items-center justify-between px-4 lg:px-8 gap-4">
        <div class="flex items-center gap-4 flex-1"><button id="menu-btn" type="button" class="lg:hidden p-2 rounded-lg hover:bg-gray-100" aria-label="Menu">☰</button><div class="hidden sm:block"><p class="text-sm font-semibold text-cta">FEDEBES</p><p class="text-xs text-gray-400">Gestion des opérations de caisse</p></div><p class="sm:hidden text-sm font-semibold text-cta">FEDEBES</p></div>
        <div id="user-menu" class="relative"><button id="user-menu-btn" type="button" class="flex items-center gap-2 pl-2 pr-3 py-1 rounded-xl hover:bg-gray-50" aria-expanded="false"><div class="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-sm font-semibold text-btn" data-user-initials>--</div><div class="text-left"><p class="text-sm font-medium text-cta" data-user-name>Utilisateur</p><p class="text-xs text-gray-400 hidden sm:block" data-user-role>Rôle</p></div></button><div id="user-menu-dropdown" class="hidden absolute right-0 top-full mt-2 w-48 bg-white border border-gray-100 rounded-xl shadow-lg py-1 z-50"><a href="parametres.html" class="admin-only hidden block px-4 py-2.5 text-sm font-medium text-cta hover:bg-gray-50">Paramètres</a><a href="profil.html" class="caissiere-only block px-4 py-2.5 text-sm font-medium text-cta hover:bg-gray-50">Profil</a><a href="#" data-logout class="block px-4 py-2.5 text-sm font-medium text-red-500 hover:bg-red-50">Déconnexion</a></div></div>
      </header>
      <main class="flex-1 p-4 sm:p-6 lg:p-8 overflow-x-hidden overflow-y-auto"><div id="toast" class="hidden fixed top-20 z-[60] px-4 py-3 rounded-xl text-sm font-medium shadow-lg"></div></main>
    </div>`;
  shell.querySelector('main').append(content);
  document.body.append(shell);
  AppCommon.initShell();
})();

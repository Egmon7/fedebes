(function (global) {
  const SESSION_KEY = 'fedebes_session';
  const USERS_KEY = 'fedebes_users';

  const DEFAULT_USERS = [
    {
      id: 'admin',
      email: 'admin@gmail.com',
      password: '12345',
      name: 'Administrateur',
      role: 'admin',
      roleLabel: 'Administrateur',
      initials: 'AD',
    },
    {
      id: 'caissiere',
      email: 'user@gmail.com',
      password: '12345',
      name: 'Caissière',
      role: 'caissiere',
      roleLabel: 'Caissière',
      initials: 'CA',
    },
  ];

  function initialsFromName(name) {
    const parts = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) return '--';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function loadUsers() {
    try {
      const raw = localStorage.getItem(USERS_KEY);
      if (!raw) {
        localStorage.setItem(USERS_KEY, JSON.stringify(DEFAULT_USERS));
        return DEFAULT_USERS.map((u) => ({ ...u }));
      }
      return JSON.parse(raw);
    } catch {
      return DEFAULT_USERS.map((u) => ({ ...u }));
    }
  }

  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  function findUser(email, password) {
    return loadUsers().find(
      (u) =>
        u.email.toLowerCase() === String(email).trim().toLowerCase() &&
        u.password === String(password)
    );
  }

  function login(email, password) {
    const user = findUser(email, password);
    if (!user) return null;
    const session = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      roleLabel: user.roleLabel,
      initials: user.initials || initialsFromName(user.name),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function requireAuth() {
    const session = getSession();
    if (!session) {
      window.location.href = 'login.html';
      return null;
    }
    return session;
  }

  function isAdmin(session) {
    return session && session.role === 'admin';
  }

  function updateUser(id, partial) {
    const users = loadUsers();
    const idx = users.findIndex((u) => u.id === id);
    if (idx === -1) return { ok: false, error: 'Utilisateur introuvable.' };
    const next = { ...users[idx], ...partial };
    if (partial.name) next.initials = initialsFromName(partial.name);
    users[idx] = next;
    saveUsers(users);

    const session = getSession();
    if (session && session.id === id) {
      const refreshed = {
        id: next.id,
        email: next.email,
        name: next.name,
        role: next.role,
        roleLabel: next.roleLabel,
        initials: next.initials,
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(refreshed));
    }
    return { ok: true, user: next };
  }

  function getUserById(id) {
    return loadUsers().find((u) => u.id === id) || null;
  }

  global.Auth = {
    login,
    logout,
    getSession,
    requireAuth,
    isAdmin,
    loadUsers,
    updateUser,
    getUserById,
    initialsFromName,
  };
})(window);

(function () {
  const form = document.getElementById('login-form');
  const errorEl = document.getElementById('login-error');

  if (Auth.getSession()) {
    window.location.href = 'dashboard.html';
    return;
  }

  document.querySelectorAll('[data-fill-login]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const email = document.getElementById('email');
      const password = document.getElementById('password');
      if (email) email.value = btn.dataset.email || '';
      if (password) password.value = btn.dataset.password || '';
      if (errorEl) errorEl.classList.add('hidden');
    });
  });

  if (!form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const session = Auth.login(email, password);
    if (!session) {
      if (errorEl) errorEl.classList.remove('hidden');
      return;
    }
    window.location.href = 'dashboard.html';
  });
})();

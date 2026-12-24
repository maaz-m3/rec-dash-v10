// Identity is supplied by Pages after session verification.
(() => {
  const el = id => document.getElementById(id);
  const toggle = el('accountToggle'), panel = el('accountPanel');
  const dialog = el('passwordDialog'), form = el('passwordForm');
  const status = el('passwordStatus'), notice = status.textContent;
  const hint = el('accountHint'), change = el('changePassword');
  function openPanel(open) {
    toggle.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
  }
  toggle.onclick = () => openPanel(panel.hidden);
  document.addEventListener('click', event => {
    if (!el('account').contains(event.target)) openPanel(false);
  });
  document.addEventListener('focusin', event => {
    if (!el('account').contains(event.target)) openPanel(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      openPanel(false);
      toggle.focus();
    }
  });
  async function identify() {
    try {
      const response = await fetch('/api/account', {cache:'no-store'});
      if (response.status === 401) return location.replace('/login');
      if (!response.ok) throw Error();
      const {username, canChange, owner, brand, staff} = await response.json();
      if (!username) throw Error();
      el('accountName').textContent = el('accountIdentity').textContent = el('passwordUser').value = username;
      el('accountAvatar').textContent = username[0].toUpperCase();
      toggle.setAttribute('aria-label', username + ' account');
      if (brand) {
        document.title = brand + ' | Recruitment';
        document.querySelector('.sb-brand').textContent = brand;
        el('workspaceFooter').textContent = '© 2026 ' + brand;
        el('engineTitle').textContent = brand + ' screening engine';
      }
      const restricted = ['viewer','client','interviewer'].includes(staff?.role);
      if (!restricted) screeningRecovery.start(owner || username);
      hiring.start(owner || username,restricted,staff?.role);
      change.disabled = !canChange;
      hint.hidden = canChange;
      hint.textContent = canChange ? '' : 'Contact your administrator to reset your password.';
    } catch {
      el('saveStatus').textContent = 'Account unavailable · reload before screening to enable saving';
      change.disabled = true;
      hint.hidden = false;
      $('saveStatus').textContent = 'Sign in to save screenings.';
      hint.textContent = 'Account unavailable. Refresh to retry.';
    }
  }
  identify();
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  change.onclick = () => {
    openPanel(false);
    status.textContent = notice;
    dialog.showModal();
  };
  dialog.onclose = () => {
    const username = el('passwordUser').value;
    form.reset();
    el('passwordUser').value = username;
    toggle.focus();
  };
  el('cancelChange').onclick = () => dialog.close();
  dialog.oncancel = event => { if (el('saveChange').disabled) event.preventDefault(); };
  form.onsubmit = async event => {
    event.preventDefault();
    const current = el('currentPassword').value, password = el('newPassword').value;
    if (password !== el('repeatPassword').value) {
      status.textContent = 'The new passwords do not match.';
      el('repeatPassword').focus();
      return;
    }
    if (el('saveChange').disabled) return;
    el('saveChange').disabled = el('cancelChange').disabled = true;
    status.textContent = 'Saving…';
    try {
      const response = await fetch('/api/account/password', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({current, password})
      });
      if (response.status === 204 || response.status === 401) {
        screeningRecovery.clearTab();
        form.reset();
        location.replace('/login#user=' + encodeURIComponent(el('accountIdentity').textContent));
        return;
      }
      status.textContent = (await response.json()).error || 'Could not save. Try again.';
    } catch {
      status.textContent = 'Could not confirm the update. Check your connection and sign in again.';
    } finally {
      el('saveChange').disabled = el('cancelChange').disabled = false;
    }
  };
})();

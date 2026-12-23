// ===== JUSTEVIVO · app5.js · comptes et quotas =====
(function () {
  const KEY = 'justevivo_session_v1';
  const origFetch = window.fetch.bind(window);

  let cfg = { enabled: false, ready: false };
  let session = null;
  let me = null;
  let jobId = newJobId();
  let tries = 0;
  let cfgPromise = null;

  function newJobId() {
    return 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? JSON.parse(raw) : null;
    if (s && s.access_token && s.refresh_token) session = s;
  } catch (e) {
    session = null;
  }

  function saveSession(s) {
    session = s;
    try {
      if (s) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch (e) { /* stockage indisponible */ }
  }

  function fmtSec(s) {
    return s >= 60 ? Math.round(s / 60) + ' min' : s + ' s';
  }

  function mk(tag, css, text) {
    const e = document.createElement(tag);
    if (css) Object.assign(e.style, css);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // ===== Connexion (API d'authentification Supabase) =====
  function authError(d) {
    const code = String(d.error_code || d.code || '');
    const msg = String(d.msg || d.error_description || d.message || d.error || '');
    const low = (code + ' ' + msg).toLowerCase();

    if (low.includes('invalid_credentials') || low.includes('invalid login')) return 'Email ou mot de passe incorrect.';
    if (low.includes('already')) return 'Un compte existe déjà avec cet email. Connectez-vous.';
    if (low.includes('weak_password') || low.includes('password should')) return 'Mot de passe trop faible : 8 caractères minimum.';
    if (low.includes('not_confirmed') || low.includes('not confirmed')) return 'Confirmez d’abord votre email (regardez votre boîte mail).';
    if (low.includes('rate') || low.includes('too many')) return 'Trop d’essais. Réessayez dans quelques minutes.';
    if (low.includes('signup') && low.includes('disabled')) return 'Les inscriptions sont fermées pour le moment.';
    if (low.includes('invalid') && low.includes('email')) return 'Adresse email invalide.';
    return msg || 'Une erreur est survenue. Réessayez.';
  }

  async function authCall(path, body, token) {
    const headers = { apikey: cfg.key, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;

    let res;
    try {
      res = await origFetch(cfg.url + '/auth/v1/' + path, {
        method: 'POST',
        headers,
        body: JSON.stringify(body || {})
      });
    } catch (e) {
      throw new Error('Connexion impossible. Vérifiez votre réseau.');
    }

    let data = {};
    try {
      data = await res.json();
    } catch (e) { /* réponse vide */ }

    if (!res.ok) throw new Error(authError(data));
    return data;
  }

  // Mise à jour du mot de passe uniquement avec le jeton temporaire reçu par email.
  async function updateRecoveredPassword(accessToken, password) {
    let res;
    try {
      res = await origFetch(cfg.url + '/auth/v1/user', {
        method: 'PUT',
        headers: {
          apikey: cfg.key,
          Authorization: 'Bearer ' + accessToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ password })
      });
    } catch (e) {
      throw new Error('Connexion impossible. Vérifiez votre réseau.');
    }
    let data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error(authError(data));
    return data;
  }

  function toSession(d, fallbackEmail) {
    return {
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
      email: (d.user && d.user.email) || fallbackEmail || ''
    };
  }

  async function getToken() {
    if (!session) return '';

    const now = Math.floor(Date.now() / 1000);
    if (session.expires_at - now > 60) return session.access_token;

    try {
      const d = await authCall('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
      saveSession(toSession(d, session.email));
      return session.access_token;
    } catch (e) {
      saveSession(null);
      me = null;
      renderBar();
      return '';
    }
  }

  // ===== Barre du compte (au-dessus de la zone d'import) =====
  const bar = mk('div', {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '10px',
    flexWrap: 'wrap',
    padding: '10px 12px',
    margin: '0 0 14px',
    border: '1px solid #293554',
    borderRadius: '12px',
    background: '#121a30',
    fontSize: '11px',
    color: '#c2c8d9'
  });
  bar.className = 'jv-account-bar';
  const barText = mk('div', { minWidth: '0', overflowWrap: 'anywhere', lineHeight: '1.5', flex: '1' });
  const barBtns = mk('div', { display: 'flex', gap: '8px' });
  const loginBtn = document.createElement('button');
  loginBtn.type = 'button';
  loginBtn.className = 'button primary';
  loginBtn.textContent = 'Connexion / Inscription';
  Object.assign(loginBtn.style, { padding: '8px 12px', fontSize: '11px' });

  const logoutBtn = document.createElement('button');
  logoutBtn.type = 'button';
  logoutBtn.className = 'button ghost';
  logoutBtn.textContent = 'Déconnexion';
  Object.assign(logoutBtn.style, { padding: '8px 12px', fontSize: '11px' });

  barBtns.appendChild(loginBtn);
  barBtns.appendChild(logoutBtn);
  bar.appendChild(barText);
  bar.appendChild(barBtns);

  const zone = document.querySelector('.upload-zone');
  if (zone && zone.parentNode) zone.parentNode.insertBefore(bar, zone);

  const sideBottom = document.querySelector('.side-bottom');

  function renderBar() {
    if (cfg.ready && !cfg.enabled) {
      bar.style.display = 'none';
      return;
    }

    bar.style.display = 'flex';

    if (!cfg.ready) {
      barText.textContent = session && session.email
        ? 'Connecté : ' + session.email
        : 'Chargement du compte...';
      loginBtn.style.display = 'none';
      logoutBtn.style.display = session ? '' : 'none';
      return;
    }

    if (!session) {
      barText.textContent = 'Créez un compte gratuit pour générer vos sous-titres et suivre vos quotas.';
      loginBtn.style.display = '';
      logoutBtn.style.display = 'none';
      if (sideBottom) sideBottom.textContent = 'Non connecté';
      return;
    }

    loginBtn.style.display = 'none';
    logoutBtn.style.display = '';

    if (me) {
      barText.textContent = me.isAdmin
        ? session.email + ' · Administrateur JUSTEVIVO · Tous les accès illimités'
        : session.email + ' · Formule ' + me.planName + ' · ' +
          me.videosUsed + '/' + me.videosLimit + ' vidéos ce mois-ci · ' +
          'durée max ' + fmtSec(me.maxSeconds);
      if (sideBottom) sideBottom.textContent = me.isAdmin ? 'Administrateur · Accès illimité' : 'Formule ' + me.planName;
    } else {
      barText.textContent = 'Connecté : ' + (session.email || '');
      if (sideBottom) sideBottom.textContent = 'Connecté';
    }
  }

  async function refreshMe() {
    if (!cfg.enabled || !session) {
      me = null;
      renderBar();
      return;
    }

    try {
      const res = await window.fetch(API_URL + '/api/me');
      if (!res.ok) throw new Error('me');
      const d = await res.json();
      me = d && d.enabled ? d : null;
    } catch (e) {
      me = null;
    }

    renderBar();
  }

  // ===== Fenêtre de connexion =====
  const modal = mk('div', {
    position: 'fixed', top: '0', left: '0', right: '0', bottom: '0',
    background: 'rgba(4,7,16,0.9)', zIndex: '10000', display: 'none',
    justifyContent: 'center', alignItems: 'flex-start', padding: '12px', overflowY: 'auto'
  });

  modal.className = 'jv-auth-modal';
  const card = mk('div', {
    width: '100%', maxWidth: '400px', background: '#10162a', border: '1px solid #34405f',
    borderRadius: '14px', padding: '16px', color: '#fff', fontFamily: 'inherit',
    fontSize: '12px', boxSizing: 'border-box', marginTop: '40px'
  });

  card.className = 'jv-auth-card';
  const title = mk('div', { fontWeight: '800', fontSize: '16px', marginBottom: '6px' }, 'Connexion');
  title.className = 'jv-auth-title';
  const msg = mk('div', { color: '#aeb8d0', margin: '6px 0 10px', lineHeight: '1.5' });
  msg.className = 'jv-auth-message';

  const FIELD = {
    width: '100%', boxSizing: 'border-box', padding: '12px', background: '#0b1122',
    color: '#fff', border: '1px solid #34405f', borderRadius: '8px', fontSize: '14px',
    fontFamily: 'inherit', marginBottom: '10px'
  };

  const emailInput = document.createElement('input');
  emailInput.type = 'email';
  emailInput.placeholder = 'Votre email';
  emailInput.autocomplete = 'email';
  emailInput.className = 'jv-auth-field';
  Object.assign(emailInput.style, FIELD);

  const passWrap = document.createElement('div');
  Object.assign(passWrap.style, {
    position: 'relative', width: '100%', marginBottom: '10px'
  });

  const passInput = document.createElement('input');
  passInput.type = 'password';
  passInput.placeholder = 'Mot de passe (8 caractères minimum)';
  passInput.autocomplete = 'current-password';
  passInput.className = 'jv-auth-field';
  Object.assign(passInput.style, FIELD, {
    width: '100%', boxSizing: 'border-box', paddingRight: '88px', marginBottom: '0'
  });

  const passToggle = document.createElement('button');
  passToggle.type = 'button';
  passToggle.textContent = 'Afficher';
  passToggle.setAttribute('aria-label', 'Afficher le mot de passe');
  passToggle.setAttribute('aria-pressed', 'false');
  Object.assign(passToggle.style, {
    position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
    border: '0', background: 'transparent', color: '#c9b8ff', cursor: 'pointer',
    font: 'inherit', fontSize: '12px', fontWeight: '800', padding: '8px 4px'
  });
  passToggle.addEventListener('click', () => {
    const visible = passInput.type === 'password';
    passInput.type = visible ? 'text' : 'password';
    passToggle.textContent = visible ? 'Masquer' : 'Afficher';
    passToggle.setAttribute('aria-label', visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    passToggle.setAttribute('aria-pressed', visible ? 'true' : 'false');
    passInput.focus();
  });
  passWrap.append(passInput, passToggle);

  const signInBtn = document.createElement('button');
  signInBtn.type = 'button';
  signInBtn.className = 'button primary full';
  signInBtn.textContent = 'Se connecter';

  const signUpBtn = document.createElement('button');
  signUpBtn.type = 'button';
  signUpBtn.className = 'button ghost full';
  signUpBtn.textContent = 'Créer un compte gratuit';

  // Aide discrète affichant les exigences du mot de passe pendant l'inscription.
  const passwordHelpRow = mk('div', {
    display: 'flex', justifyContent: 'flex-end', margin: '-2px 0 10px'
  });
  const passwordHelpBtn = document.createElement('button');
  passwordHelpBtn.type = 'button';
  passwordHelpBtn.textContent = 'ⓘ Exigences du mot de passe';
  passwordHelpBtn.setAttribute('aria-expanded', 'false');
  passwordHelpBtn.setAttribute('aria-controls', 'jv-password-requirements');
  Object.assign(passwordHelpBtn.style, {
    border: '0', background: 'transparent', color: '#c9b8ff', cursor: 'pointer',
    font: 'inherit', fontSize: '11px', fontWeight: '700', padding: '4px 0'
  });
  const passwordHelpPanel = mk('div', {
    display: 'none', padding: '9px 11px', margin: '0 0 10px',
    border: '1px solid #34405f', borderRadius: '8px',
    background: '#18213a', color: '#e4e9f5', fontSize: '12px', lineHeight: '1.5'
  }, 'Pour créer votre compte, votre mot de passe doit contenir au minimum 8 caractères.');
  passwordHelpPanel.id = 'jv-password-requirements';
  passwordHelpBtn.addEventListener('click', () => {
    const expanded = passwordHelpBtn.getAttribute('aria-expanded') === 'true';
    passwordHelpBtn.setAttribute('aria-expanded', expanded ? 'false' : 'true');
    passwordHelpBtn.textContent = expanded ? 'ⓘ Exigences du mot de passe' : 'Masquer les exigences';
    passwordHelpPanel.style.display = expanded ? 'none' : 'block';
  });
  passwordHelpRow.appendChild(passwordHelpBtn);

  const forgotPasswordBtn = document.createElement('button');
  forgotPasswordBtn.type = 'button';
  forgotPasswordBtn.className = 'button ghost full';
  forgotPasswordBtn.textContent = 'Mot de passe oublié ?';

  const recoveryFields = document.createElement('div');
  recoveryFields.hidden = true;
  const newPasswordInput = document.createElement('input');
  newPasswordInput.type = 'password';
  newPasswordInput.placeholder = 'Nouveau mot de passe (8 caractères minimum)';
  newPasswordInput.autocomplete = 'new-password';
  newPasswordInput.className = 'jv-auth-field';
  Object.assign(newPasswordInput.style, FIELD);
  const confirmPasswordInput = document.createElement('input');
  confirmPasswordInput.type = 'password';
  confirmPasswordInput.placeholder = 'Confirmer le nouveau mot de passe';
  confirmPasswordInput.autocomplete = 'new-password';
  confirmPasswordInput.className = 'jv-auth-field';
  Object.assign(confirmPasswordInput.style, FIELD);
  recoveryFields.append(newPasswordInput, confirmPasswordInput);

  const updatePasswordBtn = document.createElement('button');
  updatePasswordBtn.type = 'button';
  updatePasswordBtn.className = 'button primary full';
  updatePasswordBtn.textContent = 'Confirmer le nouveau mot de passe';
  updatePasswordBtn.hidden = true;


  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'button ghost full';
  closeBtn.textContent = 'Fermer';

  [title, msg, emailInput, passWrap, passwordHelpRow, passwordHelpPanel, signInBtn, signUpBtn, forgotPasswordBtn,
   recoveryFields, updatePasswordBtn, closeBtn].forEach(e => card.appendChild(e));


  modal.appendChild(card);
  document.body.appendChild(modal);

  const pageVisibilityStyle = document.createElement('style');
  pageVisibilityStyle.textContent = '[hidden]{display:none!important}';
  document.head.appendChild(pageVisibilityStyle);

  const landingSections = Array.from(document.querySelectorAll(
    'body > .topbar, body > main > .hero, body > main > .feature-strip, ' +
    'body > main > .marketing-showcase, body > main > .marketing-features, ' +
    'body > main > .marketing-usecases, body > main > .how-section, ' +
    'body > main > .marketing-faq, body > main > .plans-section, body > footer'
  ));
  const studioSection = document.querySelector('.studio-section');
  let pageMode = 'landing';

  function setPageMode(mode) {
    pageMode = mode;
    landingSections.forEach(el => { el.hidden = mode !== 'landing'; });
    if (studioSection) studioSection.hidden = mode !== 'studio';
    if (mode === 'studio' && studioSection) {
      studioSection.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }

  function openAuth(text) {
    setPageMode('auth');
    msg.textContent = text || 'Connectez-vous ou créez un compte gratuit.';
    title.textContent = 'Connexion / Inscription';
    Object.assign(modal.style, {
      position: 'fixed', inset: '0', padding: '20px',
      alignItems: 'center', justifyContent: 'center', overflowY: 'auto'
    });
    Object.assign(card.style, { marginTop: '0', maxWidth: '460px', padding: '24px' });
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    setTimeout(() => emailInput.focus(), 60);
  }

  function closeAuth() {
    modal.style.display = 'none';
    document.body.style.overflow = '';
    passInput.value = '';
    newPasswordInput.value = '';
    confirmPasswordInput.value = '';
    recoveryAccessToken = '';
    emailInput.hidden = false;
    passWrap.hidden = false;
    signInBtn.hidden = false;
    signUpBtn.hidden = false;
    forgotPasswordBtn.hidden = false;
    recoveryFields.hidden = true;
    updatePasswordBtn.hidden = true;
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    if (pageMode === 'auth') setPageMode('landing');
  }

  closeBtn.addEventListener('click', closeAuth);
  modal.addEventListener('click', e => {
    if (e.target === modal) closeAuth();
  });
  passInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      signInBtn.click();
    }
  });

  function readForm() {
    const email = emailInput.value.trim();
    const pass = passInput.value;

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      msg.textContent = 'Entrez une adresse email valide.';
      return null;
    }
    if (pass.length < 8) {
      msg.textContent = 'Le mot de passe doit contenir au moins 8 caractères.';
      return null;
    }
    return { email, pass };
  }

  function busy(on) {
    signInBtn.disabled = on;
    signUpBtn.disabled = on;
  }

  async function finishLogin(d, email) {
    saveSession(toSession(d, email));
    await claimPendingReferral();
    modal.style.display = 'none';
    document.body.style.overflow = '';
    passInput.value = '';
    setPageMode('studio');
    renderBar();
    showToast('Connecté.');
    await refreshMe();
  }

  signInBtn.addEventListener('click', async () => {
    if (!cfg.enabled) {
      msg.textContent = 'Les comptes ne sont pas disponibles pour le moment.';
      return;
    }

    const f = readForm();
    if (!f) return;

    busy(true);
    msg.textContent = 'Connexion en cours...';

    try {
      const d = await authCall('token?grant_type=password', { email: f.email, password: f.pass });
      if (!d.user || !d.user.email_confirmed_at) {
        throw new Error('Votre adresse email n’est pas encore confirmée. Ouvrez le message envoyé par JUSTEVIVO, puis réessayez.');
      }
      await finishLogin(d, f.email);
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      busy(false);
    }
  });

  signUpBtn.addEventListener('click', async () => {
    if (!cfg.enabled) {
      msg.textContent = 'Les comptes ne sont pas disponibles pour le moment.';
      return;
    }

    const f = readForm();
    if (!f) return;

    busy(true);
    msg.textContent = 'Création du compte...';

    try {
      const isNativeApp = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
      // Les liens de confirmation email doivent s'ouvrir sur le domaine HTTPS public,
      // pas sur l'origine locale du WebView Capacitor.
      const redirect = isNativeApp
        ? 'https://justevivo.pages.dev/'
        : window.location.origin + window.location.pathname + window.location.search;
      const d = await authCall('signup?redirect_to=' + encodeURIComponent(redirect), {
        email: f.email,
        password: f.pass
      });

      if (d.access_token && d.user && d.user.email_confirmed_at) {
        await finishLogin(d, f.email);
      } else {
        // Ne jamais ouvrir une session JUSTEVIVO tant que l'email n'est pas confirmé.
        if (d.access_token) {
          try { await authCall('logout', {}, d.access_token); } catch (_) {}
        }
        msg.textContent =
          'Compte créé. Confirmez votre adresse email depuis le message envoyé par JUSTEVIVO (vérifiez aussi les spams), puis connectez-vous.';
      }
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      busy(false);
    }
  });

  loginBtn.addEventListener('click', () => openAuth());

  forgotPasswordBtn.addEventListener('click', () => {
    const email = emailInput.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      msg.textContent = 'Saisissez d’abord votre adresse email.';
      emailInput.focus();
      return;
    }
    window.location.href = 'forgot-password.html?email=' + encodeURIComponent(email);
  });

  let recoveryAccessToken = '';
  function showRecoveryForm(token) {
    recoveryAccessToken = token;
    openAuth('Votre adresse email a été vérifiée via le lien sécurisé. Choisissez maintenant un nouveau mot de passe.');
    title.textContent = 'Nouveau mot de passe';
    emailInput.hidden = true;
    passWrap.hidden = true;
    signInBtn.hidden = true;
    signUpBtn.hidden = true;
    forgotPasswordBtn.hidden = true;
    recoveryFields.hidden = false;
    updatePasswordBtn.hidden = false;
    newPasswordInput.focus();
  }

  updatePasswordBtn.addEventListener('click', async () => {
    const password = newPasswordInput.value;
    const confirmation = confirmPasswordInput.value;
    if (!recoveryAccessToken) {
      msg.textContent = 'Le lien de vérification est absent ou expiré. Demandez un nouvel email.';
      return;
    }
    if (password.length < 8) {
      msg.textContent = 'Le nouveau mot de passe doit contenir au moins 8 caractères.';
      return;
    }
    if (password !== confirmation) {
      msg.textContent = 'Les deux mots de passe ne correspondent pas.';
      confirmPasswordInput.focus();
      return;
    }
    updatePasswordBtn.disabled = true;
    msg.textContent = 'Mise à jour sécurisée du mot de passe…';
    try {
      if (cfgPromise) await cfgPromise;
      if (!cfg.enabled) throw new Error('Le service de comptes est indisponible. Réessayez dans quelques instants.');
      await updateRecoveredPassword(recoveryAccessToken, password);
      recoveryAccessToken = '';
      newPasswordInput.value = '';
      confirmPasswordInput.value = '';
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
      recoveryFields.hidden = true;
      updatePasswordBtn.hidden = true;
      emailInput.hidden = false;
      passWrap.hidden = false;
      signInBtn.hidden = false;
      signUpBtn.hidden = false;
      forgotPasswordBtn.hidden = false;
      emailInput.value = emailInput.value || '';
      title.textContent = 'Mot de passe modifié';
      msg.textContent = 'Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.';
    } catch (e) {
      msg.textContent = e.message + ' Si le lien a expiré, demandez-en un nouveau.';
    } finally {
      updatePasswordBtn.disabled = false;
    }
  });

  // Permet aux paramètres d'ouvrir le même parcours sécurisé de récupération.
  window.JVOpenPasswordRecovery = function (email) {
    const value = String(email || '').trim();
    window.location.href = 'forgot-password.html' + (value ? '?email=' + encodeURIComponent(value) : '');
  };

  // Supabase renvoie le jeton de récupération dans le fragment URL après le clic email.
  function detectRecoveryLink() {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const type = hash.get('type');
    const token = hash.get('access_token');
    const error = hash.get('error_description');
    if (type === 'recovery' && token) {
      showRecoveryForm(token);
    } else if (error && /expired|invalid/i.test(error)) {
      openAuth('Le lien de vérification est invalide ou expiré. Demandez un nouvel email de récupération.');
    }
  }

  document.addEventListener('click', e => {
    const cta = e.target && e.target.closest ? e.target.closest('a[href="#studio"], button[data-open-studio]') : null;
    if (!cta) return;
    e.preventDefault();
    if (session && session.access_token) setPageMode('studio');
    else openAuth('Créez votre compte ou connectez-vous pour accéder à votre espace de travail.');
  });

  logoutBtn.addEventListener('click', async () => {
    const token = session ? session.access_token : '';
    saveSession(null);
    me = null;
    renderBar();
    showToast('Déconnecté.');

    if (token && cfg.enabled) {
      try {
        await authCall('logout', {}, token);
      } catch (e) { /* déjà déconnecté */ }
    }
  });

  // Navigation fiable vers les tarifs depuis le studio, même lorsque la vitrine est masquée.
  document.addEventListener('jv:show-pricing', () => {
    setPageMode('landing');
    const plans = document.getElementById('pricing');
    if (plans) requestAnimationFrame(() => plans.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  });

  // ===== Proposer de changer de formule =====
  function offerUpgrade(text) {
    const go = confirm(text + '\n\nVoir les formules ?');
    if (go) {
      const p = document.getElementById('pricing');
      if (p) p.scrollIntoView({ behavior: 'smooth' });
    }
  }

  function handleApiError(d) {
    if (!d) return;

    if (d.code === 'AUTH') {
      saveSession(null);
      me = null;
      renderBar();
      openAuth(d.error);
    } else if (d.code === 'QUOTA' || d.code === 'DURATION') {
      refreshMe();
      offerUpgrade(d.error);
    }
  }


  // ===== Parrainage & affiliation JUSTEVIVO =====
  const referralStorageKey = 'jv_pending_referral_v1';
  const referralQuery = new URLSearchParams(window.location.search).get('ref');
  if (referralQuery && /^[A-Z0-9_-]{5,24}$/i.test(referralQuery)) {
    try { localStorage.setItem(referralStorageKey, referralQuery.toUpperCase()); } catch (_) {}
  }

  async function claimPendingReferral() {
    let code = '';
    try { code = localStorage.getItem(referralStorageKey) || ''; } catch (_) {}
    if (!code || !session) return;
    try {
      const response = await window.fetch(API_URL + '/api/referrals/claim', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
      if (response.ok || response.status === 400 || response.status === 404) {
        try { localStorage.removeItem(referralStorageKey); } catch (_) {}
      }
    } catch (_) { /* conserver le code pour une prochaine connexion */ }
  }

  async function trackReferralClick() {
    const code = referralQuery && /^[A-Z0-9_-]{5,24}$/i.test(referralQuery) ? referralQuery.toUpperCase() : '';
    if (!code) return;
    try {
      await origFetch(API_URL + '/api/referrals/click', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }), keepalive: true
      });
    } catch (_) { /* le lien reste utilisable même si le suivi est momentanément indisponible */ }
  }

  const referralNav = mk('div', {
    display: 'flex', alignItems: 'center', gap: '9px', padding: '10px 12px',
    margin: '8px 0', borderRadius: '9px', cursor: 'pointer',
    color: '#e8d9b8', background: 'rgba(196,164,108,.10)',
    border: '1px solid rgba(196,164,108,.22)', fontWeight: '700', fontSize: '12px'
  }, '♧  Parrainage & affiliation');
  referralNav.setAttribute('role', 'button');
  referralNav.tabIndex = 0;
  referralNav.addEventListener('click', openReferralPanel);
  referralNav.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openReferralPanel(); } });
  if (sideBottom && sideBottom.parentNode) sideBottom.parentNode.insertBefore(referralNav, sideBottom);

  const referralOverlay = mk('div', {
    position: 'fixed', inset: '0', zIndex: '10001', display: 'none',
    alignItems: 'center', justifyContent: 'center', padding: '16px',
    background: 'rgba(4,7,16,.82)', overflowY: 'auto'
  });
  const referralCard = mk('section', {
    width: '100%', maxWidth: '560px', maxHeight: '90vh', overflowY: 'auto',
    padding: '22px', borderRadius: '18px', boxSizing: 'border-box',
    color: '#f7f4ee', background: '#111827', border: '1px solid #344052',
    boxShadow: '0 24px 70px rgba(0,0,0,.45)'
  });
  const referralTitle = mk('h2', { margin: '0 0 7px', fontSize: '21px' }, 'Parrainage & affiliation');
  const referralIntro = mk('p', { margin: '0 0 18px', color: '#b9c1cf', lineHeight: '1.5' },
    'Invitez des créateurs à rejoindre JUSTEVIVO et suivez vos inscriptions et commissions.');
  const referralBody = mk('div', { minHeight: '100px' });
  const referralClose = mk('button', {
    marginTop: '16px', width: '100%', padding: '11px', borderRadius: '9px',
    border: '1px solid #475569', background: 'transparent', color: '#fff',
    fontWeight: '700', cursor: 'pointer'
  }, 'Fermer');
  referralClose.addEventListener('click', () => { referralOverlay.style.display = 'none'; });
  referralOverlay.addEventListener('click', e => { if (e.target === referralOverlay) referralOverlay.style.display = 'none'; });
  referralCard.append(referralTitle, referralIntro, referralBody, referralClose);
  referralOverlay.appendChild(referralCard);
  document.body.appendChild(referralOverlay);

  function referralButton(label, onClick) {
    const button = mk('button', {
      display: 'block', width: '100%', padding: '12px 14px', margin: '10px 0',
      border: '0', borderRadius: '9px', background: '#d6bd8b', color: '#18202c',
      fontWeight: '800', cursor: 'pointer'
    }, label);
    button.type = 'button';
    button.addEventListener('click', onClick);
    return button;
  }
  function referralMetric(label, value) {
    const tile = mk('div', {
      padding: '13px', borderRadius: '11px', background: '#1b2638',
      border: '1px solid #344052', minWidth: '0'
    });
    tile.append(mk('div', { color: '#aeb8c8', fontSize: '11px', marginBottom: '6px' }, label),
      mk('strong', { fontSize: '19px', color: '#fff' }, String(value)));
    return tile;
  }
  async function updateCommission(id, status) {
    try {
      const response = await window.fetch(API_URL + '/api/referrals/admin/commissions/' + encodeURIComponent(id), {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Mise à jour impossible.');
      showToast(status === 'paid' ? 'Commission marquée comme payée.' : 'Commission approuvée.');
      await openReferralPanel();
    } catch (error) { showToast(error.message); }
  }

  async function openReferralPanel() {
    if (!session) { openAuth('Connectez-vous pour accéder au programme partenaire JUSTEVIVO.'); return; }
    referralOverlay.style.display = 'flex';
    referralBody.textContent = 'Chargement de votre espace partenaire…';
    try {
      const response = await window.fetch(API_URL + '/api/referrals/dashboard');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Chargement impossible.');
      referralBody.replaceChildren();
      if (!data.enrolled) {
        referralBody.append(
          mk('p', { color: '#d6dce6', lineHeight: '1.55' },
            'Pour devenir partenaire et obtenir votre lien personnel, réglez une seule fois les frais d’activation de 2 850 FCFA. Après confirmation SasPay, votre espace partenaire sera automatiquement débloqué.'),
          referralButton('Payer 2 850 FCFA et devenir partenaire', async () => {
            referralBody.textContent = 'Préparation sécurisée du paiement…';
            try {
              const result = await window.fetch(API_URL + '/api/referrals/pay/create', { method: 'POST' });
              const payload = await result.json();
              if (!result.ok) throw new Error(payload.error || 'Création du paiement impossible.');
              if (payload.alreadyActive) { await openReferralPanel(); return; }
              if (!payload.checkoutUrl || !payload.sessionId) throw new Error('Réponse de paiement incomplète.');
              try { localStorage.setItem('jv_referral_payment_session', payload.sessionId); } catch (_) {}
              window.location.href = payload.checkoutUrl;
            } catch (error) { referralBody.textContent = error.message; }
          }),
          referralButton('J’ai déjà payé — vérifier mon paiement', async () => {
            let sessionId = '';
            try { sessionId = localStorage.getItem('jv_referral_payment_session') || ''; } catch (_) {}
            if (!sessionId) { referralBody.textContent = 'Aucun paiement en attente sur cet appareil. Relancez le paiement si nécessaire.'; return; }
            referralBody.textContent = 'Vérification du paiement auprès de SasPay…';
            try {
              const result = await window.fetch(API_URL + '/api/referrals/pay/confirm', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sessionId })
              });
              const payload = await result.json();
              if (!result.ok) throw new Error(payload.error || 'Paiement non confirmé.');
              try { localStorage.removeItem('jv_referral_payment_session'); } catch (_) {}
              showToast('Votre espace partenaire est activé.');
              await openReferralPanel();
            } catch (error) { referralBody.textContent = error.message; }
          })
        );
        return;
      }
      const code = data.partner.code;
      const shareUrl = window.location.origin + window.location.pathname + '?ref=' + encodeURIComponent(code);
      const metrics = mk('div', { display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '9px' });
      metrics.append(
        referralMetric('Clics sur votre lien', data.clicks || 0),
        referralMetric('Inscriptions', data.registrations || 0),
        referralMetric('Abonnements convertis', data.conversions || 0),
        referralMetric('Commission en attente', (data.commissions?.pending || 0).toLocaleString('fr-FR') + ' FCFA'),
        referralMetric('Commission versée', (data.commissions?.paid || 0).toLocaleString('fr-FR') + ' FCFA'),
        referralMetric('Taux de commission', (Number(data.partner.commission_rate_bps || 0) / 100) + ' %')
      );
      const linkBox = mk('div', {
        marginTop: '15px', padding: '13px', borderRadius: '10px',
        background: '#0b1220', border: '1px solid #344052', overflowWrap: 'anywhere'
      });
      linkBox.append(mk('small', { display: 'block', color: '#aeb8c8', marginBottom: '7px' }, 'VOTRE LIEN PERSONNEL'),
        mk('div', { color: '#fff', fontWeight: '700', fontSize: '12px' }, shareUrl));
      referralBody.append(metrics, linkBox,
        referralButton('Copier mon lien', async () => {
          try {
            await navigator.clipboard.writeText(shareUrl);
            showToast('Lien de parrainage copié.');
          } catch (_) { showToast('Copiez le lien affiché ci-dessus.'); }
        }),
        mk('p', { color: '#aeb8c8', fontSize: '11px', lineHeight: '1.5' },
          'Les commissions sont enregistrées après confirmation d’un paiement SasPay. Les inscriptions seules ne génèrent pas de commission.')
      );
      referralBody.append(referralButton('Gérer mes retraits', async () => {
        referralBody.textContent = 'Chargement de vos retraits…';
        try {
          const response = await window.fetch(API_URL + '/api/referrals/payout');
          const payout = await response.json();
          if (!response.ok) throw new Error(payout.error || 'Chargement impossible.');
          referralBody.replaceChildren(
            mk('h3', { color:'#fff' }, 'Retraits de commissions'),
            referralMetric('Solde disponible', Number(payout.available_xof || 0).toLocaleString('fr-FR') + ' FCFA'),
            mk('p', { color:'#aeb8c8', fontSize:'12px', lineHeight:'1.5' }, 'Les retraits sont vérifiés puis versés manuellement par l’administration. Les moyens proposés dépendent de leur disponibilité dans votre pays.')
          );
          referralBody.append(referralButton(payout.methods?.length ? 'Modifier mon moyen de retrait' : 'Ajouter un moyen de retrait', async () => {
            const country = (window.prompt('Code pays ISO à 2 lettres (ex. BJ, CI, SN, FR, DZ) :', payout.methods?.[0]?.country_code || 'BJ') || '').trim().toUpperCase();
            if (!country) return;
            const choice = (window.prompt('Moyen : mobile_money, bank_transfer ou paypal', payout.methods?.[0]?.method || 'mobile_money') || '').trim();
            if (!['mobile_money','bank_transfer','paypal'].includes(choice)) { showToast('Moyen non reconnu.'); return; }
            const details = {};
            if (choice === 'mobile_money') {
              details.phone = window.prompt('Numéro de téléphone Mobile Money :', '') || '';
              details.operator = window.prompt('Opérateur Mobile Money :', '') || '';
              details.account_holder = window.prompt('Nom du titulaire :', '') || '';
            } else if (choice === 'bank_transfer') {
              details.account_holder = window.prompt('Nom du titulaire :', '') || '';
              details.bank_name = window.prompt('Nom de la banque :', '') || '';
              details.iban = window.prompt('IBAN (si disponible) :', '') || '';
              details.account_number = window.prompt('Numéro de compte (si nécessaire) :', '') || '';
              details.swift = window.prompt('Code SWIFT (si disponible) :', '') || '';
            } else {
              details.email = window.prompt('Adresse e-mail PayPal :', '') || '';
            }
            try {
              const saved = await window.fetch(API_URL + '/api/referrals/payout/method', {
                method:'POST', headers:{'Content-Type':'application/json'},
                body:JSON.stringify({country_code:country,method:choice,details})
              });
              const result = await saved.json();
              if (!saved.ok) throw new Error(result.error || 'Enregistrement impossible.');
              showToast('Moyen de retrait enregistré.');
              await openReferralPanel();
            } catch (error) { showToast(error.message); }
          }));
          referralBody.append(referralButton('Demander un retrait', async () => {
            const raw = window.prompt('Montant à retirer en FCFA :', String(payout.available_xof || ''));
            if (!raw) return;
            const amount_xof = Number(raw.replace(/[^0-9]/g, ''));
            try {
              const resultResponse = await window.fetch(API_URL + '/api/referrals/payout/withdraw', {
                method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({amount_xof})
              });
              const result = await resultResponse.json();
              if (!resultResponse.ok) throw new Error(result.error || 'Demande impossible.');
              showToast('Demande de retrait envoyée à l’administration.');
              await openReferralPanel();
            } catch (error) { showToast(error.message); }
          }));
          referralBody.append(mk('h4', { color:'#fff', margin:'18px 0 8px' }, 'Historique des demandes'));
          (payout.withdrawals || []).forEach(item => referralBody.append(
            mk('p', { color:'#dbe2ec', fontSize:'12px', padding:'8px 0', borderBottom:'1px solid #344052' },
              Number(item.amount_xof || 0).toLocaleString('fr-FR') + ' FCFA · ' + item.status + ' · ' + new Date(item.requested_at).toLocaleDateString('fr-FR'))
          ));
          referralBody.append(referralButton('Retour au tableau partenaire', openReferralPanel));
        } catch (error) { referralBody.textContent = error.message || 'Chargement impossible.'; }
      }));
      if (me && me.isAdmin) {
        referralBody.append(referralButton('Gérer les demandes de retrait', async () => {
          referralBody.textContent = 'Chargement des demandes…';
          try {
            const r = await window.fetch(API_URL + '/api/referrals/admin/withdrawals');
            const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Chargement impossible.');
            referralBody.replaceChildren(mk('h3',{color:'#fff'},'Demandes de retrait'));
            (d.withdrawals || []).forEach(item => {
              const snap = item.payout_method_snapshot || {};
              const line = mk('div',{padding:'12px 0',borderBottom:'1px solid #344052'});
              line.append(mk('strong',{color:'#fff'},Number(item.amount_xof||0).toLocaleString('fr-FR')+' FCFA · '+item.status),
                mk('p',{color:'#aeb8c8',fontSize:'11px',lineHeight:'1.5'},'Partenaire '+item.partner_user_id+' · '+(snap.method||'')+' · '+(snap.country_code||'')+' · '+JSON.stringify(snap.details||{})));
              if(item.status==='pending') line.append(
                referralButton('Approuver',async()=>{const x=await window.fetch(API_URL+'/api/referrals/admin/withdrawals/'+encodeURIComponent(item.id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'approved'})});const y=await x.json();if(!x.ok){showToast(y.error||'Erreur');return;}showToast('Demande approuvée.');await openReferralPanel();}),
                referralButton('Rejeter',async()=>{const admin_note=window.prompt('Motif du rejet :','')||'';const x=await window.fetch(API_URL+'/api/referrals/admin/withdrawals/'+encodeURIComponent(item.id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'rejected',admin_note})});const y=await x.json();if(!x.ok){showToast(y.error||'Erreur');return;}showToast('Demande rejetée.');await openReferralPanel();})
              );
              if(item.status==='approved') line.append(
                referralButton('Confirmer le versement effectué',async()=>{const payment_reference=window.prompt('Référence réelle du versement :','');if(!payment_reference)return;const x=await window.fetch(API_URL+'/api/referrals/admin/withdrawals/'+encodeURIComponent(item.id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'paid',payment_reference})});const y=await x.json();if(!x.ok){showToast(y.error||'Erreur');return;}showToast('Versement enregistré.');await openReferralPanel();})
              );
              referralBody.append(line);
            });
            referralBody.append(referralButton('Retour au tableau partenaire',openReferralPanel));
          } catch(error){referralBody.textContent=error.message||'Chargement impossible.';}
        }));
        referralBody.append(referralButton('Ouvrir les statistiques administrateur', async () => {
          referralBody.textContent = 'Chargement des statistiques globales…';
          try {
            const result = await window.fetch(API_URL + '/api/referrals/admin');
            const admin = await result.json();
            if (!result.ok) throw new Error(admin.error || 'Accès refusé.');
            referralBody.replaceChildren(
              mk('h3', { color: '#fff' }, 'Vue administrateur'),
              referralMetric('Partenaires', admin.partners.length),
              referralMetric('Inscriptions attribuées', admin.referrals.length),
              referralMetric('Commissions enregistrées', admin.commissions.length),
              mk('h4', { color: '#fff', margin: '18px 0 8px' }, 'Dernières commissions')
            );
            admin.commissions.slice(0, 20).forEach(item => {
              const line = mk('div', {
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                gap: '8px', padding: '10px 0', borderBottom: '1px solid #344052', flexWrap: 'wrap'
              });
              line.append(mk('span', { color: '#dbe2ec', fontSize: '12px' },
                Number(item.commission_xof || 0).toLocaleString('fr-FR') + ' FCFA · ' + item.status));
              const actions = mk('div', { display: 'flex', gap: '6px' });
              if (item.status === 'pending') actions.append(referralButton('Approuver', () => updateCommission(item.id, 'approved')));
              if (item.status === 'pending' || item.status === 'approved') actions.append(referralButton('Marquer payée', () => updateCommission(item.id, 'paid')));
              line.append(actions);
              referralBody.append(line);
            });
            referralBody.append(referralButton('Retour à mon tableau de bord', openReferralPanel));
          } catch (error) { referralBody.textContent = error.message; }
        }));
      }
    } catch (error) {
      referralBody.textContent = error.message || 'Impossible de charger votre espace partenaire.';
    }
  }

  // ===== Ajout automatique de la connexion aux appels du serveur =====
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : ((input && input.url) || '');
    const isApi = url.indexOf(API_URL + '/api/') === 0;
    const isMe = isApi && url.indexOf('/api/me') > 0;
    const isTranscribe = isApi && url.indexOf('/api/transcribe') > 0;
    const isGenerate = isApi && url.indexOf('/api/generate') > 0;
    const isTranslate = isApi && url.indexOf('/api/translate') > 0;
    const isSmartCut = isApi && url.indexOf('/api/video/remove-silence') > 0;
    const isFillerCut = isApi && url.indexOf('/api/video/remove-fillers') > 0;
    const isRepetitionTool = isApi && (url.indexOf('/api/video/analyze-repetitions') > 0 || url.indexOf('/api/video/apply-repetition-cuts') > 0);
    const isAudioEnhance = isApi && url.indexOf('/api/video/enhance-audio') > 0;
    const isMagicClips = isApi && (url.indexOf('/api/video/analyze-clips') > 0 || url.indexOf('/api/video/translate-clips') > 0 || url.indexOf('/api/video/render-clip') > 0);
    const isCreativeScript = isApi && url.indexOf('/api/creative/generate-script') > 0;
    const isVideoCompose = isApi && url.indexOf('/api/video/compose') > 0;
    const isVideoFinalize = isApi && url.indexOf('/api/video/finalize') > 0;
    const isCreativeBroll = isApi && url.indexOf('/api/creative/suggest-broll') > 0;
    const isSubtitleManager = isApi && url.indexOf('/api/subtitles/') > 0;
    const isReferralApi = isApi && url.indexOf('/api/referrals/') > 0 && url.indexOf('/api/referrals/click') < 0;

    if (!(isMe || isTranscribe || isGenerate || isTranslate || isSmartCut || isFillerCut || isRepetitionTool || isAudioEnhance || isMagicClips || isCreativeScript || isVideoCompose || isVideoFinalize || isCreativeBroll || isSubtitleManager || isReferralApi)) return origFetch(input, init);

    if (cfgPromise) await cfgPromise;
    if (!cfg.enabled) return origFetch(input, init);

    const token = await getToken();

    if (!token) {
      if (!isMe) openAuth('Connectez-vous pour utiliser cette fonction.');
      return new Response(
        JSON.stringify({ error: 'Connectez-vous pour utiliser cette fonction.', code: 'AUTH' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    init = Object.assign({}, init);
    const h = new Headers(init.headers || {});
    h.set('Authorization', 'Bearer ' + token);
    init.headers = h;

    if (isTranscribe && init.body instanceof FormData) {
      init.body.append('jobId', jobId);
      init.body.append('totalSeconds', String(Math.round(videoPreview.duration || 0)));
    }

    const res = await origFetch(input, init);

    if (res.status === 401 || res.status === 403) {
      res.clone().json().then(handleApiError).catch(() => {});
    } else if (res.ok && (isTranscribe || isGenerate || isTranslate || isSmartCut || isFillerCut || isRepetitionTool || isAudioEnhance || isMagicClips || isCreativeScript || isVideoCompose || isVideoFinalize || isCreativeBroll)) {
      setTimeout(refreshMe, 600);
    }

    return res;
  };

  // Le studio n'est visible qu'après authentification depuis la page de présentation.
  if (studioSection) studioSection.hidden = true;
  if (session && session.access_token) setPageMode('studio');

  // ===== Blocage avant le travail lourd : connexion et durée =====
  document.addEventListener('click', e => {
    const b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!b || !b.parentElement || !b.parentElement.classList.contains('controls-panel')) return;
    if (b.textContent.trim() !== 'Générer les sous-titres IA') return;

    if (!cfg.ready) {
      e.stopImmediatePropagation();
      e.preventDefault();
      showToast('Connexion au serveur en cours... réessayez dans quelques secondes.');
      return;
    }

    if (!cfg.enabled) return;

    if (!session) {
      e.stopImmediatePropagation();
      e.preventDefault();
      openAuth('Créez un compte gratuit ou connectez-vous pour générer des sous-titres.');
      return;
    }

    const dur = videoPreview.duration;
    if (me && isFinite(dur) && dur > me.maxSeconds + 5) {
      e.stopImmediatePropagation();
      e.preventDefault();
      offerUpgrade(
        'Cette vidéo dure ' + fmtSec(Math.round(dur)) + ', mais la formule ' + me.planName +
        ' autorise ' + fmtSec(me.maxSeconds) + ' maximum.'
      );
      return;
    }

    // Chaque génération compte pour une vidéo
    jobId = newJobId();
  }, true);

  // ===== Chargement de la configuration =====
  function loadConfig() {
    tries++;

    cfgPromise = (async () => {
      try {
        const res = await origFetch(API_URL + '/api/config', { cache: 'no-store' });
        const d = await res.json();

        if (d && d.enabled && d.url && d.anonKey) {
          cfg = { enabled: true, ready: true, url: d.url, key: d.anonKey };
        } else {
          cfg = { enabled: false, ready: true };
        }
      } catch (e) {
        if (tries < 4) {
          setTimeout(loadConfig, 20000);
        } else {
          cfg = { enabled: false, ready: true };
        }
        return;
      }

      renderBar();
      if (cfg.enabled) { trackReferralClick(); if (session) { refreshMe(); claimPendingReferral(); } }
    })();

    return cfgPromise;
  }

  renderBar();
  loadConfig();
  detectRecoveryLink();
})();

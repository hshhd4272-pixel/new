/* ============================================================
   AUTH.JS - Login and registration page logic
   ============================================================ */

'use strict';

import { loginUser, registerUser, resetPasswordForEmail } from './firebase.js';

const rememberEmailKey = window.ResumeIQ?.storageKeys?.rememberEmail || 'resumeiq_remember_email';
const legacyRememberEmailKey = window.ResumeIQ?.storageKeys?.legacyRememberEmail || 'cvlyze_remember_email';

function getPostAuthDestination() {
  return window.ResumeIQ?.getPostAuthRedirectUrl?.('upload.html') || 'upload.html';
}

function syncAuthPageLinks() {
  const nextTarget = window.ResumeIQ?.sanitizeRouteTarget?.(new URLSearchParams(window.location.search).get('next'));
  const loginHref = nextTarget ? `login.html?next=${encodeURIComponent(nextTarget)}` : 'login.html';
  const registerHref = nextTarget ? `register.html?next=${encodeURIComponent(nextTarget)}` : 'register.html';

  document.querySelectorAll('a[href="login.html"]').forEach((link) => {
    link.setAttribute('href', loginHref);
  });

  document.querySelectorAll('a[href="register.html"]').forEach((link) => {
    link.setAttribute('href', registerHref);
  });
}

function getAuthErrorMessage(err, fallbackMessage, context = 'generic') {
  const code = err?.code;

  switch (code) {
    case 'auth/user-not-found':
      if (context === 'password-reset') {
        return 'No account was found for that email address.';
      }
      return 'Invalid email or password. Please try again.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password. Please try again.';
    case 'auth/email-already-in-use':
      return 'This email is already in use.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection and try again.';
    case 'resumeiq/register-profile-rollback':
    case 'resumeiq/register-profile-partial':
    case 'resumeiq/register-display-name-partial':
    case 'resumeiq/profile/update-failed':
    case 'resumeiq/profile/update-partial':
    case 'resumeiq/profile/session-partial':
      return err.message;
    default:
      return err?.message || fallbackMessage;
  }
}

function getPasswordToggleIcon(isVisible) {
  return isVisible
    ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
    : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
}

function syncPasswordToggle(button, input) {
  if (!button || !input) return;

  const isVisible = input.type === 'text';
  button.innerHTML = getPasswordToggleIcon(isVisible);
  button.setAttribute('aria-label', isVisible ? 'Hide password' : 'Show password');
  button.setAttribute('title', isVisible ? 'Hide password' : 'Show password');
}

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function showError(el, message) {
  if (!el) return;
  el.textContent = message;
  el.className = 'alert alert-danger auth-error-alert';
  el.style.display = 'flex';
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearError(el) {
  if (!el) return;
  el.style.display = 'none';
  el.textContent = '';
}

function setLoading(btn, loading) {
  if (!btn) return;

  if (loading) {
    btn.disabled = true;
    btn.dataset.originalText = btn.innerHTML;
    btn.innerHTML = '<div class="spinner" style="width:16px;height:16px;border-color:rgba(255,255,255,0.3);border-top-color:#fff;"></div> Please wait...';
    return;
  }

  btn.disabled = false;
  btn.innerHTML = btn.dataset.originalText || 'Submit';
}

function initLoginForm() {
  const form = document.getElementById('loginForm');
  if (!form) return;

  const emailInput = document.getElementById('loginEmail');
  const passInput = document.getElementById('loginPassword');
  const rememberCheck = document.getElementById('loginRemember');
  const submitBtn = document.getElementById('loginSubmit');
  const errorAlert = document.getElementById('loginError');
  const togglePass = document.getElementById('togglePassword');

  const savedEmail = localStorage.getItem(rememberEmailKey) || localStorage.getItem(legacyRememberEmailKey);
  if (savedEmail) {
    emailInput.value = savedEmail;
    if (rememberCheck) rememberCheck.checked = true;
  }

  if (togglePass && passInput) {
    syncPasswordToggle(togglePass, passInput);
    togglePass.addEventListener('click', () => {
      passInput.type = passInput.type === 'password' ? 'text' : 'password';
      syncPasswordToggle(togglePass, passInput);
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(errorAlert);

    const email = emailInput.value.trim();
    const password = passInput.value;

    if (!validateEmail(email)) {
      showError(errorAlert, 'Please enter a valid email address.');
      emailInput.focus();
      return;
    }

    if (password.length < 6) {
      showError(errorAlert, 'Password must be at least 6 characters.');
      passInput.focus();
      return;
    }

    setLoading(submitBtn, true);
    if (window.ResumeIQ) window.ResumeIQ.suppressPublicRedirect = true;

    try {
      await loginUser(email, password);

      if (rememberCheck?.checked) {
        localStorage.setItem(rememberEmailKey, email);
        localStorage.removeItem(legacyRememberEmailKey);
      } else {
        localStorage.removeItem(rememberEmailKey);
        localStorage.removeItem(legacyRememberEmailKey);
      }

      window.ToastManager?.success('Logged in successfully!');
      setTimeout(() => { window.location.replace(getPostAuthDestination()); }, 500);
    } catch (err) {
      if (window.ResumeIQ) window.ResumeIQ.suppressPublicRedirect = false;
      setLoading(submitBtn, false);
      showError(errorAlert, getAuthErrorMessage(err, 'Invalid email or password. Please try again.', 'login'));
    }
  });

  const forgotLink = document.getElementById('forgotPassword');
  if (forgotLink) {
    forgotLink.addEventListener('click', async (e) => {
      e.preventDefault();

      const email = emailInput.value.trim();
      if (!validateEmail(email)) {
        showError(errorAlert, 'Enter your email address above to receive a reset link.');
        emailInput.focus();
        return;
      }

      clearError(errorAlert);

      try {
        await resetPasswordForEmail(email);
        window.ToastManager?.success('Password reset email sent. Check your inbox.');
      } catch (err) {
        showError(errorAlert, getAuthErrorMessage(err, 'Unable to send a password reset email right now.', 'password-reset'));
      }
    });
  }
}

function initRegisterForm() {
  const form = document.getElementById('registerForm');
  if (!form) return;

  const nameInput = document.getElementById('registerName');
  const emailInput = document.getElementById('registerEmail');
  const passInput = document.getElementById('registerPassword');
  const confInput = document.getElementById('registerConfirm');
  const submitBtn = document.getElementById('registerSubmit');
  const errorAlert = document.getElementById('registerError');

  [
    { buttonId: 'toggleRegPassword', input: passInput },
    { buttonId: 'toggleConfPassword', input: confInput },
  ].forEach(({ buttonId, input }) => {
    const btn = document.getElementById(buttonId);
    if (!btn || !input) return;

    syncPasswordToggle(btn, input);
    btn.addEventListener('click', () => {
      input.type = input.type === 'password' ? 'text' : 'password';
      syncPasswordToggle(btn, input);
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(errorAlert);

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const password = passInput.value;
    const confirm = confInput.value;

    if (name.length < 2) {
      showError(errorAlert, 'Please enter your full name.');
      nameInput.focus();
      return;
    }

    if (!validateEmail(email)) {
      showError(errorAlert, 'Please enter a valid email address.');
      emailInput.focus();
      return;
    }

    if (password.length < 6) {
      showError(errorAlert, 'Password must be at least 6 characters.');
      passInput.focus();
      return;
    }

    if (/^\d+$/.test(password)) {
      showError(errorAlert, 'Password must include at least one letter.');
      passInput.focus();
      return;
    }

    if (password !== confirm) {
      showError(errorAlert, 'Passwords do not match.');
      confInput.focus();
      return;
    }

    const termsCheck = document.getElementById('agreeTerms');
    if (termsCheck && !termsCheck.checked) {
      showError(errorAlert, 'You must agree to the Terms of Service to continue.');
      return;
    }

    setLoading(submitBtn, true);
    if (window.ResumeIQ) window.ResumeIQ.suppressPublicRedirect = true;

    try {
      const result = await registerUser(name, email, password);

      if (result?.warning) {
        window.ToastManager?.warning(result.warning.message, 5000);
        setTimeout(() => { window.location.replace('profile.html'); }, 800);
        return;
      }

      window.ToastManager?.success('Account created! Welcome to ResumeIQ.');
      setTimeout(() => { window.location.replace(getPostAuthDestination()); }, 600);
    } catch (err) {
      if (window.ResumeIQ) window.ResumeIQ.suppressPublicRedirect = false;
      setLoading(submitBtn, false);
      showError(errorAlert, getAuthErrorMessage(err, 'Registration failed. Please try again.', 'register'));
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  syncAuthPageLinks();
  initLoginForm();
  initRegisterForm();
});

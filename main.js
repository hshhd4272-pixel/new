/* ============================================================
   MAIN.JS — Shared utilities, navigation, components
   ============================================================ */

'use strict';

const STORAGE_KEYS = {
  analysisResults: 'resumeiq_results',
  analysisOwner: 'resumeiq_results_owner',
  pendingAnalysis: 'resumeiq_pending_analysis',
  pendingAnalysisOwner: 'resumeiq_pending_analysis_owner',
  rememberEmail: 'resumeiq_remember_email',
  legacyAnalysisResults: 'cvlyze_results',
  legacyAnalysisOwner: 'cvlyze_results_owner',
  legacyUploadIntent: 'cvlyze_upload',
  legacyRememberEmail: 'cvlyze_remember_email',
};

const currentPath = window.location.pathname.split('/').pop() || 'index.html';
const protectedPages = ['upload.html', 'report.html', 'loading.html', 'profile.html'];
const publicOnlyPages = ['login.html', 'register.html'];
const knownPages = [
  'index.html',
  'login.html',
  'register.html',
  'upload.html',
  'loading.html',
  'report.html',
  'profile.html',
];

function toSafeText(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function getCurrentRouteTarget() {
  return currentPath + window.location.search + window.location.hash;
}

function clearAnalysisSession() {
  [
    STORAGE_KEYS.analysisResults,
    STORAGE_KEYS.analysisOwner,
    STORAGE_KEYS.pendingAnalysis,
    STORAGE_KEYS.pendingAnalysisOwner,
    STORAGE_KEYS.legacyAnalysisResults,
    STORAGE_KEYS.legacyAnalysisOwner,
    STORAGE_KEYS.legacyUploadIntent,
  ].forEach((key) => sessionStorage.removeItem(key));
}

function clearPendingAnalysisSession() {
  [
    STORAGE_KEYS.pendingAnalysis,
    STORAGE_KEYS.pendingAnalysisOwner,
  ].forEach((key) => sessionStorage.removeItem(key));
}

function sanitizeRouteTarget(rawTarget) {
  if (!rawTarget || typeof rawTarget !== 'string') return null;

  const trimmed = rawTarget.trim();
  if (!trimmed || trimmed.startsWith('/') || trimmed.startsWith('#') || trimmed.includes('://') || trimmed.startsWith('//')) {
    return null;
  }

  const match = trimmed.match(/^([a-z0-9-]+\.html)([?#].*)?$/i);
  if (!match) return null;

  const page = match[1];
  if (!knownPages.includes(page)) return null;

  return page + (match[2] || '');
}

function getNextTargetFromLocation() {
  const params = new URLSearchParams(window.location.search);
  return sanitizeRouteTarget(params.get('next'));
}

function getLoginRedirectUrl(target) {
  const safeTarget = sanitizeRouteTarget(target) || getCurrentRouteTarget();
  return `login.html?next=${encodeURIComponent(safeTarget)}`;
}

function getPostAuthRedirectUrl(fallback = 'upload.html') {
  return getNextTargetFromLocation() || fallback;
}

function getAuthPageHref(page) {
  const nextTarget = getNextTargetFromLocation();
  return nextTarget ? `${page}?next=${encodeURIComponent(nextTarget)}` : page;
}

function getStoredAnalysisState(expectedUid) {
  const raw = sessionStorage.getItem(STORAGE_KEYS.analysisResults)
    || sessionStorage.getItem(STORAGE_KEYS.legacyAnalysisResults);

  if (!raw) return null;

  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') {
      clearAnalysisSession();
      return null;
    }

    const ownerUid = data.ownerUid
      || sessionStorage.getItem(STORAGE_KEYS.analysisOwner)
      || sessionStorage.getItem(STORAGE_KEYS.legacyAnalysisOwner)
      || null;

    if (expectedUid && ownerUid && ownerUid !== expectedUid) {
      clearAnalysisSession();
      return null;
    }

    return { data, ownerUid };
  } catch (error) {
    console.error('Failed to parse stored analysis session:', error);
    clearAnalysisSession();
    return null;
  }
}

function getPendingAnalysisState(expectedUid) {
  const raw = sessionStorage.getItem(STORAGE_KEYS.pendingAnalysis);

  if (!raw) return null;

  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') {
      clearPendingAnalysisSession();
      return null;
    }

    const ownerUid = data.ownerUid
      || sessionStorage.getItem(STORAGE_KEYS.pendingAnalysisOwner)
      || null;

    if (expectedUid && ownerUid && ownerUid !== expectedUid) {
      clearPendingAnalysisSession();
      return null;
    }

    return { data, ownerUid };
  } catch (error) {
    console.error('Failed to parse pending analysis session:', error);
    clearPendingAnalysisSession();
    return null;
  }
}

function setAnalysisSessionData(data, ownerUid) {
  const payload = {
    ...data,
    ownerUid: ownerUid || null,
  };

  sessionStorage.setItem(STORAGE_KEYS.analysisResults, JSON.stringify(payload));

  if (ownerUid) {
    sessionStorage.setItem(STORAGE_KEYS.analysisOwner, ownerUid);
  } else {
    sessionStorage.removeItem(STORAGE_KEYS.analysisOwner);
  }

  sessionStorage.removeItem(STORAGE_KEYS.legacyAnalysisResults);
  sessionStorage.removeItem(STORAGE_KEYS.legacyAnalysisOwner);
  sessionStorage.removeItem(STORAGE_KEYS.legacyUploadIntent);

  return payload;
}

function setPendingAnalysisSessionData(data, ownerUid) {
  const payload = {
    ...data,
    ownerUid: ownerUid || null,
  };

  sessionStorage.setItem(STORAGE_KEYS.pendingAnalysis, JSON.stringify(payload));

  if (ownerUid) {
    sessionStorage.setItem(STORAGE_KEYS.pendingAnalysisOwner, ownerUid);
  } else {
    sessionStorage.removeItem(STORAGE_KEYS.pendingAnalysisOwner);
  }

  return payload;
}

window.ResumeIQ = {
  storageKeys: STORAGE_KEYS,
  clearAnalysisSession,
  clearPendingAnalysisSession,
  getStoredAnalysisState,
  getPendingAnalysisState,
  setAnalysisSessionData,
  setPendingAnalysisSessionData,
  getLoginRedirectUrl,
  getPostAuthRedirectUrl,
  getAuthPageHref,
  sanitizeRouteTarget,
  suppressPublicRedirect: false,
};

window.isAuthResolved = false;
window.isLoggedIn = false;
window.currentUser = null;

let resolveAuthReady;
window.authReadyPromise = new Promise((resolve) => {
  resolveAuthReady = resolve;
});

function finishAuthResolution() {
  if (!window.isAuthResolved) {
    window.isAuthResolved = true;
    if (typeof resolveAuthReady === 'function') {
      resolveAuthReady();
      resolveAuthReady = null;
    }
  }

  if (protectedPages.includes(currentPath) && document.body) {
    document.body.style.visibility = '';
  }
}

if (protectedPages.includes(currentPath) && document.body) {
  document.body.style.visibility = 'hidden';
}

/* ─── NAV ACTIVE LINK ────────────────────────────────────── */
/* ─── MOBILE MENU ────────────────────────────────────────── */
function initMobileMenu() {
  const toggle = document.getElementById('navToggle');
  const mobileMenu = document.getElementById('navMobileMenu');
  if (!toggle || !mobileMenu) return;

  toggle.addEventListener('click', () => {
    const isOpen = mobileMenu.classList.toggle('open');
    toggle.setAttribute('aria-expanded', isOpen);
  });

  // Close on outside click
  if (window.ResumeIQ?.mobileMenuDocumentClickHandler) {
    document.removeEventListener('click', window.ResumeIQ.mobileMenuDocumentClickHandler);
  }

  window.ResumeIQ.mobileMenuDocumentClickHandler = (e) => {
    if (!toggle.contains(e.target) && !mobileMenu.contains(e.target)) {
      mobileMenu.classList.remove('open');
    }
  };

  document.addEventListener('click', window.ResumeIQ.mobileMenuDocumentClickHandler);
}

/* ─── TOAST NOTIFICATIONS ────────────────────────────────── */
const ToastManager = {
  container: null,

  init() {
    this.container = document.getElementById('toastContainer');
    if (!this.container) {
      this.container = document.createElement('div');
      this.container.id = 'toastContainer';
      this.container.className = 'toast-container';
      document.body.appendChild(this.container);
    }
  },

  show(message, type = 'default', duration = 3500) {
    if (!this.container) this.init();

    const icons = {
      success: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>`,
      error:   `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
      default: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/></svg>`,
    };

    const toast = document.createElement('div');
    toast.className = `toast${type !== 'default' ? ` toast-${type}` : ''}`;
    toast.insertAdjacentHTML('afterbegin', icons[type] || icons.default);

    const label = document.createElement('span');
    label.textContent = toSafeText(message);
    toast.appendChild(label);

    this.container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },

  success(msg, dur) { this.show(msg, 'success', dur); },
  warning(msg, dur) { this.show(msg, 'default', dur); },
  error(msg, dur)   { this.show(msg, 'error', dur); },
};

/* ─── MODAL MANAGER ──────────────────────────────────────── */
/* ─── TABS ───────────────────────────────────────────────── */
/* ─── SIDEBAR NAV ────────────────────────────────────────── */
/* ─── SCORE RING RENDERER ────────────────────────────────── */
/* ─── PROGRESS BAR ANIMATION ─────────────────────────────── */
/* ─── UTILS ──────────────────────────────────────────────── */
const Utils = {
  formatDate(dateStr) {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  },

  formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  },

  truncate(str, len = 30) {
    return str.length > len ? str.slice(0, len) + '…' : str;
  },

  getScoreColor(score) {
    if (score >= 75) return 'var(--color-success)';
    if (score >= 50) return 'var(--color-warning)';
    return 'var(--color-danger)';
  },

  getScorePillClass(score) {
    if (score >= 75) return 'score-pill-high';
    if (score >= 50) return 'score-pill-med';
    return 'score-pill-low';
  },

  debounce(fn, delay = 300) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  },
};

/* ─── AUTHENTICATION & ROUTE PROTECTION ───────────────────── */
window.handleLogout = async () => {
  try {
    const { logoutUser } = await import('./firebase.js');
    await logoutUser();
    clearAnalysisSession();
    window.location.replace('login.html');
  } catch (err) {
    console.error('Logout failed:', err);
  }
};

let _hasInitialAuthResolved = false;

import('./firebase.js').then(({ observeAuthState, getUserProfile }) => {
  observeAuthState(async (user) => {
    _hasInitialAuthResolved = true;

    if (user) {
      window.isLoggedIn = true;
      
      let dbName = null;
      try {
        const profile = await getUserProfile(user.uid);
        if (profile && profile.fullName) {
          dbName = profile.fullName;
        }
      } catch(e) { 
        console.warn("Error fetching profile", e); 
      }

      const rawName = dbName || user.displayName || user.email.split('@')[0];
      const parts = rawName.trim().split(' ');
      const initials = parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : rawName.substring(0, 2).toUpperCase();
      
      window.currentUser = {
        uid: user.uid,
        name: rawName,
        email: user.email,
        initials: initials
      };

      const storedAnalysis = getStoredAnalysisState(user.uid);
      if (storedAnalysis && !storedAnalysis.ownerUid) {
        clearAnalysisSession();
      }
    } else {
      window.isLoggedIn = false;
      window.currentUser = null;
      clearAnalysisSession();
    }

    // Protection logic
    if (protectedPages.includes(currentPath) && !window.isLoggedIn) {
      window.location.replace(getLoginRedirectUrl(getCurrentRouteTarget()));
      return;
    }

    if (publicOnlyPages.includes(currentPath) && window.isLoggedIn && !window.ResumeIQ?.suppressPublicRedirect) {
      window.location.replace(getPostAuthRedirectUrl('upload.html'));
      return;
    }

    // Trigger UI updates now that we know state
    if (window.renderNav) window.renderNav(currentPath);
    if (window.renderCtaSection) window.renderCtaSection();

    finishAuthResolution();

    if (currentPath === 'profile.html' && typeof window.initProfileState === 'function') {
      window.initProfileState();
    }
  });
}).catch((error) => {
  console.error('Failed to initialize Firebase auth state:', error);

  window.isLoggedIn = false;
  window.currentUser = null;
  clearAnalysisSession();
  _hasInitialAuthResolved = true;

  if (protectedPages.includes(currentPath)) {
    window.location.replace(getLoginRedirectUrl(getCurrentRouteTarget()));
    return;
  }

  if (window.renderNav) window.renderNav(currentPath);
  finishAuthResolution();
});

/* ─── NAV RENDER ─────────────────────────────────────────── */
function renderNav(activePageId) {
  const nav = document.getElementById('mainNav');
  if (!nav) return;

  // Keep the public home nav neutral until Firebase finishes hydrating persisted auth.
  const isHomeAuthPending = currentPath === 'index.html' && !_hasInitialAuthResolved;

  // Define nav links globally
  const loggedOutLinks = [
    { href: 'index.html', id: 'index.html', label: 'Home' },
    { href: 'index.html#features', id: 'features', label: 'Features' },
    { href: 'index.html#how-it-works', id: 'how-it-works', label: 'How it Works' }
  ];

  const loggedInLinks = [
    { href: 'index.html', id: 'index.html', label: 'Home' },
    { href: 'upload.html', id: 'upload.html', label: 'Upload CV' }
  ];

  const pendingLinks = [
    { href: 'index.html', id: 'index.html', label: 'Home' },
    { href: 'upload.html', id: 'upload.html', label: 'Upload CV' }
  ];

  const currentLinks = isHomeAuthPending
    ? pendingLinks
    : (window.isLoggedIn ? loggedInLinks : loggedOutLinks);

  const currentUserName = toSafeText(window.currentUser?.name || '').trim();
  const currentUserInitials = toSafeText(window.currentUser?.initials || '').trim() || 'U';
  const currentUserFirstName = (() => {
    const firstName = currentUserName.split(/\s+/).filter(Boolean)[0] || 'Account';
    return firstName.length > 12 ? `${firstName.substring(0, 10)}...` : firstName;
  })();

  const desktopAuthMarkup = isHomeAuthPending
    ? `<div aria-hidden="true" style="width:172px; height:42px; flex-shrink:0;"></div>`
    : (window.isLoggedIn && window.currentUser ? `
            <div class="nav-user" style="position:relative; display:flex; align-items:center;">
              <button id="userDropdownBtn" class="nav-avatar-btn nav-user-trigger" title="Open User Menu">
                <div class="nav-avatar" id="navUserAvatar"></div>
                <span class="nav-user-name" id="navUserName"></span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-left:2px; opacity:0.7;"><polyline points="6 9 12 15 18 9"></polyline></svg>
              </button>
              
              <div id="userDropdownMenu" class="nav-user-menu">
                <a href="profile.html" class="nav-user-menu-link">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                  Profile
                </a>
                <div class="nav-user-menu-divider"></div>
                <button type="button" id="navDesktopLogout" class="nav-user-menu-btn nav-user-menu-btn-danger">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                  Log out
                </button>
              </div>
            </div>
          ` : `
            <a href="${getAuthPageHref('login.html')}" class="btn btn-ghost">Log in</a>
            <a href="${getAuthPageHref('register.html')}" class="btn btn-primary" style="box-shadow: 0 4px 14px 0 rgba(79, 70, 229, 0.39);">Get Started</a>
          `);

  const mobileAuthMarkup = isHomeAuthPending
    ? ''
    : (window.isLoggedIn && window.currentUser ? `
          <div class="nav-mobile-divider"></div>
          <a href="profile.html" class="nav-mobile-link">Account Settings</a>
          <button type="button" id="navMobileLogout" class="nav-mobile-link nav-mobile-link-danger">Log out</button>
        ` : `
          <div class="nav-mobile-divider"></div>
          <a href="${getAuthPageHref('login.html')}" class="nav-mobile-link">Log in</a>
          <a href="${getAuthPageHref('register.html')}" class="nav-mobile-link" style="color:var(--color-accent); font-weight:600;">Create free account</a>
        `);

  // Process links into HTML
  const renderDesktopLinks = () => currentLinks.map(p => `
    <a href="${p.href}" class="${activePageId === p.id ? 'active' : ''}">${p.label}</a>
  `).join('');

  const renderMobileLinks = () => currentLinks.map(p => `
    <a href="${p.href}" class="nav-mobile-link ${activePageId === p.id ? 'active' : ''}">${p.label}</a>
  `).join('');

  // Assemble Main Navbar
  nav.innerHTML = `
    <nav class="nav">
      <div class="nav-inner">
        <a href="index.html" class="nav-brand">
          <div class="nav-logo-icon">
            <img src="assets/cv.png" alt="ResumeIQ logo">
          </div>
          ResumeIQ
        </a>

        <div class="nav-links">
          ${renderDesktopLinks()}
        </div>

        <div class="nav-actions">
          ${desktopAuthMarkup}

          <button class="nav-toggle" id="navToggle" aria-label="Toggle navigation menu">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
              <line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>
            </svg>
          </button>
        </div>
      </div>

      <!-- Mobile Dropdown -->
      <div class="nav-mobile-menu" id="navMobileMenu">
        ${renderMobileLinks()}
        ${mobileAuthMarkup}
      </div>
    </nav>
  `;

  const avatarEl = document.getElementById('navUserAvatar');
  if (avatarEl) avatarEl.textContent = currentUserInitials;

  const userNameEl = document.getElementById('navUserName');
  if (userNameEl) userNameEl.textContent = currentUserFirstName;

  const desktopLogoutBtn = document.getElementById('navDesktopLogout');
  if (desktopLogoutBtn) {
    desktopLogoutBtn.addEventListener('click', () => window.handleLogout());
  }

  const mobileLogoutBtn = document.getElementById('navMobileLogout');
  if (mobileLogoutBtn) {
    mobileLogoutBtn.addEventListener('click', () => window.handleLogout());
  }

  // Handle desktop dropdown
  const dropdownBtn = document.getElementById('userDropdownBtn');
  const dropdownMenu = document.getElementById('userDropdownMenu');
  if (dropdownBtn && dropdownMenu) {
    dropdownBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdownMenu.classList.toggle('open');
      dropdownBtn.classList.toggle('active', dropdownMenu.classList.contains('open'));
    });

    if (window.ResumeIQ?.navDropdownDocumentClickHandler) {
      document.removeEventListener('click', window.ResumeIQ.navDropdownDocumentClickHandler);
    }

    window.ResumeIQ.navDropdownDocumentClickHandler = (e) => {
      if (!dropdownMenu.contains(e.target) && !dropdownBtn.contains(e.target)) {
        dropdownMenu.classList.remove('open');
        dropdownBtn.classList.remove('active');
      }
    };

    document.addEventListener('click', window.ResumeIQ.navDropdownDocumentClickHandler);
  }

  // Re-bind mobile menu toggle
  initMobileMenu();
}

/* ─── CTA RENDER ─────────────────────────────────────────── */
function renderCtaSection() {
  const ctaActions = document.getElementById('ctaActions');
  if (!ctaActions) return;

  if (window.isLoggedIn) {
    ctaActions.innerHTML = `
      <a href="upload.html" class="btn btn-cta-primary">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
        Analyze Your CV
      </a>
    `;
  } else {
    ctaActions.innerHTML = `
      <a href="upload.html" class="btn btn-cta-primary">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
        Get Started Free
      </a>
      <a href="register.html" class="btn btn-cta-secondary">Create Account</a>
    `;
  }
  // Reveal after rendering
  setTimeout(() => { ctaActions.style.opacity = '1'; }, 10);
}

/* ─── INIT ───────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  initMobileMenu();
  ToastManager.init();
});

// Expose globally
window.ToastManager = ToastManager;
window.Utils = Utils;
window.renderNav = renderNav;
window.renderCtaSection = renderCtaSection;

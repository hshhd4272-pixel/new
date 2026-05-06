/* ============================================================
   LANDING.JS - Landing page interactions
   ============================================================ */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  if (window.renderNav) window.renderNav('index.html');

  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    reveals.forEach((el) => observer.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('revealed'));
  }

  function animateCounters() {
    document.querySelectorAll('[data-count]').forEach((el) => {
      const target = parseInt(el.dataset.count, 10);
      const hasExplicitSuffix = Object.prototype.hasOwnProperty.call(el.dataset, 'suffix');
      const suffix = hasExplicitSuffix ? el.dataset.suffix : '';
      const duration = 1800;
      const startTime = performance.now();

      function update(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(eased * target);
        const trailing = hasExplicitSuffix
          ? suffix
          : (target > 0 ? '+' : '');

        el.textContent = current.toLocaleString() + trailing;
        if (progress < 1) requestAnimationFrame(update);
      }

      requestAnimationFrame(update);
    });
  }

  async function loadLiveUsageStats() {
    const totalAnalysisEls = document.querySelectorAll('[data-stat="totalAnalyses"]');
    if (!totalAnalysisEls.length) return;

    try {
      const { getAppUsageStats } = await import('./firebase.js');
      const stats = await getAppUsageStats();
      const totalAnalyses = Number.isFinite(Number(stats?.totalAnalyses))
        ? Math.max(0, Math.round(Number(stats.totalAnalyses)))
        : null;

      if (totalAnalyses === null) return;

      totalAnalysisEls.forEach((el) => {
        el.dataset.count = String(totalAnalyses);
        el.textContent = '0';
      });
    } catch (error) {
      console.warn('Unable to load live ResumeIQ usage stats:', error);
    }
  }

  const statsObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        animateCounters();
        statsObserver.disconnect();
      }
    });
  }, { threshold: 0.25 });

  const heroStats = document.querySelector('.hero-stats');
  loadLiveUsageStats().finally(() => {
    if (heroStats) statsObserver.observe(heroStats);
  });

  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const id = link.getAttribute('href').slice(1);
      const target = document.getElementById(id);
      if (!target) return;

      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
});

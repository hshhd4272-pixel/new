/* ============================================================
   REPORT.JS - ResumeIQ report rendering
   ============================================================ */

'use strict';

function safeText(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function createElement(tag, options = {}) {
  const el = document.createElement(tag);

  if (options.className) el.className = options.className;
  if (options.text !== undefined) el.textContent = safeText(options.text);

  if (options.attrs) {
    Object.entries(options.attrs).forEach(([key, value]) => {
      if (value !== null && value !== undefined) {
        el.setAttribute(key, String(value));
      }
    });
  }

  return el;
}

function appendTrustedMarkup(container, markup) {
  container.insertAdjacentHTML('beforeend', markup.trim());
  return container.lastElementChild;
}

const ReportPage = {
  data: null,

  async init() {
    if (window.authReadyPromise) {
      await window.authReadyPromise;
    }

    if (!window.isLoggedIn || !window.currentUser?.uid) {
      return;
    }

    if (!this.loadData()) return;
    this.renderHeader();
    this.renderDashboard();
  },

  loadData() {
    const storedState = window.ResumeIQ?.getStoredAnalysisState?.(window.currentUser?.uid);
    if (storedState?.data) {
      this.data = storedState.data;
      return true;
    }

    window.location.replace('upload.html');
    return false;
  },

  renderHeader() {
    const filenameEl = document.getElementById('reportFilename');
    if (filenameEl) filenameEl.textContent = safeText(this.data.filename, 'Your CV');

    const subtitleEl = document.getElementById('reportSubtitle');
    if (!subtitleEl) return;

    const dateStr = window.Utils?.formatDate(this.data.analyzedAt) || 'Just now';
    const roleText = safeText(this.data.role, 'Not specified');

    subtitleEl.replaceChildren();

    const roleLabel = createElement('strong', { text: 'Role:' });
    const dateLabel = createElement('strong', { text: 'Date:' });

    subtitleEl.append(
      roleLabel,
      document.createTextNode(` ${roleText}`),
      document.createTextNode(' | '),
      dateLabel,
      document.createTextNode(` ${dateStr}`)
    );
  },

  getStatusMeta(score) {
    if (score >= 80) {
      return {
        tone: 'excellent',
        label: 'Excellent',
        title: 'Your CV is in strong shape',
        description: 'The structure is solid and the content is already doing a lot of the right things.',
      };
    }

    if (score >= 60) {
      return {
        tone: 'good',
        label: 'Good',
        title: 'You have a strong base to build on',
        description: 'A few targeted improvements could make the CV much easier to scan and stronger for role matching.',
      };
    }

    return {
      tone: 'needs-work',
      label: 'Needs Work',
      title: 'There are important issues to fix first',
      description: 'Start with the missing sections and highest-priority recommendations before sending this resume out.',
    };
  },

  createFeedbackList(items, type, emptyText) {
    const wrapper = createElement('div', { className: 'fb-list' });
    const safeItems = Array.isArray(items) ? items.filter(Boolean) : [];

    if (!safeItems.length) {
      wrapper.appendChild(createElement('p', { className: 'report-empty-copy', text: emptyText }));
      return wrapper;
    }

    const icons = {
      success: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>',
      danger: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>',
      info: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>',
    };

    safeItems.forEach((text) => {
      const item = createElement('div', { className: 'fb-item' });
      const iconWrap = createElement('div', { className: `fb-icon ${type}` });
      appendTrustedMarkup(iconWrap, icons[type] || icons.info);
      item.appendChild(iconWrap);
      item.appendChild(createElement('div', { className: 'fb-text', text }));
      wrapper.appendChild(item);
    });

    return wrapper;
  },

  createPriorityList(items) {
    const wrapper = createElement('div', { className: 'report-priority-list' });
    const safeItems = Array.isArray(items) ? items.filter(Boolean) : [];

    if (!safeItems.length) {
      wrapper.appendChild(createElement('p', { className: 'report-empty-copy', text: 'No high-priority items right now.' }));
      return wrapper;
    }

    safeItems.forEach((text) => {
      const item = createElement('div', { className: 'report-priority-item info' });
      item.appendChild(createElement('span', { className: 'report-priority-dot' }));
      item.appendChild(createElement('p', { text }));
      wrapper.appendChild(item);
    });

    return wrapper;
  },

  createChecklist(sections) {
    const checklistGrid = createElement('div', { className: 'checklist-grid' });
    const checklistItems = [
      { key: 'contact', label: 'Contact Information' },
      { key: 'summary', label: 'Professional Summary' },
      { key: 'experience', label: 'Work Experience' },
      { key: 'education', label: 'Education Details' },
      { key: 'skills', label: 'Technical Skills' },
      { key: 'projects', label: 'Projects' },
    ];

    checklistItems.forEach((item) => {
      const passed = Boolean(sections?.[item.key]);
      const row = createElement('div', { className: `check-item ${passed ? 'is-pass' : 'is-fail'}` });
      const icon = createElement('div', { className: `check-icon ${passed ? 'pass' : 'fail'}` });

      appendTrustedMarkup(
        icon,
        passed
          ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><polyline points="20 6 9 17 4 12"></polyline></svg>'
          : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>'
      );

      const copy = createElement('div', { className: 'check-item-copy' });
      copy.appendChild(createElement('div', { className: 'check-label', text: item.label }));
      copy.appendChild(createElement('div', { className: 'check-sub', text: passed ? 'Detected' : 'Missing or weak' }));

      row.append(icon, copy);
      checklistGrid.appendChild(row);
    });

    return checklistGrid;
  },

  createSectionCard(title, subtitle) {
    const section = createElement('section', { className: 'rv-card' });
    const header = createElement('div', { className: 'rv-card-header report-card-header' });
    const copy = createElement('div');
    copy.appendChild(createElement('h3', { text: title }));
    copy.appendChild(createElement('p', { text: subtitle }));
    header.appendChild(copy);

    const body = createElement('div', { className: 'rv-card-body' });
    section.append(header, body);

    return { section, body };
  },

  createScoreBreakdown(scoreBreakdown) {
    const wrapper = createElement('section', { className: 'rv-card report-breakdown-card' });
    const header = createElement('div', { className: 'rv-card-header report-card-header' });
    const copy = createElement('div');
    copy.appendChild(createElement('h3', { text: 'Score breakdown' }));
    copy.appendChild(createElement('p', { text: 'Every point in the overall score comes from these rule-based checks.' }));
    header.appendChild(copy);
    wrapper.appendChild(header);

    const body = createElement('div', { className: 'rv-card-body' });
    const grid = createElement('div', { className: 'report-breakdown-grid' });

    Object.values(scoreBreakdown || {}).forEach((item) => {
      const isPenalty = Number(item?.score) < 0;
      const card = createElement('div', { className: `report-breakdown-item${isPenalty ? ' is-penalty' : ''}` });
      const top = createElement('div', { className: 'report-breakdown-top' });
      top.appendChild(createElement('span', { className: 'report-breakdown-label', text: item?.label || 'Score item' }));

      const scoreText = isPenalty
        ? `${item.score}`
        : `${item?.score ?? 0} / ${item?.max ?? 0}`;

      top.appendChild(createElement('strong', { className: 'report-breakdown-score', text: scoreText }));
      card.appendChild(top);
      card.appendChild(createElement('p', { className: 'report-breakdown-detail', text: item?.detail || '' }));
      grid.appendChild(card);
    });

    body.appendChild(grid);
    wrapper.appendChild(body);
    return wrapper;
  },

  renderDashboard() {
    const dash = document.getElementById('reviewerDashboard');
    if (!dash) return;

    dash.replaceChildren();

    if (this.data.extractionFailed) {
      const shell = createElement('div', { className: 'report-empty-shell danger' });
      const icon = createElement('div', { className: 'report-empty-icon' });
      appendTrustedMarkup(icon, '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>');
      shell.appendChild(icon);
      shell.appendChild(createElement('h2', { text: 'Extraction failed' }));
      shell.appendChild(createElement('p', { text: 'We could not properly read your CV. Please upload a clear, text-based PDF or DOCX resume and try again.' }));
      shell.appendChild(createElement('a', { className: 'btn btn-primary', text: 'Try Again', attrs: { href: 'upload.html' } }));
      dash.appendChild(shell);
      return;
    }

    const score = Number.isFinite(Number(this.data.overallScore)) ? Number(this.data.overallScore) : 0;
    const status = this.getStatusMeta(score);
    const strengths = Array.isArray(this.data.strengths) ? this.data.strengths : [];
    const weaknesses = Array.isArray(this.data.weaknesses) ? this.data.weaknesses : [];
    const suggestions = Array.isArray(this.data.suggestions) ? this.data.suggestions : [];
    const warnings = Array.isArray(this.data.warnings) ? this.data.warnings : [];
    const sections = this.data.sections || {};
    const scoreBreakdown = this.data.scoreBreakdown || {};

    if (warnings.length > 0) {
      const banner = createElement('div', { className: 'danger-banner' });
      const icon = createElement('div', { className: 'danger-banner-icon' });
      appendTrustedMarkup(icon, '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><circle cx="12" cy="17" r="1.5" fill="currentColor"></circle></svg>');
      banner.appendChild(icon);

      const content = createElement('div', { className: 'danger-banner-content' });
      content.appendChild(createElement('h4', { text: 'Critical issues detected' }));
      const list = createElement('ul');
      warnings.forEach((warning) => {
        const item = createElement('li', { text: warning });
        list.appendChild(item);
      });
      content.appendChild(list);
      banner.appendChild(content);
      dash.appendChild(banner);
    }

    const heroGrid = createElement('div', { className: 'report-hero-grid' });

    const scoreCard = createElement('section', { className: `rv-card report-score-card ${status.tone}` });
    const scoreHead = createElement('div', { className: 'report-score-head' });
    scoreHead.appendChild(createElement('span', { className: 'report-score-kicker', text: 'Overall result' }));
    scoreHead.appendChild(createElement('span', { className: `report-status-pill ${status.tone}`, text: status.label }));
    scoreCard.appendChild(scoreHead);

    const ring = createElement('div', {
      className: 'report-score-ring',
      attrs: { style: `--score-pct:${score};` },
    });
    ring.appendChild(createElement('span', { text: score }));
    ring.appendChild(createElement('small', { text: '/100' }));
    scoreCard.appendChild(ring);
    scoreCard.appendChild(createElement('h2', { className: 'report-score-title', text: status.title }));
    scoreCard.appendChild(createElement('p', { className: 'report-score-desc', text: status.description }));

    const summaryCard = createElement('section', { className: 'rv-card report-summary-card' });
    const summaryHeader = createElement('div', { className: 'rv-card-header report-card-header' });
    const summaryHeaderCopy = createElement('div');
    summaryHeaderCopy.appendChild(createElement('h3', { text: 'At a glance' }));
    summaryHeaderCopy.appendChild(createElement('p', { text: 'What matters most in this review' }));
    summaryHeader.appendChild(summaryHeaderCopy);
    summaryCard.appendChild(summaryHeader);

    const summaryBody = createElement('div', { className: 'rv-card-body' });
    const summaryGrid = createElement('div', { className: 'report-summary-grid' });

    [
      { label: 'Top strengths', value: strengths.length, text: strengths[0] || 'No strengths listed yet.' },
      { label: 'Main gaps', value: weaknesses.length, text: weaknesses[0] || 'No critical weak areas listed yet.' },
      { label: 'Next actions', value: suggestions.length, text: suggestions[0] || 'No action items listed yet.' },
    ].forEach((item) => {
      const stat = createElement('div', { className: 'report-summary-stat' });
      stat.appendChild(createElement('span', { className: 'report-summary-label', text: item.label }));
      stat.appendChild(createElement('strong', { text: item.value }));
      stat.appendChild(createElement('p', { text: item.text }));
      summaryGrid.appendChild(stat);
    });

    summaryBody.appendChild(summaryGrid);
    const focusStrip = createElement('div', { className: 'report-focus-strip' });
    suggestions.slice(0, 3).forEach((item) => {
      focusStrip.appendChild(createElement('span', { className: 'report-focus-pill', text: item }));
    });
    summaryBody.appendChild(focusStrip);
    summaryCard.appendChild(summaryBody);

    heroGrid.append(scoreCard, summaryCard);
    dash.appendChild(heroGrid);
    dash.appendChild(this.createScoreBreakdown(scoreBreakdown));

    const mainGrid = createElement('div', { className: 'report-main-grid' });

    const checklistCard = this.createSectionCard('Structural checklist', 'Sections detected in the current CV');
    checklistCard.body.appendChild(this.createChecklist(sections));
    mainGrid.appendChild(checklistCard.section);

    const priorityCard = this.createSectionCard('What to fix first', 'Prioritize these improvements before your next upload');
    priorityCard.body.appendChild(this.createPriorityList(suggestions.slice(0, 4)));
    mainGrid.appendChild(priorityCard.section);

    dash.appendChild(mainGrid);

    const feedbackGrid = createElement('div', { className: 'feedback-grid report-feedback-grid' });

    const strengthsCard = this.createSectionCard('Top strengths', 'Keep these signals visible in the next version');
    strengthsCard.body.appendChild(this.createFeedbackList(strengths, 'success', 'None right now.'));
    feedbackGrid.appendChild(strengthsCard.section);

    const weaknessesCard = this.createSectionCard('Main weaknesses', 'These areas are reducing clarity or role fit');
    weaknessesCard.body.appendChild(this.createFeedbackList(weaknesses, 'danger', 'None right now.'));
    feedbackGrid.appendChild(weaknessesCard.section);

    dash.appendChild(feedbackGrid);

    const suggestionsCard = createElement('section', { className: 'rv-card report-suggestions-card' });
    const suggestionsHeader = createElement('div', { className: 'rv-card-header report-card-header' });
    const suggestionsCopy = createElement('div');
    suggestionsCopy.appendChild(createElement('h3', { text: 'Actionable suggestions' }));
    suggestionsCopy.appendChild(createElement('p', { text: 'Concrete improvements to apply before your next application' }));
    suggestionsHeader.appendChild(suggestionsCopy);
    suggestionsCard.appendChild(suggestionsHeader);

    const suggestionsBody = createElement('div', { className: 'rv-card-body' });
    suggestionsBody.appendChild(this.createFeedbackList(suggestions, 'info', 'No action items listed yet.'));
    suggestionsCard.appendChild(suggestionsBody);
    dash.appendChild(suggestionsCard);
  },
};

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('printReportBtn')?.addEventListener('click', () => window.print());
  ReportPage.init();
});

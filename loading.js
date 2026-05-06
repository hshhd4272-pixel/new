/* ============================================================
   LOADING.JS - Analysis progress orchestration
   ============================================================ */

'use strict';

function safeText(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

const LoadingPage = {
  steps: [
    {
      id: 'step-prepare',
      title: 'Confirming review settings',
      desc: 'Checking your selected role, session, and uploaded resume data',
      duration: 850,
      action: 'prepare',
    },
    {
      id: 'step-structure',
      title: 'Checking CV structure',
      desc: 'Reviewing contact details and core resume sections',
      duration: 1200,
      action: 'analyze',
    },
    {
      id: 'step-keywords',
      title: 'Matching role keywords',
      desc: 'Comparing your resume against the selected role profile',
      duration: 1000,
    },
    {
      id: 'step-content',
      title: 'Scoring content quality',
      desc: 'Looking for quantified impact, summary quality, and skill coverage',
      duration: 1000,
    },
    {
      id: 'step-build',
      title: 'Building your report',
      desc: 'Organizing strengths, gaps, and next-step recommendations',
      duration: 900,
    },
    {
      id: 'step-save',
      title: 'Saving this session',
      desc: 'Preparing the final report page and updating usage counts',
      duration: 850,
      action: 'persist',
    },
  ],

  analysisResult: null,
  pendingData: null,

  async init() {
    if (window.authReadyPromise) {
      await window.authReadyPromise;
    }

    if (!window.isLoggedIn || !window.currentUser?.uid) {
      return;
    }

    this.shellEl = document.querySelector('.loading-shell');
    this.ringFill = document.getElementById('loadingRingFill');
    this.ringPct = document.getElementById('loadingPct');
    this.statusTitle = document.getElementById('loadingStatusTitle');
    this.statusDesc = document.getElementById('loadingStatusDesc');
    this.stepsList = document.getElementById('loadingSteps');
    this.filenameEl = document.getElementById('loadingFilename');
    this.tipEl = document.getElementById('loadingTip');

    if (!this.loadUploadData()) return;

    this.renderSteps();
    this.rotateTips();

    try {
      await this.startProgress();
    } catch (error) {
      console.error('[ResumeIQ] Loading flow failed:', error);
      this.showFailureState(error);
    }
  },

  loadUploadData() {
    const pendingState = window.ResumeIQ?.getPendingAnalysisState?.(window.currentUser?.uid);
    if (pendingState?.data) {
      this.pendingData = pendingState.data;

      if (this.filenameEl) {
        this.filenameEl.textContent = safeText(this.pendingData.filename, 'Resume document');
      }

      return true;
    }

    const storedResult = window.ResumeIQ?.getStoredAnalysisState?.(window.currentUser?.uid);
    if (storedResult?.data) {
      window.location.replace('report.html');
      return false;
    }

    window.location.replace('upload.html');
    return false;
  },

  renderSteps() {
    if (!this.stepsList) return;

    this.stepsList.innerHTML = this.steps.map((step) => `
      <div class="loading-step step-pending" id="${step.id}">
        <div class="loading-step-icon">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round">
            <circle cx="12" cy="12" r="10"/>
          </svg>
        </div>
        <div class="loading-step-info">
          <div class="loading-step-title">${step.title}</div>
          <div class="loading-step-desc">${step.desc}</div>
        </div>
        <span class="loading-step-badge">Pending</span>
      </div>
    `).join('');
  },

  setStepDone(stepEl) {
    stepEl.className = 'loading-step step-done';
    stepEl.querySelector('.loading-step-icon').innerHTML = `
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round">
        <polyline points="20 6 9 17 4 12"/>
      </svg>`;
    stepEl.querySelector('.loading-step-badge').textContent = 'Done';
  },

  setStepActive(stepEl, title, desc) {
    stepEl.className = 'loading-step step-active';
    stepEl.querySelector('.loading-step-icon').innerHTML = '<div class="step-spinner"></div>';
    stepEl.querySelector('.loading-step-badge').textContent = 'In progress';

    if (this.statusTitle) this.statusTitle.textContent = `${safeText(title)}...`;
    if (this.statusDesc) this.statusDesc.textContent = safeText(desc);
  },

  updateRing(pct) {
    const circumference = 314;
    const offset = circumference - (pct / 100) * circumference;
    if (this.ringFill) this.ringFill.style.strokeDashoffset = offset;
    if (this.ringPct) this.ringPct.textContent = `${Math.round(pct)}%`;
  },

  animateProgress(startPct, endPct, duration) {
    return new Promise((resolve) => {
      const startTime = performance.now();

      const tick = (now) => {
        const progress = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const currentPct = startPct + ((endPct - startPct) * eased);
        this.updateRing(currentPct);

        if (progress < 1) {
          requestAnimationFrame(tick);
          return;
        }

        resolve();
      };

      requestAnimationFrame(tick);
    });
  },

  async performStepAction(step) {
    if (!step?.action) return;

    if (step.action === 'prepare') {
      if (!this.pendingData?.analysisId || !this.pendingData?.sourceText) {
        throw new Error('The review session is missing required resume data. Please return to upload and try again.');
      }
      return;
    }

    if (step.action === 'analyze') {
      if (this.analysisResult) return;

      const analyzer = window.ResumeIQAnalysisEngine?.CVAnalyzer;
      if (!analyzer) {
        throw new Error('The resume review engine is unavailable right now. Please refresh and try again.');
      }

      const result = analyzer.analyze(
        this.pendingData.sourceText,
        this.pendingData.role,
        undefined,
        { name: this.pendingData.filename || 'Resume document' }
      );

      this.analysisResult = {
        ...result,
        analysisId: this.pendingData.analysisId,
        filename: result?.filename || this.pendingData.filename || null,
        role: result?.role ?? this.pendingData.role ?? null,
      };

      return;
    }

    if (step.action === 'persist') {
      if (!this.analysisResult) {
        throw new Error('The report could not be prepared because the analysis result is missing.');
      }

      const ownerUid = window.currentUser?.uid || null;
      window.ResumeIQ?.setAnalysisSessionData?.(this.analysisResult, ownerUid);
      window.ResumeIQ?.clearPendingAnalysisSession?.();

      if (this.analysisResult.extractionFailed) {
        return;
      }

      try {
        const { recordAnalysisCompletion } = await import('./firebase.js');
        await recordAnalysisCompletion({
          userId: ownerUid,
          analysisData: this.analysisResult,
          pendingAnalysisData: this.pendingData,
        });
      } catch (statsError) {
        console.warn('[ResumeIQ] Analysis counter update skipped:', statsError);
      }
    }
  },

  async startProgress() {
    const totalSteps = this.steps.length;

    for (let index = 0; index < totalSteps; index += 1) {
      const step = this.steps[index];
      const stepEl = document.getElementById(step.id);
      const startPct = (index / totalSteps) * 100;
      const endPct = ((index + 1) / totalSteps) * 100;

      if (stepEl) {
        this.setStepActive(stepEl, step.title, step.desc);
      }

      await this.performStepAction(step);
      await this.animateProgress(startPct, endPct, step.duration);

      if (stepEl) {
        this.setStepDone(stepEl);
      }
    }

    if (this.statusTitle) this.statusTitle.textContent = 'Review complete!';
    if (this.statusDesc) {
      this.statusDesc.textContent = this.analysisResult?.extractionFailed
        ? 'We finished the review, but the report needs your attention.'
        : 'Your report is ready. Opening it now...';
    }

    await new Promise((resolve) => setTimeout(resolve, 900));
    window.location.replace('report.html');
  },

  showFailureState(error) {
    window.ResumeIQ?.clearPendingAnalysisSession?.();
    if (!this.shellEl) return;

    this.shellEl.replaceChildren();

    const failureCard = document.createElement('div');
    failureCard.className = 'loading-panel';
    failureCard.innerHTML = `
      <div class="loading-main" style="width:100%; max-width:720px; margin:0 auto; text-align:center;">
        <div class="loading-status" style="margin-bottom:24px;">
          <h2>We couldn't finish this review</h2>
          <p id="loadingFailureMessage"></p>
        </div>
        <div class="loading-tip" style="justify-content:center;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
          <div class="tip-text">You can return to the upload page, choose another file, and try again.</div>
        </div>
        <div style="display:flex; gap:12px; justify-content:center; flex-wrap:wrap; margin-top:24px;">
          <a href="upload.html" class="btn btn-primary">Return to Upload</a>
          <button type="button" id="retryLoadingFlow" class="btn btn-secondary">Try Again</button>
        </div>
      </div>
    `;

    this.shellEl.appendChild(failureCard);

    const messageEl = document.getElementById('loadingFailureMessage');
    if (messageEl) {
      messageEl.textContent = safeText(
        error?.message,
        'An unexpected issue interrupted the review.'
      );
    }

    const retryBtn = document.getElementById('retryLoadingFlow');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => window.location.reload());
    }
  },

  tips: [
    'Tip: Start bullet points with clear action verbs such as "Built", "Improved", or "Led".',
    'Tip: Quantified outcomes make resume impact easier to understand quickly.',
    'Tip: Keep section headings standard so screening tools can recognize them reliably.',
    'Tip: Match your skills section to the job family you are targeting.',
    'Tip: A focused summary is usually stronger than a generic opening paragraph.',
  ],

  rotateTips() {
    if (!this.tipEl) return;

    let index = 0;
    const tipText = this.tipEl.querySelector('.tip-text');
    if (!tipText) return;

    tipText.textContent = this.tips[0];

    setInterval(() => {
      index = (index + 1) % this.tips.length;
      tipText.style.opacity = '0';
      setTimeout(() => {
        tipText.textContent = this.tips[index];
        tipText.style.opacity = '1';
      }, 300);
    }, 4000);
  },
};

document.addEventListener('DOMContentLoaded', () => {
  LoadingPage.init();
});

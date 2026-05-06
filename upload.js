/* ============================================================
   UPLOAD.JS — Upload page controller
   ============================================================ */

'use strict';

const {
  FileParser: AnalysisFileParser,
  ROLE_RULES: AnalysisRoleRules,
  CVAnalyzer: AnalysisCVAnalyzer,
} = window.ResumeIQAnalysisEngine || {};

// ============================================================
//  UPLOAD PAGE
// ============================================================
const UploadPage = {
  file: null,
  validatedText: '',
  currentValidation: null,
  detectedRole: null,
  validationStatus: 'idle',
  validationRunId: 0,
  isValidating: false,
  isAnalyzing: false,
  maxSizeBytes: 5 * 1024 * 1024,
  allowedExts:  ['.pdf', '.docx'],

  createAnalysisAttemptId() {
    if (window.crypto?.randomUUID) {
      return window.crypto.randomUUID();
    }

    return `analysis_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  },

  init() {
    window.ResumeIQ?.clearPendingAnalysisSession?.();

    this.dropZone   = document.getElementById('dropZone');
    this.fileInput  = document.getElementById('fileInput');
    this.filePreview = document.getElementById('filePreview');
    this.filePreviewStatus = document.getElementById('filePreviewStatus');
    this.submitBtn  = document.getElementById('uploadSubmit');
    this.progressBar = document.getElementById('uploadProgress');
    this.removeBtn  = document.getElementById('removeFile');
    this.roleSelect = document.getElementById('targetRole');
    this.errorBox = document.getElementById('validationError');
    this.errorTitle = this.errorBox?.querySelector('.error-title');
    this.errorDesc = this.errorBox?.querySelector('.error-desc');
    this.errorRoles = this.errorBox?.querySelector('.error-roles');
    this.warningBox = document.getElementById('domainWarning');
    this.detectedRoleName = document.getElementById('detectedRoleName');
    this.defaultDropText = this.dropZone?.querySelector('.drop-zone-text')?.textContent || 'Drag & drop your CV here';
    this.defaultErrorTitle = this.errorTitle?.textContent || 'Validation Failed';
    this.defaultErrorDesc = this.errorDesc?.textContent || 'This CV does not match any supported job roles. Please upload a CV related to one of the supported roles.';

    if (!this.dropZone || !this.fileInput) {
      console.error('[ResumeIQ Upload] Required upload elements are missing.');
      return;
    }

    this.bindDropZone();
    this.bindFileInput();
    this.bindSubmit();
    this.bindRemove();
    this.populateSelects();
    this.resetValidationState();
  },

  updateSubmitState() {
    if (!this.submitBtn) return;

    const canSubmit = Boolean(this.file)
      && !this.isValidating
      && !this.isAnalyzing
      && (this.validationStatus === 'valid' || this.validationStatus === 'borderline');

    this.submitBtn.disabled = !canSubmit;
  },

  clearFeedback() {
    if (this.errorBox) this.errorBox.style.display = 'none';
    if (this.warningBox) this.warningBox.style.display = 'none';

    if (this.errorTitle) this.errorTitle.textContent = this.defaultErrorTitle;
    if (this.errorDesc) this.errorDesc.textContent = this.defaultErrorDesc;
    if (this.errorRoles) this.errorRoles.style.display = '';
  },

  showValidationError(title, message, showRoleList = false) {
    if (!this.errorBox) return;

    if (this.errorTitle) this.errorTitle.textContent = title || this.defaultErrorTitle;
    if (this.errorDesc) this.errorDesc.textContent = message || this.defaultErrorDesc;
    if (this.errorRoles) this.errorRoles.style.display = showRoleList ? '' : 'none';
    this.errorBox.style.display = 'block';
  },

  resetProgress() {
    const bar = document.getElementById('uploadProgressBar');
    const pct = document.getElementById('uploadProgressPct');

    if (this.progressBar) {
      this.progressBar.classList.remove('visible');
      this.progressBar.style.display = 'none';
    }

    if (bar) bar.style.width = '0%';
    if (pct) pct.textContent = '0%';
  },

  resetValidationState() {
    this.validatedText = '';
    this.currentValidation = null;
    this.detectedRole = null;
    this.validationStatus = 'idle';
    this.isValidating = false;
    this.isAnalyzing = false;

    this.clearFeedback();
    this.resetProgress();
    this.setFilePreviewState('idle');
    this.updateSubmitState();
  },

  openFilePicker() {
    if (!this.fileInput) {
      console.error('[ResumeIQ Upload] File input is not available.');
      return;
    }

    // Reset the DOM input value so selecting the same file again still fires `change`.
    this.fileInput.value = '';
    this.fileInput.click();
  },

  resetSelectedFile() {
    this.validationRunId++;
    this.file = null;

    if (this.fileInput) this.fileInput.value = '';
    if (this.filePreview) this.filePreview.classList.remove('visible');
    if (this.dropZone) this.dropZone.classList.remove('has-file');

    const dropText = this.dropZone?.querySelector('.drop-zone-text');
    if (dropText) dropText.textContent = this.defaultDropText;

    this.resetValidationState();
  },

  bindDropZone() {
    this.dropZone.addEventListener('dragenter', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.dropZone.classList.add('dragover');
    });
    this.dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      this.dropZone.classList.add('dragover');
    });
    this.dropZone.addEventListener('dragleave', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.relatedTarget && this.dropZone.contains(e.relatedTarget)) return;
      this.dropZone.classList.remove('dragover');
    });
    this.dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.dropZone.classList.remove('dragover');

      const file = e.dataTransfer?.files?.[0] || null;
      if (!file) return;
      this.handleFile(file);
    });
  },

  bindFileInput() {
    this.fileInput.addEventListener('click', () => {
      this.fileInput.value = '';
    });

    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput?.files?.[0] || null;

      if (!file) return;
      this.handleFile(file);
    });
  },

  handleFile(file) {
    if (!file || !file.name) {
      console.error('[ResumeIQ Upload] handleFile received an invalid file object.', file);
      this.showValidationError('File selection failed', 'We could not read the selected file. Please try again.');
      if (window.ToastManager) window.ToastManager.error('We could not read the selected file. Please try again.');
      return;
    }

    const ext = '.' + file.name.split('.').pop().toLowerCase();

    if (!this.allowedExts.includes(ext)) {
      console.warn('[ResumeIQ Upload] File rejected: unsupported type.', { name: file.name, ext });
      if (this.file) this.resetSelectedFile();
      this.showValidationError('Unsupported file type', 'Please upload a PDF or DOCX resume.');
      if (window.ToastManager) window.ToastManager.error('Invalid file type. Please upload a PDF or DOCX resume.');
      return;
    }

    if (file.size > this.maxSizeBytes) {
      console.warn('[ResumeIQ Upload] File rejected: size limit exceeded.', { name: file.name, size: file.size });
      if (this.file) this.resetSelectedFile();
      this.showValidationError('File too large', 'Please upload a resume that is 5MB or smaller.');
      if (window.ToastManager) window.ToastManager.error('File too large. Maximum allowed size is 5MB.');
      return;
    }

    const runId = ++this.validationRunId;

    this.file = file;
    this.validatedText = '';
    this.currentValidation = null;
    this.detectedRole = null;
    this.validationStatus = 'validating';
    this.isValidating = true;
    this.isAnalyzing = false;

    this.clearFeedback();
    this.resetProgress();
    this.showFilePreview(file);
    this.setFilePreviewState('validating');
    this.dropZone.classList.add('has-file');
    const dropText = this.dropZone.querySelector('.drop-zone-text');
    if (dropText) dropText.textContent = 'Validating your resume...';
    this.updateSubmitState();

    this.runSmartValidation(file, runId);
  },

  async runSmartValidation(file, runId) {
    try {
      const text = await AnalysisFileParser.extractText(file);
      if (runId !== this.validationRunId || this.file !== file) return;

      this.validatedText = text;
      this.currentValidation = AnalysisCVAnalyzer.validateCapabilities(text);
      this.detectedRole = this.currentValidation.bestRole || null;

      if (this.currentValidation.isRejected) {
        this.validationStatus = 'rejected';
        console.warn('[ResumeIQ Upload] File rejected by resume validation.', {
          name: file.name,
          bestRole: this.currentValidation.bestRole,
          score: this.currentValidation.maxMatches,
        });
        this.showValidationError(
          this.defaultErrorTitle,
          this.defaultErrorDesc,
          true
        );

        const dropText = this.dropZone?.querySelector('.drop-zone-text');
        if (dropText) dropText.textContent = 'This file failed validation. Upload a different resume to continue.';
        this.setFilePreviewState('rejected');
      } else {
        this.validationStatus = this.currentValidation.isBorderline ? 'borderline' : 'valid';
        this.validateRoleSelection();

        const dropText = this.dropZone?.querySelector('.drop-zone-text');
        if (dropText) dropText.textContent = 'File selected. Drop a different file to replace.';
        this.setFilePreviewState('ready');
      }
    } catch (e) {
      if (runId !== this.validationRunId || this.file !== file) return;

      console.error('[ResumeIQ Upload] Smart validation failed.', e);
      this.validatedText = '';
      this.currentValidation = null;
      this.detectedRole = null;
      this.validationStatus = 'rejected';
      this.showValidationError(
        'Unreadable Resume',
        e?.message || 'We could not read this file. Please upload a text-based PDF or DOCX resume.'
      );

      const dropText = this.dropZone?.querySelector('.drop-zone-text');
      if (dropText) dropText.textContent = 'We could not read this file. Upload a different resume to continue.';
      this.setFilePreviewState('rejected');
    } finally {
      if (runId !== this.validationRunId || this.file !== file) return;

      this.isValidating = false;
      this.updateSubmitState();
    }
  },

  validateRoleSelection() {
    if (!this.warningBox || !this.roleSelect || !this.detectedRole || this.validationStatus === 'rejected') {
      if (this.warningBox) this.warningBox.style.display = 'none';
      return true;
    }

    const selected  = this.roleSelect.value;
    const techRoles = ['Software Engineer', 'Frontend Developer', 'Backend Developer', 'Full Stack Developer'];
    const dataRoles = ['Data Analyst', 'Data Scientist'];
    const pmRoles   = ['Project Manager', 'Product Manager'];

    let isMatch = (this.detectedRole === selected);
    if (!isMatch && this.detectedRole === 'Software Engineer' && techRoles.includes(selected)) isMatch = true;
    if (!isMatch && this.detectedRole === 'Data Analyst'      && dataRoles.includes(selected))  isMatch = true;
    if (!isMatch && this.detectedRole === 'Project Manager'   && pmRoles.includes(selected))    isMatch = true;

    if (!isMatch) {
      if (this.detectedRoleName) this.detectedRoleName.textContent = this.detectedRole;
      this.warningBox.style.display = 'block';
    } else {
      this.warningBox.style.display = 'none';
    }

    return isMatch;
  },

  showFilePreview(file) {
    if (!this.filePreview) return;
    const nameEl = this.filePreview.querySelector('.file-preview-name');
    const sizeEl = this.filePreview.querySelector('.file-preview-size');
    if (nameEl) nameEl.textContent = file.name;
    if (sizeEl) sizeEl.textContent = window.Utils?.formatFileSize(file.size) || (Math.round(file.size / 1024) + ' KB');
    this.filePreview.classList.add('visible');
  },

  setFilePreviewState(state) {
    if (!this.filePreviewStatus) return;

    const states = {
      idle: {
        label: 'Ready',
        icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
      },
      validating: {
        label: 'Validating',
        icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>',
      },
      ready: {
        label: 'Ready',
        icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
      },
      rejected: {
        label: 'Needs attention',
        icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><circle cx="12" cy="12" r="9"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>',
      },
    };

    const config = states[state] || states.idle;
    this.filePreviewStatus.dataset.state = state;
    this.filePreviewStatus.innerHTML = `${config.icon}<span>${config.label}</span>`;
  },

  bindRemove() {
    if (!this.removeBtn) return;
    this.removeBtn.addEventListener('click', () => {
      this.resetSelectedFile();
    });
  },

  bindSubmit() {
    const form = document.getElementById('uploadForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      if (!this.file) {
        if (window.ToastManager) window.ToastManager.error('Please select a CV file first.');
        return;
      }

      if (this.isValidating) {
        if (window.ToastManager) window.ToastManager.error('Please wait until validation finishes before analyzing your CV.');
        return;
      }

      if (this.validationStatus !== 'valid' && this.validationStatus !== 'borderline') {
        if (window.ToastManager) window.ToastManager.error('Please upload a readable PDF or DOCX resume that passes validation first.');
        return;
      }

      const role = document.getElementById('targetRole')?.value || 'Software Engineer';

      try {
        await this.runAnalysisEngine(this.file, role);
      } catch (err) {
        console.error('[ResumeIQ] Fatal exception in submission:', err);
        if (window.ToastManager) {
          window.ToastManager.error(err?.message || 'Critical error stopping submission.');
        }
      }
    });
  },

  async runAnalysisEngine(file, role) {
    if (this.isAnalyzing) {
      throw new Error('Analysis is already running. Please wait for the current attempt to finish.');
    }

    if (this.isValidating) {
      throw new Error('Validation is still in progress. Please wait a moment and try again.');
    }

    if (!this.validatedText) {
      throw new Error('This file has not passed validation yet. Please upload a readable PDF or DOCX resume.');
    }

    if (this.currentValidation && this.currentValidation.isRejected) {
      if (window.ToastManager) window.ToastManager.error('Cannot proceed. Validation failed: No supported roles match this CV.');
      return;
    }

    if (this.currentValidation && this.currentValidation.isBorderline) {
      if (window.ToastManager) window.ToastManager.warning(`This CV weakly matches ${this.currentValidation.bestRole || role}. Results may be less accurate.`, 5000);
    }

    this.isAnalyzing = true;
    this.updateSubmitState();

    if (this.progressBar) {
      this.progressBar.style.display = 'block';
      this.progressBar.classList.add('visible');
    }
    const bar = document.getElementById('uploadProgressBar');
    const pct = document.getElementById('uploadProgressPct');

    let progress = 0;
    const interval = setInterval(() => {
      progress = Math.min(progress + Math.random() * 20 + 12, 92);
      if (bar) bar.style.width = progress + '%';
      if (pct) pct.textContent = Math.round(progress) + '%';
    }, 180);

    try {
      const analysisId = this.createAnalysisAttemptId();
      const pendingAnalysis = {
        analysisId,
        filename: file.name,
        role,
        sourceText: this.validatedText,
        createdAt: new Date().toISOString(),
      };

      const ownerUid = window.currentUser?.uid || null;

      window.ResumeIQ?.clearAnalysisSession?.();

      if (window.ResumeIQ?.setPendingAnalysisSessionData) {
        window.ResumeIQ.setPendingAnalysisSessionData(pendingAnalysis, ownerUid);
      } else {
        sessionStorage.setItem('resumeiq_pending_analysis', JSON.stringify({ ...pendingAnalysis, ownerUid }));
        if (ownerUid) {
          sessionStorage.setItem('resumeiq_pending_analysis_owner', ownerUid);
        }
      }

      clearInterval(interval);
      if (bar) bar.style.width = '100%';
      if (pct) pct.textContent = '100%';

      await new Promise((resolve) => setTimeout(resolve, 350));
      window.location.assign('loading.html');
    } catch (err) {
      clearInterval(interval);
      this.resetProgress();
      throw err;
    } finally {
      this.isAnalyzing = false;
      this.updateSubmitState();
    }
  },

  populateSelects() {
    if (this.roleSelect) {
      this.roleSelect.innerHTML = '';
      Object.keys(AnalysisRoleRules || {}).forEach(r => {
        const opt = document.createElement('option');
        opt.value       = r;
        opt.textContent = r;
        this.roleSelect.appendChild(opt);
      });

      this.roleSelect.addEventListener('change', () => {
        if (this.file) {
          this.validateRoleSelection();
          this.updateSubmitState();
        }
      });

      const useBtn = document.getElementById('useDetectedRoleBtn');
      if (useBtn) {
        useBtn.addEventListener('click', () => {
          if (this.detectedRole) {
            this.roleSelect.value = this.detectedRole;
            this.validateRoleSelection();
            this.updateSubmitState();
          }
        });
      }
    }
  }
};

document.addEventListener('DOMContentLoaded', () => {
  if (!AnalysisFileParser || !AnalysisRoleRules || !AnalysisCVAnalyzer) {
    console.error('[ResumeIQ] Analysis engine failed to load on the upload page.');
    window.ToastManager?.error('The resume review engine is unavailable right now. Please refresh and try again.');
    return;
  }

  UploadPage.init();
});

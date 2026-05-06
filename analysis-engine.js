/* ============================================================
   UPLOAD.JS — CV Upload + ATS-Grade Quality Analysis Engine
   ============================================================ */

'use strict';

const FileParser = {
  minReadableChars: 50,

  normalizeText(rawText) {
    return normalizeAnalysisText(rawText).replace(/\s+/g, ' ').trim();
  },

  ensureReadableText(rawText) {
    const normalized = this.normalizeText(rawText);
    if (normalized.length < this.minReadableChars) {
      throw new Error('We could not extract enough readable text from this file. Please upload a text-based PDF or DOCX resume.');
    }

    return normalized;
  },

  async extractText(file) {
    const ext = file.name.split('.').pop().toLowerCase();

    if (ext === 'pdf') {
      if (!window.pdfjsLib) {
        throw new Error('The PDF reader failed to load. Please refresh and try again.');
      }

      return await this.parsePDF(file);
    }

    if (ext === 'docx') {
      if (!window.mammoth) {
        throw new Error('The DOCX reader failed to load. Please refresh and try again.');
      }

      return await this.parseDOCX(file);
    }

    throw new Error('Unsupported file type. Please upload a PDF or DOCX resume.');
  },

  async parsePDF(file) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';
      
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      let fullText = '';
      
      for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          const pageText = textContent.items.map(item => item.str).join(' ');
          fullText += pageText + ' ';
      }
      return this.ensureReadableText(fullText);
    } catch (e) {
      console.error("PDF Parsing failed:", e);
      if (e instanceof Error) {
        throw e;
      }

      throw new Error('We could not read this PDF. Please upload a text-based PDF resume.');
    }
  },

  async parseDOCX(file) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer: arrayBuffer });
      return this.ensureReadableText(result.value || '');
    } catch (e) {
      console.error("DOCX Parsing failed:", e);
      if (e instanceof Error) {
        throw e;
      }

      throw new Error('We could not read this DOCX file. Please upload a valid Word document.');
    }
  }
};

// ============================================================
//  ROLE RULES — Required & Bonus Skills Per Role
// ============================================================
const ROLE_RULES = {
  "Software Engineer": {
    keywords:  ["javascript", "java", "python", "c++", "oop", "algorithms", "git", "sql"],
    required:  ["git", "algorithms", "oop"],
    bonus:     ["docker", "ci/cd", "unit testing", "microservices", "aws"]
  },
  "Frontend Developer": {
    keywords:  ["html", "css", "javascript", "react", "vue", "responsive", "ui", "frontend"],
    required:  ["html", "css", "javascript", "react"],
    bonus:     ["typescript", "webpack", "figma", "accessibility", "git", "rest api", "tailwind"]
  },
  "Backend Developer": {
    keywords:  ["node", "express", "api", "database", "sql", "authentication", "backend", "server"],
    required:  ["api", "database", "sql"],
    bonus:     ["docker", "redis", "authentication", "rest", "graphql", "aws", "microservices"]
  },
  "Full Stack Developer": {
    keywords:  ["frontend", "backend", "react", "node", "database", "api", "javascript", "full stack"],
    required:  ["react", "node", "database", "api"],
    bonus:     ["typescript", "docker", "git", "ci/cd", "rest api", "mongodb"]
  },
  "Data Analyst": {
    keywords:  ["excel", "sql", "tableau", "power bi", "analysis", "dashboard", "reporting"],
    required:  ["sql", "excel", "analysis"],
    bonus:     ["python", "tableau", "power bi", "statistics", "data visualization", "kpi"]
  },
  "Data Scientist": {
    keywords:  ["python", "pandas", "numpy", "machine learning", "statistics", "scikit-learn"],
    required:  ["python", "machine learning", "statistics"],
    bonus:     ["tensorflow", "keras", "deep learning", "nlp", "sql", "jupyter", "data pipeline"]
  },
  "Project Manager": {
    keywords:  ["planning", "scheduling", "risk", "stakeholder", "budget", "agile", "scrum"],
    required:  ["agile", "stakeholder", "planning"],
    bonus:     ["pmp", "jira", "risk management", "gantt", "kpi", "budget", "scrum master"]
  },
  "Product Manager": {
    keywords:  ["roadmap", "product strategy", "stakeholder", "user stories", "prioritization"],
    required:  ["roadmap", "user stories", "prioritization"],
    bonus:     ["okr", "a/b testing", "analytics", "go-to-market", "jira", "figma", "mvp"]
  },
  "Marketing Specialist": {
    keywords:  ["campaign", "seo", "social media", "branding", "content", "analytics", "marketing"],
    required:  ["seo", "campaign", "analytics"],
    bonus:     ["google ads", "email marketing", "crm", "hubspot", "a/b testing", "roi", "copywriting"]
  },
  "UI/UX Designer": {
    keywords:  ["figma", "wireframe", "prototype", "ux", "ui", "user research", "design system"],
    required:  ["figma", "wireframe", "user research"],
    bonus:     ["adobe xd", "sketch", "usability testing", "accessibility", "design thinking", "prototyping"]
  },
  "Accountant": {
    keywords:  ["accounting", "auditing", "financial reporting", "bookkeeping", "payroll", "tax"],
    required:  ["accounting", "financial reporting", "bookkeeping"],
    bonus:     ["quickbooks", "sap", "ifrs", "gaap", "excel", "tax preparation", "erp"]
  }
};

const ROLE_ALIASES = {
  "Software Engineer": ["software developer", "application developer", "software engineering"],
  "Frontend Developer": ["front-end developer", "front end developer", "frontend engineer", "web developer", "ui developer"],
  "Backend Developer": ["back-end developer", "back end developer", "backend engineer", "server-side developer", "server side developer"],
  "Full Stack Developer": ["full-stack developer", "full stack engineer", "fullstack developer", "full stack"],
  "Data Analyst": ["business analyst", "reporting analyst", "analytics analyst"],
  "Data Scientist": ["machine learning specialist", "ml engineer", "machine learning engineer", "data science"],
  "Project Manager": ["project coordinator", "program manager", "delivery manager"],
  "Product Manager": ["product owner", "product lead", "product management"],
  "Marketing Specialist": ["digital marketer", "marketing coordinator", "growth marketer", "marketing executive"],
  "UI/UX Designer": ["ux designer", "ui designer", "product designer", "user experience designer", "user interface designer"],
  "Accountant": ["financial accountant", "staff accountant", "accounting specialist", "bookkeeper"],
};

const TERM_VARIANTS = {
  "javascript": ["js", "ecmascript"],
  "c++": ["cpp"],
  "oop": ["object oriented programming", "object-oriented programming"],
  "ci/cd": ["cicd", "continuous integration", "continuous delivery", "continuous deployment"],
  "frontend": ["front-end", "front end", "client-side", "client side"],
  "backend": ["back-end", "back end", "server-side", "server side"],
  "react": ["react.js", "reactjs"],
  "vue": ["vue.js", "vuejs"],
  "node": ["node.js", "nodejs"],
  "express": ["express.js", "expressjs"],
  "rest api": ["restful api", "restful apis", "rest apis"],
  "rest": ["restful"],
  "responsive": ["responsive design", "mobile friendly", "mobile-friendly"],
  "ui": ["user interface"],
  "ux": ["user experience"],
  "power bi": ["powerbi"],
  "machine learning": ["ml"],
  "scikit-learn": ["sklearn", "scikit learn"],
  "product strategy": ["product vision"],
  "user stories": ["user story"],
  "seo": ["search engine optimization", "search engine optimisation"],
  "social media": ["social channels"],
  "a/b testing": ["ab testing", "split testing"],
  "go-to-market": ["go to market", "gtm"],
  "wireframe": ["wireframes", "wireframing"],
  "prototype": ["prototypes", "prototyping"],
  "design system": ["design systems"],
  "accessibility": ["a11y"],
  "quickbooks": ["quick books"],
  "bookkeeping": ["book keeping"],
  "kpi": ["kpis"],
  "aws": ["amazon web services"],
};

const LEVEL_SETTINGS = {
  "Student / Intern": {
    earlyCareer: true,
    expectYearsInSummary: false,
    metricsStrong: 2,
    metricsOkay: 1,
    actionStrong: 5,
    actionOkay: 3,
  },
  "Fresh Graduate": {
    earlyCareer: true,
    expectYearsInSummary: false,
    metricsStrong: 2,
    metricsOkay: 1,
    actionStrong: 5,
    actionOkay: 3,
  },
  "1-3 years": {
    earlyCareer: false,
    expectYearsInSummary: true,
    metricsStrong: 3,
    metricsOkay: 2,
    actionStrong: 6,
    actionOkay: 4,
  },
  "3-5 years": {
    earlyCareer: false,
    expectYearsInSummary: true,
    metricsStrong: 4,
    metricsOkay: 2,
    actionStrong: 7,
    actionOkay: 4,
  },
  "5+ years": {
    earlyCareer: false,
    expectYearsInSummary: true,
    metricsStrong: 4,
    metricsOkay: 2,
    actionStrong: 8,
    actionOkay: 5,
  },
};

const termPatternCache = new Map();

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeAnalysisText(rawText) {
  return (rawText || "")
    .normalize("NFKC")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function getTermVariants(term) {
  const normalized = (term || "").toLowerCase().trim();
  return [...new Set([normalized, ...(TERM_VARIANTS[normalized] || [])].map((entry) => entry.toLowerCase().trim()))];
}

function getFlexiblePattern(term) {
  const normalized = (term || "").toLowerCase().trim();
  if (termPatternCache.has(normalized)) {
    return termPatternCache.get(normalized);
  }

  const flexible = escapeRegExp(normalized)
    .replace(/\\\+/g, "(?:\\+|plus)")
    .replace(/\\\//g, "[\\s/._-]*")
    .replace(/\\&/g, "(?:&|and)")
    .replace(/\s+/g, "[\\s/._-]*");

  const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}])${flexible}(?=$|[^\\p{L}\\p{N}])`, "iu");
  termPatternCache.set(normalized, pattern);
  return pattern;
}

function hasFlexibleTerm(text, term) {
  return getTermVariants(term).some((variant) => getFlexiblePattern(variant).test(text));
}

function collectMatchedTerms(text, terms) {
  return [...new Set((terms || []).filter((term) => hasFlexibleTerm(text, term)))];
}

function collectMissingTerms(text, terms) {
  return [...new Set((terms || []).filter((term) => !hasFlexibleTerm(text, term)))];
}

function getRoleTerms(role) {
  return [role, ...(ROLE_ALIASES[role] || [])];
}

function getLevelSettings(level) {
  return LEVEL_SETTINGS[level] || LEVEL_SETTINGS["Fresh Graduate"];
}

// ============================================================
//  ATS QUALITY ANALYZER
// ============================================================
const CVAnalyzer = {

  // ----------------------------------------------------------
  //  MAIN ENTRY POINT
  // ----------------------------------------------------------
  analyze(rawText, role, level, file) {
    const normalizedText = normalizeAnalysisText(rawText);
    const cleanText = normalizedText.toLowerCase().replace(/\s+/g, ' ');
    const noSpaceText = cleanText.replace(/\s+/g, '');
    const levelSettings = getLevelSettings(level);

    if (cleanText.trim().length < 50) {
      return { extractionFailed: true };
    }

    // --- SECTION PRESENCE ---
    const sections = {
      contact:    /contact|email|phone/.test(noSpaceText) || /\S+@\S+\.\S+/.test(cleanText) || /\+?\d[\d\s\-]{7,}/.test(cleanText),
      summary:    /summary|profile|about|objective/.test(noSpaceText),
      experience: /experience|workexperience|employment|history/.test(noSpaceText),
      education:  /education|university|bachelor|master|degree|academic/.test(noSpaceText),
      skills:     /skills|competencies|technologies|languages/.test(noSpaceText),
      projects:   /projects|portfolio/.test(noSpaceText)
    };

    // --- GLOBAL FLAGS ---
    const isTemplate  = /loremipsum|dolorsitamet|\[companyname\]|yourtexthere/.test(noSpaceText);
    const isVeryShort = cleanText.length < 400;

    // ---- QUALITY SCORES PER DIMENSION ----
    const expQuality     = this.scoreExperience(cleanText, level);
    const skillsQuality  = this.scoreSkills(cleanText, role);
    const summaryQuality = this.scoreSummary(cleanText, role, level);
    const projectQuality = this.scoreProjects(cleanText, sections.projects);

    // ---- COMPOSITE SCORING (0–100) ----
    //
    //   Contact presence        →  5 pts  (binary)
    //   Education presence      →  5 pts  (binary)
    //   Experience quality      → 25 pts  (quality scored)
    //   Skills quality          → 25 pts  (quality scored)
    //   Summary quality         → 15 pts  (quality scored)
    //   Projects quality        → 10 pts  (quality scored)
    //   Keyword coverage        → 10 pts  (role-matched)
    //   Bonus (extra skills)    →  5 pts  (role-matched bonus skills)
    //
    let score = 0;
    let penalties = 0;

    // 1. Contact (binary)
    if (sections.contact) score += 5;

    // 2. Education (binary)
    if (sections.education) score += 5;

    // 3. Experience quality (0–25)
    score += expQuality.score;

    // 4. Skills quality (0–25)
    score += skillsQuality.score;

    // 5. Summary quality (0–15)
    score += summaryQuality.score;

    // 6. Projects quality (0–10)
    score += projectQuality.score;

    // 7. Keyword coverage (0–10)
    const kwResult   = this.scoreKeywords(cleanText, role);
    score           += kwResult.score;

    // 8. Bonus skills (+0–5)
    const bonusResult = this.scoreBonusSkills(cleanText, role);
    score            += bonusResult.score;

    // 9. Penalties
    if (isTemplate)  penalties -= 40;
    if (isVeryShort) penalties -= 10;
    score += penalties;

    score = Math.max(0, Math.min(100, Math.round(score)));

    // ---- BUILD FEEDBACK ARRAYS ----
    const strengths   = [];
    const weaknesses  = [];
    const suggestions = [];
    const warnings    = [];

    // Template / length warnings
    if (isTemplate) {
      warnings.push("Placeholder text detected. Your CV contains template filler ('Lorem ipsum', '[CompanyName]', etc.).");
      weaknesses.push("Contains fake/placeholder content — ATS systems will flag this instantly.");
      suggestions.push("Replace ALL template placeholders with real, specific accomplishments.");
    }
    if (isVeryShort) {
      warnings.push("CV is exceptionally short. ATS systems expect 400+ words of substantive content.");
    }

    // Contact
    if (sections.contact) {
      strengths.push("Contact information is present and detectable.");
    } else {
      weaknesses.push("Missing contact information — ATS cannot route your application.");
      suggestions.push("Add name, email, phone, and LinkedIn URL at the top of your CV.");
    }

    // Education
    if (sections.education) {
      strengths.push("Education section is included.");
    } else {
      weaknesses.push("Missing education section.");
      suggestions.push("Add your degree, institution, and graduation year under a clear Education heading.");
    }

    // Experience quality feedback
    if (sections.experience) {
      strengths.push(...expQuality.strengths);
      weaknesses.push(...expQuality.weaknesses);
      suggestions.push(...expQuality.suggestions);
    } else {
      weaknesses.push(levelSettings.earlyCareer
        ? "Work Experience section is missing or very limited."
        : "Work Experience section is missing entirely.");
      suggestions.push(levelSettings.earlyCareer
        ? "Include internships, freelance work, volunteer work, campus roles, or major projects under Experience."
        : "Include a Work Experience section — even freelance or volunteer work counts.");
    }

    // Skills quality feedback
    strengths.push(...skillsQuality.strengths);
    weaknesses.push(...skillsQuality.weaknesses);
    suggestions.push(...skillsQuality.suggestions);

    // Summary quality feedback
    if (sections.summary) {
      strengths.push(...summaryQuality.strengths);
      weaknesses.push(...summaryQuality.weaknesses);
      suggestions.push(...summaryQuality.suggestions);
    } else {
      weaknesses.push("No professional summary found.");
      suggestions.push(levelSettings.earlyCareer
        ? "Add a 2–3 sentence targeted summary that mentions the role, core skills, and the kind of work you are ready for."
        : "Add a 2–3 sentence targeted summary that mentions the role and your key value proposition.");
    }

    // Projects quality feedback
    if (sections.projects) {
      strengths.push(...projectQuality.strengths);
      weaknesses.push(...projectQuality.weaknesses);
      suggestions.push(...projectQuality.suggestions);
    }

    // Keyword feedback
    strengths.push(...kwResult.strengths);
    weaknesses.push(...kwResult.weaknesses);
    suggestions.push(...kwResult.suggestions);

    // Bonus skills feedback
    if (bonusResult.found.length > 0) {
      strengths.push(`Bonus skills detected: ${bonusResult.found.slice(0, 4).join(', ')}.`);
    }
    if (bonusResult.missing.length > 0) {
      suggestions.push(`Consider adding high-value bonus skills: ${bonusResult.missing.slice(0, 4).join(', ')}.`);
    }

    const scoreBreakdown = {
      contact: {
        label: 'Contact information',
        score: sections.contact ? 5 : 0,
        max: 5,
        detail: sections.contact ? 'Detected' : 'Missing',
      },
      education: {
        label: 'Education section',
        score: sections.education ? 5 : 0,
        max: 5,
        detail: sections.education ? 'Detected' : 'Missing',
      },
      experience: {
        label: 'Experience quality',
        score: expQuality.score,
        max: 25,
        detail: expQuality.summary,
      },
      skills: {
        label: 'Skills coverage',
        score: skillsQuality.score,
        max: 25,
        detail: skillsQuality.summary,
      },
      summary: {
        label: 'Professional summary',
        score: summaryQuality.score,
        max: 15,
        detail: summaryQuality.summary,
      },
      projects: {
        label: 'Projects section',
        score: projectQuality.score,
        max: 10,
        detail: projectQuality.summary,
      },
      keywords: {
        label: 'Role keyword match',
        score: kwResult.score,
        max: 10,
        detail: kwResult.summary,
      },
      bonus: {
        label: 'Bonus skills',
        score: bonusResult.score,
        max: 5,
        detail: bonusResult.summary,
      },
      penalties: {
        label: 'Penalties',
        score: penalties,
        max: 0,
        detail: penalties === 0
          ? 'No penalties applied.'
          : [
              isTemplate ? 'Placeholder content detected.' : null,
              isVeryShort ? 'Resume content is very short.' : null,
            ].filter(Boolean).join(' '),
      },
    };

    return {
      extractionFailed: false,
      overallScore: score,
      sections:     sections,
      role:         role,
      level:        level,
      filename:     file.name,
      analyzedAt:   new Date().toISOString(),
      scoreBreakdown,
      strengths:    [...new Set(strengths)].filter(Boolean).slice(0, 6),
      weaknesses:   [...new Set(weaknesses)].filter(Boolean).slice(0, 6),
      suggestions:  [...new Set(suggestions)].filter(Boolean).slice(0, 8),
      warnings:     warnings
    };
  },

  // ----------------------------------------------------------
  //  1. EXPERIENCE QUALITY SCORER  (0–25 pts)
  // ----------------------------------------------------------
  scoreExperience(text, level) {
    const result = { score: 0, strengths: [], weaknesses: [], suggestions: [] };
    const levelSettings = getLevelSettings(level);

    const ACTION_VERBS = [
      'developed','built','designed','implemented','created','delivered','launched',
      'improved','optimised','optimized','reduced','increased','managed','led',
      'architected','deployed','automated','integrated','migrated','scaled',
      'maintained','collaborated','authored','established','drove','spearheaded'
    ];

    const GENERIC_PHRASES = [
      'responsible for', 'duties included', 'worked on', 'helped with',
      'assisted with', 'was involved in', 'participated in', 'tasks included'
    ];

    // Metrics: numbers with unit context (%, $, x, k, M, years, months, users, etc.)
    const metricMatches = (text.match(/\b\d+\s*(%|percent|x|k|m\b|million|thousand|users|clients|hours|days|weeks|months|years)\b/gi) || []);
    const dollarMatches = (text.match(/\$\s*\d+/g) || []);
    const allMetrics    = metricMatches.length + dollarMatches.length;

    const actionVerbCount = ACTION_VERBS.filter(v => new RegExp(`\\b${v}\\b`, 'i').test(text)).length;
    const genericCount    = GENERIC_PHRASES.filter(p => text.includes(p)).length;

    // Scoring
    // Metrics: up to 10 pts
    if (allMetrics >= levelSettings.metricsStrong + 1) result.score += 10;
    else if (allMetrics >= levelSettings.metricsStrong) result.score += 8;
    else if (allMetrics >= levelSettings.metricsOkay) result.score += 5;
    else if (allMetrics >= 1) result.score += 3;

    // Action verbs: up to 10 pts
    if (actionVerbCount >= levelSettings.actionStrong + 2) result.score += 10;
    else if (actionVerbCount >= levelSettings.actionStrong) result.score += 8;
    else if (actionVerbCount >= levelSettings.actionOkay) result.score += 5;
    else if (actionVerbCount >= 1) result.score += 2;

    // Generic penalty: up to -5 pts
    result.score -= Math.min(5, genericCount * 2);
    result.score  = Math.max(0, result.score);

    // Feedback
    if (allMetrics >= 3) {
      result.strengths.push(`Experience uses ${allMetrics} quantified metrics — ATS and hiring managers love this.`);
    } else if (allMetrics === 0) {
      result.weaknesses.push(levelSettings.earlyCareer
        ? "Experience examples are not showing measurable impact yet."
        : "Experience section has zero measurable achievements (no %, $, numbers).");
      result.suggestions.push(levelSettings.earlyCareer
        ? "Add measurable impact where you can: project outcomes, grades, users, time saved, or completion volume."
        : "Add metrics to every role: 'Reduced load time by 40%', 'Led a team of 6', 'Served 10k+ users'.");
    } else {
      result.weaknesses.push("Few quantified achievements — add more numbers to strengthen impact.");
      result.suggestions.push("Target at least 3–5 metric-backed bullet points across your experience.");
    }

    if (actionVerbCount >= 5) {
      result.strengths.push(`Strong use of action verbs (${actionVerbCount} detected) — projects an active, results-driven profile.`);
    } else {
      result.weaknesses.push("Weak action verbs in experience — bullet points sound passive.");
      result.suggestions.push("Start every bullet with a strong verb: developed, scaled, automated, reduced, led.");
    }

    if (genericCount > 0) {
      result.weaknesses.push(`Generic filler phrases detected (e.g. 'responsible for', 'assisted with') — these hurt ATS ranking.`);
      result.suggestions.push("Replace passive phrases with achievement-oriented statements.");
    }

    result.summary = allMetrics >= 1 || actionVerbCount >= levelSettings.actionOkay
      ? 'Experience bullets show at least some action and impact signals.'
      : 'Experience content needs stronger action verbs and more measurable outcomes.';

    return result;
  },

  // ----------------------------------------------------------
  //  2. SKILLS QUALITY SCORER  (0–25 pts)
  // ----------------------------------------------------------
  scoreSkills(text, role) {
    const result = { score: 0, strengths: [], weaknesses: [], suggestions: [] };
    const config = ROLE_RULES[role] || ROLE_RULES["Software Engineer"];

    // Required skills
    const foundRequired  = collectMatchedTerms(text, config.required);
    const missingRequired = collectMissingTerms(text, config.required);

    // All role keywords
    const foundKeywords  = collectMatchedTerms(text, config.keywords);

    // Scoring: required coverage (0–15) + breadth bonus (0–10)
    const reqRatio = foundRequired.length / config.required.length;
    result.score  += Math.round(reqRatio * 15);

    const breadthRatio = Math.min(1, foundKeywords.length / config.keywords.length);
    result.score      += Math.round(breadthRatio * 10);

    result.score = Math.min(25, result.score);

    // Feedback
    if (missingRequired.length === 0) {
      result.strengths.push(`All core required skills for ${role} are present.`);
    } else {
      result.weaknesses.push(`Missing critical skills for ${role}: ${missingRequired.join(', ')}.`);
      result.suggestions.push(`Add these must-have skills to pass ATS filters: ${missingRequired.join(', ')}.`);
    }

    if (foundKeywords.length >= Math.ceil(config.keywords.length * 0.7)) {
      result.strengths.push(`Strong keyword coverage for ${role} (${foundKeywords.length}/${config.keywords.length} keywords matched).`);
    } else if (foundKeywords.length < Math.ceil(config.keywords.length * 0.4)) {
      result.weaknesses.push(`Low keyword density for ${role} — ATS may filter this CV out.`);
    }

    result.summary = foundRequired.length === config.required.length
      ? 'Core role skills are well covered.'
      : `Missing ${missingRequired.length} core skill${missingRequired.length === 1 ? '' : 's'} for ${role}.`;

    return result;
  },

  // ----------------------------------------------------------
  //  3. SUMMARY QUALITY SCORER  (0–15 pts)
  // ----------------------------------------------------------
  scoreSummary(text, role, level) {
    const result = { score: 0, strengths: [], weaknesses: [], suggestions: [] };
    const levelSettings = getLevelSettings(level);

    const GENERIC_SUMMARY_PHRASES = [
      'hard-working', 'hardworking', 'team player', 'passionate about', 'detail-oriented',
      'go-getter', 'self-starter', 'results-driven individual', 'dynamic professional',
      'seeking a challenging', 'excellent communication skills', 'fast learner'
    ];

    // Detect summary region (rough heuristic: text around summary/profile heading)
    const summaryMatch = text.match(/(summary|profile|about|objective).{0,600}/i);
    const summaryText  = summaryMatch ? summaryMatch[0] : '';

    const genericCount = GENERIC_SUMMARY_PHRASES.filter(p => summaryText.includes(p)).length;
    const hasRoleRef   = getRoleTerms(role).some((term) => hasFlexibleTerm(summaryText, term));
    const hasYearsExp  = /\d+\+?\s*(years?|yrs?)/.test(summaryText);
    const hasMetric    = /\d+/.test(summaryText);

    // Scoring
    if (hasRoleRef)   result.score += 5;
    if (hasYearsExp)  result.score += 4;
    if (hasMetric)    result.score += 3;
    result.score     -= Math.min(7, genericCount * 2);
    result.score      = Math.max(0, Math.min(15, result.score));

    // Feedback
    if (genericCount >= 2) {
      result.weaknesses.push("Summary is full of generic buzzwords ('hard-working', 'team player') that ATS and recruiters ignore.");
      result.suggestions.push("Rewrite your summary with specific technologies, years of experience, and a concrete achievement.");
    } else if (result.score >= 10) {
      result.strengths.push("Professional summary is specific and role-targeted — strong first impression.");
    }

    if (!hasRoleRef) {
      result.weaknesses.push(`Summary doesn't mention the target role (${role}) or related terms.`);
      result.suggestions.push(`Include the role title or key discipline in your summary (e.g. '${role} with 3 years…').`);
    }

    if (levelSettings.expectYearsInSummary && !hasYearsExp) {
      result.suggestions.push("State your years of experience explicitly in the summary ('5+ years of backend development').");
    }

    result.summary = result.score >= 10
      ? 'Summary is focused and role-aware.'
      : 'Summary needs stronger role targeting and more specific detail.';

    return result;
  },

  // ----------------------------------------------------------
  //  4. PROJECTS QUALITY SCORER  (0–10 pts)
  // ----------------------------------------------------------
  scoreProjects(text, hasProjects) {
    const result = { score: 0, strengths: [], weaknesses: [], suggestions: [] };
    if (!hasProjects) return result;

    const projectMatch = text.match(/(projects?|portfolio).{0,1000}/i);
    const projectText  = projectMatch ? projectMatch[0] : text;

    const TECH_KEYWORDS = [
      'react', 'vue', 'angular', 'node', 'express', 'django', 'flask', 'spring',
      'javascript', 'typescript', 'python', 'java', 'go', 'rust', 'swift',
      'mongodb', 'postgres', 'mysql', 'redis', 'docker', 'aws', 'firebase',
      'rest', 'graphql', 'api', 'git', 'ci/cd', 'kubernetes'
    ];

    const OUTCOME_SIGNALS = [
      'deployed', 'launched', 'live', 'production', 'users', 'clients',
      'increased', 'reduced', 'improved', 'achieved', 'built for', 'serves',
      '%', 'github', 'open source'
    ];

    const techFound    = TECH_KEYWORDS.filter(t => projectText.includes(t));
    const outcomeFound = OUTCOME_SIGNALS.filter(o => projectText.includes(o));

    // Scoring
    if (techFound.length >= 3)    result.score += 5;
    else if (techFound.length >= 1) result.score += 2;

    if (outcomeFound.length >= 2) result.score += 5;
    else if (outcomeFound.length >= 1) result.score += 2;

    result.score = Math.min(10, result.score);

    // Feedback
    if (techFound.length >= 2) {
      result.strengths.push(`Projects section references specific technologies (${techFound.slice(0,3).join(', ')}).`);
    } else {
      result.weaknesses.push("Projects section lacks specific technology stack details.");
      result.suggestions.push("For each project, list the tech stack used (e.g. 'Built with React, Node.js, and MongoDB').");
    }

    if (outcomeFound.length === 0) {
      result.weaknesses.push("Projects describe what was built, but not outcomes or impact.");
      result.suggestions.push("Add outcomes: deployment status, GitHub link, user count, or measurable result for each project.");
    }

    result.summary = hasProjects
      ? (result.score >= 5
        ? 'Projects add meaningful evidence to the resume.'
        : 'Projects are present but need clearer stack and outcome details.')
      : 'No project section was detected.';

    return result;
  },

  // ----------------------------------------------------------
  //  5. KEYWORD COVERAGE SCORER  (0–10 pts)
  // ----------------------------------------------------------
  scoreKeywords(text, role) {
    const result = { score: 0, strengths: [], weaknesses: [], suggestions: [] };
    const config = ROLE_RULES[role] || ROLE_RULES["Software Engineer"];
    const found   = collectMatchedTerms(text, config.keywords);
    const missing = collectMissingTerms(text, config.keywords);

    const ratio  = found.length / config.keywords.length;
    result.score = Math.round(ratio * 10);

    if (found.length >= 3) {
      result.strengths.push(`Role keyword match: ${found.length}/${config.keywords.length} keywords found for ${role}.`);
    } else {
      result.weaknesses.push(`Weak ATS keyword match for ${role} — only ${found.length}/${config.keywords.length} role keywords detected.`);
    }

    if (missing.length > 0) {
      result.suggestions.push(`Add missing role-critical keywords: ${missing.slice(0, 4).join(', ')}.`);
    }

    result.summary = `Matched ${found.length} of ${config.keywords.length} role keywords.`;

    return result;
  },

  // ----------------------------------------------------------
  //  6. BONUS SKILLS SCORER  (0–5 pts)
  // ----------------------------------------------------------
  scoreBonusSkills(text, role) {
    const config = ROLE_RULES[role] || ROLE_RULES["Software Engineer"];
    const bonus  = config.bonus || [];
    const found   = collectMatchedTerms(text, bonus);
    const missing = collectMissingTerms(text, bonus);

    const score = Math.min(5, Math.round((found.length / Math.max(1, bonus.length)) * 5));

    return {
      score,
      found,
      missing,
      summary: found.length
        ? `Bonus skills found: ${found.slice(0, 3).join(', ')}.`
        : 'No bonus skills matched yet.',
    };
  },

  // ----------------------------------------------------------
  //  VALIDATION (unchanged — used by UploadPage)
  // ----------------------------------------------------------
  validateCapabilities(rawText) {
    const text = normalizeAnalysisText(rawText).toLowerCase();
    let bestRole = null;
    let maxScore = 0;
    let bestConfidence = 'low';

    for (const [role, config] of Object.entries(ROLE_RULES)) {
      const aliasMatches = collectMatchedTerms(text, getRoleTerms(role)).length;
      const requiredMatches = collectMatchedTerms(text, config.required).length;
      const keywordMatches = collectMatchedTerms(text, config.keywords).length;
      const weightedScore = (aliasMatches * 3) + (requiredMatches * 2) + keywordMatches;

      if (weightedScore > maxScore) {
        maxScore = weightedScore;
        bestRole = role;
      }
    }

    if (maxScore >= 11) {
      bestConfidence = 'high';
    } else if (maxScore >= 6) {
      bestConfidence = 'medium';
    }

    return {
      bestRole,
      maxMatches: maxScore,
      confidence: bestConfidence,
      isRejected: maxScore < 4,
      isBorderline: maxScore >= 4 && maxScore < 8,
    };
  }
};

window.ResumeIQAnalysisEngine = {
  FileParser,
  ROLE_RULES,
  CVAnalyzer,
};

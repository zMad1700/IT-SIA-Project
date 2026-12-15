// Modern Authentication view and forms (Sign in, Sign up, Forgot password)

import { icon, escapeHtml } from '../utils/dom.js';
import { schools } from '../config/constants.js';
import { refresh } from '../events.js';
import { registrationAssistantMarkup } from '../components/studentAssistant.js';

let currentPage = 'login';
let authMessage = '';
let adminLoginMode = false;

export const getCurrentPage = () => currentPage;
export const isAdminLoginMode = () => adminLoginMode;
export const setCurrentPage = page => {
  currentPage = page;
};

export const toggleAdminLoginMode = () => {
  adminLoginMode = !adminLoginMode;
  authView('login');
  document.querySelector('#login-email')?.focus();
};

export const clearAuthMessage = () => {
  authMessage = '';
};

export const showAuthMessage = (message, type = 'error') => {
  authMessage = `<div class="auth-message-modern ${type}">${icon(
    type === 'success' ? 'check-circle-2' : 'alert-circle',
    16
  )} <span>${escapeHtml(message)}</span></div>`;
  authView(currentPage);
};

export const loginForm = () => `<form class="modern-auth-form" id="login-form">
  ${authMessage}
  <div class="modern-field">
      <label>${adminLoginMode ? 'Administrator email address' : 'Student email address'}</label>
    <div class="input-with-icon">
      <span class="field-leading-icon">${icon('mail', 16)}</span>
      <input id="login-email" class="pill-input icon-padded" type="email" placeholder="${adminLoginMode ? 'admin@school.edu' : 'student@university.edu'}" required>
    </div>
  </div>

  <div class="modern-field">
    <div class="field-label-row">
      <label>Password</label>
      <button type="button" class="label-link-btn" data-view="forgot">Forgot password?</button>
    </div>
    <div class="input-with-icon password-wrap">
      <span class="field-leading-icon">${icon('lock', 16)}</span>
      <input id="login-password" class="pill-input icon-padded" type="password" placeholder="Enter your password" required>
      <button type="button" class="show-pass modern-show-pass" aria-label="Show password">${icon('eye', 16)}</button>
    </div>
  </div>

  <div class="login-options-row">
    <label class="modern-checkbox-label remember-me-label">
      <input type="checkbox" id="login-remember-me">
      <span>Remember this device</span>
    </label>
  </div>

  <button class="primary-pill-btn full-width-btn" type="submit">
    <span>Sign in to Workspace</span>
    ${icon('arrow-right', 16)}
  </button>

  ${adminLoginMode ? '' : `<p class="auth-foot-text">
    Don't have an account? <button type="button" class="auth-text-link" data-view="register">Create student account</button>
  </p>`}
</form>`;

export const registerForm = () => `<form class="modern-auth-form register-form-wide" id="register-form" novalidate>
  ${authMessage}
  <button class="pill-back-btn" type="button" data-view="login">
    ${icon('arrow-left', 14)} <span>Back to sign in</span>
  </button>

  <div class="register-modern-grid">
    <div class="modern-field">
      <label>Last Name</label>
      <input id="last-name" class="pill-input" placeholder="Dela Cruz" required>
    </div>
    <div class="modern-field">
      <label>First Name</label>
      <input id="first-name" class="pill-input" placeholder="Juan" required>
    </div>
    <div class="modern-field wide-field">
      <label>Middle Name</label>
      <input id="middle-name" class="pill-input" placeholder="Santos (optional)">
    </div>

    <div class="scholarship-classification-row wide-field">
      <div class="modern-field">
        <label>Sex</label>
        <div class="select-pill-wrapper">
          <select id="sex" class="pill-select" required>
            <option value="" disabled selected>Choose sex</option>
            <option>Male</option>
            <option>Female</option>
          </select>
        </div>
      </div>
      <div class="modern-field scholarship-status-field wide-field">
        <label>Scholarship Status</label>
        <input id="scholarship-status" type="hidden" value="">
        <div class="scholarship-status-options" role="radiogroup" aria-label="Scholarship status">
          <label class="scholarship-choice">
            <input type="radio" name="scholarship-status-choice" value="Scholar" required>
            <span class="scholarship-choice-pill">
              <span class="scholarship-choice-dot" aria-hidden="true"></span>
              <span class="scholarship-choice-text">Already scholar</span>
            </span>
          </label>
          <label class="scholarship-choice non-scholar-choice">
            <input type="radio" name="scholarship-status-choice" value="Non-Scholar" required>
            <span class="scholarship-choice-pill">
              <span class="scholarship-choice-dot" aria-hidden="true"></span>
              <span class="scholarship-choice-text">Not scholar</span>
            </span>
          </label>
        </div>
      </div>
      <div class="modern-field" hidden>
        <label>Scholar Type</label>
        <div class="select-pill-wrapper">
          <select id="scholar-type" class="pill-select" required>
            <option value="" disabled selected>Choose scholar type</option>
            <option>Old scholar</option>
            <option>New scholar</option>
          </select>
        </div>
      </div>
    </div>

    <div class="modern-field wide-field">
      <label>Birth Date</label>
      <input id="birth-date" class="pill-input" type="date" required>
    </div>
    <div class="modern-field wide-field">
      <label>Contact Number</label>
      <input id="register-contact" class="pill-input" type="tel" inputmode="numeric" placeholder="09XX XXX XXXX" required>
    </div>

    <div class="modern-field">
      <label>Purok / Street</label>
      <input id="purok" class="pill-input" placeholder="Purok 1" required>
    </div>
    <div class="modern-field">
      <label>Barangay</label>
      <input id="barangay" class="pill-input" placeholder="Barangay" required>
    </div>
    <div class="modern-field wide-field">
      <label>Municipality / City</label>
      <input id="municipality" class="pill-input" placeholder="City or Municipality" required>
    </div>

    <div class="modern-field wide-field">
      <label>Partner University / College</label>
      <div class="select-pill-wrapper">
        <select id="school" class="pill-select" required>
          <option value="" disabled selected>Choose partner school</option>
          ${schools.map(school => `<option>${school}</option>`).join('')}
        </select>
      </div>
    </div>

    <div class="modern-field">
      <label>Year Level</label>
      <div class="select-pill-wrapper">
        <select id="year-level" class="pill-select" required>
          <option value="" disabled selected>Choose year level</option>
          <option>1st Year</option>
          <option>2nd Year</option>
          <option>3rd Year</option>
          <option>4th Year</option>
        </select>
      </div>
    </div>
    <div class="modern-field">
      <label>Course / Degree</label>
      <input id="course" class="pill-input" placeholder="e.g. BS Information Technology" required>
    </div>

    <div class="modern-field wide-field">
      <label>Official Email Address</label>
      <input id="register-email" class="pill-input" type="email" placeholder="student@university.edu" required>
    </div>
    <div class="modern-field">
      <label>Create Password</label>
      <div class="input-with-icon password-wrap">
        <input id="register-password" class="pill-input" type="password" minlength="6" placeholder="At least 6 characters" required>
        <button type="button" class="show-pass modern-show-pass" aria-label="Show password">${icon('eye', 16)}</button>
      </div>
      <div class="password-strength-container" id="register-password-strength" hidden>
        <div class="strength-bar-track">
          <div class="strength-bar-fill" id="register-strength-fill"></div>
        </div>
        <div class="strength-label-row">
          <span class="strength-label-text">Strength:</span>
          <span class="strength-score-text" id="register-strength-score">Weak</span>
        </div>
      </div>
    </div>
    <div class="modern-field">
      <label>Confirm Password</label>
      <div class="input-with-icon password-wrap">
        <input id="register-confirm-password" class="pill-input" type="password" minlength="6" placeholder="Re-enter password" required>
        <button type="button" class="show-pass modern-show-pass" aria-label="Show password">${icon('eye', 16)}</button>
      </div>
      <div class="password-match-hint" id="register-match-hint"></div>
    </div>
  </div>

  <label class="modern-checkbox-label">
    <input type="checkbox" required>
    <span>I verify that all submitted academic and personal records are authentic.</span>
  </label>

  <div class="registration-review-actions">
    <button class="secondary-pill-btn full-width-btn" type="button" data-registration-review>
      ${icon('scan-search', 15)} <span>Review form with AI</span>
    </button>
    <div id="registration-review-feedback" class="registration-review-feedback" hidden aria-live="polite"></div>
  </div>

  <button class="primary-pill-btn full-width-btn" type="submit">
    <span>Create Student Account</span>
    ${icon('arrow-right', 16)}
  </button>
</form>`;

export const forgotForm = () => `<form class="modern-auth-form" id="forgot-form">
  ${authMessage}
  <button class="pill-back-btn" type="button" data-view="login">
    ${icon('arrow-left', 14)} <span>Back to sign in</span>
  </button>

  <div class="recovery-mode-card">
    <div class="recovery-mode-icon">${icon('shield-alert', 20)}</div>
    <div>
      <h3 class="recovery-mode-title">Self-Service Account Recovery</h3>
      <p class="recovery-mode-desc">Enter your registered student email and verification details to reset your password or submit an expedited recovery ticket to administrators.</p>
    </div>
  </div>

  <div class="modern-field">
    <label>Registered Student Email</label>
    <div class="input-with-icon">
      <span class="field-leading-icon">${icon('mail', 16)}</span>
      <input id="forgot-email" class="pill-input icon-padded" type="email" placeholder="student@scholarhub.local" required>
    </div>
  </div>

  <div class="modern-field">
    <label>Registered Mobile Number</label>
    <div class="input-with-icon">
      <span class="field-leading-icon">${icon('phone', 16)}</span>
      <input id="forgot-phone" class="pill-input icon-padded" type="tel" placeholder="09XX XXX XXXX" required>
    </div>
    <span class="field-helper-text">Used to verify student identity against official account records.</span>
  </div>

  <div class="modern-field">
    <label>New Password</label>
    <div class="input-with-icon password-wrap">
      <span class="field-leading-icon">${icon('lock', 16)}</span>
      <input id="forgot-password" class="pill-input icon-padded" type="password" minlength="6" placeholder="Enter new password" required>
      <button type="button" class="show-pass modern-show-pass" aria-label="Show password">${icon('eye', 16)}</button>
    </div>
    <div class="password-strength-container" id="forgot-password-strength" hidden>
      <div class="strength-bar-track">
        <div class="strength-bar-fill" id="forgot-strength-fill"></div>
      </div>
      <div class="strength-label-row">
        <span class="strength-label-text">Strength:</span>
        <span class="strength-score-text" id="forgot-strength-score">Weak</span>
      </div>
    </div>
  </div>

  <div class="modern-field">
    <label>Confirm New Password</label>
    <div class="input-with-icon password-wrap">
      <span class="field-leading-icon">${icon('lock', 16)}</span>
      <input id="forgot-confirm-password" class="pill-input icon-padded" type="password" minlength="6" placeholder="Re-enter new password" required>
      <button type="button" class="show-pass modern-show-pass" aria-label="Show password">${icon('eye', 16)}</button>
    </div>
    <div class="password-match-hint" id="forgot-match-hint"></div>
  </div>

  <button class="primary-pill-btn full-width-btn" type="submit">
    <span>Reset &amp; Update Password</span>
    ${icon('check-circle-2', 16)}
  </button>

  <div class="recovery-fallback-box">
    <p class="recovery-fallback-text">Forgot your registered phone number or need administrative help?</p>
    <button type="button" class="secondary-pill-btn full-width-btn" id="forgot-submit-ticket-btn">
      ${icon('life-buoy', 15)}
      <span>Submit Recovery Request Ticket</span>
    </button>
  </div>
</form>`;

export const authView = (mode = 'login') => {
  currentPage = mode;
  if (mode !== 'login') adminLoginMode = false;
  const copy = {
    login: adminLoginMode
      ? ['Administrator Sign In', 'Sign in with your administrator account to manage ScholarHub.']
      : ['Welcome to ScholarHub', 'Sign in to access your scholarship workspace and application records.'],
    register: ['Create Student Account', 'Join verified students accessing partner scholarship programs.'],
    forgot: ['Password Recovery', 'Request a reset ticket for your registered scholarship account.']
  }[mode] || ['Welcome to ScholarHub', 'Sign in to access your scholarship workspace.'];

  const app = document.querySelector('#app');
  if (!app) return;

  app.innerHTML = `<main class="auth-shell-modern ${mode === 'login' ? 'auth-screen-login' : ''}">
    <button class="round-action-btn theme-toggle auth-theme-toggle" type="button" aria-label="Toggle night or light mode" title="Switch night / light mode">
      <span class="theme-icon-sun">${icon('sun', 17)}</span>
      <span class="theme-icon-moon">${icon('moon', 17)}</span>
    </button>
    ${mode === 'login' ? `<section class="auth-login-visual" aria-label="ScholarHub information">
      <div class="auth-visual-copy">
        <span class="auth-visual-eyebrow">YOUR SCHOLARSHIP JOURNEY</span>
        <h2>One place for your<br><em>next chapter.</em></h2>
        <p>Stay on top of your scholarship, academic records, renewal requirements, and important updates.</p>
      </div>
      <div class="auth-visual-bottom">${icon('lock', 14)} Secure access for registered scholars</div>
    </section>` : ''}
    <div class="auth-glass-container">
      <div class="auth-brand-badge">
        <div class="brand-logo-icon">${icon('graduation-cap', 24)}</div>
        <span class="brand-title">Scholar<span>Hub</span></span>
      </div>

      <div class="auth-heading-block">
        <h1 class="auth-main-title">${copy[0]}</h1>
        <p class="auth-sub-title">${copy[1]}</p>
      </div>

      <div class="auth-form-card">
        ${mode === 'login' ? loginForm() : mode === 'register' ? registerForm() : forgotForm()}
      </div>

      ${mode === 'register' ? registrationAssistantMarkup() : ''}

      <div class="auth-footer-bar">
        <span>© 2026 ScholarHub Information System · Powered by Advanced Cloud Architecture</span>
      </div>
    </div>
    ${mode === 'login' ? `<button class="admin-access-toggle ${adminLoginMode ? 'active' : ''}" type="button" data-admin-access-toggle aria-label="${adminLoginMode ? 'Switch to student sign in' : 'Open administrator sign in'}" aria-pressed="${adminLoginMode}" title="${adminLoginMode ? 'Administrator sign in selected' : 'Administrator sign in'}">${icon('lock', 15)}</button>` : ''}
  </main>`;

  refresh();
};

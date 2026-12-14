// Global delegated click and submit handlers for the 3 AI assistants, registration form review, and sign-out

import { supabase } from '../services/supabase.js';
import { setAccountsCache } from '../services/storage.js';
import { openLogoutModal } from '../components/modals.js';
import { clearAuthMessage } from '../views/auth.js';
import { navigateTo } from '../router.js';
import { stopRealtimeSync } from '../services/realtime.js';
import { askStudentAssistant } from '../services/studentAssistant.js';
import { askAdminAssistant } from '../services/adminAssistant.js';
import { askRegistrationAssistant } from '../services/registrationAssistant.js';

const REGISTRATION_REQUIRED_FIELDS = [
  ['last-name', 'last_name'], ['first-name', 'first_name'], ['sex', 'sex'],
  ['scholarship-status', 'scholarship_status'], ['birth-date', 'birth_date'],
  ['register-contact', 'contact_number'], ['purok', 'purok'], ['barangay', 'barangay'],
  ['municipality', 'municipality'], ['school', 'school'], ['year-level', 'year_level'],
  ['course', 'course'], ['register-email', 'email'], ['register-password', 'password'],
  ['register-confirm-password', 'password_confirmation']
];

export const registrationIssueLabels = {
  last_name: 'Last name', first_name: 'First name', sex: 'Sex', scholarship_status: 'Scholarship status',
  scholar_type: 'Scholar type', birth_date: 'Birth date', contact_number: 'Contact number',
  purok: 'Purok / Street', barangay: 'Barangay', municipality: 'Municipality / City',
  school: 'Partner University / College', year_level: 'Year level', course: 'Course / Degree',
  email: 'Official email address', password: 'Password', password_confirmation: 'Confirm password',
  authenticity: 'Authenticity confirmation'
};

const ASSISTANT_WIDGETS = [
  {
    root: '[data-registration-assistant]',
    toggle: '[data-registration-assistant-toggle]',
    close: '[data-registration-assistant-close]',
    panel: '[data-registration-assistant-panel]',
    input: '#registration-assistant-input'
  },
  {
    root: '[data-student-assistant]',
    toggle: '[data-assistant-toggle]',
    close: '[data-assistant-close]',
    panel: '[data-assistant-panel]',
    input: '#student-assistant-input'
  },
  {
    root: '[data-admin-assistant]',
    toggle: '[data-admin-assistant-toggle]',
    close: '[data-admin-assistant-close]',
    panel: '[data-admin-assistant-panel]',
    input: '#admin-assistant-input'
  }
];

const ASSISTANT_FORMS = [
  {
    formSelector: '[data-admin-assistant-form]',
    rootSelector: '[data-admin-assistant]',
    inputSelector: '#admin-assistant-input',
    messagesSelector: '[data-admin-assistant-messages]',
    loadingText: 'Checking the admin workflow…',
    privacyText: 'For privacy, remove email addresses, phone numbers, and passwords before asking.',
    unavailableText: 'The admin assistant is unavailable.',
    ask: (question, history) => askAdminAssistant(question, history)
  },
  {
    formSelector: '[data-registration-assistant-form]',
    rootSelector: '[data-registration-assistant]',
    inputSelector: '#registration-assistant-input',
    messagesSelector: '[data-registration-assistant-messages]',
    loadingText: 'Checking the form guidance…',
    privacyText: 'For your privacy, remove personal details such as emails, phone numbers, or passwords, then ask again.',
    unavailableText: 'The registration assistant is unavailable. Please use the form hints or Help Center.',
    ask: (question, history) => askRegistrationAssistant({ question, issues: [], history })
  },
  {
    formSelector: '[data-assistant-form]',
    rootSelector: '[data-student-assistant]',
    inputSelector: '#student-assistant-input',
    messagesSelector: '[data-assistant-messages]',
    loadingText: 'Let me check that for you…',
    privacyText: 'For your privacy, remove personal details such as emails, phone numbers, or passwords, then ask again.',
    unavailableText: 'The assistant is unavailable. Please use the Help Center.',
    ask: (question, history) => askStudentAssistant(question, history)
  }
];

export const collectRegistrationIssues = () => {
  const form = document.querySelector('#register-form');
  if (!form) return [];
  const issues = [];
  const valueOf = id => form.querySelector(`#${id}`)?.value?.trim() || '';
  const add = (field, reason) => issues.push({ field, reason });

  REGISTRATION_REQUIRED_FIELDS.forEach(([id, field]) => {
    const input = form.querySelector(`#${id}`);
    if (!input || input.disabled) return;
    if (!valueOf(id)) add(field, 'required');
  });
  if (valueOf('register-email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valueOf('register-email'))) {
    add('email', 'invalid_format');
  }
  if (valueOf('register-contact') && !/^\+?[0-9\s-]{7,20}$/.test(valueOf('register-contact'))) {
    add('contact_number', 'invalid_format');
  }
  if (valueOf('register-password') && valueOf('register-password').length < 6) add('password', 'too_short');
  if (valueOf('register-confirm-password') && valueOf('register-password') !== valueOf('register-confirm-password')) {
    add('password_confirmation', 'does_not_match');
  }
  if (valueOf('scholarship-status') === 'Scholar' && !valueOf('scholar-type')) add('scholar_type', 'required');
  if (!form.querySelector('input[type="checkbox"]')?.checked) add('authenticity', 'not_confirmed');
  return issues;
};

export const showRegistrationFeedback = (message, type = 'warning') => {
  const feedback = document.querySelector('#registration-review-feedback');
  if (!feedback) return;
  feedback.hidden = false;
  feedback.className = `registration-review-feedback ${type}`;
  feedback.textContent = message;
};

const hasPersonalDetails = text =>
  /\b[^\s@]+@[^\s@]+\.[^\s@]+\b/.test(text) ||
  /(?:password|passcode|pin)\s*[:=]\s*\S+/i.test(text) ||
  /(?:\+?\d[\d\s().-]{7,}\d)/.test(text);

const collectAssistantHistory = container => {
  if (!container) return [];
  return [...container.querySelectorAll('.assistant-message:not(.assistant-message-warning):not(.assistant-message-pending)')]
    .slice(-6)
    .map(el => ({
      role: el.classList.contains('assistant-message-user') ? 'user' : 'assistant',
      text: el.textContent?.trim() || ''
    }))
    .filter(item => item.text);
};

const appendAssistantMessage = (container, content, kind) => {
  const message = document.createElement('div');
  message.className = `assistant-message ${kind}`;
  message.textContent = content;
  container.append(message);
  container.scrollTop = container.scrollHeight;
  return message;
};

const reviewRegistrationForm = async button => {
  const issues = collectRegistrationIssues();
  if (!issues.length) {
    showRegistrationFeedback('The required fields pass the basic checks. Please review your details before creating the account.', 'success');
    return;
  }
  const descriptions = issues.map(issue => `${registrationIssueLabels[issue.field]}: ${issue.reason.replaceAll('_', ' ')}`).join('; ');
  button.disabled = true;
  button.querySelector('span').textContent = 'Reviewing fields...';
  try {
    const answer = await askRegistrationAssistant({
      question: 'Explain how to correct these registration fields. Do not ask me to send the actual values.',
      issues
    });
    showRegistrationFeedback(answer, 'warning');
  } catch (error) {
    showRegistrationFeedback(`Found: ${descriptions}. ${error.message || 'Use Help with this form for guidance.'}`, 'warning');
  } finally {
    button.disabled = false;
    button.querySelector('span').textContent = 'Review form with AI';
  }
};

const toggleAssistantWidget = (target, open) => {
  for (const config of ASSISTANT_WIDGETS) {
    const trigger = target?.closest?.(open ? config.toggle : config.close);
    if (!trigger) continue;
    const widget = trigger.closest(config.root);
    const panel = widget?.querySelector(config.panel);
    if (open) {
      if (panel) {
        panel.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        panel.querySelector(config.input)?.focus();
        window.lucide?.createIcons?.();
      }
    } else {
      if (panel) panel.hidden = true;
      widget?.querySelector(config.toggle)?.setAttribute('aria-expanded', 'false');
    }
    return true;
  }
  return false;
};

const handleAssistantSubmit = async (form, config) => {
  if (form.dataset.busy === 'true') return;
  const input = form.querySelector(config.inputSelector);
  const messages = form.closest(config.rootSelector)?.querySelector(config.messagesSelector);
  const question = input?.value.trim();
  if (!question || !messages) return;

  if (hasPersonalDetails(question)) {
    appendAssistantMessage(messages, config.privacyText, 'assistant-message-warning');
    input.value = '';
    return;
  }

  const history = collectAssistantHistory(messages);
  appendAssistantMessage(messages, question, 'assistant-message-user');
  input.value = '';
  input.disabled = true;
  form.querySelector('button[type="submit"]')?.setAttribute('disabled', 'true');
  form.dataset.busy = 'true';

  const pending = appendAssistantMessage(messages, config.loadingText, 'assistant-message-bot assistant-message-pending');
  try {
    pending.textContent = await config.ask(question, history);
    pending.classList.remove('assistant-message-pending');
  } catch (error) {
    pending.textContent = error.message || config.unavailableText;
    pending.classList.remove('assistant-message-pending');
    pending.classList.add('assistant-message-warning');
  } finally {
    input.disabled = false;
    form.querySelector('button[type="submit"]')?.removeAttribute('disabled');
    form.dataset.busy = 'false';
    input.focus();
  }
};

if (!window._scholarHubGlobalDelegatorsBound) {
  window._scholarHubGlobalDelegatorsBound = true;

  document.addEventListener('click', async event => {
    if (toggleAssistantWidget(event.target, true)) return;
    if (toggleAssistantWidget(event.target, false)) return;

    const reviewButton = event.target?.closest?.('[data-registration-review]');
    if (reviewButton) {
      await reviewRegistrationForm(reviewButton);
      return;
    }

    const logoutButton = event.target?.closest?.('.logout');
    if (!logoutButton) return;
    event.preventDefault();
    openLogoutModal(async () => {
      try {
        if (supabase) await supabase.auth.signOut({ scope: 'local' });
      } catch (error) {
        console.warn('Could not complete cloud sign out; clearing the local session.', error);
      } finally {
        stopRealtimeSync();
        localStorage.removeItem('scholarHubCurrentUser');
        sessionStorage.removeItem('scholarHubCurrentUser');
        if (supabase) {
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key && key.startsWith('scholarHub') && key !== 'scholarHubTheme') {
              localStorage.removeItem(key);
            }
          }
          sessionStorage.clear();
        }
        setAccountsCache([]);
        clearAuthMessage();
        navigateTo('login', true);
      }
    });
  });

  document.addEventListener('submit', async event => {
    for (const config of ASSISTANT_FORMS) {
      const form = event.target?.closest?.(config.formSelector);
      if (form) {
        event.preventDefault();
        await handleAssistantSubmit(form, config);
        return;
      }
    }
  });
}

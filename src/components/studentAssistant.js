import { icon } from '../utils/dom.js';

export const registrationAssistantMarkup = () => `<div class="student-assistant registration-assistant" data-registration-assistant>
  <button class="student-assistant-launcher" type="button" data-registration-assistant-toggle aria-label="Get help with student account registration" aria-expanded="false">
    ${icon('sparkles', 19)}
    <span>Help with this form</span>
  </button>
  <section class="student-assistant-panel" data-registration-assistant-panel hidden aria-label="Registration form assistant">
    <header class="student-assistant-header">
      <div class="student-assistant-heading">
        <span class="student-assistant-mark">${icon('sparkles', 17)}</span>
        <div><strong>Account Setup Help</strong><small>Registration assistant</small></div>
      </div>
      <button type="button" class="student-assistant-close" data-registration-assistant-close aria-label="Close assistant">${icon('x', 18)}</button>
    </header>
    <div class="student-assistant-messages" data-registration-assistant-messages aria-live="polite">
      <div class="assistant-message assistant-message-bot">I can explain each field and help fix form errors. Use "Review form with AI" to check for missing or invalid fields.</div>
    </div>
    <p class="student-assistant-privacy">Your question is sent to the AI provider. Do not include names, emails, passwords, phone numbers, or other personal details. Form review sends field names and error types only.</p>
    <form class="student-assistant-form" data-registration-assistant-form>
      <label class="sr-only" for="registration-assistant-input">Ask about the account form</label>
      <textarea id="registration-assistant-input" class="student-assistant-input" rows="2" maxlength="600" placeholder="Ask what a field means..." required></textarea>
      <button class="student-assistant-send" type="submit" aria-label="Send question">${icon('send', 17)}</button>
    </form>
  </section>
</div>`;

export const studentAssistantMarkup = () => `<div class="student-assistant" data-student-assistant>
  <button class="student-assistant-launcher" type="button" data-assistant-toggle aria-label="Open ScholarHub AI assistant" aria-expanded="false">
    ${icon('messages-square', 20)}
    <span>Ask ScholarHub</span>
  </button>
  <section class="student-assistant-panel" data-assistant-panel hidden aria-label="ScholarHub AI assistant">
    <header class="student-assistant-header">
      <div class="student-assistant-heading">
        <span class="student-assistant-mark">${icon('sparkles', 17)}</span>
        <div><strong>ScholarHub Assistant</strong><small>Student support</small></div>
      </div>
      <button type="button" class="student-assistant-close" data-assistant-close aria-label="Close assistant">${icon('x', 18)}</button>
    </header>
    <div class="student-assistant-messages" data-assistant-messages aria-live="polite">
      <div class="assistant-message assistant-message-bot">Hi! Ask me about using ScholarHub, applications, or where to get support.</div>
    </div>
    <p class="student-assistant-privacy">Please do not send passwords or private information. Messages are sent to the AI provider to answer and are not saved in ScholarHub.</p>
    <form class="student-assistant-form" data-assistant-form>
      <label class="sr-only" for="student-assistant-input">Your question</label>
      <textarea id="student-assistant-input" class="student-assistant-input" rows="2" maxlength="800" placeholder="Ask a ScholarHub question..." required></textarea>
      <button class="student-assistant-send" type="submit" aria-label="Send question">${icon('send', 17)}</button>
    </form>
  </section>
</div>`;

export const adminAssistantMarkup = () => `<div class="student-assistant" data-admin-assistant>
  <button class="student-assistant-launcher" type="button" data-admin-assistant-toggle aria-label="Open ScholarHub admin assistant" aria-expanded="false">
    ${icon('messages-square', 20)}
    <span>Ask ScholarHub</span>
  </button>
  <section class="student-assistant-panel" data-admin-assistant-panel hidden aria-label="ScholarHub admin assistant">
    <header class="student-assistant-header">
      <div class="student-assistant-heading">
        <span class="student-assistant-mark">${icon('sparkles', 17)}</span>
        <div><strong>ScholarHub Assistant</strong><small>Administrator support</small></div>
      </div>
      <button type="button" class="student-assistant-close" data-admin-assistant-close aria-label="Close assistant">${icon('x', 18)}</button>
    </header>
    <div class="student-assistant-messages" data-admin-assistant-messages aria-live="polite">
      <div class="assistant-message assistant-message-bot">Ask me how to use admin tools, review workflows, schedules, announcements, or Excel import and export.</div>
    </div>
    <p class="student-assistant-privacy">Do not send passwords, API keys, or private student details. This assistant cannot access student records.</p>
    <form class="student-assistant-form" data-admin-assistant-form>
      <label class="sr-only" for="admin-assistant-input">Your question</label>
      <textarea id="admin-assistant-input" class="student-assistant-input" rows="2" maxlength="800" placeholder="Ask an admin workflow question..." required></textarea>
      <button class="student-assistant-send" type="submit" aria-label="Send question">${icon('send', 17)}</button>
    </form>
  </section>
</div>`;

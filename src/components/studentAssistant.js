import { icon } from '../utils/dom.js';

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
    <p class="student-assistant-privacy">Please don’t send passwords or private information. Messages are sent to the AI provider to answer and aren’t saved in ScholarHub.</p>
    <form class="student-assistant-form" data-assistant-form>
      <label class="sr-only" for="student-assistant-input">Your question</label>
      <textarea id="student-assistant-input" class="student-assistant-input" rows="2" maxlength="800" placeholder="Ask a ScholarHub question…" required></textarea>
      <button class="student-assistant-send" type="submit" aria-label="Send question">${icon('send', 17)}</button>
    </form>
  </section>
</div>`;

// Modern Student Help Center view with threaded conversations and issue categorization

import { icon, escapeHtml } from '../../utils/dom.js';
import { postTime } from '../../utils/formatters.js';
import { getCurrentUser } from '../../services/auth.js';
import { getHelpRequests } from '../../services/storage.js';
import { sidebar, topbar } from '../../components/layout.js';
import { refresh } from '../../events.js';

export const helpCenterPage = () => {
  const app = document.querySelector('#app');
  if (!app) return;

  const user = getCurrentUser();
  const userEmail = String(user?.email || '').toLowerCase();
  const userId = String(user?.id || '').toLowerCase();
  const myTickets = getHelpRequests()
    .filter(ticket =>
      (userEmail && String(ticket.userEmail || '').toLowerCase() === userEmail) ||
      (userId && String(ticket.studentId || ticket.student_id || '').toLowerCase() === userId)
    )
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  app.innerHTML = `<div class="portal">
    <div class="sidebar-backdrop"></div>
    ${sidebar(false, 'help-center')}
    <div class="main">
      ${topbar(false, 'help-center')}
      <main class="content">
        <!-- Hero Header -->
        <section class="dashboard-hero-header">
          <div class="hero-header-text">
            <button class="pill-back-btn" data-back-dashboard data-page="overview">
              ${icon('arrow-left', 14)} <span>Back to dashboard</span>
            </button>
            <h1 class="hero-page-title">Student Support &amp; Help Center</h1>
            <p class="hero-page-subtitle">Submit an inquiry directly to scholarship administration.</p>
          </div>
        </section>

        <!-- Help Request Form Card -->
        <section class="modern-card profile-editor-card help-center-form-card">
          <div class="card-header">
            <div class="help-center-card-heading">
              <span class="help-center-heading-icon">${icon('messages-square', 19)}</span>
              <div>
                <h2 class="card-title">Submit an inquiry</h2>
                <p class="card-subtitle">Send a question to the scholarship administration office.</p>
              </div>
            </div>
            <span class="status-pill status-pill-info">${icon('life-buoy', 13)} Official Support</span>
          </div>

          <div id="help-form-feedback"></div>

          <div class="help-center-body-grid">
            <form id="help-request-form" class="modern-editor-form">
              <div class="form-grid-row">
                <div class="modern-field">
                  <label for="help-category">Inquiry category</label>
                  <div class="select-pill-wrapper">
                    <select id="help-category" class="pill-select" required>
                      <option value="" disabled selected>Select category...</option>
                      <option value="Renewal Inquiry">Renewal Inquiry</option>
                      <option value="Document Verification">Document Verification</option>
                      <option value="Disbursement Concern">Disbursement Concern</option>
                      <option value="Account / Profile Issue">Account / Profile Issue</option>
                      <option value="General Concern">General Concern</option>
                    </select>
                  </div>
                </div>
                <div class="modern-field">
                  <label for="help-subject">Subject</label>
                  <input id="help-subject" class="pill-input" maxlength="100" placeholder="Briefly describe what you need help with" required>
                </div>
              </div>
              <div class="modern-field">
                <label for="help-message">How can we help?</label>
                <textarea id="help-message" class="pill-textarea" maxlength="1000" placeholder="Share the details that will help our team understand your question." required></textarea>
                <span class="help-center-field-hint">Please don’t include your password or other sensitive sign-in details.</span>
              </div>
              <div class="help-center-submit-row">
                <span>${icon('lock', 14)} Your inquiry is sent securely to the scholarship office.</span>
                <button class="primary-pill-btn" type="submit">
                  ${icon('send', 15)}
                  <span>Send inquiry</span>
                </button>
              </div>
            </form>

            <aside class="help-center-guide">
              <span class="help-guide-eyebrow">SUPPORT PROCESS</span>
              <h3>What happens next?</h3>
              <p class="help-guide-intro">Your message goes to the scholarship administration team for review.</p>
              <div class="help-guide-steps">
                <div><b>01</b><span><strong>We receive your inquiry</strong><small>Your message is added to the office review queue.</small></span></div>
                <div><b>02</b><span><strong>The office reviews it</strong><small>The team checks the details and routes it as needed.</small></span></div>
                <div><b>03</b><span><strong>Watch for an update</strong><small>Replies and notices appear in your Notifications.</small></span></div>
              </div>
              <div class="help-guide-note">${icon('clock-3', 15)} Response time may vary during busy periods.</div>
            </aside>
          </div>
        </section>

        <!-- Student Ticket History & Threaded Replies -->
        <section class="modern-card table-section-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">My Support Inquiries</h2>
              <p class="card-subtitle">Track coordinator responses and send follow-up replies on your submitted tickets.</p>
            </div>
            <span class="status-pill status-pill-info">${myTickets.length} Ticket${myTickets.length === 1 ? '' : 's'}</span>
          </div>

          <div class="help-request-list">
            ${
              myTickets.length
                ? myTickets
                    .map(ticket => {
                      const category = ticket.category || 'General Concern';
                      const thread = Array.isArray(ticket.thread) && ticket.thread.length
                        ? ticket.thread
                        : [
                            ...(ticket.message ? [{ sender: 'student', senderName: user?.name || 'You', text: ticket.message, createdAt: ticket.createdAt }] : []),
                            ...(ticket.adminReply ? [{ sender: 'admin', senderName: 'Scholarship Office', text: ticket.adminReply, createdAt: ticket.repliedAt || ticket.createdAt }] : [])
                          ];

                      return `<article class="help-ticket-card">
                        <div class="help-ticket-header">
                          <div>
                            <h3 class="help-ticket-subject">${escapeHtml(ticket.subject)}</h3>
                            <span class="date-cell">${ticket.createdAt ? postTime(ticket.createdAt) : 'Recently'}</span>
                          </div>
                          <div class="help-ticket-meta">
                            <span class="help-category-pill" data-category="${escapeHtml(category)}">${icon('tag', 12)} ${escapeHtml(category)}</span>
                            <span class="status-pill ${ticket.status === 'Resolved' ? 'status-pill-done' : 'status-pill-pending'}">${escapeHtml(ticket.status || 'Pending')}</span>
                          </div>
                        </div>

                        <div class="ticket-conversation-thread">
                          ${thread
                            .map(msg => {
                              const isAdmin = msg.sender === 'admin';
                              return `<div class="thread-bubble ${isAdmin ? 'admin' : 'student'}">
                                <div class="thread-bubble-header">
                                  <strong>${isAdmin ? icon('shield', 13) : icon('user', 13)} ${escapeHtml(msg.senderName || (isAdmin ? 'Scholarship Office' : 'You'))}</strong>
                                  <small>${msg.createdAt || msg.timestamp ? postTime(msg.createdAt || msg.timestamp) : ''}</small>
                                </div>
                                <p class="thread-bubble-text">${escapeHtml(msg.text || msg.message || '')}</p>
                              </div>`;
                            })
                            .join('')}
                        </div>

                        <form class="student-followup-form" data-ticket-id="${escapeHtml(ticket.id)}" style="margin-top:12px;display:flex;gap:8px;align-items:center;">
                          <input class="pill-input student-followup-input" type="text" maxlength="1000" placeholder="Send a follow-up message..." required style="flex:1;">
                          <button class="secondary-pill-btn" type="submit">
                            ${icon('send', 14)} <span>Reply</span>
                          </button>
                        </form>
                      </article>`;
                    })
                    .join('')
                : `<div class="empty-state-card">
                    <div class="empty-state-icon-wrap">${icon('inbox', 26)}</div>
                    <h3 class="empty-state-title">No Support Inquiries Yet</h3>
                    <p class="empty-state-desc">When you submit an inquiry above, your conversation thread and coordinator replies will appear here.</p>
                    <div class="empty-state-cta-wrap">
                      <button type="button" class="primary-pill-btn" data-focus-ticket-form>
                        ${icon('plus', 14)} <span>Submit Support Inquiry</span>
                      </button>
                    </div>
                  </div>`
            }
          </div>
        </section>

      </main>
    </div>
  </div>`;

  refresh();
};

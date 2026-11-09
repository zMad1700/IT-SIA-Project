// Admin announcement publishing and history page

import { icon } from '../../utils/dom.js';
import { sidebar, topbar } from '../../components/layout.js';
import { adminUpdatesMarkup } from '../../components/announcements.js';
import { refresh } from '../../events.js';

export const adminAnnouncementsPage = () => {
  const app = document.querySelector('#app');
  if (!app) return;

  app.innerHTML = `<div class="portal admin">
    <div class="sidebar-backdrop"></div>
    ${sidebar(true, 'announcements')}
    <div class="main">
      ${topbar(true, 'announcements')}
      <main class="content">
        <section class="dashboard-hero-header">
          <div class="hero-header-text">
            <button class="pill-back-btn" data-back-dashboard>${icon('arrow-left', 14)} <span>Back to dashboard</span></button>
            <h1 class="hero-page-title">Announcements</h1>
            <p class="hero-page-subtitle">Post scholar acceptance notices and official updates for students.</p>
          </div>
        </section>
        ${adminUpdatesMarkup()}
      </main>
    </div>
  </div>`;

  refresh();
};

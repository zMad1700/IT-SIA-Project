// Permanent First-Semester New Scholars Archive View (isolated from Active/Old/Inactive rosters)

import { icon, escapeHtml } from '../../utils/dom.js';
import { schools } from '../../config/constants.js';
import { getSelectedAcademicTerm, getAcademicTerms } from '../../services/academicTerms.js';
import { getNewScholarRecords } from '../../services/newScholarRecords.js';
import { sidebar, topbar } from '../../components/layout.js';
import { refresh } from '../../events.js';

export const adminNewScholarsArchive = () => {
  const app = document.querySelector('#app');
  if (!app) return;

  const selectedTerm = getSelectedAcademicTerm();
  const terms = getAcademicTerms();
  const fallbackYear = selectedTerm?.academicYear || terms.at(-1)?.academicYear || '2026-2027';
  const academicYear = fallbackYear;
  const isFirstSemester = !selectedTerm || selectedTerm.semester === 'First Semester';
  const records = getNewScholarRecords(academicYear);

  app.innerHTML = `<div class="portal admin">
    <div class="sidebar-backdrop"></div>
    ${sidebar(true, 'overview')}
    <div class="main">
      ${topbar(true, 'new-scholars')}
      <main class="content">
        <section class="dashboard-hero-header">
          <div class="hero-header-text">
            <button class="pill-back-btn" data-back-dashboard>
              ${icon('arrow-left', 14)} <span>Back to dashboard</span>
            </button>
            <h1 class="hero-page-title">New Scholars</h1>
            <p class="hero-page-subtitle">First Semester (${escapeHtml(academicYear)}) · ${records.length} recorded newly passed scholars (permanent admin archive; does not add to Active, Old, or Inactive rosters).</p>
          </div>
          <div class="hero-header-actions">
            <button class="secondary-pill-btn" type="button" data-export-new-archive title="Export First Semester New Scholars record to Excel">
              ${icon('download', 15)}
              <span>Export Excel</span>
            </button>
            <button class="primary-pill-btn" type="button" data-import-new-archive data-archive-year="${escapeHtml(academicYear)}" title="Import newly passed First Semester scholars Excel file">
              ${icon('file-spreadsheet', 15)}
              <span>Import Excel</span>
            </button>
          </div>
        </section>

        ${isFirstSemester ? '' : `<div class="auth-message-modern" style="margin-bottom:16px;background:rgba(59,130,246,0.1);border:1px solid rgba(59,130,246,0.25);color:var(--text);">
          ${icon('info', 16)}
          <span>Currently viewing <strong>${escapeHtml(selectedTerm?.semester || '')} (${escapeHtml(academicYear)})</strong>. The New Scholars card is shown on Overview during <strong>First Semester</strong>; records shown below belong to First Semester (${escapeHtml(academicYear)}).</span>
        </div>`}

        <section class="modern-card table-section-card">
          <div class="card-header table-control-bar">
            <div>
              <h2 class="card-title">First Semester (${escapeHtml(academicYear)}) New Scholars Record</h2>
              <p class="card-subtitle">Showing ${records.length} permanent archive records for newly accepted scholars.</p>
            </div>
            <div class="table-control-actions">
              <div class="table-search-pill">
                ${icon('search', 15)}
                <input id="new-archive-search" type="search" placeholder="Search by name, school, course..." />
              </div>
              <div class="select-pill-wrapper">
                <select id="new-archive-school-filter" class="pill-select compact-select" aria-label="Filter by school">
                  <option value="all">All schools</option>
                  ${schools.map(school => `<option value="${escapeHtml(school)}">${escapeHtml(school)}</option>`).join('')}
                </select>
              </div>
            </div>
          </div>

          <div class="modern-data-table-wrap">
            <div class="table-head-row student-record-head">
              <span>#</span>
              <span>LAST NAME</span>
              <span>FIRST NAME</span>
              <span>M.I.</span>
              <span>SCHOOL</span>
              <span>YEAR</span>
              <span>COURSE</span>
              <span>EMAIL</span>
              <span>RECORD ACTIONS</span>
            </div>
            <div class="table-body-rows" id="new-archive-rows">
              ${
                records.length
                  ? records
                      .map((record, index) => {
                        const mi = record.middleName ? `${record.middleName[0]}.` : '—';
                        const searchText = `${record.lastName} ${record.firstName} ${record.name} ${record.school} ${record.course} ${record.email}`.toLowerCase();
                        return `<div class="table-data-row student-record-row new-archive-row" data-search="${escapeHtml(searchText)}" data-school="${escapeHtml(record.school || '')}">
                          <span class="text-muted-cell">${index + 1}</span>
                          <strong>${escapeHtml(record.lastName || record.name?.split(' ').at(-1) || '—')}</strong>
                          <span>${escapeHtml(record.firstName || record.name?.split(' ')[0] || '—')}</span>
                          <span class="text-muted-cell">${escapeHtml(mi)}</span>
                          <span>${escapeHtml(record.school || '—')}</span>
                          <span>${escapeHtml(record.yearLevel || '1st Year')}</span>
                          <span>${escapeHtml(record.course || '—')}</span>
                          <span class="text-muted-cell">${escapeHtml(record.email || '—')}</span>
                          <div class="status-actions-cell">
                            <span class="badge active" style="font-size:11px;">Recorded</span>
                            <button class="delete-row modern-icon-btn" type="button" data-delete-new-archive="${escapeHtml(record.email)}" data-archive-year="${escapeHtml(academicYear)}" title="Remove from New Scholars record" aria-label="Remove ${escapeHtml(record.name || record.email)}">
                              ${icon('trash-2', 15)}
                            </button>
                          </div>
                        </div>`;
                      })
                      .join('')
                  : `
                    <div class="empty-state-card">
                      <div class="empty-state-icon-wrap">${icon('sparkles', 26)}</div>
                      <h3 class="empty-state-title">No First Semester New Scholars Recorded Yet</h3>
                      <p class="empty-state-desc">Import an Excel spreadsheet of newly accepted scholars for First Semester (${escapeHtml(academicYear)}). Records stay saved here as permanent reference and will not alter Active, Old, or Inactive rosters.</p>
                      <div class="empty-state-cta-wrap">
                        <button type="button" class="primary-pill-btn" data-import-new-archive data-archive-year="${escapeHtml(academicYear)}">
                          ${icon('file-spreadsheet', 14)} <span>Import New Scholars Excel</span>
                        </button>
                      </div>
                    </div>
                  `
              }
            </div>
          </div>
        </section>
      </main>
    </div>
  </div>`;

  refresh();
};

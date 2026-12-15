// Modern Admin Scholars Table View (Active Scholars & New Scholars)

import { icon, escapeHtml } from '../../utils/dom.js';
import { schools } from '../../config/constants.js';
import { getAccounts, getPendingExcelImports } from '../../services/storage.js';
import { getTermRoster, getSelectedAcademicTerm, isLatestAcademicTerm, academicTermLabel } from '../../services/academicTerms.js';
import { accountYearLevel } from '../../services/auth.js';
import { sidebar, topbar } from '../../components/layout.js';
import { adminHelpRequestsPage } from './helpRequests.js';
import { refresh } from '../../events.js';
import { isExcelImportVisibleInCategory } from '../../utils/excelImportStage.js';

let adminDetailAccounts = [];

export const getAdminDetailAccounts = () => adminDetailAccounts;

export const adminDetail = type => {
  if (type === 'review') return adminHelpRequestsPage();

  const app = document.querySelector('#app');
  if (!app) return;

  const termRoster = getTermRoster();
  const selectedTerm = getSelectedAcademicTerm();
  const oldScholars = termRoster.filter(account => isExcelImportVisibleInCategory(account, 'old') && account.scholarStatus === 'Old scholar');
  const newScholars = termRoster.filter(account => isExcelImportVisibleInCategory(account, 'new') && account.isNewThisTerm && account.scholarStatus === 'Active');
  const inactiveScholars = termRoster.filter(account => isExcelImportVisibleInCategory(account, 'inactive') && ['Non-active', 'Inactive'].includes(account.scholarStatus));
  const activeScholars = termRoster.filter(account => isExcelImportVisibleInCategory(account, 'active') && account.scholarStatus === 'Active' && !account.isNewThisTerm);
  const pendingImports = type === 'scholars' && isLatestAcademicTerm() ? getPendingExcelImports() : [];
  const info = {
    applicants: ['Total Scholars', `${termRoster.length} verified student scholars`],
    scholarships: ['Old Scholars', `${oldScholars.length} scholars marked Old scholar`],
    active: ['Active Scholars', `${activeScholars.length} currently active scholars`],
    scholars: ['Import Scholars', `${newScholars.length} approved new scholars`],
    inactive: ['Inactive Scholars', `${inactiveScholars.length} scholars who stopped or did not renew`],
    review: ['Pending Review', 'Applications awaiting administrative action']
  }[type] || ['Scholars', 'Scholar records'];

  const relevantAccounts =
    type === 'scholarships'
      ? oldScholars
      : type === 'scholars'
        ? newScholars
        : type === 'inactive'
          ? inactiveScholars
          : type === 'active'
            ? activeScholars
            : termRoster;

  const visibleAccounts = [...relevantAccounts, ...pendingImports];
  adminDetailAccounts = visibleAccounts;

  const records = visibleAccounts.map(account => [
    account.lastName || account.name?.split(' ').at(-1) || '—',
    account.firstName || account.name?.split(' ')[0] || '—',
    account.middleName ? `${account.middleName[0]}.` : '—',
    account.school || '',
    type === 'scholarships'
      ? 'Graduated'
      : type === 'active' && ['Graduated', 'Graduating'].includes(accountYearLevel(account))
        ? '4th Year'
        : (accountYearLevel(account) === 'Graduating' ? 'Graduated' : accountYearLevel(account)) || '',
    account.course || '',
    type === 'scholarships' ? account.graduatedAt || '' : account.requirementsStatus || 'Complete',
    account.scholarStatus || 'Active',
    account.email,
    account.approvalStatus === 'Pending'
  ]);

  const currentRouteName = type === 'scholarships'
    ? 'active-scholars'
    : type === 'inactive'
      ? 'inactive-scholars'
      : type === 'active'
        ? 'active-scholar-total'
      : 'scholars';
  const yearOptions = type === 'active'
    ? ['1st Year', '2nd Year', '3rd Year', '4th Year']
    : ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Graduated'];
  const hideRosterBulkButtons = ['active', 'inactive', 'scholarships'].includes(type);

  app.innerHTML = `<div class="portal admin">
    <div class="sidebar-backdrop"></div>
    ${sidebar(true, currentRouteName)}
    <div class="main">
      ${topbar(true, currentRouteName)}
      <main class="content">
        <!-- Hero Header -->
        <section class="dashboard-hero-header">
          <div class="hero-header-text">
            <button class="pill-back-btn" data-back-dashboard>
              ${icon('arrow-left', 14)} <span>Back to dashboard</span>
            </button>
            <h1 class="hero-page-title">${info[0]}</h1>
            <p class="hero-page-subtitle">${selectedTerm ? `${academicTermLabel(selectedTerm)} · ` : ''}${type === 'scholars' ? `${pendingImports.length} awaiting approval · ${newScholars.length} approved new scholars` : info[1]}</p>
          </div>
          <div class="hero-header-actions">
            <button class="secondary-pill-btn" type="button" data-export-excel title="Export scholars list as Excel spreadsheet">
              ${icon('download', 15)}
              <span>Export Excel</span>
            </button>
            ${hideRosterBulkButtons ? '' : `<button class="secondary-pill-btn" type="button" data-open-import-excel title="Import scholars from Excel spreadsheet">
              ${icon('file-spreadsheet', 15)}
              <span>Import Excel</span>
            </button>
            <button class="secondary-pill-btn" type="button" data-export-scholars>${icon('download', 16)} <span>Export CSV</span></button>
            <button class="secondary-pill-btn" type="button" data-print-roster>${icon('printer', 16)} <span>Print</span></button>`}
            <button class="primary-pill-btn" type="button" data-add-scholar>
              ${icon('user-plus', 16)}
              <span>Add Scholar</span>
            </button>
          </div>
        </section>

        <!-- Table Card matching Reference Payments Table -->
        <section class="modern-card table-section-card">
          <div class="card-header table-control-bar">
            <div>
              <h2 class="card-title">Student Records</h2>
              <p class="card-subtitle">Showing ${records.length} students${pendingImports.length ? `, including ${pendingImports.length} awaiting approval` : ''}. ${type === 'scholarships' ? 'Set each scholar’s graduation date directly in the table.' : 'Edit school, year, or course directly in the table.'}</p>
            </div>
            <div class="table-control-actions">
              <div class="table-search-pill">
                ${icon('search', 15)}
                <input id="scholar-search-input" type="search" placeholder="Search by name, school, course..." />
              </div>
              <div class="select-pill-wrapper">
                <select id="school-filter" class="pill-select compact-select" aria-label="Filter by school">
                  <option value="all">All schools</option>
                  ${schools.map(school => `<option value="${escapeHtml(school)}">${escapeHtml(school)}</option>`).join('')}
                </select>
              </div>
            </div>
          </div>
          <div id="roster-bulk-actions" class="roster-bulk-actions" data-roster-type="${escapeHtml(type)}">
            <label class="roster-select-all"><input id="roster-select-all" type="checkbox"> Select visible</label>
            ${type !== 'scholarships' ? '<button class="secondary-pill-btn" type="button" data-bulk-requirements="Complete">Mark requirements complete</button>' : ''}
            <button class="secondary-pill-btn" type="button" data-bulk-status="Active">Mark active</button>
            ${type !== 'scholarships' ? '<button class="secondary-pill-btn" type="button" data-bulk-status="Old scholar">Mark old scholar</button>' : ''}
            ${type !== 'inactive' ? '<button class="secondary-pill-btn" type="button" data-bulk-status="Non-active">Mark inactive</button>' : ''}
          </div>
          <div class="modern-data-table-wrap">
            <div class="table-head-row student-record-head">
              <span><span class="sr-only">Select</span></span>
              <span>LAST NAME</span>
              <span>FIRST NAME</span>
              <span>M.I.</span>
              <span>SCHOOL</span>
              <span>YEAR</span>
              <span>COURSE</span>
              <span>${type === 'scholarships' ? 'GRADUATED ON' : 'REQUIREMENTS'}</span>
              <span>STATUS &amp; ACTIONS</span>
            </div>
            <div class="table-body-rows">
              ${
                records.length
                  ? records
                      .map(
                        row => `<div class="table-data-row student-record-row" data-account-email="${escapeHtml(row[8])}">
                          <label class="roster-row-check"><input class="roster-select" type="checkbox" aria-label="Select ${escapeHtml(row[0])}" ${row[9] ? 'disabled' : ''}></label>
                          <strong>${escapeHtml(row[0])}</strong>
                          <span>${escapeHtml(row[1])}</span>
                          <span class="text-muted-cell">${escapeHtml(row[2])}</span>
                          <select class="academic-edit-field" data-academic-field="school" aria-label="Change school for ${escapeHtml(row[0])} ${escapeHtml(row[1])}" ${row[9] ? 'disabled' : ''}>
                            <option value="" disabled ${row[3] ? '' : 'selected'}>Select school</option>
                            ${row[3] && !schools.includes(row[3]) ? `<option value="${escapeHtml(row[3])}" selected>${escapeHtml(row[3])}</option>` : ''}
                            ${schools.map(school => `<option value="${escapeHtml(school)}" ${row[3] === school ? 'selected' : ''}>${escapeHtml(school)}</option>`).join('')}
                          </select>
                          <select class="academic-edit-field" data-academic-field="yearLevel" aria-label="Change year level for ${escapeHtml(row[0])} ${escapeHtml(row[1])}" ${row[9] ? 'disabled' : ''}>
                            ${row[4] && !yearOptions.includes(row[4]) ? `<option value="${escapeHtml(row[4])}" selected>${escapeHtml(row[4])}</option>` : ''}
                            ${yearOptions.map(year => `<option value="${year}" ${row[4] === year ? 'selected' : ''}>${year}</option>`).join('')}
                          </select>
                          <input class="academic-edit-field" data-academic-field="course" value="${escapeHtml(row[5])}" placeholder="Course / degree" aria-label="Change course for ${escapeHtml(row[0])} ${escapeHtml(row[1])}" ${row[9] ? 'disabled' : ''}>
                          <div>
                            ${type === 'scholarships'
                              ? `<input class="academic-edit-field graduation-date-field" data-academic-field="graduatedAt" type="date" value="${escapeHtml(row[6])}" title="Graduation date (month / day / year)" aria-label="Graduation date for ${escapeHtml(row[0])} ${escapeHtml(row[1])}">`
                              : `<select class="record-select requirement-select ${row[6] === 'Complete' ? 'complete' : 'lacking'}" ${row[9] ? 'disabled' : ''}>
                                  <option ${row[6] === 'Complete' ? 'selected' : ''}>Complete</option>
                                  <option ${row[6] === 'Lacking' ? 'selected' : ''}>Lacking</option>
                                </select>`}
                          </div>
                          ${row[9] ? `<div class="status-actions-cell excel-approval-actions">
                            <span class="excel-import-pending">Pending approval</span>
                            <button class="primary-pill-btn excel-approve-btn" type="button" data-approve-excel-scholar="${escapeHtml(row[8])}">Approve</button>
                            <button class="secondary-pill-btn excel-reject-btn" type="button" data-reject-excel-scholar="${escapeHtml(row[8])}">Reject</button>
                          </div>` : `<div class="status-actions-cell">
                            <select class="record-select status-select ${row[7] === 'Active' ? 'active' : row[7] === 'Old scholar' ? 'old-scholar' : 'non-active'}">
                              <option value="Active" ${row[7] === 'Active' ? 'selected' : ''}>Active</option>
                              <option value="Old scholar" ${row[7] === 'Old scholar' ? 'selected' : ''}>Old scholar</option>
                              <option value="Non-active" ${row[7] === 'Non-active' ? 'selected' : ''}>Inactive</option>
                            </select>
                            <button class="delete-row modern-icon-btn" title="Mark inactive for this semester" aria-label="Mark ${escapeHtml(row[0])} inactive for this semester">
                              ${icon('user-x', 15)}
                            </button>
                          </div>`}
                        </div>`
                      )
                      .join('')
                  : `
                    <div class="empty-state-card">
                      <div class="empty-state-icon-wrap">${icon('users', 26)}</div>
                      <h3 class="empty-state-title">No Scholars Found</h3>
                      <p class="empty-state-desc">There are currently no scholars matching this category. You can enroll returning scholars into the roster.</p>
                      <div class="empty-state-cta-wrap">
                        <button type="button" class="primary-pill-btn" data-open-add-scholar>
                          ${icon('user-plus', 14)} <span>Add Returning Scholar</span>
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

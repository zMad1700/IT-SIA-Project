// Modern Admin Overview Dashboard View matching reference SaaS UI

import { icon, escapeHtml } from '../../utils/dom.js';
import { formatSchedule } from '../../utils/formatters.js';
import { getOldScholars } from '../../utils/analytics.js';
import { schools } from '../../config/constants.js';
import { getRenewalDeadlines, getRenewalSchedules, getPendingHelpCenterRequests, getApplicationsCache, getAccounts } from '../../services/storage.js';
import { getAcademicTerms, getTermRoster, getAllAcademicTermSnapshots, getSelectedAcademicTerm, academicTermLabel } from '../../services/academicTerms.js';
import { sidebar, topbar, stat } from '../../components/layout.js';
import { refresh } from '../../events.js';
import { buildDateBuckets } from '../../utils/analytics.js';
import { isExcelImportVisibleInCategory } from '../../utils/excelImportStage.js';

export const renewalDeadlineManager = () => {
  const schedules = getRenewalDeadlines();
  const activeSchedules = Object.entries(schedules)
    .filter(([, value]) => value)
    .sort(([, a], [, b]) => new Date(a) - new Date(b));

  return `<section class="modern-card renewal-manager">
    <div class="card-header">
      <div>
        <h2 class="card-title">Renewal Deadline Manager</h2>
        <p class="card-subtitle">Set school-specific deadlines. Reminders will be delivered to enrolled students.</p>
      </div>
    </div>
    <form id="renewal-deadline-form" class="modern-form-row">
      <div class="form-field-group">
        <label class="field-label">Target School</label>
        <div class="select-pill-wrapper">
          <select id="renewal-school" class="pill-select" required>
            <option value="" disabled selected>Select school...</option>
            ${schools.map(school => `<option value="${escapeHtml(school)}">${escapeHtml(school)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-field-group">
        <label class="field-label">Deadline Date &amp; Time</label>
        <input id="renewal-deadline" class="pill-input" type="datetime-local" required>
      </div>
      <div class="form-field-action">
        <button class="primary-pill-btn" type="submit">
          ${icon('bell-ring', 16)}
          <span>Save Reminder</span>
        </button>
      </div>
    </form>
    ${
      activeSchedules.length
        ? `<div class="active-renewal-deadlines-grid">
            ${activeSchedules
              .map(
                ([school, date]) =>
                  `<div class="deadline-mini-pill">
                    <div class="mini-pill-icon">${icon('calendar-clock', 16)}</div>
                    <div class="mini-pill-text">
                      <strong>${escapeHtml(school)}</strong>
                      <small>${formatSchedule(date)}</small>
                    </div>
                    <div class="deadline-mini-actions">
                      <button class="clear-renewal-deadline table-delete-btn" type="button" data-school="${escapeHtml(school)}" title="Clear deadline for ${escapeHtml(school)}" style="padding:4px 8px;font-size:11px;">${icon('trash-2', 12)} Clear</button>
                    </div>
                  </div>`
              )
              .join('')}
          </div>`
        : `<div class="empty-state-card" style="padding:28px 16px;">
            <div class="empty-state-icon-wrap" style="width:44px;height:44px;">${icon('calendar-x-2', 20)}</div>
            <h4 class="empty-state-title" style="font-size:14px;">No Active Renewal Deadlines</h4>
            <p class="empty-state-desc" style="font-size:12px;margin-bottom:0;">Use the deadline form above to assign renewal document cut-offs for partner institutions.</p>
          </div>`
    }
  </section>`;
};

export const renewalScheduleManager = () =>
  `<section class="modern-card renewal-schedule-manager">
    <div class="card-header">
      <div>
        <h2 class="card-title">Renewal Schedule Manager</h2>
        <p class="card-subtitle">Configure the renewal appointment schedule displayed on student portals.</p>
      </div>
    </div>
    <form id="renewal-schedule-form" class="modern-form-row">
      <div class="form-field-group">
        <label class="field-label">Target School</label>
        <div class="select-pill-wrapper">
          <select id="renewal-schedule-school" class="pill-select" required>
            <option value="" disabled selected>Select school...</option>
            ${schools.map(school => `<option value="${escapeHtml(school)}">${escapeHtml(school)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-field-group">
        <label class="field-label">Scheduled Date &amp; Time</label>
        <input id="renewal-schedule-date" class="pill-input" type="datetime-local" required>
      </div>
      <div class="form-field-action">
        <button class="primary-pill-btn" type="submit">
          ${icon('calendar-check', 16)}
          <span>Publish Schedule</span>
        </button>
      </div>
    </form>
  </section>`;

export const needsReviewMarkup = () => {
  const requests = getPendingHelpCenterRequests()
    .slice(-3)
    .reverse();

  if (!requests.length) {
    return `<div class="card-header">
      <div>
        <h2 class="card-title">Recent Inquiries</h2>
        <p class="card-subtitle">Help Center requests awaiting administrative attention.</p>
      </div>
      <button class="pill-text-btn" data-open-help-requests>View all</button>
    </div>
    <div class="empty-review-modern">${icon('check-circle-2', 20)} <span>All inquiries have been reviewed!</span></div>`;
  }

  return `<div class="card-header">
    <div>
      <h2 class="card-title">Recent Inquiries</h2>
      <p class="card-subtitle">Help Center requests awaiting administrative attention.</p>
    </div>
    <button class="pill-text-btn" data-open-help-requests>View all</button>
  </div>
  <div class="review-items-list">
    ${requests
      .map(request => {
        const initials =
          request.userName
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map(part => part[0])
            .join('')
            .toUpperCase() || 'ST';
        return `<div class="review-row-modern" data-open-help-requests role="button" tabindex="0">
          <div class="review-avatar-box">${escapeHtml(initials)}</div>
          <div class="review-content-col">
            <strong>${escapeHtml(request.userName)}</strong>
            <small>${escapeHtml(request.subject)}</small>
          </div>
          <div class="review-action-arrow">
            ${icon('chevron-right', 17)}
          </div>
        </div>`;
      })
      .join('')}
  </div>`;
};

let dashboardChartRange = '6';
let graduationChartPeriod = 'yearly';
let graduationYearFilter = 'all';
let dashboardTotalCategory = 'total';

export const setDashboardChartOptions = ({ range, graduationPeriod, graduationYear } = {}) => {
  if (range) dashboardChartRange = range;
  if (graduationPeriod) graduationChartPeriod = graduationPeriod;
  if (graduationYear) graduationYearFilter = graduationYear;
};

export const setDashboardTotalCategory = category => {
  if (['total', 'old', 'active', 'inactive'].includes(category)) {
    dashboardTotalCategory = category;
  }
};

const getMonthlyChartData = (monthsCount = 6) => {
  const applications = getApplicationsCache();
  const accounts = getAccounts();
  const now = new Date();
  const months = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = date.toLocaleString('en-US', { month: 'short' });
    const year = date.getFullYear();
    const month = date.getMonth();
    const appCount = applications.filter(a => {
      const date = new Date(a.submitted_at || a.created_at);
      return date.getFullYear() === year && date.getMonth() === month;
    }).length;
    const accCount = accounts.filter(a => {
      const date = new Date(a.registeredAt);
      return date.getFullYear() === year && date.getMonth() === month;
    }).length;
    months.push({ label, count: appCount + accCount });
  }
  return months;
};

const schoolDonutPalette = ['#4f83c2', '#13a6b7', '#8a63d2', '#db9c42', '#3f9b72', '#d46b75', '#6574c9', '#82934b'];

export const adminDashboard = () => {
  const app = document.querySelector('#app');
  if (!app) return;

  const schedules = getRenewalSchedules();
  const selectedTerm = getSelectedAcademicTerm();
  const semesterRandomized = Boolean(selectedTerm?.records?.some(record => record.randomizedForDemo));
  const availableTerms = getAcademicTerms();
  const termRoster = getTermRoster(getAccounts());
  const oldAccounts = termRoster.filter(account => isExcelImportVisibleInCategory(account, 'old') && account.scholarStatus === 'Old scholar');
  const activeAccounts = termRoster.filter(account => isExcelImportVisibleInCategory(account, 'active') && account.scholarStatus === 'Active' && !account.isNewThisTerm);
  const inactiveAccounts = termRoster.filter(account => isExcelImportVisibleInCategory(account, 'inactive') && ['Non-active', 'Inactive'].includes(account.scholarStatus));
  const newAccounts = termRoster.filter(account => isExcelImportVisibleInCategory(account, 'new') && account.isNewThisTerm && account.scholarStatus === 'Active');
  const continuingActiveAccounts = activeAccounts.filter(account => !account.isNewThisTerm);
  const oldScholars = oldAccounts.length;
  const newScholars = newAccounts.length;
  const activeScholars = activeAccounts.length;
  const inactiveScholars = inactiveAccounts.length;
  const total = termRoster.length;
  const totalCategoryOptions = {
    total: { label: 'Total Scholars', count: total },
    old: { label: 'Old Scholar Total', count: oldScholars },
    active: { label: 'Active Scholar Total', count: activeScholars },
    inactive: { label: 'Inactive Scholar Total', count: inactiveScholars }
  };
  const selectedTotalCategory = totalCategoryOptions[dashboardTotalCategory] || totalCategoryOptions.total;
  const pendingCount = getPendingHelpCenterRequests().length;
  const chartData = getMonthlyChartData(Number(dashboardChartRange) || 6);
  const chartHighest = Math.max(...chartData.map(d => d.count), 1);
  const chartTotal = chartData.reduce((sum, d) => sum + d.count, 0);
  const graduationAccounts = new Map();
  [...getOldScholars(), ...getAllAcademicTermSnapshots()]
    .filter(account => account.scholarStatus === 'Old scholar')
    .forEach(account => graduationAccounts.set(String(account.id || account.email).toLowerCase(), account));
  const graduatedAccounts = [...graduationAccounts.values()];
  const datedGraduates = graduatedAccounts.filter(account =>
    account.graduatedAt && !Number.isNaN(new Date(`${account.graduatedAt}T12:00:00`).getTime())
  );
  const graduationDate = account => new Date(`${account.graduatedAt}T12:00:00`);
  const datedGraduationYears = datedGraduates
    .map(account => graduationDate(account).getFullYear())
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const graduationYears = [...new Set(datedGraduationYears)];
  const filteredGraduates = graduationYearFilter === 'all'
    ? datedGraduates
    : datedGraduates.filter(account => String(graduationDate(account).getFullYear()) === graduationYearFilter);
  const filteredGraduationYears = filteredGraduates.map(account => graduationDate(account).getFullYear());
  const graduationChartData = graduationChartPeriod === 'yearly' && filteredGraduationYears.length
    ? Array.from(
        { length: Math.max(...filteredGraduationYears) - Math.min(...filteredGraduationYears) + 1 },
        (_, index) => {
          const year = Math.min(...filteredGraduationYears) + index;
          return {
            key: String(year),
            label: String(year),
            count: filteredGraduates.filter(account => graduationDate(account).getFullYear() === year).length
          };
        }
      )
    : graduationChartPeriod === 'monthly'
      ? Array.from({ length: 12 }, (_, index) => ({
          key: String(index),
          label: new Intl.DateTimeFormat(undefined, { month: 'short' }).format(new Date(2020, index, 1)),
          count: filteredGraduates.filter(account => graduationDate(account).getMonth() === index).length
        }))
      : graduationChartPeriod === 'daily'
        ? Array.from({ length: 31 }, (_, index) => ({
            key: String(index + 1),
            label: String(index + 1),
            count: filteredGraduates.filter(account => graduationDate(account).getDate() === index + 1).length
          }))
        : buildDateBuckets(filteredGraduates, graduationChartPeriod, graduationDate);
  const graduationChartHighest = Math.max(...graduationChartData.map(item => item.count), 1);
  const graduationChartTotal = graduationYearFilter === 'all' ? graduatedAccounts.length : filteredGraduates.length;
  const schoolDistributionCategory = {
    total: { title: 'Student Distribution by School', label: 'Students' },
    old: { title: 'Old Scholars by School', label: 'Old Scholars' },
    active: { title: 'Active Scholars by School', label: 'Active Scholars' },
    inactive: { title: 'Inactive Scholars by School', label: 'Inactive Scholars' }
  }[dashboardTotalCategory] || { title: 'Student Distribution by School', label: 'Students' };
  const schoolAccounts = {
    total: termRoster,
    old: oldAccounts,
    active: activeAccounts,
    inactive: inactiveAccounts
  }[dashboardTotalCategory] || termRoster;
  const schoolNames = [...new Set([
    ...schools,
    ...schoolAccounts.map(account => account.school?.trim() || 'School not assigned')
  ])];
  const schoolDistribution = schoolNames.map((school, index) => ({
    school,
    count: schoolAccounts.filter(account => (account.school?.trim() || 'School not assigned') === school).length,
    color: schoolDonutPalette[index % schoolDonutPalette.length]
  }));
  const schoolDonutCircumference = 2 * Math.PI * 38;
  let schoolDonutOffset = 0;
  const schoolDonutSegments = schoolDistribution.filter(item => item.count > 0).map(item => {
    const segmentLength = (item.count / (schoolAccounts.length || 1)) * schoolDonutCircumference;
    const segment = `<circle cx="50" cy="50" r="38" fill="none" stroke="${item.color}" stroke-width="12" stroke-dasharray="${segmentLength} ${schoolDonutCircumference - segmentLength}" stroke-dashoffset="${-schoolDonutOffset}" stroke-linecap="butt"></circle>`;
    schoolDonutOffset += segmentLength;
    return segment;
  }).join('');
  const scholarStatusPalette = ['#8a63d2', '#3f9b72', '#d46b75', '#13a6b7'];
  const scholarStatusDistribution = [
    { label: 'Old Scholars', count: oldAccounts.length },
    { label: 'Active Scholars', count: continuingActiveAccounts.length },
    { label: 'Inactive Scholars', count: inactiveAccounts.length },
    { label: 'New Scholars', count: newAccounts.length }
  ].map((item, index) => ({ ...item, color: scholarStatusPalette[index] }));
  const statusDonutCircumference = 2 * Math.PI * 38;
  let statusDonutOffset = 0;
  const statusDonutSegments = scholarStatusDistribution.filter(item => item.count > 0).map(item => {
    const segmentLength = (item.count / (termRoster.length || 1)) * statusDonutCircumference;
    const segment = `<circle cx="50" cy="50" r="38" fill="none" stroke="${item.color}" stroke-width="12" stroke-dasharray="${segmentLength} ${statusDonutCircumference - segmentLength}" stroke-dashoffset="${-statusDonutOffset}" stroke-linecap="butt"></circle>`;
    statusDonutOffset += segmentLength;
    return segment;
  }).join('');

  app.innerHTML = `<div class="portal admin">
    <div class="sidebar-backdrop"></div>
    ${sidebar(true, 'overview')}
    <div class="main">
      ${topbar(true, 'overview')}
      <main class="content">
        <!-- Page Header matching Reference Hero -->
        <section class="dashboard-hero-header">
          <div class="hero-header-text">
            <h1 class="hero-page-title">Analytics Activity</h1>
            <p class="hero-page-subtitle">${selectedTerm ? academicTermLabel(selectedTerm) : 'Select an academic term'} - Scholarship distribution and student records.</p>
          </div>
          <div class="hero-header-actions">
            <div class="select-pill-wrapper academic-term-select-wrap">
              <select id="academic-term-select" class="pill-select" aria-label="Select academic term">
                ${availableTerms.map(term => `<option value="${escapeHtml(term.key)}" ${term.key === selectedTerm?.key ? 'selected' : ''}>${escapeHtml(academicTermLabel(term))}</option>`).join('')}
              </select>
            </div>
            <button class="secondary-pill-btn" type="button" data-start-next-term title="Create the next semester using this term as its starting roster">
              ${icon('calendar-plus', 15)}
              <span>Start Next Semester</span>
            </button>
            ${selectedTerm?.semester === 'Second Semester' && !semesterRandomized ? `<button class="secondary-pill-btn" type="button" data-randomize-semester title="Create a one-time demo variation for active status and school distribution">
              ${icon('shuffle', 15)}
              <span>Randomize Semester</span>
            </button>` : ''}
            <button class="secondary-pill-btn" type="button" data-export-excel title="Export scholars list as Excel spreadsheet">
              ${icon('download', 15)}
              <span>Export Excel</span>
            </button>
            <button class="secondary-pill-btn" type="button" data-open-import-excel title="Import scholars from Excel spreadsheet">
              ${icon('file-spreadsheet', 15)}
              <span>Import Excel</span>
            </button>
            <button class="primary-pill-btn" type="button" data-add-scholar>
              ${icon('plus', 16)}
              <span>Add Scholar</span>
            </button>
          </div>
        </section>

        <!-- Scholar status metrics plus the separate pending review count -->
        <section class="stats-grid-modern dashboard-stat-grid">
          <article class="modern-card stat-card modern-stat-card total-card" id="total-scholar-card">
            <div class="stat-card-header">
              <div class="stat-icon-box blue">${icon('users', 20)}</div>
            </div>
            <div class="stat-card-body">
              <h3 class="stat-metric-value" id="total-scholar-count">${selectedTotalCategory.count}</h3>
              <p class="stat-metric-label" id="total-scholar-label">${selectedTotalCategory.label}</p>
            </div>
            <div class="stat-card-footer total-scholar-footer">
              <select id="total-scholar-category" class="total-scholar-select" aria-label="Choose scholar total">
                <option value="total" ${dashboardTotalCategory === 'total' ? 'selected' : ''}>Total Scholars</option>
                <option value="old" ${dashboardTotalCategory === 'old' ? 'selected' : ''}>Old Scholar Total</option>
                <option value="active" ${dashboardTotalCategory === 'active' ? 'selected' : ''}>Active Scholar Total</option>
                <option value="inactive" ${dashboardTotalCategory === 'inactive' ? 'selected' : ''}>Inactive Scholar Total</option>
              </select>
              <button class="total-scholar-details" type="button" data-total-scholar-details>View details ${icon('arrow-right', 14)}</button>
            </div>
          </article>
          ${stat('Old Scholars', oldScholars, '', 'award', 'cyan', 'scholarships')}
          ${stat('Active Scholars', activeScholars, '', 'user-check', 'green', 'active-total')}
          ${stat('New Scholars', newScholars, '', 'sparkles', 'purple', 'scholars')}
          ${stat('Inactive Scholars', inactiveScholars, '', 'user-x', 'rose', 'inactive')}
          ${stat('Pending Review', pendingCount, pendingCount > 0 ? '-1.2%' : '0.0%', 'clock-3', 'purple', 'review')}
        </section>

        <!-- Two-Column Chart & Visual Grid matching Reference -->
        <section class="dashboard-visuals-grid">
          <!-- Main Chart: Performance Overview -->
          <article class="modern-card chart-visual-card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Performance Overview</h2>
                <div class="chart-kpi-summary">
                  <span class="chart-big-number">${chartTotal} <small>Submissions</small></span>
                  <span class="stat-trend-badge trend-up">
                    ${icon('arrow-up-right', 13)}
                    <span>+5.4%</span>
                  </span>
                </div>
              </div>
              <div class="card-header-actions">
                <div class="chart-legend-pill">
                  <span class="legend-dot blue-dot"></span>
                  <span class="legend-label">Monthly Activity</span>
                </div>
                <div class="select-pill-wrapper">
                  <select id="application-chart-range" class="pill-select compact-select" aria-label="Select chart range">
                    <option value="6" ${dashboardChartRange === '6' ? 'selected' : ''}>Last 6 months</option>
                    <option value="12" ${dashboardChartRange === '12' ? 'selected' : ''}>Last 12 months</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="chart-modern-container">
              <div class="bars-modern">
                ${chartData
                  .map(
                    item => {
                      const percent = Math.max(Math.round((item.count / chartHighest) * 100), item.count > 0 ? 15 : 6);
                      return `<div class="bar-col">
                        <div class="bar-fill-track">
                          <i style="height:${percent}%" title="${item.count} submission${item.count === 1 ? '' : 's'} in ${item.label}"></i>
                        </div>
                        <span class="bar-col-label">${item.label}</span>
                      </div>`;
                    }
                  )
                  .join('')}
              </div>
              <div class="chart-y-axis">
                <span>${chartHighest}</span>
                <span>${Math.ceil(chartHighest * 2 / 3)}</span>
                <span>${Math.ceil(chartHighest / 3)}</span>
                <span>0</span>
              </div>
            </div>
          </article>

          <!-- Secondary Visual: Donut / Distribution Card -->
          <article class="modern-card distribution-card">
            <div class="card-header">
              <div>
                <h2 class="card-title">${schoolDistributionCategory.title}</h2>
                <div class="chart-kpi-summary">
                  <span class="chart-big-number">${schoolAccounts.length}</span>
                  <span class="chart-legend-pill">${schoolDistribution.filter(item => item.count > 0).length} schools represented</span>
                </div>
              </div>
            </div>

            <div class="donut-visual-wrap">
              <div class="donut-chart-svg school-distribution-donut">
                <svg viewBox="0 0 100 100" class="donut-svg" aria-hidden="true">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="var(--line)" stroke-width="12"></circle>
                  <g>${schoolDonutSegments}</g>
                </svg>
                <div class="donut-center-metric">
                  <strong>${schoolAccounts.length}</strong>
                  <small>${schoolDistributionCategory.label}</small>
                </div>
              </div>

              <div class="donut-legend-row school-distribution-legend">
                ${schoolDistribution.filter(item => item.count > 0).map(item => `
                  <span class="donut-legend-item" title="${escapeHtml(item.school)}: ${item.count} ${schoolDistributionCategory.label.toLowerCase()}">
                    <b class="school-distribution-dot" style="--school-color:${item.color}"></b>
                    <span>${escapeHtml(item.school)} · ${item.count}</span>
                  </span>`).join('') || '<span class="school-distribution-empty">No student accounts have been assigned to a school yet.</span>'}
              </div>

              <div id="distribution-details" class="distribution-details-box" style="margin-top:12px;padding:8px 12px;background:var(--card-subtle);border-radius:var(--radius-sm);font-size:12px;color:var(--muted);text-align:center;" hidden>
                <strong>${oldScholars}</strong> Old Scholars · <strong>${newScholars}</strong> New Scholars · <strong>${pendingCount}</strong> Pending Inquiries
              </div>
            </div>
          </article>

          <!-- Scholar status distribution. New scholars are excluded from Active to keep segments exclusive. -->
          <article class="modern-card distribution-card scholar-status-distribution-card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Scholar Distribution by Status</h2>
                <div class="chart-kpi-summary">
                  <span class="chart-big-number">${termRoster.length}</span>
                  <span class="chart-legend-pill">${academicTermLabel(selectedTerm)} roster</span>
                </div>
              </div>
            </div>

            <div class="donut-visual-wrap">
              <div class="donut-chart-svg school-distribution-donut">
                <svg viewBox="0 0 100 100" class="donut-svg" aria-hidden="true">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="var(--line)" stroke-width="12"></circle>
                  <g>${statusDonutSegments}</g>
                </svg>
                <div class="donut-center-metric">
                  <strong>${termRoster.length}</strong>
                  <small>Scholars</small>
                </div>
              </div>

              <div class="donut-legend-row school-distribution-legend scholar-status-legend">
                ${scholarStatusDistribution.map(item => `
                  <span class="donut-legend-item" title="${item.label}: ${item.count}">
                    <b class="school-distribution-dot" style="--school-color:${item.color}"></b>
                    <span>${item.label} · ${item.count}</span>
                  </span>`).join('')}
              </div>
            </div>
          </article>
        </section>

        <!-- Old scholars grouped by their recorded graduation date -->
        <section class="modern-card graduation-chart-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Graduated Scholars</h2>
              <p class="card-subtitle">Old Scholars grouped by their recorded graduation date.</p>
              <div class="chart-kpi-summary">
                <span class="chart-big-number">${graduationChartTotal} <small>Graduated</small></span>
                <span class="chart-legend-pill">${graduationYearFilter === 'all' ? datedGraduates.length : filteredGraduates.length} dates recorded</span>
              </div>
            </div>
            <div class="chart-header-actions">
              <div class="chart-legend-pill">
                <span class="legend-dot graduation-legend-dot"></span>
                <span class="legend-label">Graduated</span>
              </div>
              <div class="graduation-chart-filters">
                <div class="select-pill-wrapper">
                  <select id="graduation-year-filter" class="pill-select compact-select" aria-label="Filter graduates by year">
                    <option value="all" ${graduationYearFilter === 'all' ? 'selected' : ''}>All years</option>
                    ${graduationYears.map(year => `<option value="${year}" ${graduationYearFilter === String(year) ? 'selected' : ''}>${year}</option>`).join('')}
                  </select>
                </div>
                <div class="select-pill-wrapper">
                  <select id="graduation-chart-period" class="pill-select compact-select" aria-label="Graduated chart period">
                    <option value="yearly" ${graduationChartPeriod === 'yearly' ? 'selected' : ''}>Year</option>
                    <option value="monthly" ${graduationChartPeriod === 'monthly' ? 'selected' : ''}>Month</option>
                    <option value="daily" ${graduationChartPeriod === 'daily' ? 'selected' : ''}>Day</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          ${datedGraduates.length
            ? `<div class="chart-modern-container graduation-chart-modern-container" data-period="${graduationChartPeriod}" role="img" aria-label="${filteredGraduates.length} Old Scholars grouped by graduation date">
                <div class="bars-modern">
                  ${graduationChartData.map(item => {
                    const percent = Math.max(Math.round((item.count / graduationChartHighest) * 100), item.count ? 15 : 6);
                    return `<div class="bar-col">
                      <div class="bar-fill-track">
                        <i style="height:${percent}%" title="${item.count} graduated in ${escapeHtml(item.label)}"></i>
                      </div>
                      <span class="bar-col-label">${escapeHtml(item.label)}</span>
                    </div>`;
                  }).join('')}
                </div>
              </div>
              <details class="graduation-date-details">
                <summary>View graduation dates (${filteredGraduates.length})</summary>
                <div class="graduation-date-list">
                  ${[...filteredGraduates]
                    .sort((a, b) => graduationDate(b) - graduationDate(a))
                    .map(account => `<div class="graduation-date-row">
                      <span><strong>${escapeHtml(account.name || `${account.firstName || ''} ${account.lastName || ''}`.trim() || 'Scholar')}</strong><small>${escapeHtml(account.school || 'School not assigned')}</small></span>
                      <time datetime="${escapeHtml(account.graduatedAt)}">${new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeZone: 'UTC' }).format(graduationDate(account))}</time>
                    </div>`).join('')}
                </div>
              </details>`
            : `<div class="graduation-chart-empty">
                ${icon('graduation-cap', 20)}
                <span>Add graduation dates in the Old Scholars table to see them grouped here.</span>
              </div>`}
        </section>

        <!-- Renewal Managers -->
        ${renewalDeadlineManager()}
        ${renewalScheduleManager()}

        <!-- Schedules Table formatted in Reference Payments Table Style -->
        <section class="modern-card table-section-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Renewal Schedules</h2>
              <p class="card-subtitle">Active appointment schedules configured per partner school.</p>
            </div>
            <div class="table-header-pills">
              <div class="select-pill-wrapper">
                <select id="renewal-schedule-cycle-filter" class="pill-select compact-select" aria-label="Filter renewal schedules">
                  <option value="all">All Schedules</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
            </div>
          </div>

          <div class="modern-data-table-wrap">
            <div class="table-head-row schedule-table-head">
              <span>SCHOOL</span>
              <span>SCHEDULED DATE &amp; TIME</span>
              <span>STATUS</span>
              <span>ACTION</span>
            </div>
            <div class="table-body-rows">
              ${schools
                .map(
                  school =>
                    `<div class="table-data-row schedule-table-row" data-status="${schedules[school] ? 'confirmed' : 'pending'}">
                      <div class="school-name-cell">
                        <div class="school-avatar-box">${icon('building-2', 15)}</div>
                        <strong>${escapeHtml(school)}</strong>
                      </div>
                      <span class="schedule-time-cell ${schedules[school] ? '' : 'time-not-set'}">
                        ${schedules[school] ? formatSchedule(schedules[school]) : 'No schedule set'}
                      </span>
                      <div>
                        <span class="status-pill ${schedules[school] ? 'status-pill-done' : 'status-pill-pending'}">
                          ${schedules[school] ? 'Confirmed' : 'Pending'}
                        </span>
                      </div>
                      <div class="table-action-cell" style="display:flex;gap:6px;align-items:center;">
                        ${
                          schedules[school]
                            ? `<button class="edit-renewal-schedule table-edit-btn" type="button" data-school="${escapeHtml(school)}">
                                ${icon('pencil', 13)} Edit
                              </button>
                              <button class="clear-renewal-schedule table-delete-btn" type="button" data-school="${escapeHtml(school)}">
                                ${icon('trash-2', 13)} Clear
                              </button>`
                            : `<button class="edit-renewal-schedule table-edit-btn" type="button" data-school="${escapeHtml(school)}">
                                ${icon('plus', 13)} Set Date
                              </button>`
                        }
                      </div>
                    </div>`
                )
                .join('')}
            </div>
          </div>
        </section>
      </main>
    </div>
  </div>`;

  refresh();
};

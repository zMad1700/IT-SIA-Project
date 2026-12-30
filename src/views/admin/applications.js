// Admin scholarship application review workspace

import { icon, escapeHtml, displayName } from '../../utils/dom.js';
import { postTime } from '../../utils/formatters.js';
import { scholarships } from '../../config/constants.js';
import { getAccounts } from '../../services/storage.js';
import { getScholarshipCatalog, getApplicationsCache } from '../../services/storage.js';
import { getAllRenewalSubmissions } from '../../services/documents.js';
import { accountYearLevel } from '../../services/auth.js';
import { sidebar, topbar } from '../../components/layout.js';
import { refresh } from '../../events.js';

const filters = ['All', 'Submitted', 'Under review', 'Draft', 'Approved', 'Rejected'];

const statusClass = status => {
  if (status === 'Approved') return 'status-pill-done';
  if (status === 'Rejected') return 'status-pill-danger';
  if (status === 'Under review') return 'status-pill-info';
  if (status === 'Draft') return 'status-pill-warning';
  return 'status-pill-pending';
};

const statusLabel = status => (status === 'Under review' ? 'Under Review' : status === 'Draft' ? 'Resubmission' : status);

export const adminApplicationsPage = () => {
  const app = document.querySelector('#app');
  if (!app) return;

  const accounts = getAccounts();
  const catalog = getScholarshipCatalog();
  const programs = catalog.length
    ? catalog
    : scholarships.map((item, index) => ({
        id: `demo-${index}`,
        title: item[0],
        category: item[1],
        deadline: item[2],
        amount: Number(String(item[3]).replace(/[^0-9.]/g, '')),
        status: 'Open'
      }));
  const applications = getApplicationsCache();
  const renewalSubmissions = getAllRenewalSubmissions({ academicYear: null, semester: null });
  const checklistSubmissionsByStudent = [...renewalSubmissions.reduce((map, doc) => {
    const key = String(doc.studentEmail || doc.student_id || doc.id).toLowerCase();
    const existing = map.get(key) || {
      key,
      studentEmail: doc.studentEmail || '',
      studentName: doc.studentName || 'Scholar',
      school: doc.school || 'School not provided',
      course: doc.course || '',
      yearLevel: doc.yearLevel || '',
      docs: [],
      latestSubmittedAt: doc.submitted_at || ''
    };
    existing.docs.push(doc);
    if (doc.submitted_at && (!existing.latestSubmittedAt || new Date(doc.submitted_at) > new Date(existing.latestSubmittedAt))) {
      existing.latestSubmittedAt = doc.submitted_at;
    }
    map.set(key, existing);
    return map;
  }, new Map()).values()].map(group => {
    const hasPending = group.docs.some(d => d.status === 'Pending');
    const hasRejected = group.docs.some(d => d.status === 'Rejected');
    const allApproved = group.docs.length > 0 && group.docs.every(d => d.status === 'Approved');
    return {
      ...group,
      status: hasPending ? 'Submitted' : hasRejected ? 'Rejected' : allApproved ? 'Approved' : 'Submitted'
    };
  });
  const totalQueueCount = applications.length + checklistSubmissionsByStudent.length;
  const submitted = applications.filter(item => item.status === 'Submitted').length;
  const renewalPending = renewalSubmissions.filter(item => item.status === 'Pending').length;
  const activeWorkspace = (applications.length === 0 && renewalSubmissions.length > 0) ? 'renewal' : 'scholarship';
  const activePendingCount = activeWorkspace === 'renewal' ? renewalPending : (submitted + renewalPending);

  app.innerHTML = `<div class="portal admin">
    <div class="sidebar-backdrop"></div>
    ${sidebar(true, 'applications')}
    <div class="main">
      ${topbar(true, 'applications')}
      <main class="content">
        <section class="dashboard-hero-header">
          <div class="hero-header-text">
            <button class="pill-back-btn" data-back-dashboard>
              ${icon('arrow-left', 14)} <span>Back to dashboard</span>
            </button>
            <h1 class="hero-page-title">Scholarship Applications</h1>
            <p class="hero-page-subtitle">Review scholarship applications and renewal documents submitted by students.</p>
          </div>
          <div class="hero-header-actions">
            <span class="status-pill ${activePendingCount ? 'status-pill-pending' : 'status-pill-done'} application-count-pill">
              ${icon(activeWorkspace === 'renewal' ? 'files' : 'inbox', 15)} <span>${activePendingCount} ${activeWorkspace === 'renewal' ? 'Documents pending' : 'Awaiting review'}</span>
            </span>
          </div>
        </section>

        <div class="application-workspace-tabs" role="tablist" aria-label="Application review sections">
          <button type="button" class="application-workspace-tab ${activeWorkspace === 'scholarship' ? 'active' : ''}" data-application-workspace="scholarship" role="tab" aria-selected="${activeWorkspace === 'scholarship'}">
            ${icon('inbox', 16)} <span>Scholarship Applications</span><b>${totalQueueCount}</b>
          </button>
          <button type="button" class="application-workspace-tab ${activeWorkspace === 'renewal' ? 'active' : ''}" data-application-workspace="renewal" role="tab" aria-selected="${activeWorkspace === 'renewal'}">
            ${icon('files', 16)} <span>Renewal Documents</span><b>${renewalSubmissions.length}</b>
            ${renewalPending ? `<em>${renewalPending} pending</em>` : ''}
          </button>
        </div>

        <section class="modern-card table-section-card application-workspace-panel" data-application-panel="scholarship" ${activeWorkspace !== 'scholarship' ? 'hidden' : ''}>
          <div class="card-header table-control-bar">
            <div>
              <h2 class="card-title">Application Review Queue</h2>
              <p class="card-subtitle">${totalQueueCount} submission${totalQueueCount === 1 ? '' : 's'} received across scholarship programs and requirement checklists.</p>
            </div>
            <div class="table-control-actions" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
              <div class="table-search-pill">
                ${icon('search', 15)}
                <input id="application-search" type="search" placeholder="Search applicant, program, school..." aria-label="Search applications">
              </div>
              <div class="application-filter-pills" role="group" aria-label="Filter applications by status">
                ${filters.map((filter, index) => `<button type="button" class="application-filter-pill ${index === 0 ? 'active' : ''}" data-application-filter="${escapeHtml(filter)}">${escapeHtml(statusLabel(filter))}</button>`).join('')}
              </div>
            </div>
          </div>

          <div id="application-batch-bar" class="application-batch-bar" hidden>
            <span class="application-batch-count">
              ${icon('check-square', 15)}
              <span id="application-selected-count">0</span> applications selected
            </span>
            <div class="application-batch-actions">
              <button type="button" class="primary-pill-btn" data-batch-action="approve" style="background:#10b981;border-color:#10b981;padding:6px 14px;font-size:12px;">
                ${icon('check', 13)} Approve Selected
              </button>
              <button type="button" class="secondary-pill-btn" data-batch-action="reject" style="color:#ef4444;border-color:rgba(239,68,68,0.3);padding:6px 14px;font-size:12px;">
                ${icon('x', 13)} Reject Selected
              </button>
              <button type="button" class="secondary-pill-btn" data-batch-clear style="padding:6px 12px;font-size:12px;">
                Clear Selection
              </button>
            </div>
          </div>

          <div class="modern-data-table-wrap">
            <div class="table-head-row application-review-head" style="grid-template-columns: 36px 1.4fr 1.2fr 1.3fr 110px 100px 1.2fr;">
              <span class="application-select-cell"><input type="checkbox" id="select-all-applications" aria-label="Select all applications"></span>
              <span>APPLICANT</span>
              <span>PROGRAM</span>
              <span>ACADEMIC PROFILE</span>
              <span>SUBMITTED</span>
              <span>STATUS</span>
              <span>DECISION</span>
            </div>
            <div class="table-body-rows">
              ${totalQueueCount ? `${applications.map(application => {
                const applicant = accounts.find(account => (account.id && String(account.id) === String(application.student_id)) || account.email === application.student_id);
                const program = programs.find(item => String(item.id) === String(application.scholarship_id));
                const status = application.status || 'Submitted';
                const applicantName = applicant ? displayName(applicant) : 'Student profile unavailable';
                const search = `${applicantName} ${applicant?.email || ''} ${applicant?.school || ''} ${program?.title || ''}`.toLowerCase();
                return `<div class="table-data-row application-review-row" data-application-id="${escapeHtml(application.id)}" data-status="${escapeHtml(status)}" data-search="${escapeHtml(search)}" style="grid-template-columns: 36px 1.4fr 1.2fr 1.3fr 110px 100px 1.2fr;">
                  <div class="application-select-cell">
                    <input type="checkbox" class="application-select-row" data-select-app-id="${escapeHtml(application.id)}" aria-label="Select application">
                  </div>
                  <div class="student-user-cell">
                    <div class="student-avatar-circle">${escapeHtml((applicant?.firstName || applicant?.name || 'S')[0])}</div>
                    <div><strong>${applicantName}</strong><small class="email-subtext">${escapeHtml(applicant?.email || 'Profile unavailable')}</small></div>
                  </div>
                  <div class="application-program-cell"><strong>${escapeHtml(program?.title || 'Scholarship unavailable')}</strong><small>${escapeHtml(program?.category || 'General scholarship')}</small></div>
                  <div class="application-academic-cell"><strong>${escapeHtml(applicant?.school || 'School not provided')}</strong><small>${escapeHtml([applicant?.course, accountYearLevel(applicant)].filter(Boolean).join(' · ') || 'Academic information unavailable')}</small></div>
                  <small class="date-cell">${application.submitted_at || application.created_at ? postTime(application.submitted_at || application.created_at) : 'Not recorded'}</small>
                  <div><span class="status-pill ${statusClass(status)}">${escapeHtml(statusLabel(status))}</span></div>
                  <div class="application-actions-cell" style="display:flex;align-items:center;gap:8px;">
                    <button type="button" class="table-edit-btn" data-inspect-application="${escapeHtml(application.id)}" title="Inspect documents and credentials">
                      ${icon('file-text', 13)} Inspect
                    </button>
                    <div class="select-pill-wrapper">
                      <select class="record-select application-action-select ${status === 'Approved' ? 'complete' : status === 'Rejected' ? 'non-active' : status === 'Draft' ? 'lacking' : ''}" data-application-id="${escapeHtml(application.id)}" aria-label="Change application decision">
                        <option value="" disabled ${!['Approved', 'Rejected', 'Draft'].includes(status) ? 'selected' : ''}>Decision...</option>
                        <option value="approve" ${status === 'Approved' ? 'selected' : ''}>Approve</option>
                        <option value="reject" ${status === 'Rejected' ? 'selected' : ''}>Reject</option>
                        <option value="resubmit" ${status === 'Draft' ? 'selected' : ''}>Resubmit</option>
                      </select>
                    </div>
                  </div>
                </div>`;
              }).join('')}${checklistSubmissionsByStudent.map(group => {
                const docTypes = group.docs.map(d => d.document_type).join(' · ');
                const academicSummary = [group.course, group.yearLevel].filter(v => v && v !== 'Not specified').join(' · ') || 'Academic information unavailable';
                const search = `${group.studentName} ${group.studentEmail} ${group.school} ${docTypes}`.toLowerCase();
                return `<div class="table-data-row application-review-row" data-status="${escapeHtml(group.status)}" data-search="${escapeHtml(search)}" style="grid-template-columns: 36px 1.4fr 1.2fr 1.3fr 110px 100px 1.2fr;">
                  <div class="application-select-cell"></div>
                  <div class="student-user-cell">
                    <div class="student-avatar-circle">${escapeHtml((group.studentName || 'S')[0])}</div>
                    <div><strong>${escapeHtml(group.studentName)}</strong><small class="email-subtext">${escapeHtml(group.studentEmail || 'Profile unavailable')}</small></div>
                  </div>
                  <div class="application-program-cell"><strong>Requirements Checklist (${group.docs.length}/4)</strong><small>${escapeHtml(docTypes)}</small></div>
                  <div class="application-academic-cell"><strong>${escapeHtml(group.school)}</strong><small>${escapeHtml(academicSummary)}</small></div>
                  <small class="date-cell">${group.latestSubmittedAt ? postTime(group.latestSubmittedAt) : 'Submitted'}</small>
                  <div><span class="status-pill ${statusClass(group.status)}">${escapeHtml(group.status)}</span></div>
                  <div class="application-actions-cell" style="display:flex;align-items:center;gap:8px;">
                    <button type="button" class="table-edit-btn" data-open-student-renewal-docs="${escapeHtml(group.studentEmail)}">
                      ${icon('files', 13)} Review Files
                    </button>
                  </div>
                </div>`;
              }).join('')}` : `
                <div class="empty-state-card">
                  <div class="empty-state-icon-wrap">${icon('inbox', 26)}</div>
                  <h3 class="empty-state-title">No Applications in Queue</h3>
                  <p class="empty-state-desc">Students have not submitted any scholarship applications yet. Select Renewal Documents above to review checklist uploads.</p>
                </div>
              `}
            </div>
          </div>
          <div id="application-filter-empty" class="empty-state-card" hidden>
            <div class="empty-state-icon-wrap warning">${icon('search-x', 26)}</div>
            <h3 class="empty-state-title">No Applications Match Filter</h3>
            <p class="empty-state-desc">No applications match your selected status or keyword search query.</p>
            <div class="empty-state-cta-wrap">
              <button type="button" class="secondary-pill-btn" data-reset-app-filter>
                ${icon('rotate-ccw', 14)} <span>Reset Status &amp; Search</span>
              </button>
            </div>
          </div>
        </section>

        <section class="modern-card table-section-card renewal-review-queue application-workspace-panel" data-application-panel="renewal" ${activeWorkspace !== 'renewal' ? 'hidden' : ''}>
          <div class="card-header table-control-bar">
            <div>
              <h2 class="card-title">Renewal Document Review Queue</h2>
              <p class="card-subtitle">${renewalSubmissions.length} renewal document${renewalSubmissions.length === 1 ? '' : 's'} submitted from student checklists. ${renewalPending} awaiting review.</p>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <button type="button" class="secondary-pill-btn" data-reset-renewal-student hidden>Show all students</button>
              <span class="status-pill ${renewalPending ? 'status-pill-pending' : 'status-pill-done'}">${icon('files', 13)} ${renewalPending} Pending</span>
            </div>
          </div>
          ${renewalSubmissions.length ? `<div class="renewal-review-list">
            ${renewalSubmissions.map(doc => {
              const status = doc.status || 'Pending';
              const statusStyle = status === 'Approved' ? 'status-pill-done' : status === 'Rejected' ? 'status-pill-danger' : 'status-pill-pending';
              const academicTerm = [doc.academic_year, doc.semester].filter(Boolean).join(' · ') || 'Term not specified';
              const studentSummary = [doc.school, doc.course, doc.yearLevel].filter(value => value && value !== 'Not specified').join(' · ');
              return `<article class="renewal-review-row" data-renewal-review-row data-student-email="${escapeHtml(doc.studentEmail || '')}" data-document-status="${escapeHtml(status)}">
                <div class="renewal-review-student">
                  <span class="renewal-review-avatar">${icon('user-round', 16)}</span>
                  <div><strong>${escapeHtml(doc.studentName)}</strong><small>${escapeHtml(doc.studentEmail || 'Student email unavailable')}</small></div>
                </div>
                <div class="renewal-review-document">
                  <strong>${escapeHtml(doc.document_type || 'Renewal document')}</strong>
                  <small>${escapeHtml(doc.file_name || 'File name unavailable')} · ${escapeHtml(academicTerm)}</small>
                  ${studentSummary ? `<small>${escapeHtml(studentSummary)}</small>` : ''}
                </div>
                <small class="renewal-review-date">${doc.submitted_at ? escapeHtml(postTime(doc.submitted_at)) : 'Date unavailable'}</small>
                <span class="status-pill ${statusStyle}">${escapeHtml(status)}</span>
                <div class="renewal-review-actions">
                  <button type="button" class="table-edit-btn" data-open-renewal-document="${escapeHtml(doc.id)}" ${doc.file_url ? '' : 'disabled'}>${icon('file-search', 13)} View file</button>
                  <button type="button" class="secondary-pill-btn" data-review-renewal-document="Approved" data-document-id="${escapeHtml(doc.id)}">${icon('check', 13)} Approve</button>
                  <button type="button" class="secondary-pill-btn renewal-reject-btn" data-review-renewal-document="Rejected" data-document-id="${escapeHtml(doc.id)}">${icon('rotate-ccw', 13)} Request re-upload</button>
                </div>
              </article>`;
            }).join('')}
          </div>` : `<div class="empty-state-card renewal-review-empty">
            <div class="empty-state-icon-wrap">${icon('files', 24)}</div>
            <h3 class="empty-state-title">No Renewal Documents Submitted</h3>
            <p class="empty-state-desc">Student checklist uploads will appear here for administrative review.</p>
          </div>`}
        </section>
      </main>
    </div>
  </div>`;

  refresh();
};

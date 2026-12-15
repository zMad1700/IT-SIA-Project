// Application Router and Route Dispatcher

import { ADMIN } from './config/constants.js';
import { supabase } from './services/supabase.js';
import {
  getAccounts,
  loadCloudWorkspace,
  shouldRefreshCloudWorkspace,
  getWorkspaceSnapshotFingerprint
} from './services/storage.js';
import { getCurrentUser, loadCloudSession } from './services/auth.js';
import { authView } from './views/auth.js';
import { studentDashboard } from './views/student/dashboard.js';
import { profilePage } from './views/student/profile.js';
import { helpCenterPage } from './views/student/helpCenter.js';
import { adminDashboard } from './views/admin/dashboard.js';
import { adminAnnouncementsPage } from './views/admin/announcements.js';
import { adminDetail } from './views/admin/scholars.js';
import { adminNewScholarsArchive } from './views/admin/newScholarsArchive.js';
import { registeredAccountsPage } from './views/admin/registered.js';
import { adminHelpRequestsPage } from './views/admin/helpRequests.js';
import { adminApplicationsPage } from './views/admin/applications.js';
import { notificationsPage } from './views/notifications.js';

let currentRoute = 'login';

export const getCurrentRoute = () => currentRoute;
export const setCurrentRoute = route => {
  currentRoute = route;
};

export const navigate = (route, replace = false) => {
  currentRoute = route;
  const state = { route };
  if (replace) history.replaceState(state, '', `#${route}`);
  else history.pushState(state, '', `#${route}`);
};

export const navigateTo = (route, replace = false) => {
  navigate(route, replace);
  renderRoute(route);
};

const renderAccountRoute = (account, route) => {
  if (account.role === 'admin') {
    if (route === 'announcements' || route === 'scholarships') return adminAnnouncementsPage();
    if (route === 'active-scholars') return adminDetail('scholarships');
    if (route === 'active-scholar-total') return adminDetail('active');
    if (route === 'new-scholars') return adminNewScholarsArchive();
    if (route === 'scholars') return adminDetail('scholars');
    if (route === 'inactive-scholars') return adminDetail('inactive');
    if (route === 'total-scholars' || route === 'applicants') return adminDetail('applicants');
    if (route === 'help-requests' || route === 'pending-review') return adminHelpRequestsPage();
    if (route === 'applications') return adminApplicationsPage();
    if (route === 'registered-accounts') return registeredAccountsPage();
    if (route === 'notifications') return notificationsPage();
    return adminDashboard();
  }

  if (route === 'my-profile') return profilePage();
  if (route === 'scholarships') {
    navigate('overview', true);
    return studentDashboard();
  }
  if (route === 'help-center') return helpCenterPage();
  if (route === 'notifications') return notificationsPage();
  return studentDashboard();
};

const isUserEditingActiveView = () => {
  if (document.querySelector('.modal-backdrop-modern')) return true;
  const activeTag = document.activeElement?.tagName;
  return activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
};

let backgroundSyncRunning = false;

const syncWorkspaceInBackground = async route => {
  if (!supabase || backgroundSyncRunning || !shouldRefreshCloudWorkspace(15000)) return;
  backgroundSyncRunning = true;
  try {
    const beforeFingerprint = getWorkspaceSnapshotFingerprint();
    const account = await loadCloudSession(Boolean(localStorage.getItem('scholarHubCurrentUser')), {
      includeDirectory: false
    });
    if (!account) {
      localStorage.removeItem('scholarHubCurrentUser');
      sessionStorage.removeItem('scholarHubCurrentUser');
      authView('login');
      return;
    }
    await loadCloudWorkspace(account, { force: false });
    const afterFingerprint = getWorkspaceSnapshotFingerprint();
    const activeRoute = location.hash.slice(1) || 'overview';
    if (afterFingerprint !== beforeFingerprint && activeRoute === route && !isUserEditingActiveView()) {
      renderAccountRoute(account, route);
    }
  } catch (err) {
    console.warn('Background workspace sync error:', err);
  } finally {
    backgroundSyncRunning = false;
  }
};

export const renderRoute = async (route = 'overview') => {
  const session = getCurrentUser();
  let account = session;

  if (!supabase && import.meta.env.DEV && session) {
    account =
      session?.email === ADMIN.email && session?.role === 'admin'
        ? ADMIN
        : getAccounts().find(item => item.email === session?.email) || session;
  } else if (supabase && !account) {
    account = await loadCloudSession(true, { includeDirectory: false });
  }

  if (!account) {
    localStorage.removeItem('scholarHubCurrentUser');
    sessionStorage.removeItem('scholarHubCurrentUser');
    return authView('login');
  }

  if (sessionStorage.getItem('scholarHubCurrentUser')) {
    sessionStorage.setItem('scholarHubCurrentUser', JSON.stringify(account));
  } else {
    localStorage.setItem('scholarHubCurrentUser', JSON.stringify(account));
  }

  // Render immediately from local state so navigation clicks respond instantaneously,
  // then synchronize cloud updates in the background when stale.
  renderAccountRoute(account, route);
  if (supabase) {
    void syncWorkspaceInBackground(route);
  }
};

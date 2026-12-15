// LocalStorage caching and cloud synchronization for operational data

import { supabase, isMysqlBackend } from './supabase.js';
import { schools } from '../config/constants.js';
import { setNewScholarRecordsCache } from './newScholarRecords.js';

let accountsCache = [];
let scholarshipCatalog = [];
let applicationsCache = [];

const INITIAL_DEMO_ACCOUNTS = [
  {
    id: 'demo-student-juan',
    email: 'student@scholarhub.local',
    password: '703b0a3d6ad75b649a28adde7d83c6251da457549263bc7ff45ec709b0a8448b', // SHA-256 for 'student123'
    name: 'Juan Dela Cruz',
    firstName: 'Juan',
    middleName: 'M.',
    lastName: 'Dela Cruz',
    phone: '0917 123 4567',
    sex: 'Male',
    birthDate: '2004-05-15',
    purok: 'Purok 3',
    barangay: 'Zone 1',
    municipality: 'Digos City',
    school: 'Cor Jesu College',
    yearLevel: '3rd Year',
    year: '3rd Year',
    course: 'BS Information Technology',
    scholarType: 'Old scholar',
    requirementsStatus: 'Complete',
    scholarStatus: 'Active',
    role: 'user',
    bio: 'Dedicated IT scholar passionate about web development and cloud technologies.',
    registeredAt: '2026-09-01T08:00:00.000Z'
  },
  {
    id: 'demo-student-maria',
    email: 'maria@scholarhub.local',
    password: '703b0a3d6ad75b649a28adde7d83c6251da457549263bc7ff45ec709b0a8448b', // SHA-256 for 'student123'
    name: 'Maria Clara Santos',
    firstName: 'Maria Clara',
    middleName: 'R.',
    lastName: 'Santos',
    phone: '0918 987 6543',
    sex: 'Female',
    birthDate: '2005-09-20',
    purok: 'Purok 5',
    barangay: 'San Jose',
    municipality: 'Digos City',
    school: 'UM Digos',
    yearLevel: '1st Year',
    year: '1st Year',
    course: 'BS Computer Science',
    scholarType: 'New scholar',
    requirementsStatus: 'Complete',
    scholarStatus: 'Active',
    role: 'user',
    bio: 'First-year computer science scholar striving for academic excellence.',
    registeredAt: '2026-09-05T10:30:00.000Z'
  },
  {
    id: 'demo-student-olivia', email: 'olivia@scholarhub.local', name: 'Olivia Martinez',
    firstName: 'Olivia', middleName: 'A.', lastName: 'Martinez', phone: '0917 222 3001',
    school: 'SC Padada', yearLevel: 'Graduated', year: 'Graduated', graduatedAt: '2024-03-22', course: 'BS Psychology',
    scholarType: 'Old scholar', requirementsStatus: 'Complete', scholarStatus: 'Old scholar',
    role: 'user', addedByAdmin: true, registeredAt: '2026-09-10T08:00:00.000Z'
  },
  {
    id: 'demo-student-joshua', email: 'joshua@scholarhub.local', name: 'Joshua Lim',
    firstName: 'Joshua', middleName: 'B.', lastName: 'Lim', phone: '0917 222 3002',
    school: 'Polytechnic', yearLevel: 'Graduated', year: 'Graduated', graduatedAt: '2023-10-15', course: 'BS Accountancy',
    scholarType: 'Old scholar', requirementsStatus: 'Complete', scholarStatus: 'Old scholar',
    role: 'user', addedByAdmin: true, registeredAt: '2026-09-11T08:00:00.000Z'
  },
  {
    id: 'demo-student-angela', email: 'angela@scholarhub.local', name: 'Angela Reyes',
    firstName: 'Angela', middleName: 'C.', lastName: 'Reyes', phone: '0917 222 3003',
    school: 'UM Bansalan', yearLevel: '1st Year', year: '1st Year', course: 'BS Information Systems',
    scholarType: 'New scholar', requirementsStatus: 'Complete', scholarStatus: 'Active',
    role: 'user', addedByAdmin: true, registeredAt: '2026-09-12T08:00:00.000Z'
  },
  {
    id: 'demo-student-mark', email: 'mark@scholarhub.local', name: 'Mark Castillo',
    firstName: 'Mark', middleName: 'D.', lastName: 'Castillo', phone: '0917 222 3004',
    school: 'Serapion', yearLevel: '2nd Year', year: '2nd Year', course: 'BS Agriculture',
    scholarType: 'New scholar', requirementsStatus: 'Lacking', scholarStatus: 'Active',
    role: 'user', addedByAdmin: true, registeredAt: '2026-09-13T08:00:00.000Z'
  },
  {
    id: 'demo-student-sofia', email: 'sofia@scholarhub.local', name: 'Sofia Mendoza',
    firstName: 'Sofia', middleName: 'E.', lastName: 'Mendoza', phone: '0917 222 3005',
    school: 'SPAC', yearLevel: '3rd Year', year: '3rd Year', course: 'BS Education',
    scholarType: 'Old scholar', requirementsStatus: 'Complete', scholarStatus: 'Non-active',
    role: 'user', addedByAdmin: true, registeredAt: '2026-09-14T08:00:00.000Z'
  },
  {
    id: 'demo-student-rafael', email: 'rafael@scholarhub.local', name: 'Rafael Garcia',
    firstName: 'Rafael', middleName: 'F.', lastName: 'Garcia', phone: '0917 222 3006',
    school: "ST Mary's", yearLevel: '4th Year', year: '4th Year', course: 'BS Criminology',
    scholarType: 'New scholar', requirementsStatus: 'Lacking', scholarStatus: 'Non-active',
    role: 'user', addedByAdmin: true, registeredAt: '2026-09-15T08:00:00.000Z'
  }
];

const TARGET_STUDENTS_BY_SCHOOL = {
  'Cor Jesu College': 87,
  SPAC: 59,
  "ST Mary's": 69,
  'SC Padada': 84,
  Polytechnic: 91,
  Serapion: 47,
  'UM Digos': 98,
  'UM Bansalan': 43
};

const createAdditionalDemoAccount = (school, schoolIndex, index) => {
  const firstNames = ['Amara', 'Benjamin', 'Chloe', 'Darius', 'Elise', 'Francis', 'Grace', 'Harvey', 'Ivy', 'Jacob', 'Kyla', 'Luis'];
  const lastNames = ['Aquino', 'Bautista', 'Cabrera', 'Domingo', 'Estrada', 'Flores', 'Gutierrez', 'Hernandez', 'Ilagan', 'Jimenez', 'King', 'Luna'];
  const courses = [
    'BS Information Technology', 'BS Computer Science', 'BS Information Systems',
    'BS Business Administration', 'BS Accountancy', 'BS Education',
    'BS Criminology', 'BS Hospitality Management', 'BS Psychology', 'BS Agriculture'
  ];
  const years = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
  const statuses = ['Old scholar', 'Active', 'Non-active'];

  const studentIndex = index - 1;
  const firstName = firstNames[(schoolIndex * 3 + studentIndex) % firstNames.length];
  const lastName = lastNames[(schoolIndex + studentIndex * 2) % lastNames.length];
  const scholarStatus = statuses[(schoolIndex + studentIndex) % statuses.length];
  const scholarType = scholarStatus === 'Old scholar' || studentIndex % 2 === 0 ? 'Old scholar' : 'New scholar';
  const emailSchool = school.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  return {
    id: `demo-${emailSchool}-${index}`,
    email: `sample.${emailSchool}.${index}@scholarhub.local`,
    name: `${firstName} ${lastName}`,
    firstName,
    middleName: `${String.fromCharCode(65 + ((schoolIndex + studentIndex) % 26))}.`,
    lastName,
    phone: `0917 300 ${String(schoolIndex + 1).padStart(2, '0')}${String(index).padStart(2, '0')}`,
    school,
    yearLevel: scholarStatus === 'Old scholar' ? 'Graduated' : years[(schoolIndex + studentIndex) % years.length],
    year: scholarStatus === 'Old scholar' ? 'Graduated' : years[(schoolIndex + studentIndex) % years.length],
    graduatedAt: scholarStatus === 'Old scholar'
      ? `${2022 + ((schoolIndex + studentIndex) % 5)}-${String(((schoolIndex * 3 + studentIndex) % 12) + 1).padStart(2, '0')}-${String(((studentIndex * 7 + schoolIndex * 3) % 28) + 1).padStart(2, '0')}`
      : '',
    course: courses[(schoolIndex * 2 + studentIndex) % courses.length],
    scholarType,
    requirementsStatus: scholarStatus === 'Old scholar' || (schoolIndex + studentIndex) % 3 !== 0 ? 'Complete' : 'Lacking',
    scholarStatus,
    role: 'user',
    addedByAdmin: true,
    demoRecord: true,
    registeredAt: new Date(Date.UTC(2026, 8, 16 + schoolIndex, 8 + studentIndex)).toISOString()
  };
};

export const DEFAULT_DEMO_ACCOUNTS = INITIAL_DEMO_ACCOUNTS;

const PENDING_EXCEL_IMPORTS_KEY = 'scholarHubPendingExcelImports';

export const getPendingExcelImports = () => {
  try {
    const pending = JSON.parse(localStorage.getItem(PENDING_EXCEL_IMPORTS_KEY) || '[]');
    return Array.isArray(pending) ? pending : [];
  } catch {
    return [];
  }
};

export const savePendingExcelImports = imports => {
  const pending = Array.isArray(imports) ? imports : [];
  try {
    localStorage.setItem(PENDING_EXCEL_IMPORTS_KEY, JSON.stringify(pending));
  } catch (error) {
    console.warn('Could not save pending Excel imports:', error);
  }
};

const getLocallyApprovedExcelImports = () => {
  try {
    const accounts = JSON.parse(localStorage.getItem('scholarHubAccounts') || '[]');
    return Array.isArray(accounts) ? accounts.filter(account => account?.importedFromExcel) : [];
  } catch {
    return [];
  }
};

const isOfflineDemoMode = () => Boolean(import.meta.env.DEV && !supabase);

const mergeDemoAccountsWithinSchoolLimit = accounts => {
  const source = Array.isArray(accounts) ? accounts : [];
  if (!isOfflineDemoMode()) {
    return source.filter(account => account && !String(account.id || '').startsWith('demo-'));
  }
  const list = source.map(account => {
    if (!account?.id?.startsWith('demo-')) return account;
    if (account.scholarStatus === 'Old scholar') {
      const stableKey = `${account.id}${account.email || ''}`;
      const seed = [...stableKey].reduce((sum, char) => sum + char.charCodeAt(0), 0);
      const graduatedAt = account.graduatedAt || `${2022 + (seed % 5)}-${String((seed % 12) + 1).padStart(2, '0')}-${String((seed % 28) + 1).padStart(2, '0')}`;
      return { ...account, yearLevel: 'Graduated', year: 'Graduated', graduatedAt, requirementsStatus: 'Complete' };
    }
    if (['Graduated', 'Graduating'].includes(account.yearLevel || account.year)) {
      return { ...account, yearLevel: '4th Year', year: '4th Year' };
    }
    return account;
  });
  const emailIndex = new Set(list.map(account => account?.email?.toLowerCase()).filter(Boolean));
  const schoolCounts = new Map();
  list.filter(account => account?.role === 'user').forEach(account => {
    if (account.school) schoolCounts.set(account.school, (schoolCounts.get(account.school) || 0) + 1);
  });

  DEFAULT_DEMO_ACCOUNTS.forEach(demo => {
    const email = demo.email.toLowerCase();
    if (emailIndex.has(email)) return;
    const count = schoolCounts.get(demo.school) || 0;
    if (count >= 100) return;
    list.push(demo);
    emailIndex.add(email);
    schoolCounts.set(demo.school, count + 1);
  });

  schools.forEach((school, schoolIndex) => {
    const targetCount = TARGET_STUDENTS_BY_SCHOOL[school];
    let count = schoolCounts.get(school) || 0;
    for (let index = 1; count < targetCount && index <= targetCount; index++) {
      const demo = createAdditionalDemoAccount(school, schoolIndex, index);
      const email = demo.email.toLowerCase();
      if (emailIndex.has(email)) continue;
      list.push(demo);
      emailIndex.add(email);
      count++;
    }
    schoolCounts.set(school, count);
  });
  return list;
};

export const getAccounts = () => {
  let list = accountsCache;
  if (!list || !list.length) {
    try {
      const raw = localStorage.getItem('scholarHubAccounts');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) {
          list = parsed;
        }
      }
    } catch {}
  }

  if (!Array.isArray(list) || !list.length) {
    list = isOfflineDemoMode() ? mergeDemoAccountsWithinSchoolLimit(DEFAULT_DEMO_ACCOUNTS) : [];
  } else {
    const emailIndexMap = new Map();
    list.forEach((acc, idx) => {
      if (acc && acc.email) emailIndexMap.set(acc.email.toLowerCase(), idx);
    });

    list = mergeDemoAccountsWithinSchoolLimit(list);
    if (isOfflineDemoMode()) {
      DEFAULT_DEMO_ACCOUNTS.forEach(demo => {
        const existingIdx = emailIndexMap.get(demo.email.toLowerCase());
        if (existingIdx !== undefined && !list[existingIdx].password) {
          list[existingIdx] = { ...demo, ...list[existingIdx], password: demo.password };
        }
      });
    }
  }

  accountsCache = list;
  return accountsCache;
};

export const saveAccounts = accounts => {
  const list = mergeDemoAccountsWithinSchoolLimit(Array.isArray(accounts) ? accounts : []);
  const emailIndexMap = new Map();
  list.forEach((acc, idx) => {
    if (acc && acc.email) emailIndexMap.set(acc.email.toLowerCase(), idx);
  });

  if (isOfflineDemoMode()) {
    DEFAULT_DEMO_ACCOUNTS.forEach(demo => {
      const existingIdx = emailIndexMap.get(demo.email.toLowerCase());
      if (existingIdx !== undefined && !list[existingIdx].password) {
        list[existingIdx] = { ...demo, ...list[existingIdx], password: demo.password };
      }
    });
  }

  accountsCache = list;
  try {
    localStorage.setItem('scholarHubAccounts', JSON.stringify(list));
  } catch (err) {
    console.warn('Failed to persist accounts to localStorage:', err);
  }
  // In local MySQL mode this cache is also the administrator's roster editor.
  // Persist the safe profile fields to the server; never send browser password fields.
  if (isMysqlBackend && supabase && list.length) {
    const profiles = list.filter(account => account?.email).map(account => ({
      ...(Number.isSafeInteger(Number(account.id)) && Number(account.id) > 0 ? { id: Number(account.id) } : {}),
      email: account.email,
      name: account.name || `${account.firstName || ''} ${account.lastName || ''}`.trim() || account.email,
      first_name: account.firstName || null,
      middle_name: account.middleName || null,
      last_name: account.lastName || null,
      phone: account.phone || null,
      sex: account.sex || null,
      birth_date: account.birthDate || null,
      purok: account.purok || null,
      barangay: account.barangay || null,
      municipality: account.municipality || null,
      school: account.school || null,
      year_level: account.yearLevel || account.year || null,
      course: account.course || null,
      graduated_at: account.graduatedAt || null,
      scholar_type: account.scholarType || null,
      role: account.role === 'admin' ? 'admin' : 'user',
      photo: account.photo || null,
      bio: account.bio || null,
      requirements_status: account.requirementsStatus || 'Complete',
      scholar_status: account.scholarStatus || 'Active',
      added_by_admin: Boolean(account.addedByAdmin)
    }));
    supabase.from('profiles').upsert(profiles, { onConflict: 'email' }).then(({ data, error }) => {
      if (error) {
        console.warn('Could not save roster changes to local MySQL:', error.message);
        return;
      }
      const importedIds = new Map((data || []).filter(row => row?.email && row?.id)
        .map(row => [row.email.toLowerCase(), row.id]));
      if (!importedIds.size) return;
      const reconciled = [];
      accountsCache = accountsCache.map(account => {
        const id = importedIds.get(account.email?.toLowerCase());
        if (id && String(account.id || '').startsWith('excel-import-')) {
          const savedAccount = { ...account, id };
          reconciled.push(savedAccount);
          return savedAccount;
        }
        return account;
      });
      if (!reconciled.length) return;
      try { localStorage.setItem('scholarHubAccounts', JSON.stringify(accountsCache)); }
      catch (saveError) { console.warn('Could not refresh imported MySQL account IDs:', saveError); }
      import('./academicTerms.js').then(({ reconcileAcademicTermStudentId }) => {
        reconciled.forEach(account => reconcileAcademicTermStudentId(account.email, account.id, account));
      }).catch(syncError => console.warn('Could not link imported scholar history to MySQL:', syncError));
    });
  }
};

export const setAccountsCache = accounts => {
  if (Array.isArray(accounts) && accounts.length) {
    const cloudEmails = new Set(accounts.map(account => account?.email?.toLowerCase()).filter(Boolean));
    const localImports = getLocallyApprovedExcelImports().filter(account => !cloudEmails.has(account.email?.toLowerCase()));
    const list = mergeDemoAccountsWithinSchoolLimit([...accounts, ...localImports]);
    const emailIndexMap = new Map();
    list.forEach((acc, idx) => {
      if (acc && acc.email) emailIndexMap.set(acc.email.toLowerCase(), idx);
    });
    if (isOfflineDemoMode()) {
      DEFAULT_DEMO_ACCOUNTS.forEach(demo => {
        const existingIdx = emailIndexMap.get(demo.email.toLowerCase());
        if (existingIdx !== undefined && !list[existingIdx].password) {
          list[existingIdx] = { ...demo, ...list[existingIdx], password: demo.password };
        }
      });
    }
    accountsCache = list;
  } else {
    accountsCache = mergeDemoAccountsWithinSchoolLimit(getLocallyApprovedExcelImports());
  }
};

export const getScholarshipCatalog = () => {
  if (scholarshipCatalog.length) return scholarshipCatalog;
  try {
    const raw = localStorage.getItem('scholarHubScholarshipsCatalog');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) {
        scholarshipCatalog = parsed;
        return scholarshipCatalog;
      }
    }
  } catch {}
  return scholarshipCatalog;
};

export const setScholarshipCatalog = catalog => {
  scholarshipCatalog = Array.isArray(catalog) ? catalog : [];
  try {
    localStorage.setItem('scholarHubScholarshipsCatalog', JSON.stringify(scholarshipCatalog));
  } catch {}
};

const DEFAULT_DEMO_APPLICATIONS = [
  {
    id: 'app-demo-1',
    scholarship_id: 1,
    student_id: 'student@scholarhub.local',
    student_email: 'student@scholarhub.local',
    student_name: 'Juan Dela Cruz',
    school: 'Cor Jesu College',
    course: 'BS Information Technology',
    year_level: '3rd Year',
    gwa: '1.45',
    household_income: 'PHP 150,000 - PHP 250,000',
    statement: 'Committed to finishing my IT degree and leading community digital literacy initiatives.',
    document_url: 'grades-cog-certified.pdf',
    status: 'Submitted',
    remarks: 'Application submitted and currently under evaluation by the scholarship committee.',
    created_at: '2026-09-08T09:00:00.000Z'
  }
];

export const getApplicationsCache = () => {
  if (applicationsCache.length) return applicationsCache;
  try {
    const raw = localStorage.getItem('scholarHubApplications');
    if (!raw) {
      if (!isOfflineDemoMode()) return [];
      localStorage.setItem('scholarHubApplications', JSON.stringify(DEFAULT_DEMO_APPLICATIONS));
      applicationsCache = DEFAULT_DEMO_APPLICATIONS;
      return DEFAULT_DEMO_APPLICATIONS;
    }
    const apps = JSON.parse(raw);
    applicationsCache = Array.isArray(apps) && apps.length ? apps : (isOfflineDemoMode() ? DEFAULT_DEMO_APPLICATIONS : []);
    return applicationsCache;
  } catch {
    return isOfflineDemoMode() ? DEFAULT_DEMO_APPLICATIONS : [];
  }
};

export const setApplicationsCache = cache => {
  applicationsCache = Array.isArray(cache) ? cache : [];
  try {
    localStorage.setItem('scholarHubApplications', JSON.stringify(applicationsCache));
  } catch {}
};

export const saveApplicationsCache = applications => {
  setApplicationsCache(applications);
};

const isExpiredTimestamp = value => {
  if (!value) return false;
  const ms = new Date(value).getTime();
  return !Number.isNaN(ms) && ms <= Date.now();
};

const pruneExpiredEntries = map => {
  const active = {};
  let removed = false;
  Object.entries(map || {}).forEach(([school, value]) => {
    if (!value || isExpiredTimestamp(value)) {
      if (value) removed = true;
      return;
    }
    active[school] = value;
  });
  return { active, removed };
};

export const getRenewalDeadlines = () => {
  try {
    const raw = JSON.parse(localStorage.getItem('scholarHubRenewalDeadlines') || localStorage.getItem('scholarHubSchoolSchedules') || '{}');
    const { active, removed } = pruneExpiredEntries(raw);
    if (removed) saveRenewalDeadlines(active);
    return active;
  } catch {
    return {};
  }
};

export const saveRenewalDeadlines = deadlines => {
  localStorage.setItem('scholarHubRenewalDeadlines', JSON.stringify(deadlines));
};

export const getRenewalSchedules = () => {
  try {
    const raw = JSON.parse(localStorage.getItem('scholarHubRenewalSchedules') || '{}');
    const { active, removed } = pruneExpiredEntries(raw);
    if (removed) saveRenewalSchedules(active);
    return active;
  } catch {
    return {};
  }
};

export const saveRenewalSchedules = schedules => {
  localStorage.setItem('scholarHubRenewalSchedules', JSON.stringify(schedules));
};

const DEFAULT_ANNOUNCEMENTS = [
  {
    id: 'ann-demo-1',
    category: 'Renewal Deadline',
    targetSchool: null,
    message: 'Official renewal period for Academic Year 2026-2027 is now open. All scholars must submit verification documents before October 15, 2026.',
    pinned: true,
    createdAt: '2026-09-10T08:00:00.000Z',
    reactions: { like: ['student@scholarhub.local'], heart: [] }
  },
  {
    id: 'ann-demo-2',
    category: 'Document Verification',
    targetSchool: null,
    message: 'Partner university coordinators will conduct on-campus document verification according to the confirmed appointment schedule.',
    pinned: false,
    createdAt: '2026-09-11T09:30:00.000Z',
    reactions: { like: [], heart: ['student@scholarhub.local'] }
  },
  {
    id: 'ann-demo-3',
    category: 'Disbursement Notice',
    targetSchool: null,
    message: 'Stipend disbursement for the first semester is scheduled to be released through authorized partner banks on September 30, 2026.',
    pinned: false,
    createdAt: '2026-09-11T14:00:00.000Z',
    reactions: { like: [], heart: [] }
  }
];

export const getAnnouncements = () => {
  try {
    const raw = localStorage.getItem('scholarHubAnnouncements');
    if (!raw) {
      if (!isOfflineDemoMode()) return [];
      localStorage.setItem('scholarHubAnnouncements', JSON.stringify(DEFAULT_ANNOUNCEMENTS));
      return DEFAULT_ANNOUNCEMENTS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : (isOfflineDemoMode() ? DEFAULT_ANNOUNCEMENTS : []);
  } catch {
    return isOfflineDemoMode() ? DEFAULT_ANNOUNCEMENTS : [];
  }
};

export const saveAnnouncements = posts => {
  localStorage.setItem('scholarHubAnnouncements', JSON.stringify(posts));
};

const DEFAULT_HELP_REQUESTS = [
  {
    id: 'help-demo-1',
    userEmail: 'student@scholarhub.local',
    userName: 'Juan Dela Cruz',
    category: 'Document Verification',
    subject: 'Clarification regarding Certificate of Grades (COG) format',
    message: 'Good day, our university registrar provides e-signed digital copies of the Certificate of Grades. Will this be accepted for the renewal document submission or is an ink-signed wet stamp strictly required?',
    status: 'Resolved',
    createdAt: '2026-09-09T10:15:00.000Z',
    adminReply: 'Official e-signed COGs with a verifiable university digital QR seal or registrar watermark are fully accepted. Please ensure the total units and semester GPA are clearly legible.',
    repliedAt: '2026-09-09T14:30:00.000Z',
    thread: [
      {
        sender: 'student',
        senderName: 'Juan Dela Cruz',
        text: 'Good day, our university registrar provides e-signed digital copies of the Certificate of Grades. Will this be accepted for the renewal document submission or is an ink-signed wet stamp strictly required?',
        createdAt: '2026-09-09T10:15:00.000Z'
      },
      {
        sender: 'admin',
        senderName: 'Scholarship Office',
        text: 'Official e-signed COGs with a verifiable university digital QR seal or registrar watermark are fully accepted. Please ensure the total units and semester GPA are clearly legible.',
        createdAt: '2026-09-09T14:30:00.000Z'
      }
    ]
  },
  {
    id: 'help-demo-2',
    userEmail: 'student@scholarhub.local',
    userName: 'Juan Dela Cruz',
    category: 'Disbursement Concern',
    subject: 'Inquiry regarding 1st Semester stipend disbursement schedule',
    message: 'Hello, may I inquire when the initial stipend release for approved scholars under the Tertiary Education Grant will take place?',
    status: 'Pending',
    createdAt: '2026-09-11T11:00:00.000Z',
    adminReply: null,
    repliedAt: null,
    thread: [
      {
        sender: 'student',
        senderName: 'Juan Dela Cruz',
        text: 'Hello, may I inquire when the initial stipend release for approved scholars under the Tertiary Education Grant will take place?',
        createdAt: '2026-09-11T11:00:00.000Z'
      }
    ]
  }
];

export const getHelpRequests = () => {
  try {
    const raw = localStorage.getItem('scholarHubHelpRequests');
    if (!raw) {
      if (!isOfflineDemoMode()) return [];
      localStorage.setItem('scholarHubHelpRequests', JSON.stringify(DEFAULT_HELP_REQUESTS));
      return DEFAULT_HELP_REQUESTS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : (isOfflineDemoMode() ? DEFAULT_HELP_REQUESTS : []);
  } catch {
    return isOfflineDemoMode() ? DEFAULT_HELP_REQUESTS : [];
  }
};

export const getHelpRequestSource = request => {
  const source = String(request?.source || '').trim().toLowerCase();
  if (source) return source;

  const subject = String(request?.subject || '').trim().toLowerCase();
  if (subject.startsWith('academic advancement request:')) return 'academic-update';
  if (subject.startsWith('urgent: account password recovery')) return 'account-recovery';
  return 'help-center';
};

export const getPendingHelpCenterRequests = () =>
  getHelpRequests().filter(request =>
    getHelpRequestSource(request) === 'help-center' &&
    request.status === 'Pending' &&
    !request.archivedAt
  );

export const saveHelpRequests = requests => {
  localStorage.setItem('scholarHubHelpRequests', JSON.stringify(requests));
};

export const getNotifications = () => {
  try {
    const raw = localStorage.getItem('scholarHubNotifications');
    if (!raw) {
      localStorage.setItem('scholarHubNotifications', JSON.stringify([]));
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveNotifications = notifications => {
  localStorage.setItem('scholarHubNotifications', JSON.stringify(notifications));
};

export const getUserNotifications = user => {
  const all = getNotifications();
  if (!user) return all;
  return all.filter(item => {
    if (item.targetRole && item.targetRole !== user.role) return false;
    const matchesSchool = user.role === 'admin' || !item.targetSchool || item.targetSchool === user.school;
    const matchesEmail = !item.targetEmail || item.targetEmail.toLowerCase() === user.email?.toLowerCase();
    return matchesSchool && matchesEmail;
  });
};

export const addNotification = ({
  type = 'announcement',
  title,
  message,
  targetSchool = null,
  targetEmail = null,
  targetUser = null,
  targetRole = null,
  priority = 'normal',
  persistCloud = true
}) => {
  const all = getNotifications();
  const newNotif = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    title,
    message,
    targetSchool,
    targetEmail: targetEmail || targetUser,
    targetRole,
    readBy: [],
    priority,
    createdAt: new Date().toISOString()
  };
  const updated = [newNotif, ...all];
  saveNotifications(updated);
  if (persistCloud) void persistNotificationToCloud(newNotif);
  return newNotif;
};

const mapCloudNotification = (row, account) => ({
  id: String(row.id),
  cloudBacked: true,
  type: row.type,
  title: row.title,
  message: row.message,
  targetSchool: row.target_school || null,
  targetEmail: account.email || null,
  targetRole: account.role || 'user',
  readBy: row.read_at && account.email ? [account.email] : [],
  priority: row.priority || 'normal',
  createdAt: row.created_at
});

const persistNotificationToCloud = async notification => {
  if (!supabase) return;
  let account;
  try {
    const raw = localStorage.getItem('scholarHubCurrentUser') || sessionStorage.getItem('scholarHubCurrentUser');
    account = JSON.parse(raw || 'null');
  } catch {
    return;
  }
  if (!account?.id) return;

  const { data: authResult, error: authError } = await supabase.auth.getUser();
  if (authError || !authResult?.user?.id || String(authResult.user.id) !== String(account.id)) return;

  let query = supabase.from('profiles').select('id,email,school,role');
  const recipientEmail = notification.targetEmail || null;
  if (recipientEmail) query = query.eq('email', recipientEmail);
  else if (notification.targetRole) query = query.eq('role', notification.targetRole);
  else if (notification.targetSchool) query = query.eq('school', notification.targetSchool);
  else query = query.eq('id', account.id);

  const { data: recipients, error: recipientError } = await query;
  if (recipientError || !recipients?.length) return;

  const makeUuid = () => {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
  const rows = recipients.map(profile => ({
    id: makeUuid(),
    recipient_id: profile.id,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    target_school: notification.targetSchool || null,
    priority: notification.priority || 'normal'
  }));
  const { error } = await supabase.from('notifications').insert(rows);
  if (error) {
    console.warn('Could not persist notification:', error);
    return;
  }

  const ownRow = rows.find(row => String(row.recipient_id) === String(account.id));
  const cache = getNotifications().filter(item => String(item.id) !== String(notification.id));
  if (ownRow) {
    const ownProfile = recipients.find(profile => String(profile.id) === String(account.id));
    const cloudNotification = mapCloudNotification({
      ...ownRow,
      created_at: notification.createdAt,
      read_at: null
    }, { ...account, email: ownProfile?.email || account.email });
    const duplicateIndex = cache.findIndex(item => String(item.id) === String(ownRow.id));
    if (duplicateIndex >= 0) cache[duplicateIndex] = cloudNotification;
    else cache.unshift(cloudNotification);
  }
  saveNotifications(cache);
};

export const createPersistentStudentNotification = async ({
  type,
  title,
  message,
  targetSchool = null,
  priority = 'normal'
}) => {
  if (!supabase) return { error: new Error('Supabase is not configured.'), recipientCount: 0 };
  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, school')
    .eq('role', 'user');
  if (profilesError) return { error: profilesError, recipientCount: 0 };

  const normalizedSchool = String(targetSchool || '').trim().toLowerCase();
  const recipients = (profiles || []).filter(profile =>
    !normalizedSchool || String(profile.school || '').trim().toLowerCase() === normalizedSchool
  );
  if (!recipients.length) return { error: null, recipientCount: 0 };

  const { error } = await supabase.from('notifications').insert(recipients.map(profile => ({
    recipient_id: profile.id,
    type,
    title,
    message,
    target_school: targetSchool || null,
    priority
  })));
  return { error, recipientCount: recipients.length };
};

const updateCloudNotification = (notification, user, changes) => {
  if (!notification?.cloudBacked || !user?.id || !supabase) return;
  supabase.from('notifications')
    .update(changes)
    .eq('id', notification.id)
    .eq('recipient_id', user.id)
    .then(({ error }) => { if (error) console.warn('Could not sync notification state:', error); });
};

export const markNotificationsAsRead = user => {
  if (!user?.email) return;
  const all = getNotifications();
  const updated = all.map(item => {
    const readBy = Array.isArray(item.readBy) ? item.readBy : [];
    if (!readBy.includes(user.email)) {
      return { ...item, readBy: [...readBy, user.email] };
    }
    return item;
  });
  saveNotifications(updated);
  if (user.id && supabase) {
    supabase.from('notifications').update({ read_at: new Date().toISOString() })
      .eq('recipient_id', user.id).is('read_at', null)
      .then(({ error }) => { if (error) console.warn('Could not sync notification read state:', error); });
  }
};

export const markNotificationAsRead = (notifId, user) => {
  if (!user?.email || !notifId) return;
  const all = getNotifications();
  const selected = all.find(item => String(item.id) === String(notifId));
  const updated = all.map(item => {
    if (String(item.id) === String(notifId)) {
      const readBy = Array.isArray(item.readBy) ? item.readBy : [];
      if (!readBy.includes(user.email)) {
        return { ...item, readBy: [...readBy, user.email] };
      }
    }
    return item;
  });
  saveNotifications(updated);
  updateCloudNotification(selected, user, { read_at: new Date().toISOString() });
};

export const toggleNotificationRead = (notifId, user) => {
  if (!user?.email || !notifId) return;
  const all = getNotifications();
  const selected = all.find(item => String(item.id) === String(notifId));
  const wasRead = Array.isArray(selected?.readBy) && selected.readBy.includes(user.email);
  const updated = all.map(item => {
    if (String(item.id) === String(notifId)) {
      const readBy = Array.isArray(item.readBy) ? item.readBy : [];
      if (readBy.includes(user.email)) {
        return { ...item, readBy: readBy.filter(e => e !== user.email) };
      } else {
        return { ...item, readBy: [...readBy, user.email] };
      }
    }
    return item;
  });
  saveNotifications(updated);
  updateCloudNotification(selected, user, { read_at: wasRead ? null : new Date().toISOString() });
};

export const deleteNotification = (notifId, user = null) => {
  if (!notifId) return;
  const all = getNotifications();
  const selected = all.find(item => String(item.id) === String(notifId));
  const updated = all.filter(item => String(item.id) !== String(notifId));
  saveNotifications(updated);
  if (selected?.cloudBacked && user?.id && supabase) {
    supabase.from('notifications').delete().eq('id', selected.id).eq('recipient_id', user.id)
      .then(({ error }) => { if (error) console.warn('Could not delete cloud notification:', error); });
  }
};

export const clearReadNotifications = user => {
  if (!user?.email) return;
  const all = getNotifications();
  const cloudReadIds = all.filter(item => item.cloudBacked && Array.isArray(item.readBy) && item.readBy.includes(user.email)).map(item => item.id);
  const updated = all.filter(item => !Array.isArray(item.readBy) || !item.readBy.includes(user.email));
  saveNotifications(updated);
  if (cloudReadIds.length && user.id && supabase) {
    supabase.from('notifications').delete().in('id', cloudReadIds).eq('recipient_id', user.id)
      .then(({ error }) => { if (error) console.warn('Could not clear cloud notifications:', error); });
  }
};

export const getUnreadNotificationsCount = user => {
  if (!user?.email) return 0;
  const userNotifs = getUserNotifications(user);
  return userNotifs.filter(item => !Array.isArray(item.readBy) || !item.readBy.includes(user.email)).length;
};

export const getRenewalDocs = () => {
  try {
    return JSON.parse(localStorage.getItem('scholarHubRenewalDocs') || '[]');
  } catch {
    return [];
  }
};

export const saveRenewalDocs = docs => {
  localStorage.setItem('scholarHubRenewalDocs', JSON.stringify(docs));
};

let inFlightWorkspaceLoad = null;
let lastWorkspaceSyncAt = 0;

export const hasHydratedCloudWorkspace = () => lastWorkspaceSyncAt > 0;

export const shouldRefreshCloudWorkspace = (maxAgeMs = 15000) =>
  !lastWorkspaceSyncAt || (Date.now() - lastWorkspaceSyncAt) >= maxAgeMs;

export const getWorkspaceSnapshotFingerprint = () => [
  localStorage.getItem('scholarHubAnnouncements') || '',
  localStorage.getItem('scholarHubRenewalDocs') || '',
  localStorage.getItem('scholarHubHelpRequests') || '',
  localStorage.getItem('scholarHubNotifications') || '',
  localStorage.getItem('scholarHubRenewalDeadlines') || '',
  localStorage.getItem('scholarHubRenewalSchedules') || '',
  localStorage.getItem('scholarHubPendingExcelImports') || '',
  localStorage.getItem('scholarHubNewScholarRecords') || '',
  localStorage.getItem('scholarHubAcademicTerms') || '',
  String(accountsCache.length),
  String(applicationsCache.length),
  String(scholarshipCatalog.length)
].join('|');

export const loadCloudWorkspace = async (account, { force = true } = {}) => {
  if (!supabase || !account) return;
  if (!force && !shouldRefreshCloudWorkspace()) return;
  if (inFlightWorkspaceLoad) return inFlightWorkspaceLoad;

  inFlightWorkspaceLoad = (async () => {
    const docsQuery = account.role === 'admin'
      ? supabase.from('renewal_documents').select('*, profiles!renewal_documents_student_id_fkey(name,email,school,course,year_level)').order('submitted_at', { ascending: false })
      : account.id
        ? supabase.from('renewal_documents').select('*').eq('student_id', account.id).order('submitted_at', { ascending: false })
        : Promise.resolve({ data: null, error: null });

    const adminQueries = account.role === 'admin'
      ? [
          supabase.from('pending_scholar_imports').select('*').eq('status', 'Pending').order('created_at', { ascending: false }),
          supabase.from('profiles').select('*').order('created_at', { ascending: false }),
          supabase.from('scholar_term_records').select('*, profiles(email,name)'),
          supabase.from('new_scholar_records').select('*').order('created_at', { ascending: false }),
          supabase.from('academic_terms').select('*').order('created_at', { ascending: true })
        ]
      : [
          Promise.resolve({ data: null, error: null }),
          Promise.resolve({ data: null, error: null }),
          Promise.resolve({ data: null, error: null }),
          Promise.resolve({ data: null, error: null }),
          Promise.resolve({ data: null, error: null })
        ];

    const [
      announcementsResult,
      reactionsResult,
      schedulesResult,
      helpResult,
      scholarshipsResult,
      applicationsResult,
      notificationsResult,
      docsResult,
      pendingImportsResult,
      profilesResult,
      termResult,
      newScholarArchiveResult,
      academicTermsResult
    ] = await Promise.all([
      supabase.from('announcements').select('*').order('created_at', { ascending: true }),
      supabase.from('announcement_reactions').select('*'),
      supabase.from('renewal_schedules').select('*'),
      supabase.from('help_requests').select('*, profiles!help_requests_student_id_fkey(name,email)').order('created_at', { ascending: true }),
      supabase.from('scholarships').select('*').order('deadline', { ascending: true }),
      supabase.from('applications').select('*').order('created_at', { ascending: false }),
      account.id
        ? supabase.from('notifications').select('*').eq('recipient_id', account.id).order('created_at', { ascending: false })
        : Promise.resolve({ data: null, error: null }),
      docsQuery,
      ...adminQueries
    ]);

    if (!announcementsResult.error && !reactionsResult.error) {
      const posts = (announcementsResult.data || []).map(post => {
        const reactions = (reactionsResult.data || []).filter(reaction => reaction.announcement_id === post.id);
        return {
          id: String(post.id),
          message: post.message,
          category: post.category || 'General Advisory',
          targetSchool: post.target_school || null,
          pinned: Boolean(post.pinned),
          createdAt: post.created_at,
          reactions: {
            like: reactions.filter(item => item.reaction === 'like').map(item => item.user_id),
            heart: reactions.filter(item => item.reaction === 'heart').map(item => item.user_id)
          }
        };
      });
      localStorage.setItem('scholarHubAnnouncements', JSON.stringify(posts));
    }

    if (!schedulesResult.error) {
      const deadlines = {};
      const schedules = {};
      const expiredCleanup = [];
      (schedulesResult.data || []).forEach(item => {
        const deadlineExpired = isExpiredTimestamp(item.deadline_at);
        const scheduleExpired = isExpiredTimestamp(item.schedule_at);
        const nextDeadline = deadlineExpired ? null : item.deadline_at;
        const nextSchedule = scheduleExpired ? null : item.schedule_at;
        if (nextDeadline) deadlines[item.school_name] = nextDeadline;
        if (nextSchedule) schedules[item.school_name] = nextSchedule;
        if (account.role === 'admin' && (deadlineExpired || scheduleExpired)) {
          expiredCleanup.push({ school: item.school_name, nextDeadline, nextSchedule });
        }
      });
      saveRenewalDeadlines(deadlines);
      saveRenewalSchedules(schedules);
      if (expiredCleanup.length) {
        Promise.all(
          expiredCleanup.map(({ school, nextDeadline, nextSchedule }) =>
            !nextDeadline && !nextSchedule
              ? supabase.from('renewal_schedules').delete().eq('school_name', school)
              : supabase.from('renewal_schedules').update({ deadline_at: nextDeadline, schedule_at: nextSchedule }).eq('school_name', school)
          )
        ).catch(err => console.warn('Could not clean up expired renewal schedules:', err));
      }
    }

    if (!notificationsResult.error && notificationsResult.data) {
      const cloudNotifications = notificationsResult.data.map(item => mapCloudNotification(item, account));
      const localOnlyNotifications = getNotifications().filter(item =>
        !item.cloudBacked && !['deadline', 'schedule', 'announcement'].includes(item.type)
      );
      saveNotifications([...cloudNotifications, ...localOnlyNotifications]);
    }

    if (!helpResult.error) {
      const requests = (helpResult.data || []).map(item => {
        let thread = [];
        try {
          thread = Array.isArray(item.thread) ? item.thread : (item.thread ? JSON.parse(item.thread) : []);
        } catch {
          thread = [];
        }
        if (!thread.length) {
          if (item.message) {
            thread.push({
              sender: 'student',
              senderName: item.profiles?.name || item.profiles?.email || 'Student',
              text: item.message,
              createdAt: item.created_at
            });
          }
          if (item.admin_reply) {
            thread.push({
              sender: 'admin',
              senderName: 'Scholarship Office',
              text: item.admin_reply,
              createdAt: item.replied_at || item.created_at
            });
          }
        }
        return {
          id: String(item.id),
          userEmail: item.profiles?.email || '',
          userName: item.profiles?.name || item.profiles?.email || 'Student',
          category: item.category || 'General Concern',
          subject: item.subject,
          message: item.message,
          source: getHelpRequestSource(item),
          status: item.status,
          createdAt: item.created_at,
          adminReply: item.admin_reply,
          repliedAt: item.replied_at,
          archivedAt: item.archived_at,
          thread
        };
      });
      saveHelpRequests(requests);
    }

    if (!scholarshipsResult.error && scholarshipsResult.data) {
      setScholarshipCatalog(scholarshipsResult.data);
    }
    if (!applicationsResult.error && applicationsResult.data) {
      setApplicationsCache(applicationsResult.data);
    }
    if (!docsResult?.error && docsResult?.data) {
      saveRenewalDocs(docsResult.data);
    } else if (docsResult?.error && account.role === 'admin') {
      const { data: fallbackDocs, error: fallbackError } = await supabase
        .from('renewal_documents')
        .select('*')
        .order('submitted_at', { ascending: false });
      if (!fallbackError && fallbackDocs) {
        saveRenewalDocs(fallbackDocs);
      }
    }

    if (account.role === 'admin') {
      if (!pendingImportsResult.error && pendingImportsResult.data) {
        savePendingExcelImports(pendingImportsResult.data.map(item => ({
          ...item,
          firstName: item.first_name,
          middleName: item.middle_name,
          lastName: item.last_name,
          yearLevel: item.year_level
        })));
      }

      if (!profilesResult.error && profilesResult.data && profilesResult.data.length) {
        const cloudAccounts = profilesResult.data.map(p => ({
          id: p.id,
          email: p.email,
          name: p.name,
          firstName: p.first_name,
          middleName: p.middle_name,
          lastName: p.last_name,
          phone: p.phone,
          sex: p.sex,
          birthDate: p.birth_date,
          purok: p.purok,
          barangay: p.barangay,
          municipality: p.municipality,
          school: p.school,
          yearLevel: p.year_level,
          year: p.year_level,
          graduatedAt: p.graduated_at || '',
          course: p.course,
          scholarType: p.scholar_type,
          scholarshipStatus: p.scholarship_status || (p.scholar_type ? 'Scholar' : 'Non-Scholar'),
          role: p.role || 'user',
          photo: p.photo,
          bio: p.bio,
          requirementsStatus: p.requirements_status,
          scholarStatus: p.scholar_status,
          importCategory: p.import_category || '',
          importedAt: p.imported_at || '',
          addedByAdmin: p.added_by_admin,
          registeredAt: p.created_at
        }));
        setAccountsCache(cloudAccounts);
        saveAccounts(getAccounts());
      }

      if ((!termResult.error && termResult.data) || (!academicTermsResult.error && academicTermsResult.data)) {
        try {
          const { mergeCloudAcademicTerms, mergeCloudAcademicTermRecords, syncAcademicTermsToCloud } = await import('./academicTerms.js');
          if (!academicTermsResult.error && academicTermsResult.data) {
            mergeCloudAcademicTerms(academicTermsResult.data);
          }
          if (!termResult.error && termResult.data) {
            mergeCloudAcademicTermRecords(termResult.data);
          }
          syncAcademicTermsToCloud();
        } catch (err) {
          console.warn('Could not merge semester roster history:', err);
        }
      } else if (termResult.error) {
        console.warn('Could not load semester roster history. Apply the academic term migration in Supabase.', termResult.error.message);
      }

      if (!newScholarArchiveResult.error && Array.isArray(newScholarArchiveResult.data)) {
        setNewScholarRecordsCache(newScholarArchiveResult.data);
      }
    }

    lastWorkspaceSyncAt = Date.now();
  })().finally(() => {
    inFlightWorkspaceLoad = null;
  });

  return inFlightWorkspaceLoad;
};

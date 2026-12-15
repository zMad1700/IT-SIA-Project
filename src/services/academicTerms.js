import { getAccounts, saveAccounts } from './storage.js';
import { supabase, isMysqlBackend } from './supabase.js';
import { schools } from '../config/constants.js';
import { isScholarAccount } from '../utils/scholarship.js';
import { shouldMarkExcelImportNewThisTerm } from '../utils/excelImportStage.js';

const TERM_STORE_KEY = 'scholarHubAcademicTerms';
const SELECTED_TERM_KEY = 'scholarHubSelectedAcademicTerm';
const DEFAULT_SEMESTER = 'First Semester';

const getAcademicYear = date => {
  const startYear = date.getMonth() >= 7 ? date.getFullYear() : date.getFullYear() - 1;
  return `${startYear}-${startYear + 1}`;
};

const defaultTerm = () => {
  const now = new Date();
  const semester = now.getMonth() >= 5 ? DEFAULT_SEMESTER : 'Second Semester';
  return { academicYear: getAcademicYear(now), semester };
};
const termKey = term => `${term.academicYear}|${term.semester}`;
const isScholar = isScholarAccount;
const accountKey = account => String(account?.id || account?.email || '').toLowerCase();
const isPersistedStudentId = id => isMysqlBackend
  ? /^\d+$/.test(String(id || ''))
  : /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(String(id || ''));

const snapshotOf = account => ({
  studentId: account.id || null,
  email: account.email,
  name: account.name || '',
  school: account.school || '',
  yearLevel: account.yearLevel || account.year || '',
  course: account.course || '',
  scholarType: account.scholarType || 'New scholar',
  isNewThisTerm: account.importCategory
    ? shouldMarkExcelImportNewThisTerm(account)
    : account.scholarType === 'New scholar' && account.scholarStatus === 'Active',
  scholarStatus: account.scholarStatus || 'Active',
  requirementsStatus: account.requirementsStatus || 'Complete',
  graduatedAt: account.graduatedAt || '',
  randomizedForDemo: false
});

const readStore = () => {
  try {
    const value = JSON.parse(localStorage.getItem(TERM_STORE_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

const writeStore = terms => {
  localStorage.setItem(TERM_STORE_KEY, JSON.stringify(terms));
};

const seedInitialTerm = accounts => {
  const term = defaultTerm();
  const record = {
    ...term,
    key: termKey(term),
    createdAt: new Date().toISOString(),
    records: accounts.filter(isScholar).map(snapshotOf)
  };
  const terms = [record];
  writeStore(terms);
  return terms;
};

export const getAcademicTerms = () => {
  let terms = readStore();
  if (!terms.length) terms = seedInitialTerm(getAccounts());
  return terms.sort((a, b) => `${a.academicYear}|${a.semester}`.localeCompare(`${b.academicYear}|${b.semester}`));
};

export const getSelectedAcademicTermKey = () => {
  const terms = getAcademicTerms();
  const selected = localStorage.getItem(SELECTED_TERM_KEY);
  return terms.some(term => term.key === selected) ? selected : terms.at(-1)?.key;
};

export const getSelectedAcademicTerm = () =>
  getAcademicTerms().find(term => term.key === getSelectedAcademicTermKey());

export const isLatestAcademicTerm = (key = getSelectedAcademicTermKey()) =>
  getAcademicTerms().at(-1)?.key === key;

export const setSelectedAcademicTermKey = key => {
  if (getAcademicTerms().some(term => term.key === key)) {
    localStorage.setItem(SELECTED_TERM_KEY, key);
    return true;
  }
  return false;
};

const findTerm = key => getAcademicTerms().find(term => term.key === (key || getSelectedAcademicTermKey()));

export const getTermRoster = (accounts = getAccounts(), key = getSelectedAcademicTermKey()) => {
  const terms = getAcademicTerms();
  const term = terms.find(item => item.key === (key || getSelectedAcademicTermKey()));
  if (!term) return [];
  const roster = new Map(term.records.map(record => [String(record.studentId || record.email).toLowerCase(), record]));

  // New or updated accounts belong to the latest active term; historical terms remain unchanged.
  const latestTerm = terms.at(-1);
  if (term.key === latestTerm?.key) {
    const accountById = new Map(accounts.map(account => [accountKey(account), account]));
    const additions = [];
    let dirty = false;

    for (const [id, existing] of [...roster.entries()]) {
      const account = accountById.get(id);
      if (account && !isScholar(account)) {
        roster.delete(id);
        dirty = true;
        continue;
      }
      if (account && isScholar(account)) {
        const nextStatus = account.scholarStatus || existing.scholarStatus || 'Active';
        const nextType = account.scholarType || existing.scholarType || 'New scholar';
        const nextIsNew = nextStatus === 'Active' && nextType === 'Old scholar'
          ? false
          : Boolean(existing.isNewThisTerm);
        if (
          existing.scholarStatus !== nextStatus ||
          existing.scholarType !== nextType ||
          Boolean(existing.isNewThisTerm) !== nextIsNew
        ) {
          const synced = {
            ...existing,
            scholarStatus: nextStatus,
            scholarType: nextType,
            isNewThisTerm: nextIsNew
          };
          roster.set(id, synced);
          additions.push(synced);
          dirty = true;
        }
      }
    }

    const termCreatedMs = term.createdAt ? new Date(term.createdAt).getTime() : 0;
    const isFreshSemester = Boolean(term.freshStart);
    accounts.filter(isScholar).forEach(account => {
      const id = accountKey(account);
      if (roster.has(id)) return;
      if (isFreshSemester) {
        const accountCreatedMs = new Date(account.importedAt || account.registeredAt || 0).getTime();
        if (!termCreatedMs || Number.isNaN(accountCreatedMs) || accountCreatedMs < termCreatedMs) {
          return;
        }
      }
      const snapshot = snapshotOf(account);
      roster.set(id, snapshot);
      additions.push(snapshot);
      dirty = true;
    });

    if (dirty || roster.size !== term.records.length) {
      term.records = [...roster.values()];
      writeStore(terms.map(item => item.key === term.key ? term : item));
    }
    if (additions.length) {
      syncCloudRecords(additions
        .filter(item => isPersistedStudentId(item.studentId))
        .map(item => toCloudRecord(term, item)));
    }
  }

  return accounts
    .filter(account => roster.has(accountKey(account)) && (term.key !== latestTerm?.key || isScholar(account)))
    .map(account => {
      const merged = { ...account, ...roster.get(accountKey(account)), id: account.id };
      if (merged.importCategory === 'new') merged.isNewThisTerm = shouldMarkExcelImportNewThisTerm(merged);
      return merged;
    });
};

export const getAllAcademicTermSnapshots = (accounts = getAccounts()) => {
  const index = new Map(accounts.map(account => [accountKey(account), account]));
  return getAcademicTerms().flatMap(term => term.records.map(record => {
    const account = index.get(String(record.studentId || record.email).toLowerCase()) || {};
    return { ...account, ...record, id: account.id || record.studentId };
  }));
};

const toCloudRecord = (term, record) => ({
  student_id: record.studentId,
  academic_year: term.academicYear,
  semester: term.semester,
  school: record.school || null,
  year_level: record.yearLevel || null,
  course: record.course || null,
  scholar_type: record.scholarType,
  is_new_this_term: Boolean(record.isNewThisTerm),
  scholar_status: record.scholarStatus,
  requirements_status: record.requirementsStatus,
  graduated_at: record.graduatedAt || null,
  randomized_for_demo: Boolean(record.randomizedForDemo)
});

const syncCloudRecords = records => {
  if (!supabase || !records.length) return;
  const batches = [];
  for (let index = 0; index < records.length; index += 100) batches.push(records.slice(index, index + 100));
  Promise.all(batches.map(batch =>
    supabase.from('scholar_term_records').upsert(batch, { onConflict: 'student_id,academic_year,semester' })
  )).then(results => {
    const failure = results.find(({ error }) => error)?.error;
    if (failure) console.warn('Could not sync semester roster. Apply the academic term migration in Supabase first.', failure.message);
  });
};

const syncCloudTermMetadata = (terms = []) => {
  if (!supabase || isMysqlBackend || !terms.length) return;
  const rows = terms.map(term => ({
    term_key: term.key || termKey(term),
    academic_year: term.academicYear,
    semester: term.semester,
    fresh_start: Boolean(term.freshStart),
    created_at: term.createdAt || new Date().toISOString()
  }));
  supabase
    .from('academic_terms')
    .upsert(rows, { onConflict: 'term_key' })
    .then(({ error }) => {
      if (error) console.warn('Could not sync academic term metadata:', error.message);
    });
};

export const saveTermAccount = (account, patch, key = getSelectedAcademicTermKey()) =>
  saveTermAccounts([{ account, patch }], key);

export const saveTermAccounts = (entries = [], key = getSelectedAcademicTermKey()) => {
  if (!entries.length) return false;
  const terms = getAcademicTerms();
  const term = terms.find(item => item.key === key);
  if (!term) return false;

  const byId = new Map(term.records.map(record => [String(record.studentId || record.email).toLowerCase(), record]));
  const cloudUpdates = [];

  entries.forEach(({ account, patch }) => {
    if (!account) return;
    const id = accountKey(account);
    const current = byId.get(id) || snapshotOf(account);
    const updated = { ...current, ...patch, studentId: account.id || current.studentId, email: account.email };
    byId.set(id, updated);
    if (isPersistedStudentId(updated.studentId)) {
      cloudUpdates.push(toCloudRecord(term, updated));
    }
  });

  term.records = [...byId.values()];
  writeStore(terms);
  if (cloudUpdates.length) syncCloudRecords(cloudUpdates);
  return true;
};

export const removeTermAccount = (account, key = getSelectedAcademicTermKey()) => {
  const terms = getAcademicTerms();
  const term = terms.find(item => item.key === key);
  if (!term) return false;
  const id = accountKey(account);
  term.records = term.records.filter(record => String(record.studentId || record.email).toLowerCase() !== id);
  writeStore(terms);
  if (supabase && isPersistedStudentId(account.id)) {
    supabase.from('scholar_term_records').delete()
      .eq('student_id', account.id)
      .eq('academic_year', term.academicYear)
      .eq('semester', term.semester)
      .then(({ error }) => {
        if (error) console.warn('Could not remove semester roster entry from Supabase:', error.message);
      });
  }
  return true;
};

const nextAcademicTerm = term => {
  const [start] = term.academicYear.split('-').map(Number);
  if (term.semester === 'First Semester') return { academicYear: term.academicYear, semester: 'Second Semester' };
  return { academicYear: `${start + 1}-${start + 2}`, semester: 'First Semester' };
};

export const createNextAcademicTerm = () => {
  const terms = getAcademicTerms();
  const source = terms.find(term => term.key === getSelectedAcademicTermKey());
  if (!source) return { error: 'Choose an existing semester first.' };
  const advancesCurrentRoster = source.key === terms.at(-1)?.key;
  if (!advancesCurrentRoster) return { error: 'Choose the latest semester before starting the next term.' };
  const next = nextAcademicTerm(source);
  const key = termKey(next);
  const existing = terms.find(term => term.key === key);
  if (existing) {
    setSelectedAcademicTermKey(key);
    return { term: existing, alreadyExists: true };
  }

  // Ensure the completed semester's records are preserved in cloud storage before starting fresh.
  if (source.records?.length) {
    syncCloudRecords(source.records
      .filter(item => isPersistedStudentId(item.studentId))
      .map(item => toCloudRecord(source, item)));
  }

  const record = {
    ...next,
    key,
    freshStart: true,
    createdAt: new Date().toISOString(),
    records: []
  };
  terms.push(record);
  writeStore(terms);
  localStorage.setItem(SELECTED_TERM_KEY, key);
  syncCloudTermMetadata(terms);
  return { term: record, alreadyExists: false };
};

const shuffled = values => {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
};

// Make a one-time, term-only demo variation. It intentionally never changes
// Old Scholars or the underlying profile/previous-semester records.
export const randomizeSelectedSecondSemester = () => {
  const terms = getAcademicTerms();
  const term = terms.find(item => item.key === getSelectedAcademicTermKey());
  if (!term || term.semester !== 'Second Semester') return { error: 'Select a Second Semester first.' };
  if (term.records.some(record => record.randomizedForDemo)) return { error: 'This semester has already been randomized.' };

  const continuing = term.records.filter(record => record.scholarStatus !== 'Old scholar');
  const active = shuffled(continuing.filter(record => record.scholarStatus === 'Active'));
  const inactiveTarget = Math.round(active.length * 0.1);
  active.slice(0, inactiveTarget).forEach(record => {
    record.scholarStatus = 'Non-active';
    record.isNewThisTerm = false;
  });

  const allSchoolNames = [...new Set([
    ...schools,
    ...term.records.map(record => record.school).filter(Boolean)
  ])];
  const counts = new Map(allSchoolNames.map(school => [school, term.records.filter(record => record.school === school).length]));
  const transferTarget = Math.round(continuing.length * 0.06);
  let transfers = 0;
  shuffled(continuing).some(record => {
    if (transfers >= transferTarget) return true;
    const source = record.school;
    if (source) counts.set(source, Math.max(0, (counts.get(source) || 0) - 1));
    const destinations = shuffled(allSchoolNames.filter(school => school !== source && (counts.get(school) || 0) < 100));
    if (!destinations.length) {
      if (source) counts.set(source, (counts.get(source) || 0) + 1);
      return false;
    }
    record.school = destinations[0];
    counts.set(record.school, (counts.get(record.school) || 0) + 1);
    transfers += 1;
    return false;
  });

  term.records = term.records.map(record => ({ ...record, randomizedForDemo: true }));
  writeStore(terms);
  syncCloudRecords(term.records
    .filter(record => isPersistedStudentId(record.studentId))
    .map(record => toCloudRecord(term, record)));
  return { inactive: inactiveTarget, transfers };
};

export const mergeCloudAcademicTerms = rows => {
  if (!Array.isArray(rows) || !rows.length) return;
  const terms = getAcademicTerms();
  rows.forEach(row => {
    if (!row?.academic_year || !row?.semester) return;
    const key = row.term_key || termKey({ academicYear: row.academic_year, semester: row.semester });
    const existing = terms.find(item => item.key === key);
    if (!existing) {
      terms.push({
        academicYear: row.academic_year,
        semester: row.semester,
        key,
        freshStart: Boolean(row.fresh_start),
        createdAt: row.created_at || new Date().toISOString(),
        records: []
      });
    } else if (row.fresh_start && !existing.freshStart && !(existing.records || []).length) {
      existing.freshStart = true;
      if (row.created_at) existing.createdAt = row.created_at;
    }
  });
  writeStore(terms);
};

export const mergeCloudAcademicTermRecords = rows => {
  if (!Array.isArray(rows) || !rows.length) return;
  const terms = getAcademicTerms();
  rows.forEach(row => {
    const term = { academicYear: row.academic_year, semester: row.semester };
    const key = termKey(term);
    let target = terms.find(item => item.key === key);
    if (!target) {
      target = { ...term, key, createdAt: row.created_at || new Date().toISOString(), records: [] };
      terms.push(target);
    }
    const snapshot = {
      studentId: row.student_id,
      email: row.profiles?.email || '',
      name: row.profiles?.name || '',
      school: row.school || '',
      yearLevel: row.year_level || '',
      course: row.course || '',
      scholarType: row.scholar_type,
      isNewThisTerm: Boolean(row.is_new_this_term),
      scholarStatus: row.scholar_status,
      requirementsStatus: row.requirements_status,
      graduatedAt: row.graduated_at || '',
      randomizedForDemo: Boolean(row.randomized_for_demo)
    };
    target.records = [...target.records.filter(item => String(item.studentId).toLowerCase() !== String(row.student_id).toLowerCase()), snapshot];
  });
  writeStore(terms);
};

// Excel approvals use a temporary browser ID until the MySQL upsert returns
// the real AUTO_INCREMENT user ID. Re-key that student's current term record
// and persist the snapshot so term advancement remains database-backed.
export const reconcileAcademicTermStudentId = (email, studentId, account) => {
  if (!isPersistedStudentId(studentId) || !email) return;
  const normalizedEmail = String(email).toLowerCase();
  const terms = getAcademicTerms();
  let matched = false;
  terms.forEach(term => {
    const records = term.records.filter(record =>
      String(record.email || '').toLowerCase() === normalizedEmail ||
      String(record.studentId || '').toLowerCase() === normalizedEmail
    );
    if (!records.length) return;
    matched = true;
    const reconciled = { ...records.at(-1), studentId, email };
    term.records = [...term.records.filter(record => !records.includes(record)), reconciled];
  });

  if (!matched && account && isScholar(account)) {
    const latest = terms.at(-1);
    if (latest) latest.records.push(snapshotOf({ ...account, id: studentId }));
  }
  writeStore(terms);
  const changedRecords = terms.flatMap(term => term.records
    .filter(record => String(record.email || '').toLowerCase() === normalizedEmail && String(record.studentId) === String(studentId))
    .map(record => toCloudRecord(term, record)));
  syncCloudRecords(changedRecords);
};

export const syncAcademicTermsToCloud = () => {
  const terms = getAcademicTerms();
  syncCloudTermMetadata(terms);
  const records = terms.flatMap(term => term.records
    .filter(item => isPersistedStudentId(item.studentId))
    .map(item => toCloudRecord(term, item)));
  syncCloudRecords(records);
};

export const academicTermLabel = term => `${term.semester} (${term.academicYear})`;

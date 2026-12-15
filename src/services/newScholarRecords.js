import { supabase, cloudReady, isMysqlBackend } from './supabase.js';
import { getCurrentUser } from './auth.js';

const ARCHIVE_STORE_KEY = 'scholarHubNewScholarRecords';

const normalizeArchiveRow = row => ({
  id: row.id || `archive-${row.academic_year || row.academicYear}-${String(row.email || '').toLowerCase()}`,
  academicYear: row.academic_year || row.academicYear || '',
  semester: row.semester || 'First Semester',
  email: String(row.email || '').trim().toLowerCase(),
  name: row.name || [row.first_name || row.firstName, row.last_name || row.lastName].filter(Boolean).join(' ') || '',
  firstName: row.first_name || row.firstName || '',
  middleName: row.middle_name || row.middleName || '',
  lastName: row.last_name || row.lastName || '',
  phone: row.phone || '',
  sex: row.sex || '',
  purok: row.purok || '',
  barangay: row.barangay || '',
  municipality: row.municipality || '',
  school: row.school || '',
  course: row.course || '',
  yearLevel: row.year_level || row.yearLevel || row.year || '',
  year: row.year_level || row.yearLevel || row.year || '',
  scholarType: 'New scholar',
  scholarStatus: 'Permanent Record',
  requirementsStatus: 'Recorded',
  importedAt: row.imported_at || row.importedAt || row.created_at || ''
});

const readArchiveStore = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(ARCHIVE_STORE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.map(normalizeArchiveRow) : [];
  } catch {
    return [];
  }
};

const writeArchiveStore = records => {
  localStorage.setItem(ARCHIVE_STORE_KEY, JSON.stringify(records.map(normalizeArchiveRow)));
};

export const getNewScholarRecords = (academicYear = '') => {
  const records = readArchiveStore();
  if (!academicYear) return records;
  return records.filter(item => item.academicYear === academicYear);
};

export const setNewScholarRecordsCache = rows => {
  if (!Array.isArray(rows)) return;
  writeArchiveStore(rows);
};

/**
 * Saves First-Semester newly accepted scholar rows into the isolated
 * `new_scholar_records` archive table without touching Active/Old/Inactive rosters.
 */
export const importNewScholarArchiveRows = async (parsedRows = [], academicYear, { onProgress } = {}) => {
  if (!academicYear) throw new Error('Select a First Semester academic term first.');
  if (!Array.isArray(parsedRows) || !parsedRows.length) throw new Error('No valid scholar records to import.');

  const existingEmails = new Set(
    getNewScholarRecords(academicYear).map(item => item.email.toLowerCase()).filter(Boolean)
  );
  const currentAdmin = getCurrentUser();
  const importedAt = new Date().toISOString();
  const prepared = [];

  parsedRows.forEach(item => {
    const email = String(item.email || '').trim().toLowerCase();
    if (!email || existingEmails.has(email)) return;
    existingEmails.add(email);
    prepared.push({
      academic_year: academicYear,
      semester: 'First Semester',
      email,
      name: item.name || [item.firstName, item.middleName, item.lastName].filter(Boolean).join(' '),
      first_name: item.firstName || null,
      middle_name: item.middleName || null,
      last_name: item.lastName || null,
      phone: item.phone || null,
      sex: item.sex || null,
      purok: item.purok || null,
      barangay: item.barangay || null,
      municipality: item.municipality || null,
      school: item.school || null,
      course: item.course || null,
      year_level: item.yearLevel || item.year || null,
      imported_by: currentAdmin?.id || null,
      imported_at: importedAt
    });
  });

  if (!prepared.length) {
    throw new Error(`All rows in this file are already recorded under First Semester (${academicYear}) New Scholars.`);
  }

  let savedRows = prepared;
  if (!isMysqlBackend) {
    if (!cloudReady() || !supabase) {
      throw new Error('Sign in as an administrator with Supabase connected before importing.');
    }
    const persisted = [];
    const batchSize = 50;
    for (let offset = 0; offset < prepared.length; offset += batchSize) {
      const chunk = prepared.slice(offset, offset + batchSize);
      const { data, error } = await supabase
        .from('new_scholar_records')
        .upsert(chunk, { onConflict: 'academic_year,email' })
        .select('*');
      if (error) {
        if (/new_scholar_records/i.test(error.message)) {
          throw new Error('Supabase table `new_scholar_records` does not exist yet. Run `supabase/migrations/20261215_new_scholar_records.sql` in Supabase SQL Editor first.');
        }
        throw new Error(`Could not save batch to Supabase: ${error.message}`);
      }
      persisted.push(...(data || chunk));
      onProgress?.(Math.min(offset + chunk.length, prepared.length), prepared.length);
    }
    savedRows = persisted;
  } else {
    onProgress?.(prepared.length, prepared.length);
  }

  const normalized = savedRows.map(normalizeArchiveRow);
  const existing = readArchiveStore();
  const byKey = new Map(existing.map(item => [`${item.academicYear}|${item.email}`, item]));
  normalized.forEach(item => byKey.set(`${item.academicYear}|${item.email}`, item));
  writeArchiveStore([...byKey.values()]);

  return { count: normalized.length, records: normalized, academicYear };
};

export const deleteNewScholarArchiveRecord = async (email, academicYear) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !academicYear) return false;

  if (!isMysqlBackend && cloudReady() && supabase) {
    const { error } = await supabase
      .from('new_scholar_records')
      .delete()
      .eq('academic_year', academicYear)
      .eq('email', normalizedEmail);
    if (error) throw new Error(`Could not remove record from Supabase: ${error.message}`);
  }

  const remaining = readArchiveStore().filter(
    item => !(item.academicYear === academicYear && item.email === normalizedEmail)
  );
  writeArchiveStore(remaining);
  return true;
};

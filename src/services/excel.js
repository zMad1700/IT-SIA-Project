// Client-side Excel API Service for importing, parsing, and exporting scholar spreadsheets
import * as XLSX from 'xlsx';
import { getAccounts, getPendingExcelImports, savePendingExcelImports } from './storage.js';
import { getTermRoster } from './academicTerms.js';
import { cloudReady, isMysqlBackend, supabase } from './supabase.js';
import { excelImportDestinationLabel } from '../utils/excelImportStage.js';

export const normalizeYearLevel = val => {
  if (!val) return '1st Year';
  const str = String(val).trim().toUpperCase();
  if (str.startsWith('1') || str.includes('1ST') || str.includes('FIRST')) return '1st Year';
  if (str.startsWith('2') || str.includes('SECOND') || str.includes('2ND')) return '2nd Year';
  if (str.startsWith('3') || str.includes('THIRD') || str.includes('3RD')) return '3rd Year';
  if (str.startsWith('4') || str.includes('FOURTH') || str.includes('4TH')) return '4th Year';
  return '1st Year';
};

const excelDate = value => {
  if (!value) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === 'number') {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

export const normalizeSchoolName = val => {
  if (!val) return 'Cor Jesu College';
  const str = String(val).trim().toLowerCase();
  if (str.includes('cor jesu') || str.includes('cjc')) return 'Cor Jesu College';
  if (str.includes('padada') || str.includes('sc padada')) return 'SC Padada';
  if (str.includes('polytechnic')) return 'Polytechnic';
  if (str.includes('digos') || str.includes('um digos')) return 'UM Digos';
  if (str.includes('bansalan') || str.includes('um bansalan')) return 'UM Bansalan';
  if (str.includes('serapion')) return 'Serapion';
  if (str.includes('spac')) return 'SPAC';
  if (str.includes('mary') || str.includes("st mary's")) return "ST Mary's";
  return String(val).trim();
};

export const formatPhoneNumber = val => {
  if (!val) return '';
  const clean = String(val).replace(/[^0-9]/g, '');
  if (clean.length === 10 && clean.startsWith('9')) return '0' + clean;
  if (clean.length === 11) return clean;
  return clean;
};

const toTitleCase = str => {
  if (!str) return '';
  return str
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

/**
 * Parses an Excel file (.xlsx, .xls, .csv) into structured, validated Scholar records
 * @param {File|ArrayBuffer} fileInput
 * @returns {Promise<{ sheetName: string, totalRows: number, validRows: any[], invalidRows: any[] }>}
 */
export const parseExcelFile = async fileInput => {
  let arrayBuffer;
  if (fileInput instanceof File || fileInput instanceof Blob) {
    arrayBuffer = await fileInput.arrayBuffer();
  } else {
    arrayBuffer = fileInput;
  }

  const workbook = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

  if (!rawData || rawData.length < 2) {
    throw new Error('Spreadsheet appears to be empty or missing header rows.');
  }

  const headerRow = (rawData[0] || []).map(h => String(h || '').trim().toLowerCase());

  const findCol = aliases => {
    return headerRow.findIndex(h => aliases.some(alias => h.includes(alias)));
  };

  const idxLast = findCol(['last name', 'lastname', 'surname', 'apelyido']);
  const idxFirst = findCol(['first name', 'firstname', 'given name', 'pangalan']);
  const idxMiddle = findCol(['m.i.', 'middle', 'mi']);
  const idxSex = findCol(['sex', 'gender']);
  const idxStreet = findCol(['street', 'purok', 'address', 'sitio']);
  const idxBrgy = findCol(['brgy', 'barangay']);
  const idxMun = findCol(['mun', 'municipality', 'city', 'lungsod']);
  const idxCourse = findCol(['course', 'degree', 'program']);
  const idxYear = findCol(['year', 'level', 'yr']);
  const idxSchool = findCol(['school', 'college', 'university', 'eskwelahan']);
  const idxPhone = findCol(['cp no.', 'cp', 'contact', 'mobile', 'phone']);
  const idxEmail = findCol(['email', 'email address']);
  const idxGraduationDate = findCol(['graduation date', 'graduated at', 'graduated on', 'date graduated']);

  const validRows = [];
  const invalidRows = [];

  for (let i = 1; i < rawData.length; i++) {
    const row = rawData[i];
    if (!row || !row.length) continue;

    const lastNameRaw = String(row[idxLast !== -1 ? idxLast : 1] || '').trim();
    const firstNameRaw = String(row[idxFirst !== -1 ? idxFirst : 2] || '').trim();
    const middleNameRaw = String(row[idxMiddle !== -1 ? idxMiddle : 3] || '').trim();

    if (!lastNameRaw && !firstNameRaw) {
      continue; // Skip empty rows
    }

    const lastName = toTitleCase(lastNameRaw);
    const firstName = toTitleCase(firstNameRaw);
    const middleName = toTitleCase(middleNameRaw);

    const sex = String(row[idxSex !== -1 ? idxSex : 4] || 'Female').trim();
    const purok = toTitleCase(String(row[idxStreet !== -1 ? idxStreet : 5] || '').trim());
    const barangay = toTitleCase(String(row[idxBrgy !== -1 ? idxBrgy : 6] || '').trim());
    const municipality = toTitleCase(String(row[idxMun !== -1 ? idxMun : 7] || '').trim());
    const course = String(row[idxCourse !== -1 ? idxCourse : 8] || 'Not specified').trim();
    const yearLevel = normalizeYearLevel(row[idxYear !== -1 ? idxYear : 9]);
    const school = normalizeSchoolName(row[idxSchool !== -1 ? idxSchool : 10]);
    const phone = formatPhoneNumber(row[idxPhone !== -1 ? idxPhone : 15]);

    const cleanFirst = firstName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const cleanLast = lastName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const email = idxEmail !== -1 && row[idxEmail]
      ? String(row[idxEmail]).trim()
      : `${cleanFirst}.${cleanLast}.${i}@cjc.scholarhub.local`;

    const fullName = `${firstName} ${middleName ? middleName + ' ' : ''}${lastName}`.replace(/\s+/g, ' ').trim();

    const scholarRecord = {
      name: fullName,
      firstName,
      middleName,
      lastName,
      email,
      phone,
      sex: sex.toLowerCase().startsWith('m') ? 'Male' : 'Female',
      purok,
      barangay,
      municipality,
      course,
      yearLevel,
      year: yearLevel,
      graduatedAt: excelDate(row[idxGraduationDate]),
      school,
      scholarType: 'New scholar',
      requirementsStatus: 'Complete',
      scholarStatus: 'Non-active',
      approvalStatus: 'Pending',
      role: 'user',
      registeredAt: new Date().toISOString(),
      addedByAdmin: true,
      rowIndex: i + 1
    };

    if (!lastName || !firstName) {
      invalidRows.push({ ...scholarRecord, error: 'Missing first or last name' });
    } else {
      validRows.push(scholarRecord);
    }
  }

  return {
    sheetName,
    totalRows: validRows.length + invalidRows.length,
    validRows,
    invalidRows
  };
};

/**
 * Commits imported scholars to the active database before updating the local cache.
 * @param {any[]} scholars
 * @returns {Promise<{ success: boolean, count: number }>}
 */
export const importScholarsApi = async (scholars, category = 'new', term = {}, { onProgress } = {}) => {
  if (!scholars || !scholars.length) {
    throw new Error('No valid scholar records to import.');
  }
  if (!['new', 'active', 'inactive', 'old'].includes(category)) throw new Error('Choose a valid scholar category.');
  const pending = getPendingExcelImports();
  const allAccounts = getAccounts();
  const accountByEmail = new Map(
    allAccounts.map(account => [String(account.email || '').trim().toLowerCase(), account])
  );
  const currentTermEmails = new Set(
    getTermRoster(allAccounts, term?.key).map(account => account.email?.toLowerCase()).filter(Boolean)
  );
  const pendingEmails = new Set(
    pending.map(account => account.email?.toLowerCase()).filter(Boolean)
  );
  const newImports = [];
  const reEnrollImports = [];

  scholars.forEach((scholar, index) => {
    const email = String(scholar.email || '').trim().toLowerCase();
    if (!email || currentTermEmails.has(email) || pendingEmails.has(email)) return;
    currentTermEmails.add(email);
    const existingAccount = accountByEmail.get(email);
    if (existingAccount?.role === 'admin') return;

    const prepared = {
      ...scholar,
      id: existingAccount?.id || `pending-excel-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`,
      email,
      scholarType: category === 'old' ? 'Old scholar' : 'New scholar',
      scholarStatus: category === 'inactive' ? 'Non-active' : category === 'old' ? 'Old scholar' : 'Active',
      yearLevel: category === 'old' ? 'Graduated' : scholar.yearLevel,
      year: category === 'old' ? 'Graduated' : scholar.year,
      approvalStatus: 'Pending'
    };

    if (!isMysqlBackend && existingAccount?.id && /^[0-9a-f]{8}-/i.test(String(existingAccount.id))) {
      reEnrollImports.push(prepared);
    } else {
      newImports.push(prepared);
    }
  });

  const totalToImport = newImports.length + reEnrollImports.length;
  if (!totalToImport) {
    throw new Error('All students in this file are already enrolled in the current semester or pending queue.');
  }
  if (!cloudReady() || !supabase) throw new Error('Sign in as an administrator with a connected database before importing.');

  const toDbRow = item => ({
    name: item.name,
    email: item.email,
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
    graduated_at: item.graduatedAt || null
  });
  const academicYear = term.academicYear || '';
  const semester = term.semester || '';
  const importedAccounts = [];
  let availableAt = '';
  let completedCount = 0;

  if (isMysqlBackend) {
    const rows = newImports.map(toDbRow);
    const { data, error } = await supabase.rpc('rpc_import_scholar_rows', {
      p_rows: rows,
      p_import_category: category,
      p_academic_year: academicYear,
      p_semester: semester
    });
    if (error) throw new Error(`Could not save the Excel import to MySQL: ${error.message}`);
    importedAccounts.push(...(data?.accounts || []).map(toScholarAccount));
    availableAt = data?.available_at || '';
    onProgress?.(importedAccounts.length, totalToImport);
  } else {
    if (reEnrollImports.length) {
      const importedAt = new Date().toISOString();
      const scholarType = category === 'old' ? 'Old scholar' : 'New scholar';
      const scholarStatus = category === 'inactive' ? 'Non-active' : category === 'old' ? 'Old scholar' : 'Active';
      const chunkSize = 10;

      for (let offset = 0; offset < reEnrollImports.length; offset += chunkSize) {
        const chunk = reEnrollImports.slice(offset, offset + chunkSize);
        const updatedChunk = await Promise.all(chunk.map(async item => {
          const yearLevel = category === 'old' ? 'Graduated' : (item.yearLevel || item.year || '1st Year');
          const { data: updatedProfile, error: updateError } = await supabase
            .from('profiles')
            .update({
              name: item.name,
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
              year_level: yearLevel,
              graduated_at: item.graduatedAt || null,
              scholarship_status: 'Scholar',
              scholar_type: scholarType,
              scholar_status: scholarStatus,
              requirements_status: 'Complete',
              added_by_admin: true,
              import_category: category,
              imported_at: importedAt
            })
            .eq('id', item.id)
            .select('*')
            .single();
          if (updateError || !updatedProfile) {
            throw new Error(`Could not re-enroll ${item.email}: ${updateError?.message || 'Profile update failed'}`);
          }

          if (academicYear && semester) {
            const { error: termError } = await supabase
              .from('scholar_term_records')
              .upsert({
                student_id: item.id,
                academic_year: academicYear,
                semester,
                school: item.school || null,
                year_level: yearLevel,
                course: item.course || null,
                scholar_type: scholarType,
                is_new_this_term: false,
                scholar_status: scholarStatus,
                requirements_status: 'Complete',
                graduated_at: item.graduatedAt || null
              }, { onConflict: 'student_id,academic_year,semester' });
            if (termError) throw new Error(`Could not save ${item.email} to ${semester}: ${termError.message}`);
          }

          return toScholarAccount(updatedProfile);
        }));

        importedAccounts.push(...updatedChunk);
        availableAt = importedAt;
        completedCount += updatedChunk.length;
        onProgress?.(completedCount, totalToImport);
      }
    }

    const rows = newImports.map(toDbRow);
    const batchSize = 20;
    for (let offset = 0; offset < rows.length; offset += batchSize) {
      const chunk = rows.slice(offset, offset + batchSize);
      const { data, error } = await supabase.functions.invoke('excel-import', {
        body: { action: 'import', rows: chunk, category, academicYear, semester }
      });
      if (error) {
        let detail = '';
        try {
          const payload = await error?.context?.json?.();
          if (payload?.error) detail = payload.error;
        } catch {}
        throw new Error(`Could not save batch ${Math.floor(offset / batchSize) + 1} to Supabase: ${detail || error.message}`);
      }
      if (data?.error) throw new Error(data.error);
      if (data?.available_at) availableAt = data.available_at;
      const savedBatch = (data?.accounts || []).map(toScholarAccount);
      importedAccounts.push(...savedBatch);
      completedCount += savedBatch.length;
      onProgress?.(Math.min(completedCount, totalToImport), totalToImport);
    }
  }
  if (importedAccounts.length !== totalToImport) throw new Error('The database did not confirm every imported student row.');
  return { success: true, count: importedAccounts.length, accounts: importedAccounts, category, availableAt, destination: excelImportDestinationLabel(category) };
};

const toScholarAccount = row => ({
  id: row.id,
  email: row.email,
  name: row.name,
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
  yearLevel: row.year_level || row.yearLevel || '',
  year: row.year_level || row.yearLevel || '',
  scholarType: row.scholar_type || (row.import_category === 'old' ? 'Old scholar' : 'New scholar'),
  scholarshipStatus: 'Scholar',
  scholarStatus: row.scholar_status || 'Active',
  requirementsStatus: 'Complete',
  approvalStatus: 'Approved',
  importedFromExcel: true,
  importCategory: row.import_category || '',
  importedAt: row.imported_at || '',
  graduatedAt: row.graduated_at || '',
  addedByAdmin: true,
  role: 'user',
  registeredAt: row.created_at || new Date().toISOString()
});

export const approveExcelImport = async record => {
  if (!record?.id || !record?.email) throw new Error('The pending import is missing its database ID or email. Refresh the page and try again.');
  if (cloudReady() && supabase) {
    if (isMysqlBackend) {
      const { data, error } = await supabase.rpc('rpc_approve_pending_scholar_import', { p_import_id: Number(record.id) });
      if (error) throw new Error(error.message);
      if (!data?.account) throw new Error('The API did not return the newly approved scholar.');
      return toScholarAccount(data.account);
    }

    const profile = {
      email: record.email,
      name: record.name,
      first_name: record.first_name || record.firstName || null,
      middle_name: record.middle_name || record.middleName || null,
      last_name: record.last_name || record.lastName || null,
      phone: record.phone || null,
      sex: record.sex || null,
      purok: record.purok || null,
      barangay: record.barangay || null,
      municipality: record.municipality || null,
      school: record.school || null,
      course: record.course || null,
      year_level: record.year_level || record.yearLevel || null,
      scholar_type: 'New scholar',
      scholar_status: 'Active',
      requirements_status: 'Complete',
      added_by_admin: true,
      role: 'user'
    };
    const { data, error } = await supabase.from('profiles').upsert(profile, { onConflict: 'email' }).select('*').single();
    if (error) throw new Error(`Could not create the scholar record: ${error.message}`);
    const { error: queueError } = await supabase.from('pending_scholar_imports').update({ status: 'Approved' }).eq('id', record.id);
    if (queueError) throw new Error(`The scholar record was created, but the import queue could not be updated: ${queueError.message}`);
    return toScholarAccount(data);
  }
  return toScholarAccount(record);
};

export const rejectExcelImport = async record => {
  if (!record?.id) throw new Error('The pending import is missing its database ID. Refresh the page and try again.');
  if (cloudReady() && supabase) {
    const query = isMysqlBackend
      ? supabase.rpc('rpc_reject_pending_scholar_import', { p_import_id: Number(record.id) })
      : supabase.from('pending_scholar_imports').update({ status: 'Rejected' }).eq('id', record.id);
    const { error } = await query;
    if (error) throw new Error(`Could not reject this import: ${error.message}`);
  }
};

/**
 * Generates and triggers instant browser download of filtered scholars as .xlsx
 * @param {any[]} accounts
 * @param {string} filename
 */
export const exportScholarsApi = (accounts, filename = 'scholarhub_masterlist.xlsx') => {
  const targetAccounts = accounts && accounts.length
    ? accounts
    : getAccounts().filter(account => account.role === 'user');
  const exportData = targetAccounts.map((account, index) => ({
    'No.': index + 1,
    'Last Name': account.lastName || account.name?.split(' ').at(-1) || '',
    'First Name': account.firstName || account.name?.split(' ')[0] || '',
    'M.I.': account.middleName ? account.middleName[0] + '.' : '',
    'Sex': account.sex || '',
    'School': account.school || '',
    'Course': account.course || '',
    'Year Level': account.yearLevel || account.year || '',
    'Graduation Date': account.graduatedAt || '',
    'Scholar Type': account.scholarType || 'Old scholar',
    'Requirements Status': account.requirementsStatus || 'Complete',
    'Grant Status': account.scholarStatus || 'Active',
    'Email Address': account.email || '',
    'Contact Number': account.phone || '',
    'Barangay': account.barangay || '',
    'Municipality': account.municipality || ''
  }));

  const worksheet = XLSX.utils.json_to_sheet(exportData);

  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 18 },
    { wch: 20 },
    { wch: 8 },
    { wch: 10 },
    { wch: 26 },
    { wch: 28 },
    { wch: 14 },
    { wch: 15 },
    { wch: 16 },
    { wch: 14 },
    { wch: 32 },
    { wch: 16 },
    { wch: 20 },
    { wch: 18 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Scholars Masterlist');

  XLSX.writeFile(workbook, filename);
};

/**
 * Creates and downloads a sample blank Excel template with instructions
 */
export const downloadExcelTemplate = () => {
  const sampleRows = [
    {
      'No.': 1,
      'Last Name': 'Dela Cruz',
      'First Name': 'Juan',
      'M.I.': 'M.',
      'Sex': 'Male',
      'Street': 'Purok 3',
      'Brgy.': 'Zone 1',
      'Mun.': 'Digos City',
      'Course': 'BS Information Technology',
      'Year': '2nd',
      'School': 'Cor Jesu College',
      'CP No.': '09171234567',
      'Guardian': 'Maria Dela Cruz'
    },
    {
      'No.': 2,
      'Last Name': 'Santos',
      'First Name': 'Maria Clara',
      'M.I.': 'R.',
      'Sex': 'Female',
      'Street': 'Purok 5',
      'Brgy.': 'San Jose',
      'Mun.': 'Digos City',
      'Course': 'BS Education',
      'Year': '3rd',
      'School': 'Cor Jesu College',
      'CP No.': '09189876543',
      'Guardian': 'Pedro Santos'
    }
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 18 },
    { wch: 8 },
    { wch: 10 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 26 },
    { wch: 12 },
    { wch: 24 },
    { wch: 16 },
    { wch: 22 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template');
  XLSX.writeFile(workbook, 'scholarhub_import_template.xlsx');
};

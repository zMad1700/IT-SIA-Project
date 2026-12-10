const IMPORT_DELAY_MS = 7 * 24 * 60 * 60 * 1000;

const importedAtMs = account => {
  const value = account?.importedAt || account?.imported_at;
  if (!value) return null;
  // XAMPP records this field in UTC as `YYYY-MM-DD HH:mm:ss`.
  const normalized = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value)
    ? `${value.replace(' ', 'T')}Z`
    : value;
  const timestamp = new Date(normalized).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
};

export const excelImportCategory = account => String(account?.importCategory || account?.import_category || '').toLowerCase();

export const isExcelImportMature = (account, now = Date.now()) => {
  if (!excelImportCategory(account)) return true;
  const timestamp = importedAtMs(account);
  // Older imported rows without a timestamp should remain visible.
  return timestamp === null || now >= timestamp + IMPORT_DELAY_MS;
};

export const isExcelImportVisibleInCategory = (account, category, now = Date.now()) => {
  const importedCategory = excelImportCategory(account);
  if (!importedCategory) return true;
  if (importedCategory === 'new') {
    if (category === 'new') return !isExcelImportMature(account, now);
    if (category === 'active') return isExcelImportMature(account, now);
  }
  return importedCategory === category && isExcelImportMature(account, now);
};

export const shouldMarkExcelImportNewThisTerm = account =>
  excelImportCategory(account) === 'new' && !isExcelImportMature(account);

export const excelImportDestinationLabel = category => ({
  new: 'New Scholars, then Active Scholars after 7 days',
  active: 'Active Scholars after 7 days',
  inactive: 'Inactive Scholars after 7 days',
  old: 'Old Scholars after 7 days'
}[category] || 'Scholar roster');

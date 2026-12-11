export const excelImportCategory = account => String(account?.importCategory || account?.import_category || '').toLowerCase();

export const isExcelImportMature = () => true;

export const isExcelImportVisibleInCategory = (account, category) => {
  const importedCategory = excelImportCategory(account);
  if (!importedCategory) return true;
  return importedCategory === category;
};

export const shouldMarkExcelImportNewThisTerm = account =>
  excelImportCategory(account) === 'new';

export const excelImportDestinationLabel = category => ({
  new: 'Added to New Scholars immediately',
  active: 'Added to Active Scholars immediately',
  inactive: 'Added to Inactive Scholars immediately',
  old: 'Added to Old Scholars immediately'
}[category] || 'Scholar roster');

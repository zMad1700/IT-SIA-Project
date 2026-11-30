const SCHOLAR_TYPES = ['Old scholar', 'New scholar'];

export const getScholarshipStatus = account =>
  account?.scholarshipStatus || (SCHOLAR_TYPES.includes(account?.scholarType) ? 'Scholar' : 'Non-Scholar');

export const isScholarAccount = account =>
  account?.role === 'user' && getScholarshipStatus(account) === 'Scholar';

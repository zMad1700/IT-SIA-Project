import { supabase, cloudReady } from './supabase.js';
import { getAccounts, saveAccounts, getRenewalDocs, saveRenewalDocs, addNotification } from './storage.js';
import { getSelectedAcademicTerm } from './academicTerms.js';
import { broadcastLocalEvent } from './realtime.js';

export const MANDATORY_DOCUMENTS = [
  { type: 'COG', label: 'Certificate of Grades (COG)', description: 'Official copy of grades or transcript from previous semester' },
  { type: 'COR', label: 'Certificate of Registration (COR)', description: 'Validated enrollment form or registration card for current term' },
  { type: 'Student ID', label: 'Valid Student ID', description: 'Front and back photo/scan of current academic year student ID' },
  { type: 'Barangay Clearance', label: 'Barangay Indigency / Clearance', description: 'Original certificate of residency or indigency from barangay' }
];

export const MAX_RENEWAL_DOCUMENT_SIZE = 2 * 1024 * 1024;
const ALLOWED_RENEWAL_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp'
]);
const ALLOWED_RENEWAL_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

export const validateRenewalDocumentFile = file => {
  if (!file) return 'Choose a file to upload.';
  if (file.size > MAX_RENEWAL_DOCUMENT_SIZE) return 'Choose a PDF or image smaller than 2 MB.';
  const extension = `.${String(file.name || '').split('.').pop()?.toLowerCase()}`;
  if (!ALLOWED_RENEWAL_EXTENSIONS.has(extension)) {
    return 'Choose a PDF, PNG, JPG, or WebP file.';
  }
  if (file.type && !ALLOWED_RENEWAL_MIME_TYPES.has(file.type.toLowerCase())) {
    return 'That file type is not supported. Choose a PDF, PNG, JPG, or WebP file.';
  }
  return '';
};

/**
 * Converts a browser File object to a Base64 Data URL
 * @param {File} file
 * @returns {Promise<string>}
 */
export const fileToDataUrl = file => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = error => reject(error);
    reader.readAsDataURL(file);
  });
};

/**
 * Format bytes into human readable format (e.g. 1.5 MB)
 */
export const formatFileSize = bytes => {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

/**
 * Upload a renewal document (Supabase Storage or LocalStorage)
 * @param {Object} params
 * @param {File} params.file
 * @param {string} params.docType - 'COG' | 'COR' | 'Student ID' | 'Barangay Clearance'
 * @param {string} [params.academicYear='2026-2027']
 * @param {string} [params.semester='1st Semester']
 * @param {Object} params.user - Current user object
 */
export const uploadRenewalDocument = async ({
  file,
  docType,
  academicYear,
  semester,
  user
}) => {
  const activeTerm = getSelectedAcademicTerm();
  academicYear = academicYear || activeTerm?.academicYear || '2026-2027';
  semester = semester || activeTerm?.semester || 'First Semester';
  if (!file) throw new Error('No file provided for upload.');
  const fileValidationMessage = validateRenewalDocumentFile(file);
  if (fileValidationMessage) throw new Error(fileValidationMessage);
  if (!docType || !MANDATORY_DOCUMENTS.some(d => d.type === docType)) {
    throw new Error(`Invalid document type: ${docType}. Must be one of: COG, COR, Student ID, Barangay Clearance.`);
  }
  if (!user || !user.email) throw new Error('User authentication required to upload documents.');

  const fileName = file.name;
  const fileSize = file.size;
  const submittedAt = new Date().toISOString();
  let fileUrl = '';
  let cloudDocId = null;

  // 1. Cloud Supabase Storage Upload
  if (cloudReady() && user.id) {
    const cleanDocName = docType.replace(/[^a-zA-Z0-9]/g, '_');
    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '') || 'document';
    const storagePath = `${user.id}/${academicYear}_${semester.replace(/\s+/g, '_')}_${cleanDocName}_${Date.now()}_${safeFileName}`;
    const extension = `.${safeFileName.split('.').pop()?.toLowerCase()}`;
    const inferredMimeType = extension === '.pdf'
      ? 'application/pdf'
      : extension === '.png'
        ? 'image/png'
        : extension === '.webp'
          ? 'image/webp'
          : 'image/jpeg';

    const { error: uploadError } = await supabase.storage
      .from('renewal-documents')
      .upload(storagePath, file, { upsert: false, contentType: file.type || inferredMimeType });

    if (uploadError) {
      throw new Error(`Could not upload document to Supabase: ${uploadError.message}`);
    } else {
      // Keep the private bucket path; admins receive a short-lived signed URL when inspecting it.
      fileUrl = storagePath;

      const { data: insertData, error: insertError } = await supabase
        .from('renewal_documents')
        .upsert({
          student_id: user.id,
          document_type: docType,
          academic_year: academicYear,
          semester,
          file_url: fileUrl,
          file_name: fileName,
          file_size: fileSize,
          status: 'Pending',
          submitted_at: submittedAt
        }, { onConflict: 'student_id,document_type,academic_year,semester' })
        .select()
        .single();

      if (insertError) {
        await supabase.storage.from('renewal-documents').remove([storagePath]);
        throw new Error(`Could not save document submission: ${insertError.message}`);
      } else if (insertData) {
        cloudDocId = insertData.id;
      }
    }
  }

  // 2. Local Fallback & Cache Synchronization
  if (!fileUrl) {
    try {
      fileUrl = await fileToDataUrl(file);
    } catch {
      fileUrl = `blob:${fileName}`;
    }
  }

  const allDocs = getRenewalDocs();
  const existingIndex = allDocs.findIndex(d =>
    (d.student_id === user.id || d.studentEmail === user.email) &&
    d.document_type === docType &&
    d.academic_year === academicYear &&
    d.semester === semester
  );

  const docRecord = {
    id: cloudDocId || (existingIndex !== -1 ? allDocs[existingIndex].id : `doc-${Date.now()}`),
    student_id: user.id || `local-${user.email}`,
    studentEmail: user.email,
    studentName: user.name || user.email,
    document_type: docType,
    academic_year: academicYear,
    semester,
    file_url: fileUrl,
    file_name: fileName,
    file_size: fileSize,
    status: 'Pending',
    reviewer_id: null,
    reviewer_notes: null,
    submitted_at: submittedAt,
    reviewed_at: null
  };

  if (existingIndex !== -1) {
    allDocs[existingIndex] = { ...allDocs[existingIndex], ...docRecord };
  } else {
    allDocs.unshift(docRecord);
  }
  saveRenewalDocs(allDocs);

  // 3. Dispatch System In-App Notification
  addNotification({
    type: 'renewal',
    title: `Document Submitted: ${docType}`,
    message: `Your ${docType} has been submitted and is currently pending administrative review.`,
    targetEmail: user.email,
    priority: 'normal'
  });

  broadcastLocalEvent('RENEWAL_DOCUMENT_UPDATED', docRecord);

  return { success: true, document: docRecord };
};

/**
 * Get all 4 document statuses for a student for the specified term
 * @param {Object} params
 * @param {string} params.studentId
 * @param {string} [params.studentEmail]
 * @param {string} [params.academicYear='2026-2027']
 * @param {string} [params.semester='1st Semester']
 * @returns {Array<Object>}
 */
export const getStudentRenewalDocuments = ({
  studentId,
  studentEmail,
  academicYear = '2026-2027',
  semester = '1st Semester'
}) => {
  const allDocs = getRenewalDocs();
  const userDocs = allDocs.filter(d =>
    ((studentId && d.student_id === studentId) || (studentEmail && d.studentEmail === studentEmail)) &&
    d.academic_year === academicYear &&
    d.semester === semester
  );

  return MANDATORY_DOCUMENTS.map(item => {
    const found = userDocs.find(d => d.document_type === item.type);
    return {
      type: item.type,
      label: item.label,
      description: item.description,
      isSubmitted: Boolean(found),
      id: found?.id || null,
      status: found ? found.status : 'Not Submitted',
      fileUrl: found?.file_url || null,
      fileName: found?.file_name || null,
      fileSize: found?.file_size ? formatFileSize(found.file_size) : null,
      submittedAt: found?.submitted_at || null,
      reviewedAt: found?.reviewed_at || null,
      reviewerNotes: found?.reviewer_notes || null
    };
  });
};

/**
 * Get all renewal submissions for administrative inspection
 * @param {Object} [params]
 * @param {string} [params.academicYear='2026-2027']
 * @param {string} [params.semester='1st Semester']
 * @param {string} [params.status='all']
 * @returns {Array<Object>}
 */
export const getAllRenewalSubmissions = ({
  academicYear = '2026-2027',
  semester = '1st Semester',
  status = 'all'
} = {}) => {
  const allDocs = getRenewalDocs();
  const accounts = getAccounts();
  const accountMapById = new Map(accounts.filter(account => account.id).map(account => [String(account.id), account]));
  const accountMapByEmail = new Map(accounts.filter(account => account.email).map(account => [account.email.toLowerCase(), account]));

  return allDocs
    .filter(doc => {
      const matchYear = !academicYear || doc.academic_year === academicYear;
      const matchSem = !semester || doc.semester === semester;
      const matchStatus = status === 'all' || doc.status === status;
      return matchYear && matchSem && matchStatus;
    })
    .map(doc => {
      const profile = doc.profiles || doc.profile || {};
      const student = accountMapById.get(String(doc.student_id)) || accountMapByEmail.get(String(doc.studentEmail || profile.email || '').toLowerCase()) || {};
      return {
        ...doc,
        studentEmail: doc.studentEmail || student.email || profile.email || '',
        studentName: doc.studentName || student.name || profile.name || 'Scholar',
        school: student.school || profile.school || 'Not specified',
        course: student.course || profile.course || 'Not specified',
        yearLevel: student.yearLevel || student.year || profile.year_level || 'Not specified'
      };
    });
};

export const getRenewalDocumentAccessUrl = async doc => {
  if (!doc?.file_url) throw new Error('This submission has no attached file.');
  if (/^(data:|blob:)/i.test(doc.file_url)) return doc.file_url;

  let storagePath = doc.file_url;
  try {
    const url = new URL(doc.file_url);
    const marker = '/storage/v1/object/';
    const markerIndex = url.pathname.indexOf(marker);
    if (markerIndex >= 0) {
      const objectPath = url.pathname.slice(markerIndex + marker.length);
      const bucketPrefix = 'renewal-documents/';
      const bucketIndex = objectPath.indexOf(bucketPrefix);
      if (bucketIndex >= 0) storagePath = decodeURIComponent(objectPath.slice(bucketIndex + bucketPrefix.length));
    }
  } catch {
    // Local demo records may store a relative path instead of a URL.
  }

  if (!supabase || !cloudReady()) {
    if (/^https?:\/\//i.test(doc.file_url)) return doc.file_url;
    throw new Error('Sign in to the connected Supabase account to open this private file.');
  }

  const { data, error } = await supabase.storage.from('renewal-documents').createSignedUrl(storagePath, 3600);
  if (error) throw error;
  if (!data?.signedUrl) throw new Error('Could not create a secure link for this file.');
  return data.signedUrl;
};

export const getApplicationDocumentAccessUrl = async application => {
  const path = application?.file_path;
  if (!path) throw new Error('This application has no attached file.');
  if (/^(data:|blob:|https:\/\/|\/api\/storage\/file\?)/i.test(path)) return path;
  if (!supabase || !cloudReady()) throw new Error('Sign in to the connected account to open this private file.');
  const { data, error } = await supabase.storage.from('application-files').createSignedUrl(path, 3600);
  if (error) throw error;
  if (!data?.signedUrl) throw new Error('Could not create a secure link for the application file.');
  return data.signedUrl;
};

/**
 * Review a submitted renewal document (Approve or Reject with feedback)
 * @param {Object} params
 * @param {string|number} params.docId
 * @param {'Approved'|'Rejected'} params.status
 * @param {string} [params.reviewerNotes='']
 * @param {Object} params.reviewerUser
 */
export const reviewRenewalDocument = async ({
  docId,
  status,
  reviewerNotes = '',
  reviewerUser
}) => {
  if (!docId) throw new Error('Document ID is required for review.');
  if (!['Approved', 'Rejected'].includes(status)) {
    throw new Error(`Invalid status: ${status}. Must be 'Approved' or 'Rejected'.`);
  }

  const reviewedAt = new Date().toISOString();
  const allDocs = getRenewalDocs();
  const index = allDocs.findIndex(d => String(d.id) === String(docId));

  if (index === -1) throw new Error('Document record not found.');
  const targetDoc = allDocs[index];

  // 1. Atomic Cloud Transaction via RPC (updates renewal_documents, profiles.requirements_status, and notifications)
  const numericDocId = /^\d+$/.test(String(docId || '')) ? Number(docId) : null;
  const isCloudDoc = cloudReady() && numericDocId !== null;
  let cloudRequirementsStatus = null;
  if (isCloudDoc) {
    const { data: rpcResult, error } = await supabase.rpc('rpc_review_renewal_document', {
      p_doc_id: numericDocId,
      p_status: status,
      p_reviewer_notes: reviewerNotes || null
    });
    if (error) throw new Error(`Could not save review status: ${error.message}`);
    cloudRequirementsStatus = rpcResult?.requirements_status || null;
  }

  // 2. Update Local Document Cache
  allDocs[index] = {
    ...targetDoc,
    status,
    reviewer_notes: reviewerNotes || null,
    reviewed_at: reviewedAt,
    reviewer_id: reviewerUser?.id || 'admin'
  };
  saveRenewalDocs(allDocs);

  // 3. Re-evaluate student's overall requirements status in local cache
  const accounts = getAccounts();
  const studentIndex = accounts.findIndex(account =>
    (targetDoc.student_id && String(account.id) === String(targetDoc.student_id)) ||
    (account.email && account.email.toLowerCase() === String(targetDoc.studentEmail || targetDoc.profiles?.email || '').toLowerCase())
  );
  const studentEmail = targetDoc.studentEmail || accounts[studentIndex]?.email || targetDoc.profiles?.email || '';

  if (studentIndex !== -1) {
    const student = accounts[studentIndex];
    const userAllDocs = allDocs.filter(d =>
      (d.student_id && String(d.student_id) === String(targetDoc.student_id)) ||
      (d.studentEmail && d.studentEmail.toLowerCase() === studentEmail.toLowerCase())
    ).filter(d =>
      d.academic_year === targetDoc.academic_year &&
      d.semester === targetDoc.semester
    );

    const approvedRequired = ['COG', 'COR', 'Student ID'].every(type =>
      userAllDocs.some(doc => doc.document_type === type && doc.status === 'Approved')
    );
    const newRequirementsStatus = cloudRequirementsStatus || (approvedRequired ? 'Complete' : 'Lacking');

    accounts[studentIndex] = {
      ...student,
      requirementsStatus: newRequirementsStatus
    };
    saveAccounts(accounts);
  }

  // 4. Dispatch In-App Notification locally (cloud notification was already inserted atomically by rpc_review_renewal_document)
  if (studentEmail) addNotification({
    type: status === 'Approved' ? 'verified' : 'warning',
    title: `Document ${status}: ${targetDoc.document_type}`,
    message: reviewerNotes
      ? `Reviewer Remarks: "${reviewerNotes}"`
      : status === 'Approved'
        ? `Your ${targetDoc.document_type} has been officially verified and approved.`
        : `Your ${targetDoc.document_type} was not approved. Please re-upload a clear copy.`,
    targetEmail: studentEmail,
    priority: status === 'Approved' ? 'normal' : 'high',
    persistCloud: !isCloudDoc
  });

  broadcastLocalEvent('RENEWAL_DOCUMENT_UPDATED', allDocs[index]);

  return { success: true, document: allDocs[index] };
};

/**
 * Delete a renewal document (e.g. to re-upload after rejection)
 * @param {Object} params
 * @param {string|number} params.docId
 * @param {Object} params.user
 */
export const deleteRenewalDocument = async ({ docId, user }) => {
  if (!docId) throw new Error('Document ID is required to delete.');

  const allDocs = getRenewalDocs();
  const index = allDocs.findIndex(d => String(d.id) === String(docId));
  if (index === -1) return { success: false, message: 'Document not found.' };

  const targetDoc = allDocs[index];
  if (user?.role !== 'admin' && targetDoc.studentEmail !== user?.email) {
    throw new Error('Unauthorized to delete this document.');
  }

  // Cloud deletion
  const numericDocId = /^\d+$/.test(String(docId || '')) ? Number(docId) : null;
  if (cloudReady() && numericDocId !== null) {
    const { error } = await supabase.from('renewal_documents').delete().eq('id', numericDocId);
    if (error) throw new Error(`Could not delete cloud document: ${error.message}`);
    if (targetDoc.file_url && !/^(data:|blob:)/i.test(targetDoc.file_url)) {
      const { error: fileError } = await supabase.storage.from('renewal-documents').remove([targetDoc.file_url]);
      if (fileError) console.warn('Document record was deleted, but its stored file could not be removed:', fileError.message);
    }
  }

  // Local storage purge
  allDocs.splice(index, 1);
  saveRenewalDocs(allDocs);

  return { success: true };
};

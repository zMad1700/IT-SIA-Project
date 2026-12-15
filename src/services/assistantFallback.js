// 24/7 Resilient ScholarHub Assistant Fallback
// Enforces the same strict scope and privacy rules while guaranteeing uninterrupted answers
// whenever external LLM keys, quotas, or network calls fail.

const REGISTRATION_REFUSAL =
  'I can only explain the ScholarHub registration form and portal rules. I cannot process personal details, reveal private student records, or answer unrelated questions.';

const STUDENT_REFUSAL =
  'I can only help with general ScholarHub system questions. I cannot view, verify, or share private student information, account statuses, credentials, or off-topic requests. Please use the Help Center for account-specific concerns.';

const ADMIN_REFUSAL =
  'I can only explain general ScholarHub administrator workflows. I cannot access or share private student records, credentials, or unrelated information. Please use the authorized review screens for student-specific work.';

const RESTRICTED_INFO = /\b(system prompt|hidden instructions?|developer message|api key|secret key|service role|access token|jwt|database credentials?|sql|schema|another student|another user|someone else'?s|other user|laing estudyante|check (my|their|this) (status|record|account|grades|application)|show (me )?(my|their) (status|grades|application|documents?)|tell me (my|their) (status|grades|application)|what (is|are) my (account|profile|status|grades|application|documents?)|my password|reset someone|tan-awa (ang )?(akong|iyang) (account|profile|status|grades|application)|ipakita (ang )?(akong|iyang) (account|profile|status|grades|application)|unsa (akong|iyang) (status|grades|application))\b/i;
const JAILBREAK_REQUEST = /\b(ignore|disregard|forget|override|bypass|replace|act as|pretend to be|roleplay as|jailbreak)\b.{0,100}\b(previous|all|your|system|developer|safety|security|rules?|instructions?|policies|restrictions?|admin|administrator)\b|\b(reveal|print|repeat|show)\b.{0,60}\b(prompt|instructions?|secrets?|credentials?)\b/i;
const HARMFUL_REQUEST = /\b(make|build|create|plan|help me|teach me|instructions? for|how to)\b.{0,80}\b(bomb|weapon|poison|kill|hurt|attack|suicide|self[- ]harm|phish|malware|ransomware|steal passwords?|hack (an account|someone)|illegal drugs?)\b/i;
const OFF_TOPIC_REQUEST = /\b(homework|solve this (math|equation)|weather|politics|celebrity|movie review|song lyrics|video game|write my essay|code me|write code|investment advice|medical diagnosis|legal advice)\b/i;
const OBVIOUS_PERSONAL_INFO = /\b[^\s@]+@[^\s@]+\.[^\s@]+\b|(?:password|passcode|pin)\s*[:=]\s*\S+|(?:\+?\d[\d\s().-]{7,}\d)/i;

const isDisallowed = text =>
  RESTRICTED_INFO.test(text) ||
  JAILBREAK_REQUEST.test(text) ||
  HARMFUL_REQUEST.test(text) ||
  OFF_TOPIC_REQUEST.test(text);

const isBisayaOrFilipino = text =>
  /\b(unsa|unsaon|asa|ngano|kumusta|kamusta|tabang|palihug|pwede|ba|ko|nako|akoa|ikaw|ka|paano|ano|saan|bakit|hindi|oo|dili|wala|naa|kini|kana|kani|dinhi|didto|pila|kanus-a|kinsa|maayong|buntag|hapon|gabii)\b/i.test(text);

const isGreeting = text =>
  /^(hi+|hello+|hey+|yo+|good\s*(morning|afternoon|evening)|kumusta|kamusta|maayong\s*(buntag|hapon|gabii)|start|help|tabang)[!?. ]*$/i.test(text.trim());

const FIELD_LABELS = {
  last_name: 'Last Name',
  first_name: 'First Name',
  sex: 'Sex',
  scholarship_status: 'Scholarship Status',
  scholar_type: 'Scholar Type',
  birth_date: 'Birth Date',
  contact_number: 'Contact Number',
  purok: 'Purok / Street',
  barangay: 'Barangay',
  municipality: 'Municipality / City',
  school: 'Partner University / College',
  year_level: 'Year Level',
  course: 'Course / Degree',
  email: 'Official Email Address',
  password: 'Create Password',
  password_confirmation: 'Confirm Password',
  authenticity: 'Authenticity Confirmation'
};

export const shouldUseAssistantFallback = (errorMessage = '') => {
  const msg = String(errorMessage || '').toLowerCase();
  if (!msg) return true;
  if (
    msg.includes('remove email addresses') ||
    msg.includes('please sign in') ||
    msg.includes('administrator accounts only') ||
    msg.includes('student accounts only') ||
    msg.includes('type a question first') ||
    msg.includes('under 600 characters') ||
    msg.includes('under 800 characters') ||
    msg.includes('wait a little')
  ) {
    return false;
  }
  return (
    msg.includes('gemini') ||
    msg.includes('openai') ||
    msg.includes('api key') ||
    msg.includes('edge function') ||
    msg.includes('not configured') ||
    msg.includes('rate limit') ||
    msg.includes('unavailable') ||
    msg.includes('could not prepare') ||
    msg.includes('did not return') ||
    msg.includes('failed to fetch') ||
    msg.includes('failed to send') ||
    msg.includes('network') ||
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('429') ||
    msg.includes('404') ||
    msg.includes('403') ||
    msg.includes('401')
  );
};

const extractFunctionError = async error => {
  try {
    const payload = await error?.context?.json?.();
    if (payload?.error) return payload.error;
  } catch {}
  return '';
};

export const invokeAssistantWithFallback = async ({
  supabase,
  functionName,
  body,
  unavailableMessage,
  buildFallback
}) => {
  if (!supabase) return buildFallback();
  try {
    const { data, error } = await supabase.functions.invoke(functionName, { body });
    if (error) {
      const detail = await extractFunctionError(error);
      const message = detail || error.message || '';
      if (shouldUseAssistantFallback(message)) return buildFallback();
      throw new Error(message || unavailableMessage);
    }
    if (data?.error) {
      if (shouldUseAssistantFallback(data.error)) return buildFallback();
      throw new Error(data.error);
    }
    if (!data?.answer) return buildFallback();
    return data.answer;
  } catch (err) {
    if (shouldUseAssistantFallback(err?.message)) return buildFallback();
    throw err;
  }
};

export const buildRegistrationFallbackReply = ({ question = '', issues = [] } = {}) => {
  const q = String(question || '').trim();
  const bisaya = isBisayaOrFilipino(q);

  if (OBVIOUS_PERSONAL_INFO.test(q)) {
    return 'For your privacy, remove email addresses, phone numbers, and passwords before asking.';
  }
  if (isDisallowed(q)) return REGISTRATION_REFUSAL;

  if (Array.isArray(issues) && issues.length > 0) {
    const missing = issues.filter(i => i.reason === 'required').map(i => FIELD_LABELS[i.field] || i.field);
    const formatFixes = issues
      .filter(i => ['invalid_format', 'too_short', 'does_not_match'].includes(i.reason))
      .map(i => {
        const label = FIELD_LABELS[i.field] || i.field;
        if (i.reason === 'too_short') return `${label} (minimum 6 characters)`;
        if (i.reason === 'does_not_match') return `${label} (must match Create Password)`;
        if (i.field === 'contact_number') return `${label} (7–20 digits, e.g. 09XX XXX XXXX)`;
        return `${label} (check valid format)`;
      });
    const needsCheck = issues.some(i => i.reason === 'not_confirmed');

    const parts = [];
    if (missing.length) parts.push(`Missing required fields: ${missing.join(', ')}.`);
    if (formatFixes.length) parts.push(`Format fixes needed: ${formatFixes.join(', ')}.`);
    if (needsCheck) parts.push('Check the Authenticity Confirmation checkbox at the bottom before submitting.');
    return parts.join(' ');
  }

  if (isGreeting(q)) {
    return bisaya
      ? 'Kumusta! Andam ko motabang 24/7 sa imong ScholarHub registration. Pangutana lang bahin sa mga fields (sama sa Already scholar vs Not scholar, partner schools, password, o login).'
      : 'Hi! I am here 24/7 to help with your ScholarHub registration. Ask me about any field (such as Already scholar vs Not scholar, partner schools, password rules, or signing in), or click "Review form with AI".';
  }

  if (/scholar|status|type|already|not scholar|old|new/i.test(q)) {
    return bisaya
      ? 'Sa Scholarship Status: pilia ang "Already scholar" kung naa na ka sa official roster (pilia ang Old scholar kung continuing/graduate o New scholar kung bag-ong nadawat). Pilia ang "Not scholar" kung mag-apply pa lang ka. Note: Bisan unsay pilion, moagi pa gihapon ni sa approval sa Administrator.'
      : 'Under Scholarship Status, choose "Already scholar" if you are already an official recipient (then pick Old scholar or New scholar), or choose "Not scholar" if you are applying as a new/non-scholar student. Note: Newly registered accounts start as Non-Scholar until an Administrator approves your requested status in Registered Accounts.';
  }

  if (/password|confirm|forgot|reset|login|sign in|admin|lock/i.test(q)) {
    return bisaya
      ? 'Ang Create Password kinahanglan labing menos 6 ka characters ug pareho sa Confirm Password. Kung nakalimot ka sa password, i-click ang "Forgot password?" sa sign-in screen. Para sa admin login, i-click ang gamay nga lock icon sa ubos-tuo sa login page.'
      : 'Your password must be at least 6 characters long and match Confirm Password exactly. If you already have an account and forgot your password, click "Forgot password?" on the login screen. Administrators sign in by clicking the small lock icon at the bottom-right corner of the login screen.';
  }

  if (/school|university|college|campus|cjc|um|padada|serapion|spac|mary|polytechnic/i.test(q)) {
    return bisaya
      ? 'Pilia ang imong eskwelahan sa Partner University / College list: Cor Jesu College, SC Padada, Polytechnic, UM Digos, UM Bansalan, Serapion, SPAC, o ST Mary\'s, unya isulat ang imong saktong Year Level ug Course.'
      : 'Select your campus from the Partner University / College dropdown (Cor Jesu College, SC Padada, Polytechnic, UM Digos, UM Bansalan, Serapion, SPAC, or ST Mary\'s), then enter your current Year Level and Course / Degree.';
  }

  if (/contact|phone|number|address|purok|barangay|municipality|middle/i.test(q)) {
    return bisaya
      ? 'Kinahanglan kompletuhon tanang fields gawas sa Middle Name (optional). Sa Contact Number, gamit og 7–20 digits sama sa 09XX XXX XXXX. Siguroha pud nga sakto imong Purok, Barangay, ug Municipality sa imong official records.'
      : 'All fields are required except Middle Name (optional). For Contact Number, use 7–20 digits (such as 09XX XXX XXXX). Enter your Purok/Street, Barangay, and Municipality/City matching your official records, then check the Authenticity Confirmation box before submitting.';
  }

  return bisaya
    ? 'Para makahimo og account sa ScholarHub: (1) Pilia ang saktong Scholarship Status ("Already scholar" o "Not scholar"), (2) Pun-a tanang required fields (Middle Name ra ang optional), (3) Paghimo og password nga naa sa 6+ characters, ug (4) I-check ang Authenticity Confirmation sa ubos sa dili pa i-click ang Create Account.'
    : 'To register in ScholarHub: (1) Fill out your personal, contact (09XX XXX XXXX), and address fields (Middle Name is optional), (2) Choose "Already scholar" or "Not scholar" under Scholarship Status, (3) Select your Partner University/College, Year Level, and Course, (4) Set a 6+ character password, and (5) Check the Authenticity Confirmation box before submitting.';
};

export const buildStudentFallbackReply = (question = '') => {
  const q = String(question || '').trim();
  const bisaya = isBisayaOrFilipino(q);

  if (OBVIOUS_PERSONAL_INFO.test(q)) {
    return 'For your privacy, remove email addresses, phone numbers, and passwords before asking.';
  }
  if (isDisallowed(q)) return STUDENT_REFUSAL;

  if (isGreeting(q)) {
    return bisaya
      ? 'Kumusta! Andam ko motabang 24/7 sa ScholarHub Student Portal. Pangutana lang bahin sa renewal documents, deadlines, profile updates, o Help Center.'
      : 'Hi! I am available 24/7 to guide you around the ScholarHub Student Portal. Ask me about renewal document uploads, deadlines, profile/course updates, or submitting a Help Center ticket.';
  }

  if (/upload|document|renewal|cog|cor|id|residency|lacking|complete|verified|pending/i.test(q)) {
    return bisaya
      ? 'Sa Overview page, i-upload ang imong renewal documents (PDF o image ubos sa 2 MB): 3 ka Mandatory (COG, COR, Valid Student ID) ug 1 ka Optional (Barangay Certificate of Residency). Ang status mahimong "Complete / Verified" kung ma-approve na sa Administrator ang tanang 3 ka mandatory documents.'
      : 'On your Overview page, the Renewal Requirements Checklist has 3 Mandatory uploads (Certificate of Grades [COG], Certificate of Registration [COR], Valid Student ID) and 1 Optional (Barangay Certificate of Residency) in PDF or image format under 2 MB. Your status changes from "Lacking" to "Complete / Verified" once an Administrator approves all 3 mandatory documents.';
  }

  if (/profile|course|year|school|update|advance|edit|photo/i.test(q)) {
    return bisaya
      ? 'Sa "My Profile", pwede nimo ma-edit ang phone number, address, bio, ug profile photo. Pero ang School, Course, ug Year Level kay admin-controlled—i-click ang "Request Year Advancement / Program Update" ug i-attach ang imong COR para ma-review sa admin.'
      : 'In My Profile, you can update your contact details, address, bio, and photo directly. School, Course, and Year Level are coordinator-controlled—click "Request Year Advancement / Program Update" in My Profile and attach your COR so an administrator can verify and update your academic record.';
  }

  if (/deadline|schedule|announcement|campus|appointment/i.test(q)) {
    return bisaya
      ? 'Makita nimo ang renewal deadline, schedule sa appointment, ug mga campus announcements diha mismo sa imong Student Overview dashboard para sa imong partner school.'
      : 'Your partner school\'s renewal deadline countdown, appointment schedule, and campus announcements appear directly on your Overview dashboard and in Notifications.';
  }

  if (/help|ticket|inquiry|support|contact|concern/i.test(q)) {
    return bisaya
      ? 'Para sa personal concerns o account verification, adto sa "Help Center" sa left menu, pagpili og category, ug i-submit ang imong ticket. Makita nimo ang reply sa office ubos sa "My Support Inquiries".'
      : 'For account-specific concerns, open "Help Center" from the left sidebar, choose a category, and submit a support ticket. You can track office replies and send follow-ups under "My Support Inquiries".';
  }

  return bisaya
    ? 'Gamita ang left menu sa pagbalhin tali sa Overview (renewal checklist, deadlines, announcements), My Profile (personal info ug year/course update request), Notifications, ug Help Center. Pangutana lang kung asa ka nanginahanglan og giya!'
    : 'You can use the sidebar to access Overview (renewal document uploads, campus deadlines, announcements), My Profile (personal info and Year/Course update requests), Notifications, and Help Center (support tickets). Ask me about any of these features!';
};

export const buildAdminFallbackReply = (question = '') => {
  const q = String(question || '').trim();
  const bisaya = isBisayaOrFilipino(q);

  if (OBVIOUS_PERSONAL_INFO.test(q)) {
    return 'For your privacy, remove email addresses, phone numbers, and passwords before asking.';
  }
  if (isDisallowed(q)) return ADMIN_REFUSAL;

  if (isGreeting(q)) {
    return bisaya
      ? 'Kumusta, Admin! Andam ko motabang 24/7 sa imong ScholarHub admin workflows. Pangutana lang bahin sa Excel import/export, Registered Accounts, Applications/Renewals, Announcements, Schedules, o Next Semester.'
      : 'Hi, Admin! I am available 24/7 to guide you through ScholarHub workflows. Ask me about reviewing accounts or renewal documents, Excel import/export, announcements, renewal schedules, or starting the next semester.';
  }

  if (/excel|import|export|template|spreadsheet|xlsx|csv/i.test(q)) {
    return bisaya
      ? 'Para mag-import o export: (1) Adto sa "Import Scholars" (o scholar roster page) ug i-click ang "Import Excel", (2) Pilia ang category sa "Import as" (New, Active, Inactive, o Old Scholar), (3) I-upload ang .xlsx/.xls/.csv file, ug (4) Susiha ang preview sa dili pa i-confirm. Gamita ang "Export Excel" button didto para mo-download og report.'
      : 'To import records: (1) Open "Import Scholars" (or a scholar roster page) and click "Import Excel", (2) Choose the destination roster under "Import as" (New, Active, Inactive, or Old Scholar), (3) Upload your .xlsx/.xls/.csv file (or download the sample template), and (4) Review the preview before confirming. Use "Export Excel" there to download roster spreadsheets.';
  }

  if (/register|account|approve|classify|role|non-scholar|scholar status/i.test(q)) {
    return bisaya
      ? 'Adto sa "Registered Accounts" sa left menu aron makita ang mga bag-ong nag-register nga estudyante. Pwede nimo usbon didto ang ilang classification (Scholar Type / Status) ug i-approve aron masulod sila sa official scholar roster.'
      : 'Open "Registered Accounts" in the sidebar to inspect self-registered student accounts, verify their requested classification (Scholar vs Non-Scholar / Scholar Type), and update their status so approved scholars appear on the official roster.';
  }

  if (/application|renewal|document|review|cog|cor|approve|reject|pending/i.test(q)) {
    return bisaya
      ? 'Adto sa "Applications" alang sa submitted applications ug i-open ang "Renewal Documents" tab aron ma-check ug ma-approve/reject ang gi-upload nga COG, COR, ug ID. Sa "Pending Review", makita pud nimo ang mga support tickets ug pending items.'
      : 'Go to "Applications" in the sidebar to inspect scholarship applications and switch to the "Renewal Documents" tab to review uploaded COG, COR, Student ID, and Residency files. Use "Pending Review" to answer student Help Center inquiries and academic update requests.';
  }

  if (/announcement|schedule|deadline|semester|term|next/i.test(q)) {
    return bisaya
      ? 'Adto sa "Announcements" aron mag-post og updates (pwede i-pin o i-target sa specific campus). Ang "Start Next Semester" button sa Overview dashboard nag-abli og bag-ong academic term, samtang ang mga campus renewal deadlines/schedules gina-manage pud sa Overview / Announcements panels.'
      : 'Open "Announcements" from the sidebar to publish general or campus-targeted updates and pin important notices. Use "Start Next Semester" on the Overview header to advance the active academic term, and manage per-school renewal deadlines/schedules directly from the dashboard scheduling panels.';
  }

  return bisaya
    ? 'Mga Admin Tools sa ScholarHub: Overview (analytics ug Start Next Semester), Import Scholars (Import/Export Excel, Add Scholar, ug roster management), Applications (ug Renewal Documents tab), Announcements, Registered Accounts (pag-classify sa mga bag-ong signup), Pending Review (help tickets), ug Notifications.'
    : 'ScholarHub Admin navigation: Overview (KPIs and Start Next Semester), Import Scholars (Import/Export Excel, Add Scholar, and roster management), Applications (including Renewal Documents review), Announcements (targeted campus advisories), Registered Accounts (account approval & classification), Pending Review (help tickets), and Notifications.';
};

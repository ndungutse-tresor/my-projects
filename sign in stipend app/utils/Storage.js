// filepath: utils/Storage.js
// Backend data layer for the Stipend Sign app.
//
// This used to store everything in AsyncStorage. It now talks to Supabase:
//   - authentication (sign up / sign in / sessions) via Supabase Auth
//   - student data in the public.profiles table (protected by RLS)
//
// The exported function names/shapes are unchanged, so the screens that import
// them keep working without modification.
import { Platform } from 'react-native';
import { supabase } from './supabase';

// ---- mapping between DB (snake_case) and app (camelCase) --------------------

const toAppUser = (row, fallbackEmail) => {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email ?? fallbackEmail ?? '',
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    studentId: row.student_id ?? '',
    department: row.department ?? '',
    yearOfStudy: row.year_of_study ?? '',
    phone: row.phone ?? '',
    studentCardImage: row.student_card_image ?? null,
    isBiometricEnrolled: row.is_biometric_enrolled ?? false,
    biometricEnrolledAt: row.biometric_enrolled_at ?? null,
    hasSigned: row.has_signed ?? false,
    signedAt: row.signed_at ?? null,
    isAdmin: row.is_admin ?? false,
    createdAt: row.created_at ?? null,
    // Stipend / transcript form fields
    gender: row.gender ?? '',
    dateOfBirth: row.date_of_birth ?? '',
    idOrPassport: row.id_or_passport ?? '',
    campus: row.campus ?? '',
    campusId: row.campus_id ?? null,
    registrationNumber: row.registration_number ?? '',
    programOfStudy: row.program_of_study ?? '',
    cohort: row.cohort ?? '',
    finalMarks: row.final_marks ?? '',
    receivedLastStipend: row.received_last_stipend ?? '',
    defendedThesis: row.defended_thesis ?? '',
    thesisNoReason: row.thesis_no_reason ?? '',
    readyToGraduate: row.ready_to_graduate ?? '',
    notReadyReason: row.not_ready_reason ?? '',
    stipendFormCompleted: row.stipend_form_completed ?? false,
    stipendSubmittedAt: row.stipend_submitted_at ?? null,
    customFormAnswers: row.custom_form_answers ?? {},
  };
};

const FIELD_MAP = {
  email: 'email',
  firstName: 'first_name',
  lastName: 'last_name',
  studentId: 'student_id',
  department: 'department',
  yearOfStudy: 'year_of_study',
  phone: 'phone',
  studentCardImage: 'student_card_image',
  isBiometricEnrolled: 'is_biometric_enrolled',
  biometricEnrolledAt: 'biometric_enrolled_at',
  hasSigned: 'has_signed',
  signedAt: 'signed_at',
  isAdmin: 'is_admin',
  // Stipend / transcript form fields
  gender: 'gender',
  dateOfBirth: 'date_of_birth',
  idOrPassport: 'id_or_passport',
  campus: 'campus',
  campusId: 'campus_id',
  registrationNumber: 'registration_number',
  programOfStudy: 'program_of_study',
  cohort: 'cohort',
  finalMarks: 'final_marks',
  receivedLastStipend: 'received_last_stipend',
  defendedThesis: 'defended_thesis',
  thesisNoReason: 'thesis_no_reason',
  readyToGraduate: 'ready_to_graduate',
  notReadyReason: 'not_ready_reason',
  stipendFormCompleted: 'stipend_form_completed',
  stipendSubmittedAt: 'stipend_submitted_at',
  customFormAnswers: 'custom_form_answers',
};

const toDbUpdates = (updates) => {
  const out = {};
  for (const [key, value] of Object.entries(updates || {})) {
    if (FIELD_MAP[key]) out[FIELD_MAP[key]] = value;
  }
  return out;
};

const fetchProfile = async (id) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .single();
  if (error) return null;
  return data;
};

// Effective admin status for the current session. Honors the invite allowlist
// (not just profiles.is_admin) via a backend SECURITY INVOKER function.
const checkAdmin = async () => {
  const { data, error } = await supabase.rpc('am_i_admin');
  if (error) return false;
  return !!data;
};

const checkSuperAdmin = async () => {
  const { data, error } = await supabase.rpc('am_i_super_admin');
  if (error) return false;
  return !!data;
};

// ---- auth ------------------------------------------------------------------

// Register a new student. Creates the auth user (password securely hashed by
// Supabase); a DB trigger creates the matching profile row from this metadata.
export const registerUser = async (userData) => {
  const { email, password } = userData;

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        first_name: userData.firstName,
        last_name: userData.lastName,
        student_id: userData.studentId,
        department: userData.department,
        year_of_study: userData.yearOfStudy,
        phone: userData.phone,
      },
    },
  });

  if (error) {
    return { success: false, message: error.message };
  }

  // Emails are auto-confirmed on the backend, so we can establish a session
  // immediately even if signUp didn't return one.
  let userId = data.session?.user?.id ?? data.user?.id;
  if (!data.session) {
    const { data: signInData, error: signInError } =
      await supabase.auth.signInWithPassword({ email, password });
    if (signInError) return { success: false, message: signInError.message };
    userId = signInData.user.id;
  }

  const profile = await fetchProfile(userId);
  const user = toAppUser(profile, email);
  const [adminFlag, superFlag] = await Promise.all([checkAdmin(), checkSuperAdmin()]);
  user.isAdmin = adminFlag || user.isAdmin;
  user.isSuperAdmin = superFlag;
  return { success: true, user };
};

// Sign in with Google (Gmail). On web this redirects the current tab to Google
// and back to the app origin; Supabase then restores the session on return.
// On native a system browser opens for the OAuth flow (requires the app scheme
// configured in app.json).
export const signInWithGoogle = async () => {
  const redirectTo =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.location.origin
      : 'hafiyawe://auth-callback';

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      // On web the browser handles the redirect; don't let the SDK swallow it.
      skipBrowserRedirect: Platform.OS !== 'web',
    },
  });
  if (error) return { success: false, message: error.message };
  // On web the page is already navigating to Google. On native, data.url is the
  // URL the caller should open in a browser to continue the flow.
  return { success: true, url: data?.url ?? null };
};

// Log in an existing user.
export const loginUser = async (email, password) => {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) {
    return { success: false, message: error.message || 'Invalid email or password' };
  }
  const profile = await fetchProfile(data.user.id);
  const user = toAppUser(profile, email);
  const [adminFlag, superFlag] = await Promise.all([checkAdmin(), checkSuperAdmin()]);
  user.isAdmin = adminFlag || user.isAdmin;
  user.isSuperAdmin = superFlag;
  return { success: true, user };
};

// Get the currently logged-in user (from the persisted session), or null.
export const getCurrentUser = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return null;
  const profile = await fetchProfile(session.user.id);
  const user = toAppUser(profile, session.user.email);
  const [adminFlag, superFlag] = await Promise.all([checkAdmin(), checkSuperAdmin()]);
  user.isAdmin = adminFlag || user.isAdmin;
  user.isSuperAdmin = superFlag;
  return user;
};

// Log out.
export const logoutUser = async () => {
  // Never let a network hiccup block logout — clear the local session regardless.
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch (e) {
    // ignore; the local session is cleared and the UI will return to Login
  }
};

// ---- profile ---------------------------------------------------------------

// Update a user's profile.
export const updateUser = async (userId, updates) => {
  const dbUpdates = toDbUpdates(updates);
  const { data, error } = await supabase
    .from('profiles')
    .update(dbUpdates)
    .eq('id', userId)
    .select()
    .single();
  if (error) {
    return { success: false, message: error.message };
  }
  return { success: true, user: toAppUser(data) };
};

// Sign for the current stipend period by GPS (phone path). The server recomputes
// the geofence, rejects mocked/inaccurate GPS, and sets has_signed itself — the
// client can't set has_signed directly (column grant denies it).
export const signForStipend = async ({ lat, lng, accuracy, mocked } = {}) => {
  const { data, error } = await supabase.rpc('sign_for_stipend', {
    p_method: 'gps',
    p_lat: lat ?? null,
    p_lng: lng ?? null,
    p_accuracy: accuracy ?? null,
    p_mocked: mocked ?? false,
    p_code: null,
  });
  if (error) return { success: false, message: error.message };
  return data; // { success, message?, distance?, method?, signed_at? }
};

// The signed-in student's own signing history (permanent record, per account).
// RLS (sign_events_select_own) ensures a student only sees their own rows.
export const getMySignHistory = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return [];
  const { data, error } = await supabase
    .from('sign_events')
    .select('id, method, created_at, distance_m')
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false });
  if (error) return [];
  return (data || []).map((r) => ({
    id: r.id,
    method: r.method,
    createdAt: r.created_at,
    distance: r.distance_m,
  }));
};

// Student (PC / no-phone): generate a short personal check-in code to show the
// on-campus admin at the signing desk.
export const issueMyCheckinCode = async (ttlMinutes = 5) => {
  const { data, error } = await supabase.rpc('issue_my_checkin_code', { p_ttl_minutes: ttlMinutes });
  if (error) return { success: false, message: error.message };
  const row = Array.isArray(data) ? data[0] : data;
  return { success: true, code: row?.code, expiresAt: row?.expires_at };
};

// Admin: signing history from the permanent log, scoped to the admin's campuses.
// p_month is optional 'YYYY-MM'; omit for all-time. Returns camelCase rows.
export const getSignHistory = async (month = null) => {
  const { data, error } = await supabase.rpc('admin_sign_history', { p_month: month });
  if (error) return [];
  return (data || []).map((r) => ({
    createdAt: r.created_at,
    firstName: r.first_name,
    lastName: r.last_name,
    studentId: r.student_id,
    campusName: r.campus_name,
    method: r.method,
    confirmedBy: r.confirmed_by,
  }));
};

// Admin: look a student up by the code they are showing (to match their face to
// the student-card photo before signing). Returns name + card image.
export const adminLookupCheckin = async (code) => {
  const { data, error } = await supabase.rpc('admin_lookup_checkin', { p_code: code });
  if (error) return { success: false, message: error.message };
  return data; // { success, first_name, last_name, student_id, student_card_image, campus_name, already_signed }
};

// Admin: confirm the looked-up student and sign them (presence proven by the
// admin being physically on campus).
export const adminConfirmCheckin = async (code) => {
  const { data, error } = await supabase.rpc('admin_confirm_checkin', { p_code: code });
  if (error) return { success: false, message: error.message };
  return data; // { success, message? }
};

// Automated face verification via the verify-face Edge Function (AWS Rekognition).
//   mode 'enroll' : match a live selfie to the uploaded student-ID photo and,
//                   on success, store it as the reference face.
//   mode 'sign'   : match a fresh selfie to the enrolled reference face.
// Returns { passed, similarity } when deployed, or { skipped:true } if the
// function isn't deployed yet (so callers fall back to admin face review).
export const verifyFace = async ({ selfieBase64, mode }) => {
  try {
    const { data, error } = await supabase.functions.invoke('verify-face', {
      body: { selfieBase64, mode },
    });
    if (error) return { skipped: true, message: error.message };
    return data; // { passed, similarity }
  } catch (e) {
    return { skipped: true, message: String(e?.message ?? e) };
  }
};

// ---- admin queries ---------------------------------------------------------

// Get all students (admins only, enforced by RLS). Excludes admin accounts.
export const getAllStudents = async () => {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('is_admin', false)
    .order('created_at', { ascending: false });
  if (error) return [];
  return data.map((row) => toAppUser(row));
};

export const getSignedStudents = async () => {
  const students = await getAllStudents();
  return students.filter((u) => u.hasSigned);
};

export const getUnsignedStudents = async () => {
  const students = await getAllStudents();
  return students.filter((u) => !u.hasSigned);
};

// ---- admin invites (email allowlist, per-campus) --------------------------

// List allowlist entries (super admins only, via RLS). campus_id null = super.
export const getAdminAllowlist = async () => {
  const { data, error } = await supabase
    .from('admin_allowlist')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return [];
  return data;
};

// Grant admin access to an email. campusId null = super admin (all campuses);
// a campus uuid = scoped to that one campus.
export const addAdminEmail = async (email, campusId = null) => {
  const clean = (email || '').trim().toLowerCase();
  if (!clean || !clean.includes('@')) {
    return { success: false, message: 'Enter a valid email address' };
  }
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase
    .from('admin_allowlist')
    .insert({ email: clean, campus_id: campusId, invited_by: user?.id ?? null });
  if (error) {
    const msg = error.code === '23505' ? 'That email already has this admin scope' : error.message;
    return { success: false, message: msg };
  }
  return { success: true };
};

// Remove an allowlist entry by its row id.
export const removeAdminEntry = async (id) => {
  const { error } = await supabase.from('admin_allowlist').delete().eq('id', id);
  if (error) return { success: false, message: error.message };
  return { success: true };
};

// Which campuses can the current admin manage? { isSuperAdmin, campusIds }
export const getMyAdminScope = async () => {
  const [superRes, campusRes] = await Promise.all([
    supabase.rpc('am_i_super_admin'),
    supabase.rpc('my_admin_campuses'),
  ]);
  const raw = Array.isArray(campusRes.data) ? campusRes.data : [];
  // A setof-scalar RPC may return ["uuid", ...] or [{ my_admin_campuses: "uuid" }, ...]
  const campusIds = raw
    .map((x) => (x && typeof x === 'object' ? Object.values(x)[0] : x))
    .filter(Boolean);
  return { isSuperAdmin: !!superRes.data, campusIds };
};

// ---- custom form fields (admin-managed questions on top of the fixed form) --

const toField = (row) => ({
  id: row.id,
  campusId: row.campus_id,          // null = all campuses
  label: row.label,
  fieldType: row.field_type,        // text | number | dropdown | yesno | date
  options: row.options || [],
  required: row.required,
  sortOrder: row.sort_order,
  active: row.active,
});

// Active questions a given student should see: global (campus_id null) + their campus.
export const getFormFieldsForStudent = async (campusId) => {
  const { data, error } = await supabase
    .from('custom_form_fields')
    .select('*')
    .eq('active', true)
    .order('sort_order')
    .order('created_at');
  if (error) return [];
  return (data || [])
    .map(toField)
    .filter((f) => f.campusId == null || f.campusId === campusId);
};

// All questions the current admin can manage (RLS already scopes writes; for the
// list we show global + every campus to super admins, or global + own campuses).
export const getManagedFormFields = async () => {
  const { data, error } = await supabase
    .from('custom_form_fields')
    .select('*')
    .order('sort_order')
    .order('created_at');
  if (error) return [];
  return (data || []).map(toField);
};

export const addFormField = async ({ label, fieldType = 'text', options = [], required = false, sortOrder = 0, campusId = null }) => {
  const clean = (label || '').trim();
  if (!clean) return { success: false, message: 'Enter a question label' };
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from('custom_form_fields').insert({
    label: clean,
    field_type: fieldType,
    options: fieldType === 'dropdown' ? options.filter(Boolean) : [],
    required,
    sort_order: sortOrder,
    campus_id: campusId,
    created_by: user?.id ?? null,
  });
  if (error) return { success: false, message: error.message };
  return { success: true };
};

export const updateFormField = async (id, updates) => {
  const payload = {};
  if (updates.label !== undefined) payload.label = updates.label;
  if (updates.required !== undefined) payload.required = updates.required;
  if (updates.active !== undefined) payload.active = updates.active;
  if (updates.sortOrder !== undefined) payload.sort_order = updates.sortOrder;
  if (updates.options !== undefined) payload.options = updates.options;
  const { error } = await supabase.from('custom_form_fields').update(payload).eq('id', id);
  if (error) return { success: false, message: error.message };
  return { success: true };
};

export const deleteFormField = async (id) => {
  const { error } = await supabase.from('custom_form_fields').delete().eq('id', id);
  if (error) return { success: false, message: error.message };
  return { success: true };
};

// ---- campuses (each has its own signing location) --------------------------

const toCampus = (row) => ({
  id: row.id,
  name: row.name,
  latitude: row.latitude,
  longitude: row.longitude,
  radiusMeters: row.radius_meters ?? 100,
});

// Any signed-in user can read campuses (students need the list + their location).
export const getCampuses = async () => {
  const { data, error } = await supabase.from('campuses').select('*').order('name');
  if (error) return [];
  return data.map(toCampus);
};

export const getCampusById = async (id) => {
  if (!id) return null;
  const { data, error } = await supabase.from('campuses').select('*').eq('id', id).single();
  if (error || !data) return null;
  return toCampus(data);
};

// Super admin only (RLS).
export const addCampus = async (name) => {
  const clean = (name || '').trim();
  if (!clean) return { success: false, message: 'Enter a campus name' };
  const { error } = await supabase.from('campuses').insert({ name: clean });
  if (error) {
    const msg = error.code === '23505' ? 'That campus already exists' : error.message;
    return { success: false, message: msg };
  }
  return { success: true };
};

// Super admin (any campus) or campus admin (their campus) — enforced by RLS.
export const updateCampus = async (id, updates) => {
  const payload = {};
  if (updates.name !== undefined) payload.name = updates.name;
  if (updates.latitude !== undefined) payload.latitude = updates.latitude;
  if (updates.longitude !== undefined) payload.longitude = updates.longitude;
  if (updates.radiusMeters !== undefined) payload.radius_meters = updates.radiusMeters;
  const { error } = await supabase.from('campuses').update(payload).eq('id', id);
  if (error) return { success: false, message: error.message };
  return { success: true };
};

// Super admin only (RLS).
export const deleteCampus = async (id) => {
  const { error } = await supabase.from('campuses').delete().eq('id', id);
  if (error) return { success: false, message: error.message };
  return { success: true };
};

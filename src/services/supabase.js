// Select Supabase or the PHP/MySQL bridge (local XAMPP or hosted API).
import mysqlClient, { mysqlApiUrl } from './mysqlClient.js';

const useLocalMysql = import.meta.env.VITE_BACKEND === 'mysql';
export const isMysqlBackend = useLocalMysql;

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const isPlaceholder = val =>
  !val ||
  typeof val !== 'string' ||
  val.includes('your-project') ||
  val.includes('your-public-anon-key') ||
  val.includes('placeholder') ||
  val.trim() === '';

// Only initialize Supabase if valid, non-placeholder credentials are provided.
// If not configured, ScholarHub seamlessly runs in offline local demo mode.
export const supabase = useLocalMysql
  ? mysqlClient
  : !isPlaceholder(supabaseUrl) && !isPlaceholder(supabaseKey) && window.supabase?.createClient
    ? window.supabase.createClient(supabaseUrl.trim(), supabaseKey.trim())
    : null;

export const cloudReady = () => {
  if (!supabase) return false;
  try {
    const raw = localStorage.getItem('scholarHubCurrentUser') || sessionStorage.getItem('scholarHubCurrentUser');
    const user = JSON.parse(raw || 'null');
    return Boolean(user?.id);
  } catch {
    return false;
  }
};

// Probe Auth from the page itself so a failed login can distinguish a
// browser-side request block from an Auth/API response. Never return the key.
export const checkSupabaseAuthHealth = async () => {
  if (useLocalMysql) {
    try {
      const response = await fetch(mysqlApiUrl('health'), { cache: 'no-store', credentials: 'include' });
      return { configured: true, reachable: response.ok, status: response.status };
    } catch (error) {
      return { configured: true, reachable: false, status: null, errorName: error?.name || 'Error' };
    }
  }
  if (!supabase || isPlaceholder(supabaseUrl) || isPlaceholder(supabaseKey)) {
    return { configured: false, reachable: false, status: null };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${supabaseUrl.trim()}/auth/v1/health`, {
      headers: { apikey: supabaseKey.trim() },
      signal: controller.signal,
      cache: 'no-store'
    });
    return {
      configured: true,
      reachable: response.status < 500,
      status: response.status
    };
  } catch (error) {
    return {
      configured: true,
      reachable: false,
      status: null,
      errorName: error?.name || 'Error'
    };
  } finally {
    window.clearTimeout(timeout);
  }
};

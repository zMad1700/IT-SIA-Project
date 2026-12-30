// Supabase-shaped client for the local XAMPP/MySQL adapter. It keeps the app's
// existing data calls intact while sending them to the PHP API.
export const mysqlApiBaseUrl = String(import.meta.env.VITE_MYSQL_API_URL || '').trim().replace(/\/+$/, '');
export const mysqlApiUrl = path => `${mysqlApiBaseUrl}/api/${String(path).replace(/^\/+/, '')}`;
const request = async (path, options = {}) => {
  const response = await fetch(mysqlApiUrl(path), {
    credentials: 'include',
    ...options,
    headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...options.headers }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `API request failed (${response.status})`);
  return body;
};

class MysqlQuery {
  constructor(table) {
    this.query = { table, action: 'select', columns: '*', filters: [], order: [], limit: null, payload: null, conflict: null };
    this.one = false;
  }
  select(columns = '*') { this.query.columns = columns; return this; }
  insert(payload) { this.query.action = 'insert'; this.query.payload = payload; return this; }
  upsert(payload, options = {}) { this.query.action = 'upsert'; this.query.payload = payload; this.query.conflict = options.onConflict || null; return this; }
  update(payload) { this.query.action = 'update'; this.query.payload = payload; return this; }
  delete() { this.query.action = 'delete'; return this; }
  eq(column, value) { this.query.filters.push({ op: 'eq', column, value }); return this; }
  neq(column, value) { this.query.filters.push({ op: 'neq', column, value }); return this; }
  in(column, value) { this.query.filters.push({ op: 'in', column, value }); return this; }
  is(column, value) { this.query.filters.push({ op: 'is', column, value }); return this; }
  order(column, options = {}) { this.query.order.push({ column, ascending: options.ascending !== false }); return this; }
  limit(value) { this.query.limit = Number(value); return this; }
  single() { this.one = true; return this; }
  maybeSingle() { this.one = true; return this; }
  async execute() {
    try {
      const data = await request('query', { method: 'POST', body: JSON.stringify({ ...this.query, single: this.one }) });
      return { data: data.data ?? null, error: null, count: data.count ?? null };
    } catch (error) { return { data: null, error: { message: error.message }, count: null }; }
  }
  then(resolve, reject) { return this.execute().then(resolve, reject); }
}

const mysqlClient = {
  from: table => new MysqlQuery(table),
  functions: {
    invoke: async (name, { body = {} } = {}) => {
      try {
        const result = await request(`ai/${encodeURIComponent(name)}`, { method: 'POST', body: JSON.stringify(body) });
        return { data: result.data ?? null, error: null };
      } catch (error) {
        return { data: null, error: { message: error.message } };
      }
    }
  },
  rpc: async (name, args = {}) => {
    try { const result = await request('rpc', { method: 'POST', body: JSON.stringify({ name, args }) }); return { data: result.data ?? null, error: null }; }
    catch (error) { return { data: null, error: { message: error.message } }; }
  },
  auth: {
    getSession: async () => { try { const result = await request('auth/session'); return { data: { session: result.session || null }, error: null }; } catch (error) { return { data: { session: null }, error }; } },
    getUser: async () => { try { const result = await request('auth/session'); return { data: { user: result.session?.user || null }, error: null }; } catch (error) { return { data: { user: null }, error }; } },
    signInWithPassword: async credentials => { try { const result = await request('auth/login', { method: 'POST', body: JSON.stringify(credentials) }); return { data: result, error: null }; } catch (error) { return { data: { session: null }, error: { message: error.message } }; } },
    signUp: async ({ email, password, options = {} }) => { try { const result = await request('auth/register', { method: 'POST', body: JSON.stringify({ email, password, data: options.data || {} }) }); return { data: result, error: null }; } catch (error) { return { data: { user: null, session: null }, error: { message: error.message } }; } },
    signInWithOtp: async ({ email, options = {} }) => ({ error: { message: 'Local XAMPP cannot send invitation email. Use the administrator Add Scholar form and set a temporary password.' } }),
    admin: {
      createUser: async ({ email, password, user_metadata = {} }) => { try { const result = await request('auth/create-user', { method: 'POST', body: JSON.stringify({ email, password, data: user_metadata }) }); return { data: { user: result.user }, error: null }; } catch (error) { return { data: { user: null }, error: { message: error.message } }; } }
    },
    signOut: async () => { try { await request('auth/logout', { method: 'POST', body: '{}' }); return { error: null }; } catch (error) { return { error }; } },
    updateUser: async attributes => { try { const result = await request('auth/update', { method: 'POST', body: JSON.stringify(attributes) }); return { data: result, error: null }; } catch (error) { return { data: null, error: { message: error.message } }; } },
    resetPasswordForEmail: async email => ({ error: { message: `Password recovery email is not configured on local XAMPP. Use the recovery form with your registered phone number for ${email}.` } }),
    resetPasswordByContact: async ({ email, phone, password }) => { try { await request('auth/reset-password', { method: 'POST', body: JSON.stringify({ email, phone, password }) }); return { error: null }; } catch (error) { return { error: { message: error.message } }; } },
    submitRecoveryTicket: async ({ email, phone }) => { try { await request('auth/recovery-ticket', { method: 'POST', body: JSON.stringify({ email, phone }) }); return { error: null }; } catch (error) { return { error: { message: error.message } }; } }
  },
  storage: {
    from: bucket => ({
      upload: async (path, file) => {
        try { const form = new FormData(); form.append('file', file); form.append('bucket', bucket); form.append('path', path); await request('storage/upload', { method: 'POST', body: form }); return { data: { path }, error: null }; }
        catch (error) { return { data: null, error: { message: error.message } }; }
      },
      remove: async paths => { try { await request('storage/remove', { method: 'POST', body: JSON.stringify({ bucket, paths }) }); return { data: paths, error: null }; } catch (error) { return { data: null, error: { message: error.message } }; } },
      createSignedUrl: async path => { try { const result = await request(`storage/link?bucket=${encodeURIComponent(bucket)}&path=${encodeURIComponent(path)}`); return { data: { signedUrl: new URL(result.url, `${mysqlApiBaseUrl || window.location.origin}/`).href }, error: null }; } catch (error) { return { data: null, error: { message: error.message } }; } }
    })
  }
};

export default mysqlClient;

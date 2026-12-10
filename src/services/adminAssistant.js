import { supabase } from './supabase.js';

const extractFunctionError = async error => {
  try {
    const payload = await error?.context?.json?.();
    if (payload?.error) return payload.error;
  } catch {}
  return '';
};

export const askAdminAssistant = async (question, history = []) => {
  if (!supabase) throw new Error('The admin assistant needs the connected backend configuration.');
  const { data, error } = await supabase.functions.invoke('scholarhub-admin-assistant', {
    body: { question, history }
  });
  if (error) {
    const detail = await extractFunctionError(error);
    throw new Error(detail || error.message || 'The admin assistant is unavailable right now.');
  }
  if (data?.error) throw new Error(data.error);
  if (!data?.answer) throw new Error('The assistant did not return an answer. Please try again.');
  return data.answer;
};

import { supabase } from './supabase.js';

const extractFunctionError = async error => {
  try {
    const payload = await error?.context?.json?.();
    if (payload?.error) return payload.error;
  } catch {}
  return '';
};

export const askRegistrationAssistant = async ({ question, issues = [], history = [] }) => {
  if (!supabase) {
    throw new Error('The registration assistant needs the connected Supabase service (.env / Vercel environment variables).');
  }
  const { data, error } = await supabase.functions.invoke('scholarhub-registration-help', {
    body: { question, issues, history }
  });
  if (error) {
    const detail = await extractFunctionError(error);
    throw new Error(detail || 'The registration assistant is unavailable right now. Please deploy the Supabase Edge Function or contact the Help Center.');
  }
  if (data?.error) throw new Error(data.error);
  if (!data?.answer) throw new Error('The assistant could not prepare a reply. Please try again.');
  return data.answer;
};

import { supabase } from './supabase.js';

const extractFunctionError = async error => {
  try {
    const payload = await error?.context?.json?.();
    if (payload?.error) return payload.error;
  } catch {}
  return '';
};

export const askStudentAssistant = async (question, history = []) => {
  if (!supabase) {
    throw new Error('The AI assistant needs a connected Supabase account (.env / Vercel environment variables).');
  }
  const { data, error } = await supabase.functions.invoke('scholarhub-assistant', {
    body: { question, history }
  });
  if (error) {
    const detail = await extractFunctionError(error);
    throw new Error(detail || 'The assistant is unavailable right now. Please deploy the Supabase Edge Function or use the Help Center.');
  }
  if (data?.error) throw new Error(data.error);
  if (!data?.answer) throw new Error('The assistant did not return an answer. Please try again.');
  return data.answer;
};

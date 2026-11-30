import { supabase } from './supabase.js';

export const askRegistrationAssistant = async ({ question, issues = [] }) => {
  if (!supabase) throw new Error('The registration assistant needs the connected Supabase service.');
  const { data, error } = await supabase.functions.invoke('scholarhub-registration-help', {
    body: { question, issues }
  });
  if (error) throw new Error('The registration assistant is unavailable right now. Please try again or contact the Help Center.');
  if (data?.error) throw new Error(data.error);
  if (!data?.answer) throw new Error('The assistant could not prepare a reply. Please try again.');
  return data.answer;
};

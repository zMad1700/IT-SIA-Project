import { supabase } from './supabase.js';

export const askStudentAssistant = async question => {
  if (!supabase) throw new Error('The AI assistant needs a connected ScholarHub account.');
  const { data, error } = await supabase.functions.invoke('scholarhub-assistant', {
    body: { question }
  });
  if (error) throw new Error('The assistant is unavailable right now. Please try again or use Help Center.');
  if (data?.error) throw new Error(data.error);
  if (!data?.answer) throw new Error('The assistant did not return an answer. Please try again.');
  return data.answer;
};

import { supabase } from './supabase.js';
import { buildStudentFallbackReply, invokeAssistantWithFallback } from './assistantFallback.js';

export const askStudentAssistant = (question, history = []) =>
  invokeAssistantWithFallback({
    supabase,
    functionName: 'scholarhub-assistant',
    body: { question, history },
    unavailableMessage: 'The assistant is unavailable right now. Please use the Help Center.',
    buildFallback: () => buildStudentFallbackReply(question)
  });

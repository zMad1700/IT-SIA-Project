import { supabase } from './supabase.js';
import { buildAdminFallbackReply, invokeAssistantWithFallback } from './assistantFallback.js';

export const askAdminAssistant = (question, history = []) =>
  invokeAssistantWithFallback({
    supabase,
    functionName: 'scholarhub-admin-assistant',
    body: { question, history },
    unavailableMessage: 'The admin assistant is unavailable right now.',
    buildFallback: () => buildAdminFallbackReply(question)
  });

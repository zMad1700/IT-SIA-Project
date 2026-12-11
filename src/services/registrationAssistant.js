import { supabase } from './supabase.js';
import { buildRegistrationFallbackReply, invokeAssistantWithFallback } from './assistantFallback.js';

export const askRegistrationAssistant = ({ question, issues = [], history = [] }) =>
  invokeAssistantWithFallback({
    supabase,
    functionName: 'scholarhub-registration-help',
    body: { question, issues, history },
    unavailableMessage: 'The registration assistant is unavailable right now. Please contact the Help Center.',
    buildFallback: () => buildRegistrationFallbackReply({ question, issues })
  });

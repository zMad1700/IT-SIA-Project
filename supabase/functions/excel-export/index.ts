// @ts-nocheck
// Supabase Edge Function: excel-export
// Serverless endpoint to query scholars and stream a formatted Excel (.xlsx) masterlist

declare const Deno: any;

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as XLSX from "https://esm.sh/xlsx";

const DEFAULT_ALLOWED_ORIGINS = [
  "https://it-sia-project.vercel.app",
  "https://it-scholarhub.vercel.app",
  "http://localhost:8080",
  "http://127.0.0.1:8080"
];

const getCorsHeaders = (req: Request) => {
  const configured = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((item: string) => item.trim())
    .filter(Boolean);
  const allowedOrigins = configured.length ? configured : DEFAULT_ALLOWED_ORIGINS;
  const origin = req.headers.get("origin") ?? "";
  const allowOrigin = allowedOrigins.includes(origin) ? origin : allowedOrigins[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Vary": "Origin"
  };
};

serve(async (req: any) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (req.method !== "GET") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const authorization = req.headers.get("authorization");
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!authorization?.startsWith("Bearer ") || !supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      return new Response(JSON.stringify({ error: "Administrator sign-in is required" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const userClient = createClient(supabaseUrl, supabaseAnonKey, { global: { headers: { Authorization: authorization } } });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return new Response(JSON.stringify({ error: "Administrator sign-in is required" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const { data: profile } = await userClient.from("profiles").select("role").eq("id", user.id).single();
    if (profile?.role !== "admin") return new Response(JSON.stringify({ error: "Administrator access is required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const url = new URL(req.url);
    const school = url.searchParams.get("school");
    const scholarType = url.searchParams.get("scholar_type");
    const status = url.searchParams.get("status");

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    let query = supabase
      .from('profiles')
      .select('id, name, first_name, middle_name, last_name, school, course, year_level, scholar_type, requirements_status, scholar_status, email, phone, municipality, barangay, created_at')
      .eq('role', 'user')
      .eq('scholarship_status', 'Scholar');

    if (school && school !== 'all') query = query.eq('school', school);
    if (scholarType && scholarType !== 'all') query = query.eq('scholar_type', scholarType);
    if (status && status !== 'all') query = query.eq('scholar_status', status);

    const { data: scholars, error } = await query.order('last_name', { ascending: true });

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Build worksheet data rows
    const exportRows = (scholars || []).map((s, idx) => ({
      "No.": idx + 1,
      "Last Name": s.last_name || '',
      "First Name": s.first_name || '',
      "M.I.": s.middle_name ? s.middle_name[0] + '.' : '',
      "School": s.school || '',
      "Course": s.course || '',
      "Year Level": s.year_level || '',
      "Scholar Type": s.scholar_type || 'Old scholar',
      "Requirements": s.requirements_status || 'Complete',
      "Grant Status": s.scholar_status || 'Active',
      "Email Address": s.email || '',
      "Contact Number": s.phone || '',
      "Barangay": s.barangay || '',
      "Municipality": s.municipality || '',
      "Registered Date": s.created_at ? new Date(s.created_at).toISOString().slice(0, 10) : ''
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportRows);

    // Set column widths
    worksheet['!cols'] = [
      { wch: 6 },  // No.
      { wch: 18 }, // Last Name
      { wch: 20 }, // First Name
      { wch: 8 },  // M.I.
      { wch: 26 }, // School
      { wch: 28 }, // Course
      { wch: 14 }, // Year
      { wch: 15 }, // Scholar Type
      { wch: 14 }, // Requirements
      { wch: 14 }, // Grant Status
      { wch: 30 }, // Email
      { wch: 16 }, // Contact
      { wch: 20 }, // Barangay
      { wch: 18 }, // Municipality
      { wch: 14 }  // Registered Date
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Scholars Masterlist");

    const excelBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    const nowStr = new Date().toISOString().slice(0, 10);
    const filename = `scholarhub_masterlist_${nowStr}.xlsx`;

    return new Response(excelBuffer, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`
      }
    });

  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Failed to generate Excel export" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});

import { createClient } from '@supabase/supabase-js';

const bayarUrl =
  import.meta.env.VITE_BAYAR_SUPABASE_URL || 'https://prvcdssnuuubaitwecki.supabase.co';
const bayarAnonKey =
  import.meta.env.VITE_BAYAR_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBydmNkc3NudXV1YmFpdHdlY2tpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1ODA3OTUsImV4cCI6MjA5MTE1Njc5NX0.yrJQuonwT3WWjpVhvDlQEsOybnAs83HwoAnuBvcQrf4';

export const bayarSupabase = createClient(bayarUrl, bayarAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

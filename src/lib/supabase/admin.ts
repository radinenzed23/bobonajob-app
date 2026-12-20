import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env, serverEnv } from "@/lib/env";

// Full-access client for trusted server code only (webhooks, invites).
// Never import this from a Client Component.
export function createAdminClient() {
  const key = serverEnv().supabaseServiceKey;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createClient(env.supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

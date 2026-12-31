
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const rawSecretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !rawSecretKey) {
    throw new Error("Supabase server environment variables are missing.");
  }

  // Remove accidental whitespace or line breaks from the key.
  const serviceRoleKey = rawSecretKey.replace(/\s/g, "");

  if (!serviceRoleKey) {
    throw new Error("Supabase secret key is empty.");
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

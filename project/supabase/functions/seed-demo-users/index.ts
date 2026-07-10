import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const demoUsers = [
      { email: "parent@demo.com", password: "demo123", fullName: "Amina Bensalem", role: "parent", phone: "0555 123 456" },
      { email: "teacher@demo.com", password: "demo123", fullName: "Mohammed Zerrouk", role: "teacher", phone: "0661 789 012" },
      { email: "admin@demo.com", password: "demo123", fullName: "Fatima Hadj", role: "admin", phone: "0770 345 678" },
    ];

    const results = [];

    for (const user of demoUsers) {
      // Check if user already exists
      const { data: existing } = await adminClient.auth.admin.listUsers();
      const found = existing.users.find(u => u.email === user.email);

      let userId: string;

      if (found) {
        userId = found.id;
        results.push({ email: user.email, status: "already_exists", id: userId });
      } else {
        const { data, error } = await adminClient.auth.admin.createUser({
          email: user.email,
          password: user.password,
          email_confirm: true,
          user_metadata: { full_name: user.fullName, role: user.role },
        });

        if (error) {
          results.push({ email: user.email, status: "error", error: error.message });
          continue;
        }

        userId = data.user.id;
        results.push({ email: user.email, status: "created", id: userId });
      }

      // Upsert profile
      const { error: profileError } = await adminClient
        .from("profiles")
        .upsert({
          id: userId,
          full_name: user.fullName,
          role: user.role,
          phone: user.phone,
        }, { onConflict: "id" });

      if (profileError) {
        results.push({ email: user.email, status: "profile_error", error: profileError.message });
      }
    }

    return new Response(JSON.stringify({ success: true, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

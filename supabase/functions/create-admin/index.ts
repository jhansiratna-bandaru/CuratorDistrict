import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const email = "jillakala@gmail.com";
  const password = "Nityasiri@2018";

  // Check if user already exists
  const { data: existingUsers } = await supabase.auth.admin.listUsers();
  const existing = existingUsers?.users?.find((u) => u.email === email);

  if (existing) {
    // Ensure admin role
    const { data: roleExists } = await supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", existing.id)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleExists) {
      await supabase.from("user_roles").insert({ user_id: existing.id, role: "admin" });
    }
    return new Response(JSON.stringify({ message: "Admin already exists", userId: existing.id }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  // Create user
  const { data: newUser, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 400 });
  }

  // Add admin role
  await supabase.from("user_roles").upsert({ user_id: newUser.user.id, role: "admin" });

  return new Response(JSON.stringify({ message: "Admin created", userId: newUser.user.id }), {
    headers: { "Content-Type": "application/json" },
  });
});

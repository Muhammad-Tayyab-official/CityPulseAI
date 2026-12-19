// Admin-only staff account management (create / list / delete / set-password).
// Needs the default Supabase function secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const STAFF = ["field_inspector", "maintenance_worker"];
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await caller.auth.getUser();
    if (!user) return json({ error: "Please sign in." }, 401);
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (me?.role !== "city_admin") return json({ error: "Only a city administrator can manage staff accounts." }, 403);

    const body = await req.json();
    const action = String(body.action ?? "");

    if (action === "list") {
      const { data: rows, error } = await admin.from("profiles").select("id,full_name,role,department_id").in("role", STAFF).order("full_name");
      if (error) return json({ error: error.message }, 500);
      const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
      const emails = new Map((users?.users ?? []).map((u) => [u.id, u.email ?? null]));
      return json({ staff: (rows ?? []).map((r) => ({ ...r, email: emails.get(r.id) ?? null })) });
    }

    if (action === "create") {
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      const fullName = String(body.full_name ?? "").trim();
      const role = String(body.role ?? "");
      if (!STAFF.includes(role)) return json({ error: "Role must be Inspector or Field Crew." }, 400);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
      if (password.length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
      if (!fullName) return json({ error: "Full name is required." }, 400);
      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { full_name: fullName },
      });
      if (error || !data.user) return json({ error: error?.message ?? "Could not create the user." }, 400);
      const { error: pErr } = await admin.from("profiles").upsert(
        { id: data.user.id, full_name: fullName, role, department_id: body.department_id || null },
        { onConflict: "id" },
      );
      if (pErr) {
        await admin.auth.admin.deleteUser(data.user.id);
        return json({ error: pErr.message }, 500);
      }
      return json({ id: data.user.id });
    }

    const id = String(body.id ?? "");
    const { data: target } = await admin.from("profiles").select("role").eq("id", id).maybeSingle();
    if (!target || !STAFF.includes(target.role)) return json({ error: "Only Inspector and Field Crew accounts can be changed here." }, 400);

    if (action === "set-password") {
      const password = String(body.password ?? "");
      if (password.length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      return error ? json({ error: error.message }, 400) : json({ ok: true });
    }

    if (action === "delete") {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (!error) return json({ deleted: true });
      // The account has inspections, assignments or updates that must stay for the audit trail.
      // Keep the history, remove staff access and block sign-in.
      await admin.from("profiles").update({ role: "citizen", department_id: null }).eq("id", id);
      const { error: banErr } = await admin.auth.admin.updateUserById(id, { ban_duration: "876000h" });
      if (banErr) return json({ error: banErr.message }, 500);
      return json({ deleted: false, deactivated: true });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Unexpected error." }, 500);
  }
});

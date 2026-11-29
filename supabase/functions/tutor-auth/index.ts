import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const normalizeUsername = (value: string) => value.trim().toLowerCase();
const internalEmail = (username: string) => `${username}@users.fni.invalid`;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !serviceKey || !anonKey) return json({ error: "Authentication service is not configured." }, 500);

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const auth = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });

  try {
    const body = await req.json();
    const action = String(body.action || "");

    // This directory deliberately returns only public cell labels and tutor display names.
    if (action === "directory") {
      const cellId = String(body.cellId || "").trim();
      if (!cellId) {
        const { data, error } = await admin.from("cells")
          .select("id,name").eq("is_active", true).eq("is_archived", false).order("name");
        if (error) throw error;
        return json({ cells: data || [] });
      }
      const { data: cell, error: cellError } = await admin.from("cells")
        .select("id").eq("id", cellId).eq("is_active", true).eq("is_archived", false).maybeSingle();
      if (cellError) throw cellError;
      if (!cell) return json({ tutors: [] });
      const { data, error } = await admin.from("profiles")
        .select("full_name").eq("cell_id", cellId).eq("role", "tutor")
        .eq("is_active", true).order("full_name");
      if (error) throw error;
      return json({ tutors: data || [] });
    }

    const password = String(body.password || "");
    if (password.length < 6 || password.length > 128) {
      return json({ error: "Password must be between 6 and 128 characters." }, 400);
    }

    if (action === "register") {
      let rawFullName = String(body.fullName || "").trim();
      if (rawFullName.includes('@')) rawFullName = rawFullName.split('@')[0];
      rawFullName = rawFullName.replace(/\.(com|org|net|edu|gov|co|io|xyz|info|biz|me|online|live)\b/gi, '').replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
      const fullName = rawFullName;
      const cellId = String(body.cellId || "").trim();
      const recoveryEmail = String(body.recoveryEmail || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail) || recoveryEmail.length > 254) {
        return json({ error: "Enter a valid email address for password recovery." }, 400);
      }
      if (!fullName || fullName.length > 120 || !cellId) {
        return json({ error: "Select an official cell and enter your full name." }, 400);
      }

      // A recovery address must belong to only one FNI profile, including pending
      // verification addresses, to prevent a reset link targeting another account.
      const { data: emailMatches, error: emailLookupError } = await admin.from("profiles")
        .select("id").ilike("email", recoveryEmail).limit(1);
      if (emailLookupError) throw emailLookupError;
      if (emailMatches?.length) return json({ error: "That email address is already linked to an FNI account. Use another address or contact FNI support." }, 409);

      const { data: cell, error: cellError } = await admin.from("cells")
        .select("id,name").eq("id", cellId).eq("is_active", true).eq("is_archived", false).maybeSingle();
      if (cellError) throw cellError;
      if (!cell) return json({ error: "That cell is not available for registration. Select an active cell from the list." }, 404);

      const { data: existing, error: duplicateError } = await admin.from("profiles")
        .select("id").eq("cell_id", cellId).eq("role", "tutor").eq("is_active", true)
        .ilike("full_name", fullName).limit(1);
      if (duplicateError) throw duplicateError;
      if (existing?.length) return json({ error: "A tutor with that name is already registered under this cell. Please contact the administrator." }, 409);

      // Automatically generate username from full name as requested, stripping .com and web extensions
      let rawBase = String(body.username || fullName).toLowerCase().trim();
      if (rawBase.includes('@')) rawBase = rawBase.split('@')[0];
      rawBase = rawBase.replace(/\.(com|org|net|edu|gov|co|io|xyz|info|biz|me|online|live)\b/gi, '');
      rawBase = rawBase.replace(/[^a-z0-9]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
      rawBase = rawBase.replace(/_(com|org|net|edu|gov|co|io)$/gi, '');
      const baseUsername = rawBase || `t${Date.now()}`;
      let username = baseUsername;

      // Ensure username uniqueness
      const { data: existingUsernames } = await admin.from("profiles")
        .select("username")
        .ilike("username", `${baseUsername}%`);

      if (existingUsernames && existingUsernames.length > 0) {
        const set = new Set(existingUsernames.map(u => String(u.username || "").toLowerCase()));
        if (set.has(username)) {
          let suffix = 2;
          while (set.has(`${baseUsername}_${suffix}`) || set.has(`${baseUsername}${suffix}`)) {
            suffix++;
          }
          username = `${baseUsername}_${suffix}`;
        }
      }

      const email = internalEmail(username);
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email, email_confirm: true, password,
        user_metadata: { full_name: fullName, cell_id: cellId, cell_name: cell.name, username, role: "tutor" },
      });
      if (createError || !created.user) {
        console.error("Tutor account creation failed:", createError);
        return json({ error: "Could not create the account. Please try again." }, 400);
      }

      const userId = created.user.id;
      const { error: profileError } = await admin.from("profiles").upsert({
        id: userId, supabase_user_id: userId, email: recoveryEmail, username,
        full_name: fullName, cell_id: cellId, cell_name: cell.name,
        role: "tutor", is_active: true, is_onboarded: true,
        must_change_password: false, auth_provider: "credentials",
      }, { onConflict: "id" });

      if (profileError) {
        await admin.auth.admin.deleteUser(userId);
        console.error("Tutor profile upsert failed:", profileError);
        if (profileError.code === "23505") return json({ error: "A tutor with that name is already registered under this cell." }, 409);
        return json({ error: "Your profile could not be created. Please try again." }, 500);
      }

      const { data: signedIn, error: signInError } = await auth.auth.signInWithPassword({ email, password });
      if (signInError || !signedIn.session || !signedIn.user) {
        await admin.from("profiles").delete().eq("id", userId);
        await admin.auth.admin.deleteUser(userId);
        console.error("New tutor automatic sign-in failed:", signInError);
        return json({ error: "Account creation succeeded, but automatic sign-in failed. Please try logging in." }, 503);
      }
      return json({ user: signedIn.user, session: signedIn.session, cell: { id: cell.id, name: cell.name } });
    }

    if (action === "admin-login") {
      const identifier = normalizeUsername(String(body.username || body.identifier || ""));
      if (!identifier || identifier.length > 254) {
        return json({ error: "Enter your administrator username and password." }, 400);
      }

      let lookup = admin.from("profiles").select("id,supabase_user_id,email,is_active,role,username");
      lookup = identifier.includes("@") ? lookup.eq("email", identifier) : lookup.eq("username", identifier);
      const { data: profile, error: profileError } = await lookup.maybeSingle();
      if (profileError) return json({ error: "Could not verify this administrator account. Please try again." }, 500);
      if (!profile || profile.is_active === false || !["admin", "super_admin", "national_admin"].includes(profile.role)) {
        return json({ error: "Invalid administrator username or password." }, 401);
      }

      const email = String(profile.email || "").trim().toLowerCase();
      if (!email) return json({ error: "This administrator account has no sign-in email configured. Contact FNI support." }, 403);
      const { data: signedIn, error: signInError } = await auth.auth.signInWithPassword({ email, password });
      if (signInError || !signedIn.session || !signedIn.user || signedIn.user.id !== String(profile.supabase_user_id || profile.id)) {
        return json({ error: "Invalid administrator username or password." }, 401);
      }
      return json({ user: signedIn.user, session: signedIn.session });
    }

    if (action === "login") {
      const cellId = String(body.cellId || "").trim();
      const rawName = String(body.fullName || body.username || "").trim().replace(/\s+/g, " ");
      if (!cellId || !rawName || rawName.length > 120) {
        return json({ error: "Select your cell, enter your registered name or username, and enter your password." }, 400);
      }
      const cleanHandle = rawName.replace(/^@/, "").toLowerCase();
      const { data: matches, error: profileError } = await admin.from("profiles")
        .select("id,supabase_user_id,username,is_active,role,cell_id,full_name")
        .eq("cell_id", cellId).eq("role", "tutor").eq("is_active", true)
        .or(`full_name.ilike."${rawName}",username.ilike."${cleanHandle}"`);
      if (profileError) throw profileError;
      if (!matches?.length) return json({ error: "That name or username is not registered under the selected cell." }, 401);
      if (matches.length > 1) return json({ error: "More than one tutor has that name in this cell. Contact the administrator to distinguish the accounts." }, 409);

      const profile = matches[0];
      const username = String(profile.username || "");
      if (!username) return json({ error: "This tutor account needs to be updated before it can sign in. Contact the administrator." }, 403);
      const { data: authUserData, error: authUserError } = await admin.auth.admin.getUserById(String(profile.supabase_user_id || profile.id));
      if (authUserError || !authUserData?.user?.email) return json({ error: "Could not verify this tutor account. Please try again." }, 500);
      const { data: signedIn, error: signInError } = await auth.auth.signInWithPassword({ email: authUserData.user.email, password });
      if (signInError || !signedIn.session || !signedIn.user || signedIn.user.id !== String(profile.supabase_user_id || profile.id)) {
        return json({ error: "Incorrect password. Please try again." }, 401);
      }
      return json({ user: signedIn.user, session: signedIn.session });
    }

    return json({ error: "Unsupported authentication action." }, 400);
  } catch (error) {
    console.error("Tutor authentication error:", error);
    return json({ error: "Authentication could not be completed. Please try again." }, 500);
  }
});

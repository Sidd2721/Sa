import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildCorsHeaders, denoEnvObject } from '../_shared/cors.ts';
import { reportFunctionError } from '../_shared/errorReport.ts';
import { generateTemporaryPassword } from '../_shared/tempPassword.ts';

type CreateAccountBody = {
  action: 'create';
  email: string;
  centerId: string;
  batchId: string;
  role?: 'devotee' | 'in_charge' | 'admin';
  fullName?: string;
};

type ResetPasswordBody = {
  action: 'reset_password';
  userId: string;
};

type RequestBody = CreateAccountBody | ResetPasswordBody;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function istToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function isMinorOnDate(birthDate: string | null | undefined, today: string): boolean {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return false;
  const birthYear = Number(birthDate.slice(0, 4));
  const todayYear = Number(today.slice(0, 4));
  let age = todayYear - birthYear;
  if (today.slice(5, 10) < birthDate.slice(5, 10)) {
    age -= 1;
  }
  return age < 18;
}

Deno.serve(async (request) => {
  const cors = buildCorsHeaders(request, denoEnvObject());
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors.headers });

  if (!cors.allowed) {
    return json({ error: 'Origin is not allowed.' }, 403);
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors.headers });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Please sign in first.' }, 401);

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRole = Deno.env.get('SUPABASE_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceRole) {
    return json({ error: 'Account provisioning service is temporarily unavailable.' }, 500);
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerAuth, error: callerErr } = await userClient.auth.getUser();
  if (callerErr || !callerAuth.user) return json({ error: 'Please sign in first.' }, 401);

  const staffCtx = await userClient.rpc('current_staff_context');
  if (staffCtx.error || !staffCtx.data) {
    return json({ error: 'Staff sign-in with two-factor authentication (TOTP) is required.' }, 403);
  }
  const staff = staffCtx.data as { role: 'admin' | 'in_charge'; center_id: string | null };

  let body: RequestBody;
  try {
    body = await request.json() as RequestBody;
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }
  if (!body || typeof body !== 'object') return json({ error: 'Invalid request body.' }, 400);

  const admin = createClient(url, serviceRole, { auth: { persistSession: false, autoRefreshToken: false } });
  const today = istToday();

  if (body.action === 'create') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const centerId = typeof body.centerId === 'string' ? body.centerId.trim() : '';
    const batchId = typeof body.batchId === 'string' ? body.batchId.trim() : '';
    const role = body.role ?? 'devotee';
    const rawName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const fullName = rawName ? rawName.slice(0, 80) : 'New devotee';

    if (!email || email.length > 320 || !EMAIL_RE.test(email)) {
      return json({ error: 'Enter a valid email address.' }, 400);
    }
    if (!UUID_RE.test(centerId) || !UUID_RE.test(batchId)) {
      return json({ error: 'Select a valid center and batch.' }, 400);
    }
    if (role !== 'devotee' && role !== 'in_charge' && role !== 'admin') {
      return json({ error: 'Unsupported account role.' }, 400);
    }
    if (rawName && (rawName.length < 2 || rawName.length > 80)) {
      return json({ error: 'Full name must be between 2 and 80 characters.' }, 400);
    }
    if (staff.role === 'in_charge' && (role !== 'devotee' || centerId !== staff.center_id)) {
      return json({ error: 'Center in-charges can only create devotee accounts in their own center.' }, 403);
    }

    const batchCheck = await admin
      .from('batches')
      .select('id,center_id')
      .eq('id', batchId)
      .eq('center_id', centerId)
      .maybeSingle();
    if (batchCheck.error || !batchCheck.data) {
      return json({ error: 'The selected batch does not belong to that center.' }, 400);
    }

    const existingProfile = await admin
      .from('profiles')
      .select('user_id,status,center_id,birth_date,joined_on')
      .eq('email', email)
      .maybeSingle();
    if (existingProfile.error) {
      await reportFunctionError('create-account', existingProfile.error.message, { step: 'lookup_existing_profile' });
      return json({ error: 'Unable to check existing account right now.' }, 500);
    }
    if (existingProfile.data?.user_id) {
      const existing = existingProfile.data as {
        user_id: string;
        status: string;
        center_id: string | null;
        birth_date: string | null;
        joined_on: string | null;
      };
      if (existing.status !== 'pending' || existing.center_id !== null) {
        return json({ error: 'An account with this email already exists. Use Reset temporary password instead.' }, 409);
      }

      if (isMinorOnDate(existing.birth_date, today)) {
        const guardianConsent = await admin
          .from('consents')
          .select('user_id')
          .eq('user_id', existing.user_id)
          .eq('kind', 'guardian')
          .not('confirmed_at', 'is', null)
          .maybeSingle();
        if (guardianConsent.error) {
          await reportFunctionError('create-account', guardianConsent.error.message, { step: 'guardian_check' });
          return json({ error: 'Unable to verify guardian confirmation right now.' }, 500);
        }
        if (!guardianConsent.data) {
          return json(
            {
              error:
                'Guardian confirmation is required before activating an under-18 account. Use Pending approvals -> Confirm guardian.',
            },
            400,
          );
        }
      }

      const staffRole = role === 'devotee' ? null : role;
      const expiresAt = new Date(Date.now() + 14 * 86_400_000).toISOString();
      const inviteRes = await admin.from('invitations').upsert(
        {
          email,
          center_id: centerId,
          batch_id: batchId,
          role: staffRole,
          invite_role: role,
          invited_by: callerAuth.user.id,
          expires_at: expiresAt,
          accepted_at: new Date().toISOString(),
        },
        { onConflict: 'email' },
      );
      if (inviteRes.error) {
        await reportFunctionError('create-account', inviteRes.error.message, { step: 'activate_invitations' });
        return json({ error: 'Unable to record invitation for this account.' }, 500);
      }

      const profileRes = await admin
        .from('profiles')
        .update({
          center_id: centerId,
          batch_id: batchId,
          status: 'active',
          joined_on: existing.joined_on ?? today,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', existing.user_id);
      if (profileRes.error) {
        await reportFunctionError('create-account', profileRes.error.message, { step: 'activate_profile' });
        return json({ error: 'Unable to activate existing pending account.' }, 500);
      }

      const existingAssign = await admin
        .from('devotee_assignments')
        .select('id')
        .eq('user_id', existing.user_id)
        .limit(1)
        .maybeSingle();
      if (!existingAssign.data) {
        const assignRes = await admin.from('devotee_assignments').insert({
          user_id: existing.user_id,
          from_date: existing.joined_on ?? today,
          center_id: centerId,
          batch_id: batchId,
        });
        if (assignRes.error) {
          await reportFunctionError('create-account', assignRes.error.message, { step: 'activate_assignment' });
          return json({ error: 'Account activated, but failed to create initial batch assignment.' }, 500);
        }
      }

      if (staffRole) {
        const staffRes = await admin.from('staff_members').upsert(
          {
            user_id: existing.user_id,
            role: staffRole,
            center_id: staffRole === 'in_charge' ? centerId : null,
          },
          { onConflict: 'user_id' },
        );
        if (staffRes.error) {
          await reportFunctionError('create-account', staffRes.error.message, { step: 'activate_staff_members' });
          return json({ error: 'Account activated, but failed to assign staff role.' }, 500);
        }
      }

      await admin.from('audit_log').insert({
        actor_id: callerAuth.user.id,
        action: 'staff_create_account',
        target_user_id: existing.user_id,
        detail: { center_id: centerId, batch_id: batchId, role, activated_existing: true },
      });

      return json({
        ok: true,
        activatedExisting: true,
        userId: existing.user_id,
        email,
      });
    }

    const temporaryPassword = generateTemporaryPassword(16);
    const createdAuth = await admin.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createdAuth.error || !createdAuth.data.user) {
      const msg = createdAuth.error?.message ?? 'Unable to create auth account.';
      if (/already/i.test(msg)) {
        return json({ error: 'An account with this email already exists.' }, 409);
      }
      await reportFunctionError('create-account', msg, { action: 'create' });
      return json({ error: 'Unable to create account right now. Please try again.' }, 500);
    }

    const userId = createdAuth.data.user.id;
    const rollbackAuthUser = async () => {
      try {
        await admin.auth.admin.deleteUser(userId);
      } catch {
        // Best-effort cleanup so failed steps do not leave an orphaned auth user.
      }
    };
    const staffRole = role === 'devotee' ? null : role;
    const expiresAt = new Date(Date.now() + 14 * 86_400_000).toISOString();

    const inviteRes = await admin.from('invitations').upsert(
      {
        email,
        center_id: centerId,
        batch_id: batchId,
        role: staffRole,
        invite_role: role,
        invited_by: callerAuth.user.id,
        expires_at: expiresAt,
        accepted_at: new Date().toISOString(),
      },
      { onConflict: 'email' },
    );
    if (inviteRes.error) {
      await rollbackAuthUser();
      await reportFunctionError('create-account', inviteRes.error.message, { step: 'invitations' });
      return json({ error: 'Unable to record invitation for the new account.' }, 500);
    }

    const profileRes = await admin.from('profiles').upsert(
      {
        user_id: userId,
        email,
        full_name: fullName,
        status: 'active',
        center_id: centerId,
        batch_id: batchId,
        joined_on: today,
        must_change_password: true,
      },
      { onConflict: 'user_id' },
    );
    if (profileRes.error) {
      await admin.from('invitations').delete().eq('email', email);
      await rollbackAuthUser();
      await reportFunctionError('create-account', profileRes.error.message, { step: 'profiles' });
      return json({ error: 'Unable to save profile for the new account.' }, 500);
    }

    if (staffRole) {
      const staffRes = await admin.from('staff_members').upsert(
        {
          user_id: userId,
          role: staffRole,
          center_id: staffRole === 'in_charge' ? centerId : null,
        },
        { onConflict: 'user_id' },
      );
      if (staffRes.error) {
        await admin.from('profiles').delete().eq('user_id', userId);
        await admin.from('invitations').delete().eq('email', email);
        await rollbackAuthUser();
        await reportFunctionError('create-account', staffRes.error.message, { step: 'staff_members' });
        return json({ error: 'Unable to assign staff role.' }, 500);
      }
    }

    const existingAssign = await admin
      .from('devotee_assignments')
      .select('id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();
    if (!existingAssign.data) {
      const assignRes = await admin.from('devotee_assignments').insert({
        user_id: userId,
        from_date: today,
        center_id: centerId,
        batch_id: batchId,
      });
      if (assignRes.error) {
        if (staffRole) await admin.from('staff_members').delete().eq('user_id', userId);
        await admin.from('profiles').delete().eq('user_id', userId);
        await admin.from('invitations').delete().eq('email', email);
        await rollbackAuthUser();
        await reportFunctionError('create-account', assignRes.error.message, { step: 'devotee_assignments' });
        return json({ error: 'Unable to create initial batch assignment.' }, 500);
      }
    }

    await admin.from('audit_log').insert({
      actor_id: callerAuth.user.id,
      action: 'staff_create_account',
      target_user_id: userId,
      detail: { center_id: centerId, batch_id: batchId, role },
    });

    return json({
      ok: true,
      userId,
      email,
      temporaryPassword,
      mustChangePassword: true,
    });
  }

  if (body.action === 'reset_password') {
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    if (!UUID_RE.test(userId)) {
      return json({ error: 'Select a valid devotee account.' }, 400);
    }
    if (userId === callerAuth.user.id) {
      return json({ error: 'Use Settings to change your own password.' }, 400);
    }

    const targetRes = await admin
      .from('profiles')
      .select('user_id,email,center_id,status')
      .eq('user_id', userId)
      .maybeSingle();
    if (targetRes.error || !targetRes.data) {
      return json({ error: 'Account not found.' }, 404);
    }
    const target = targetRes.data as { user_id: string; email: string; center_id: string | null; status: string };

    if (staff.role === 'in_charge') {
      if (target.center_id !== staff.center_id) {
        return json({ error: 'You do not have permission for devotees in another center.' }, 403);
      }
      const targetStaff = await admin
        .from('staff_members')
        .select('role')
        .eq('user_id', userId)
        .maybeSingle();
      if (targetStaff.data) {
        return json({ error: 'Only admins can reset passwords for staff members.' }, 403);
      }
    }

    const temporaryPassword = generateTemporaryPassword(16);
    const updatedAuth = await admin.auth.admin.updateUserById(userId, {
      password: temporaryPassword,
    });
    if (updatedAuth.error) {
      await reportFunctionError('create-account', updatedAuth.error.message, { action: 'reset_password' });
      return json({ error: 'Unable to reset temporary password right now.' }, 500);
    }

    const profUpdate = await admin
      .from('profiles')
      .update({ must_change_password: true, updated_at: new Date().toISOString() })
      .eq('user_id', userId);
    if (profUpdate.error) {
      await reportFunctionError('create-account', profUpdate.error.message, { action: 'reset_password_profile' });
      return json({ error: 'Temporary password set, but failed to flag required password change.' }, 500);
    }

    await admin.from('audit_log').insert({
      actor_id: callerAuth.user.id,
      action: 'staff_reset_temp_password',
      target_user_id: userId,
      detail: { center_id: target.center_id },
    });

    return json({
      ok: true,
      userId,
      email: target.email,
      temporaryPassword,
      mustChangePassword: true,
    });
  }

  return json({ error: 'Unsupported action.' }, 400);
});

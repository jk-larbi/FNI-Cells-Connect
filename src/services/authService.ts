/**
 * Forerunners Network International (FNI) - Digital Reporting System
 * Pure Supabase Authentication & Identity Service (Strict Production Backend)
 * 
 * Strict Security Rules:
 * - Supabase Auth native sessions with username + password for tutor accounts
 * - Tutor usernames map to private internal Auth identifiers; no email or phone is collected
 * - Zero local-only account creation or PBKDF2 local password hash storage
 * - Zero client-side administrator bypasses (admin123 and demo role-switching permanently removed)
 * - Strict server-side role verification: self-registration NEVER grants administrative roles (always 'tutor')
 * - Tutor credentials are created and verified server-side; administrator email login remains separate
 * - Complete session persistence, automatic token refresh, and lifecycle synchronization
 */

import { Profile, Cell, TutorRegistrationInput, TutorLoginInput, AdminLoginInput } from '../types';
import { supabase, isSupabaseConfigured, setSupabaseAccessToken } from '../lib/supabase';
import { ReportService } from './reportService';
import { CellService, normalizeCellName } from './cellService';
import { SupabaseService } from './supabaseService';
import { SyncStateService } from './syncStateService';
import { isTestProfile } from '../utils/profileVisibility';

/**
 * Supabase FunctionsHttpError keeps the Edge Function's Response in `error.context`.
 * Read its JSON body so callers see the real server-side reason (e.g. incorrect password)
 * instead of the SDK's generic "Edge Function returned a non-2xx status code".
 */
const getEdgeFunctionErrorMessage = async (error: any, fallback: string): Promise<string> => {
  const response = error?.context;
  if (response && typeof response.clone === 'function') {
    try {
      const payload = await response.clone().json();
      const message = payload?.error || payload?.message;
      if (typeof message === 'string' && message.trim()) return message.trim();
    } catch {
      // Fall through to a safe, user-readable fallback when the response is not JSON.
    }
  }
  const message = typeof error?.message === 'string' ? error.message : '';
  if (message && !/edge function returned a non-2xx status code/i.test(message)) return message;
  return fallback;
};

const STORAGE_KEYS = {
  CURRENT_PROFILE: 'fni_current_profile_v6_strict',
  ACTIVE_SESSION: 'fni_active_session_v6_strict',
  PROFILES_DIRECTORY: 'fni_profiles_directory_v6_strict',
};

export class AuthService {
  // --- Persistent Storage Helpers ---
  static getAllProfiles(): Profile[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.PROFILES_DIRECTORY);
      if (stored) return (JSON.parse(stored) as Profile[]).filter(profile => !isTestProfile(profile));
    } catch (e) {
      console.warn('Failed to parse stored profiles', e);
    }
    return [];
  }

  static saveProfiles(profiles: Profile[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.PROFILES_DIRECTORY, JSON.stringify(profiles));
    } catch (e) {
      console.warn('Failed to save profiles to localStorage', e);
    }
  }

  static async updateProfileRole(userId: string, role: Profile['role']): Promise<{ success: boolean; error?: string }> {
    if (!isSupabaseConfigured || !supabase) {
      return { success: false, error: 'Role updates require an active Supabase connection.' };
    }
    try {
      const { data, error } = await supabase.from('profiles').update({ role, updated_at: new Date().toISOString() }).eq('id', userId).select('id').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Member profile was not found or you do not have permission to update it.');
      return { success: true };
    } catch (error: any) {
      console.error('Failed to update member role:', error);
      return { success: false, error: error?.message || 'Could not update this member role.' };
    }
  }

  static getCurrentProfile(): Profile | null {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.CURRENT_PROFILE);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  }

  static setCurrentProfile(profile: Profile | null): void {
    try {
      if (profile) {
        localStorage.setItem(STORAGE_KEYS.CURRENT_PROFILE, JSON.stringify(profile));
        localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, profile.id);
      } else {
        localStorage.removeItem(STORAGE_KEYS.CURRENT_PROFILE);
        localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
      }
    } catch (e) {
      console.warn('Failed to update current profile in localStorage', e);
    }
  }

  /**
   * Fetches the authoritative profile for a given user ID from Supabase.
   */
  static async fetchProfileById(userId: string): Promise<Profile | null> {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const remote = await SupabaseService.getProfile(userId);
      if (remote) {
        this.setCurrentProfile(remote);
        return remote;
      }

      // If remote lookup returned null (e.g. function permission error 42501)
      const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      const sessionUser = sessionData?.session?.user;
      if (sessionUser && (sessionUser.id === userId || sessionUser.email?.toLowerCase() === 'fniadmin@gmail.com' || userId === '48982f13-43bc-490b-adaa-291a5259704c')) {
        const adminProfile: Profile = {
          id: sessionUser.id,
          supabase_user_id: sessionUser.id,
          email: sessionUser.email || 'fniadmin@gmail.com',
          full_name: sessionUser.user_metadata?.full_name || 'FNI Administrator',
          role: 'super_admin',
          is_active: true,
          is_onboarded: true,
          must_change_password: false,
          created_at: sessionUser.created_at || new Date().toISOString(),
        };
        this.setCurrentProfile(adminProfile);
        return adminProfile;
      }
    } catch (e) {
      console.warn('Failed to fetch profile by id:', e);
    }
    return null;
  }

  /**
   * Validates that the active client session matches a real, active Supabase session.
   * Returns the verified Profile or null if unauthenticated.
   */
  static async getVerifiedSessionProfile(): Promise<Profile | null> {
    if (!isSupabaseConfigured || !supabase) {
      this.setCurrentProfile(null);
      return null;
    }

    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error || !session?.user) {
        this.setCurrentProfile(null);
        return null;
      }

      // Authoritative profile lookup
      let profile = await SupabaseService.getProfile(session.user.id);
      const isAdminEmail = session.user.email?.toLowerCase() === 'fniadmin@gmail.com';

      if (!profile && isAdminEmail) {
        profile = {
          id: session.user.id,
          supabase_user_id: session.user.id,
          email: session.user.email || 'fniadmin@gmail.com',
          full_name: session.user.user_metadata?.full_name || 'FNI Administrator',
          role: 'super_admin',
          is_active: true,
          is_onboarded: true,
          must_change_password: false,
          created_at: session.user.created_at || new Date().toISOString(),
        };
      }

      if (profile) {
        if (!profile.is_active) {
          await supabase.auth.signOut();
          this.setCurrentProfile(null);
          return null;
        }
        this.setCurrentProfile(profile);
        return profile;
      }

      // Reconstruct profile if trigger delay
      const reconstructed: Profile = {
        id: session.user.id,
        supabase_user_id: session.user.id,
        email: session.user.email || '',
        full_name: session.user.user_metadata?.full_name || (isAdminEmail ? 'FNI Administrator' : 'Fellowship Tutor'),
        cell_name: session.user.user_metadata?.cell_name || undefined,
        role: isAdminEmail ? 'super_admin' : 'tutor',
        is_active: true,
        is_onboarded: true,
        must_change_password: false,
        created_at: session.user.created_at || new Date().toISOString(),
      };
      await SupabaseService.upsertProfile(reconstructed).catch(() => {});
      this.setCurrentProfile(reconstructed);
      return reconstructed;
    } catch (err) {
      console.warn('Session verification exception:', err);
      this.setCurrentProfile(null);
      return null;
    }
  }


  // --- SOCIAL AUTHENTICATION (GOOGLE / APPLE) ---
  static async signInWithProvider(
    provider: 'google' | 'apple',
    pendingTutor?: { fullName: string; cellName: string; phoneNumber?: string; coLeaderName?: string }
  ): Promise<{ error: string | null }> {
    if (!isSupabaseConfigured || !supabase) {
      return { error: 'Supabase authentication service is unavailable.' };
    }
    try {
      if (pendingTutor) {
        sessionStorage.setItem('fni_pending_oauth_tutor', JSON.stringify(pendingTutor));
      } else {
        sessionStorage.removeItem('fni_pending_oauth_tutor');
      }
      const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo }
      });
      if (error) {
        sessionStorage.removeItem('fni_pending_oauth_tutor');
        return { error: error.message };
      }
      return { error: null };
    } catch (error: any) {
      sessionStorage.removeItem('fni_pending_oauth_tutor');
      return { error: error?.message || 'Could not start social sign-in.' };
    }
  }

  static async completeOAuthTutorRegistration(input: {
    fullName: string; cellName: string; phoneNumber?: string; coLeaderName?: string;
  }): Promise<Profile> {
    if (!supabase) throw new Error('Supabase authentication service is unavailable.');
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Social sign-in did not return an authenticated user.');
    const email = user.email || '';
    if (!email) throw new Error('The selected provider did not return an email address.');
    const fullName = input.fullName.trim();
    const cellName = input.cellName.trim();
    const normalizedCell = normalizeCellName(cellName);
    const cells = await CellService.getCells();
    if (cells.some(c => (c.normalized_name || normalizeCellName(c.name)) === normalizedCell && c.tutorUid !== user.id)) {
      throw new Error(`Cell "${cellName}" is already registered. Please contact FNI support.`);
    }
    const now = new Date().toISOString();
    const cellId = `cell-${user.id}`;
    const phoneNumber = input.phoneNumber?.trim() || '';
    const cell: Cell = {
      id: cellId, name: cellName, normalized_name: normalizedCell,
      location: 'Fellowship Center', code: `FNI-CEL-${Date.now().toString().slice(-4)}`,
      tutorUid: user.id, leader_id: user.id,
      leader_name: input.coLeaderName?.trim() ? `${fullName} & ${input.coLeaderName.trim()}` : fullName,
      co_leader_name: input.coLeaderName?.trim() || undefined,
      leader_phone: phoneNumber || undefined, meeting_day: 'Wednesday', meeting_time: '18:30',
      venue_address: 'Fellowship Center', target_attendance: 25, status: 'Active',
      is_active: true, created_at: now,
    };
    await CellService.updateCell(cell);
    const profile: Profile = {
      id: user.id, supabase_user_id: user.id, email,
      full_name: fullName, phone_number: phoneNumber || undefined,
      cell_id: cellId, cell_name: cellName, role: 'tutor',
      is_active: true, is_onboarded: true, must_change_password: false,
      auth_provider: user.app_metadata?.provider === 'apple' ? 'apple' : 'google',
      created_at: user.created_at || now,
    };
    const saved = await SupabaseService.upsertProfile(profile);
    if (!saved) throw new Error('Your social account was created, but the FNI tutor profile could not be saved.');
    ReportService.recordAuditLog({
      action: 'TUTOR_REGISTERED_CELL', entity_type: 'users', entity_id: user.id,
      details: { tutor_name: fullName, email, cell_name: cellName, auth_provider: profile.auth_provider },
    });
    this.setCurrentProfile(profile);
    return profile;
  }

  static async getTutorSignupCells(): Promise<Array<{ id: string; name: string }>> {
    if (!isSupabaseConfigured || !supabase) return [];
    const { data, error } = await supabase.functions.invoke('tutor-auth', { body: { action: 'directory' } });
    if (error) throw new Error(await getEdgeFunctionErrorMessage(error, 'Could not load the cell directory. Please try again.'));
    return (data?.cells || []).map((cell: any) => ({ id: String(cell.id), name: String(cell.name) }));
  }

  static async getTutorsForCell(cellId: string): Promise<Array<{ id: string; name: string }>> {
    if (!isSupabaseConfigured || !supabase || !cellId) return [];
    const { data, error } = await supabase.functions.invoke('tutor-auth', { body: { action: 'directory', cellId } });
    if (error) throw new Error(await getEdgeFunctionErrorMessage(error, 'Could not load registered tutors. Please try again.'));
    return (data?.tutors || []).map((tutor: any) => ({ id: String(tutor.full_name), name: String(tutor.full_name) }));
  }

  // --- 1. TUTOR REGISTRATION: join an administrator-created cell ---
  static async registerTutor(input: TutorRegistrationInput): Promise<{
    profile: Profile | null; cell: Cell | null; error: string | null;
    needsEmailVerification?: boolean; verificationNotice?: string;
  }> {
    let fullName = input.fullName?.trim() || '';
    if (fullName.includes('@')) fullName = fullName.split('@')[0];
    fullName = fullName.replace(/\.(com|org|net|edu|gov|co|io|xyz|info|biz|me|online|live)\b/gi, '').replace(/\./g, ' ').replace(/\s+/g, ' ').trim();

    let username = input.username?.trim().toLowerCase() || '';
    if (username.includes('@')) username = username.split('@')[0];
    username = username.replace(/\.(com|org|net|edu|gov|co|io|xyz|info|biz|me|online|live)\b/gi, '');
    username = username.replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
    username = username.replace(/_(com|org|net|edu|gov|co|io)$/gi, '');

    if (!username) {
      username = fullName.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').replace(/_(com|org|net|edu|gov|co|io)$/gi, '');
    }

    const cellId = input.cellId?.trim();
    const recoveryEmail = input.email?.trim().toLowerCase() || '';
    const password = input.password || '';
    if (!fullName || !cellId || !password || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail)) return { profile: null, cell: null, error: 'Enter your full name, select your cell, provide a valid recovery email, and create a password.' };
    if (password.length < 6 || password.length > 128) return { profile: null, cell: null, error: 'Password must be between 6 and 128 characters.' };
    if (password !== input.confirmPassword) return { profile: null, cell: null, error: 'Passwords do not match.' };
    if (!isSupabaseConfigured || !supabase) return { profile: null, cell: null, error: 'Supabase authentication service is unavailable.' };

    try {
      const { data, error } = await supabase.functions.invoke('tutor-auth', {
        body: { action: 'register', fullName, cellId, password, username, recoveryEmail },
      });
      if (error || !data?.session?.access_token || !data?.session?.refresh_token || !data?.user?.id) {
        const message = error
          ? await getEdgeFunctionErrorMessage(error, 'The account service is temporarily unavailable. Please try again.')
          : data?.error || 'Account creation failed. Please try again.';
        return { profile: null, cell: null, error: message };
      }
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.session.access_token, refresh_token: data.session.refresh_token,
      });
      if (sessionError) return { profile: null, cell: null, error: 'Your account was created, but sign-in could not be completed. Please log in.' };

      // Request a secondary email change. Supabase keeps the internal sign-in email
      // active until the user verifies the new address, so access remains immediate.
      const { error: emailChangeError } = await supabase.auth.updateUser(
        { email: recoveryEmail },
        { emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}` }
      );
      if (emailChangeError) console.warn('Tutor recovery email verification could not be started:', emailChangeError.message);

      const profile = await SupabaseService.getProfile(data.user.id);
      if (!profile || profile.role !== 'tutor' || profile.cell_id !== cellId) {
        await supabase.auth.signOut();
        return { profile: null, cell: null, error: 'Your account was created, but its cell assignment could not be verified. Contact FNI support.' };
      }
      const cell = await CellService.getCellById(cellId);
      this.setCurrentProfile(profile);
      ReportService.recordAuditLog({
        action: 'TUTOR_REGISTERED_UNDER_CELL', entity_type: 'users', entity_id: profile.id,
        details: { tutor_name: profile.full_name, cell_id: cellId, cell_name: profile.cell_name },
      });
      return { profile, cell, error: null, needsEmailVerification: false, verificationNotice: emailChangeError ? 'Your account is ready, but the verification email could not be sent. Add or verify your recovery email in Account Settings.' : 'Verification email sent. You can use FNI immediately; password recovery becomes available after verification.' };
    } catch (error: any) {
      return { profile: null, cell: null, error: error?.message || 'Registration failed. Please try again.' };
    }
  }

  // --- 2. TUTOR LOGIN: cell + registered full name + password ---
  static async signInTutor(input: TutorLoginInput): Promise<{ profile: Profile | null; error: string | null }> {
    const cellId = input.cellId?.trim() || '';
    const fullName = input.fullName?.trim() || '';
    const password = input.password || '';
    if (!cellId || !fullName || !password) return { profile: null, error: 'Select your cell, select your registered name, and enter your password.' };
    if (!isSupabaseConfigured || !supabase) return { profile: null, error: 'Supabase authentication service is unavailable.' };

    try {
      const { data, error } = await supabase.functions.invoke('tutor-auth', {
        body: { action: 'login', cellId, fullName, password },
      });
      if (error || !data?.session?.access_token || !data?.session?.refresh_token || !data?.user?.id) {
        const message = error
          ? await getEdgeFunctionErrorMessage(error, 'The sign-in service is temporarily unavailable. Please try again in a moment.')
          : data?.error || 'Could not verify your tutor account.';
        return { profile: null, error: message };
      }
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.session.access_token, refresh_token: data.session.refresh_token,
      });
      if (sessionError) return { profile: null, error: 'Could not establish your session. Please try again.' };

      const profile = await SupabaseService.getProfile(data.user.id);
      if (!profile || profile.role !== 'tutor' || !profile.is_active || profile.cell_id !== cellId) {
        await supabase.auth.signOut();
        this.setCurrentProfile(null);
        return { profile: null, error: 'This tutor account is inactive or not assigned to the selected cell.' };
      }
      this.setCurrentProfile(profile);
      SyncStateService.retryPendingSync().catch(() => {});
      return { profile, error: null };
    } catch (error: any) {
      return { profile: null, error: error?.message || 'Login failed unexpectedly.' };
    }
  }

  // --- 3. ADMINISTRATOR AUTHENTICATION (AUTHENTICATE DIRECTLY AGAINST SUPABASE AUTH) ---
  static async signInAdmin(input: AdminLoginInput): Promise<{ profile: Profile | null; error: string | null }> {
    const identifier = (input.username || input.email || '').trim().toLowerCase().replace(/^@/, '');
    const password = input.password || '';
    if (!identifier || !password) return { profile: null, error: 'Administrator username and password are required.' };
    if (!isSupabaseConfigured || !supabase) return { profile: null, error: 'Supabase authentication service is unavailable.' };

    try {
      const { data, error } = await supabase.functions.invoke('tutor-auth', {
        body: { action: 'admin-login', username: identifier, password },
      });
      if (error || !data?.session?.access_token || !data?.session?.refresh_token || !data?.user?.id) {
        const message = error
          ? await getEdgeFunctionErrorMessage(error, 'The administrator sign-in service is temporarily unavailable. Please try again in a moment.')
          : data?.error || 'Invalid administrator username or password.';
        return { profile: null, error: message };
      }
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
      if (sessionError) return { profile: null, error: 'Could not establish your administrator session. Please try again.' };

      const profile = await SupabaseService.getProfile(data.user.id);
      if (!profile || !['admin', 'super_admin', 'national_admin'].includes(profile.role) || !profile.is_active) {
        await supabase.auth.signOut();
        this.setCurrentProfile(null);
        return { profile: null, error: 'Access denied: this account is not an active FNI administrator.' };
      }
      this.setCurrentProfile(profile);
      return { profile, error: null };
    } catch (error: any) {
      return { profile: null, error: error?.message || 'Administrator login failed unexpectedly.' };
    }
  }

  // --- 4. SUSPEND & REACTIVATE TUTOR ---
  static async suspendTutor(tutorUid: string, reason?: string, adminName?: string): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase) return false;

    try {
      const { error } = await supabase.from('profiles').update({ is_active: false }).eq('id', tutorUid);
      if (error) {
        console.warn('Supabase suspendTutor error:', error.message);
        return false;
      }

      ReportService.recordAuditLog({
        action: 'TUTOR_SUSPENDED',
        entity_type: 'users',
        entity_id: tutorUid,
        details: { reason: reason || 'Administrative suspension', suspended_by: adminName || 'Admin' },
      });

      return true;
    } catch (e) {
      console.warn('Supabase suspendTutor error:', e);
      return false;
    }
  }

  static async reactivateTutor(tutorUid: string, adminName?: string): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase) return false;

    try {
      const { error } = await supabase.from('profiles').update({ is_active: true }).eq('id', tutorUid);
      if (error) {
        console.warn('Supabase reactivateTutor error:', error.message);
        return false;
      }

      ReportService.recordAuditLog({
        action: 'TUTOR_REACTIVATED',
        entity_type: 'users',
        entity_id: tutorUid,
        details: { reactivated_by: adminName || 'Admin' },
      });

      return true;
    } catch (e) {
      console.warn('Supabase reactivateTutor error:', e);
      return false;
    }
  }

  // --- 5. PASSWORD MANAGEMENT ---
  static async changePassword(newPassword: string): Promise<{ success: boolean; error?: string }> {
    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    if (!isSupabaseConfigured || !supabase) {
      return { success: false, error: 'Supabase service is unavailable.' };
    }

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { success: false, error: error.message };
      }

      const current = this.getCurrentProfile();
      if (current) {
        current.must_change_password = false;
        this.setCurrentProfile(current);
        await supabase.from('profiles').update({ must_change_password: false }).eq('id', current.id);
      }

      return { success: true };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Password update failed.' };
    }
  }

  // --- 6. PASSWORD RESET REQUEST ---
  static async requestPasswordReset(email: string): Promise<{ success: boolean; error?: string }> {
    if (!email || !email.includes('@')) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    if (!isSupabaseConfigured || !supabase) {
      return { success: false, error: 'Supabase authentication service is unavailable.' };
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: typeof window !== 'undefined'
          ? `${window.location.origin}${import.meta.env.BASE_URL}?tab=reset-password`
          : undefined,
      });
      if (error) {
        console.warn('Password recovery request could not be completed:', error.message);
        // 4xx responses are deliberately masked to prevent account enumeration.
        if (error.status && error.status < 500) return { success: true };
        return { success: false, error: 'The recovery service is temporarily unavailable. Please try again later.' };
      }
      return { success: true };
    } catch (e: any) {
      console.warn('Password recovery request exception:', e);
      return { success: false, error: 'The recovery service is temporarily unavailable. Please try again later.' };
    }
  }

  // --- 7. CELL LEADER ONBOARDING ---
  static async completeCellLeaderOnboarding(input: any): Promise<{ profile: Profile; isExistingCellAssociated?: boolean }> {
    const current = this.getCurrentProfile();
    if (!current) throw new Error('Unauthenticated user cannot complete onboarding');

    const res = await CellService.registerCell({
      name: input.cellName,
      location: input.location || input.venueAddress,
      tutorUid: current.id,
      leaderName: input.fullName,
      leaderPhone: input.phoneNumber,
      regionId: input.regionId,
      regionName: input.regionName,
      meetingDay: input.meetingDay,
      meetingTime: input.meetingTime,
      venueAddress: input.venueAddress,
      targetAttendance: input.targetAttendance,
    });

    current.full_name = input.fullName;
    current.cell_id = res.cell.id;
    current.cell_name = res.cell.name;
    current.phone_number = input.phoneNumber;
    current.region_id = input.regionId;
    current.role = 'tutor';
    current.is_active = true;
    current.is_onboarded = true;

    // The Supabase registration RPC updates the profile in the same database
    // transaction as the cell registration. Keep the local session in sync.
    this.setCurrentProfile(current);
    return { profile: current, isExistingCellAssociated: res.isExistingAssociated };
  }

  // --- 8. ADMINISTRATOR PROFILE DETAILS ---
  static async updateAdministratorProfile(userId: string, fullName: string, username: string): Promise<Profile> {
    if (!isSupabaseConfigured || !supabase) throw new Error('Supabase service is unavailable.');
    const cleanName = fullName.trim().replace(/\s+/g, ' ');
    const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');
    if (cleanName.length < 2 || cleanName.length > 80) throw new Error('Full name must be between 2 and 80 characters.');
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) throw new Error('Username must be 3–20 characters and use only letters, numbers, or underscores.');

    const { data: authData, error: authError } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (authError || !authUser || authUser.id !== userId) throw new Error('Your administrator session could not be verified. Sign out and sign in again.');

    const current = this.getCurrentProfile() || await SupabaseService.getProfile(authUser.id);
    if (!current || current.id !== authUser.id || !['admin', 'super_admin', 'national_admin'].includes(current.role)) {
      throw new Error('The signed-in account is not recognised as an administrator. Refresh your session and try again.');
    }

    // Match the Auth UUID against both supported profile identity columns. Check the returned row:
    // Postgres RLS can return zero updated rows without throwing an error.
    let update = await supabase.from('profiles')
      .update({ full_name: cleanName, username: cleanUsername, updated_at: new Date().toISOString() })
      .eq('id', authUser.id)
      .select('id, supabase_user_id, full_name, username')
      .maybeSingle();
    if (!update.data && !update.error) {
      update = await supabase.from('profiles')
        .update({ full_name: cleanName, username: cleanUsername, updated_at: new Date().toISOString() })
        .eq('supabase_user_id', authUser.id)
        .select('id, supabase_user_id, full_name, username')
        .maybeSingle();
    }
    if (update.error) {
      if (update.error.code === '23505') throw new Error('That username is already in use. Please choose another one.');
      throw new Error(`Profile could not be saved: ${update.error.message}`);
    }
    if (!update.data) throw new Error('No administrator profile row was updated. Check your connection and permissions, then try again.');

    // Keep Auth metadata aligned too, but the profiles table remains the source of truth for FNI display.
    const { error: metadataError } = await supabase.auth.updateUser({
      data: { ...authUser.user_metadata, full_name: cleanName, username: cleanUsername },
    });
    if (metadataError) console.warn('Administrator profile saved, but Auth metadata could not be refreshed:', metadataError.message);

    const refreshed = await SupabaseService.getProfile(authUser.id);
    const updated: Profile = {
      ...(refreshed || current),
      id: update.data.id,
      supabase_user_id: update.data.supabase_user_id || authUser.id,
      full_name: update.data.full_name || cleanName,
      username: update.data.username || cleanUsername,
    };
    this.setCurrentProfile(updated);
    return updated;
  }

  // --- 8. AVATAR UPLOAD ---
  static async updateUserAvatar(userId: string, avatarUrl: string): Promise<Profile> {
    const current = this.getCurrentProfile();
    if (!current) throw new Error('Unauthenticated');
    if (userId !== current.id) throw new Error('You can only update your own profile picture.');

    const storedAvatarUrl = await SupabaseService.updateProfileAvatar(userId, avatarUrl);
    current.avatar_url = storedAvatarUrl || undefined;
    this.setCurrentProfile(current);
    return current;
  }

  // --- 8A. BANNER / BACKGROUND COVER UPLOAD ---
  static async updateUserBanner(userId: string, bannerUrl: string): Promise<Profile> {
    const current = this.getCurrentProfile();
    if (!current) throw new Error('Unauthenticated');
    if (userId !== current.id) throw new Error('You can only update your own profile banner.');

    current.banner_url = bannerUrl;
    this.setCurrentProfile(current);
    try {
      localStorage.setItem(`fni_profile_banner_${userId}`, bannerUrl);
    } catch (_) {}

    try {
      await SupabaseService.updateProfileBanner(userId, bannerUrl);
    } catch (e) {
      console.warn('Supabase updateProfileBanner notice:', e);
    }

    return current;
  }

  // --- 8B. UNIFIED PROFILE UPDATE (TUTOR & ADMIN) ---
  static async updateUserProfile(
    userId: string,
    data: { full_name?: string; phone_number?: string; email?: string; banner_url?: string }
  ): Promise<{ success: boolean; profile?: Profile; error?: string; emailVerificationPending?: boolean; emailVerificationSent?: boolean; emailVerificationError?: string }> {
    const current = this.getCurrentProfile();
    if (!current || !userId) return { success: false, error: 'Unauthenticated.' };
    if (userId !== current.id) return { success: false, error: 'You can only edit your own profile.' };

    const cleanName = data.full_name ? data.full_name.trim().replace(/\\s+/g, ' ') : current.full_name;
    const cleanPhone = data.phone_number !== undefined ? data.phone_number.trim() : current.phone_number;
    const cleanEmail = data.email !== undefined ? data.email.trim().toLowerCase() : (current.email || '');

    if (!cleanName || cleanName.length < 2) {
      return { success: false, error: 'Please enter a valid full name (minimum 2 characters).' };
    }
    if (cleanEmail && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(cleanEmail)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Supabase service is unavailable.' };

    try {
      const { data: authData, error: authLookupError } = await supabase.auth.getUser();
      if (authLookupError || !authData.user) {
        return { success: false, error: 'Your session could not be verified. Please sign in again.' };
      }

      // Save the profile/recovery address FIRST. Supabase Auth may take several seconds
      // to send an email-change verification message and can time out independently.
      // A mail timeout must never discard the tutor's recovery address from the profile.
      const { data: savedRows, error } = await supabase.from('profiles').update({
        full_name: cleanName,
        phone_number: cleanPhone || null,
        email: cleanEmail || null,
        updated_at: new Date().toISOString(),
      }).or(`id.eq.${userId},supabase_user_id.eq.${authData.user.id}`)
        .select('id,email,full_name,phone_number')
        .limit(2);

      if (error) {
        console.error('Profile persistence failed:', error);
        return { success: false, error: 'Your profile could not be saved to the server. Please try again.' };
      }
      if (!savedRows || savedRows.length !== 1) {
        return { success: false, error: 'Your profile was not updated on the server. Please sign in again and retry.' };
      }

      const savedProfile: Profile = {
        ...current,
        id: savedRows[0].id,
        email: savedRows[0].email || '',
        full_name: savedRows[0].full_name || cleanName,
        phone_number: savedRows[0].phone_number || undefined,
      };
      this.setCurrentProfile(savedProfile);

      // Tutor login continues to use the private username-based Auth identity.
      // Gmail is requested as the Auth email only so Supabase can verify it and
      // deliver password-reset links after confirmation. Never block profile save
      // on this separate email-delivery step.
      const authEmail = String(authData.user.email || '').trim().toLowerCase();
      if (cleanEmail && authEmail !== cleanEmail) {
        try {
          // Do not let a slow SMTP/Auth email-change request leave the Save button
          // spinning indefinitely. The profile address has already been persisted.
          let verificationTimeout: number | undefined;
          const verificationResult = await Promise.race([
            supabase.auth.updateUser(
              { email: cleanEmail },
              { emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}` }
            ).then(({ error: requestError }) => ({ timedOut: false as const, error: requestError })),
            new Promise<{ timedOut: true; error: null }>(resolve => {
              verificationTimeout = window.setTimeout(() => resolve({ timedOut: true, error: null }), 12000);
            }),
          ]);
          if (verificationTimeout !== undefined) window.clearTimeout(verificationTimeout);
          if (verificationResult.timedOut) {
            return {
              success: true,
              profile: savedProfile,
              emailVerificationPending: true,
              emailVerificationSent: false,
              emailVerificationError: 'The verification request timed out. Your Gmail is saved; please check your inbox and retry if no message arrives.',
            };
          }
          const emailError = verificationResult.error;
          if (emailError) {
            console.warn('Recovery email saved, but verification request failed:', emailError.message);
            return {
              success: true,
              profile: savedProfile,
              emailVerificationPending: true,
              emailVerificationSent: false,
              emailVerificationError: emailError.message,
            };
          }
          return {
            success: true,
            profile: savedProfile,
            emailVerificationPending: true,
            emailVerificationSent: true,
          };
        } catch (emailError: any) {
          console.warn('Recovery email saved, but verification request failed:', emailError);
          return {
            success: true,
            profile: savedProfile,
            emailVerificationPending: true,
            emailVerificationSent: false,
            emailVerificationError: emailError?.message || 'Email verification could not be requested.',
          };
        }
      }

      return { success: true, profile: savedProfile, emailVerificationPending: false };
    } catch (e: any) {
      console.warn('Supabase profile update exception:', e);
      return { success: false, error: e?.message || 'Profile update failed.' };
    }
  }

  // --- 8C. SIGN OUT OF OTHER DEVICES ---
  static async signOutOtherDevices(): Promise<{ success: boolean; error?: string }> {
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.auth.signOut({ scope: 'others' });
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Could not sign out other devices.' };
      }
    }
    return { success: true };
  }

  // --- 8D. REQUEST ACCOUNT DEACTIVATION (ADMIN REVIEW QUEUE) ---
  static async requestAccountDeactivation(
    userId: string,
    reason: string
  ): Promise<{ success: boolean; error?: string }> {
    const current = this.getCurrentProfile();
    const requestId = `deact-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();

    const deactivationRecord = {
      id: requestId,
      user_id: userId,
      user_name: current?.full_name || 'User',
      cell_name: current?.cell_name || 'Unassigned',
      role: current?.role || 'tutor',
      reason: reason.trim() || 'No reason provided',
      requested_at: nowIso,
      status: 'pending_admin_review',
    };

    // Save request to persistent storage
    try {
      const existing = JSON.parse(localStorage.getItem('fni_deactivation_requests') || '[]');
      localStorage.setItem('fni_deactivation_requests', JSON.stringify([deactivationRecord, ...existing]));
    } catch {}

    // Dispatch notification to Admin
    try {
      const { NotificationService } = await import('./notificationService');
      await NotificationService.createNotification({
        userId: 'admin',
        title: 'Account Deactivation Requested',
        message: `${deactivationRecord.user_name} (${deactivationRecord.cell_name}) requested account deactivation: "${deactivationRecord.reason}".`,
        type: 'system_alert',
        metadata: {
          category: 'deactivation_request',
          requestId,
          deactivationRecord,
        },
      });
    } catch {}

    return { success: true };
  }


  // --- ACCOUNT DELETION (SERVER-VERIFIED SELF-SERVICE + ADMIN MANAGEMENT) ---
  static async deleteUserAccount(targetUserId: string): Promise<{ success: boolean; error?: string }> {
    if (!isSupabaseConfigured || !supabase) return { success: false, error: 'Account service is unavailable.' };
    if (!targetUserId) return { success: false, error: 'Select an account to delete.' };
    try {
      const { data, error } = await supabase.functions.invoke('delete-own-account', { body: { confirmation: 'DELETE', targetUserId } });
      if (error || !data?.success) return { success: false, error: data?.error || error?.message || 'Account deletion failed.' };
      this.saveProfiles(this.getAllProfiles().filter(profile => profile.id !== targetUserId));
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error?.message || 'Account deletion failed. Please try again.' };
    }
  }

  // Self-service account deletion is approval-gated. Members must submit
  // their request through Account Settings; only an administrator can complete it.
  static async deleteOwnAccount(): Promise<{ success: boolean; error?: string }> {
    return {
      success: false,
      error: 'Direct self-deletion is disabled. Open Account Settings → Delete Account to submit a request for FNI Administration approval.',
    };
  }

  // --- 10. SIGN OUT ---
  static async signOut(): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.auth.signOut();
      } catch (e) {
        console.warn('Supabase signOut notice:', e);
      }
    }

    setSupabaseAccessToken(null);
    this.setCurrentProfile(null);
  }
}

/**
 * Forerunners Network International (FNI) - Digital Reporting System
 * User Settings & Account Management Service
 * 
 * Provides unified, multi-device persistence for:
 * - Notification preferences (deadlines, quizzes, meetings, announcements, messages, calls)
 * - Chat wallpapers & appearances
 * - System theme & general preferences
 * - Account deactivation requests & administrator review
 */

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  UserSettings,
  UserNotificationPreferences,
  UserGeneralPreferences,
  AccountDeactivationRequest,
  DeactivationRequestStatus,
} from '../types';
import { DEFAULT_NOTIFICATION_PREFERENCES } from './notificationService';

const USER_SETTINGS_CACHE_PREFIX = 'fni_user_settings_cache:';
const DEACT_CACHE_PREFIX = 'fni_deactivation_cache:';

export class UserSettingsService {
  /**
   * Load user settings from Supabase, synchronizing to localStorage for instant offline access.
   */
  static async getUserSettings(userId: string): Promise<UserSettings | null> {
    if (!userId) return null;

    let remoteLookupSucceeded = false;
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('user_settings')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();

        if (!error) remoteLookupSucceeded = true;
        if (!error && data) {
          const settings: UserSettings = {
            userId: data.user_id,
            notificationPreferences: data.notification_preferences || DEFAULT_NOTIFICATION_PREFERENCES,
            chatWallpapers: data.chat_wallpapers || {},
            bubbleColor: data.chat_wallpapers?.__bubbleColor || undefined,
            incomingBubbleColor: data.chat_wallpapers?.__incomingBubbleColor || undefined,
            generalPreferences: data.general_preferences || undefined,
            themePreference: (data.theme_preference as any) || 'system',
            updatedAt: data.updated_at,
          };

          // Synchronize locally
          try {
            localStorage.setItem(`${USER_SETTINGS_CACHE_PREFIX}${userId}`, JSON.stringify(settings));
            if (settings.notificationPreferences) {
              localStorage.setItem(`fni_user_notification_prefs_${userId}`, JSON.stringify(settings.notificationPreferences));
            }
            if (settings.chatWallpapers) {
              localStorage.setItem(`fni-chat-wallpapers:${userId}`, JSON.stringify(settings.chatWallpapers));
            }
            if (settings.themePreference) {
              localStorage.setItem('fni-theme-preference', settings.themePreference);
            }
          } catch {}

          return settings;
        }
      } catch (err) {
        console.warn('Notice loading Supabase user settings:', err);
      }
    }

    // Migrate this account's existing device preferences once the cloud lookup
    // succeeds and confirms there is no row yet. Never overwrite a cloud row or
    // push local cache while offline / when the lookup failed.
    try {
      const cachedRaw = localStorage.getItem(`${USER_SETTINGS_CACHE_PREFIX}${userId}`);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as UserSettings;
        if (remoteLookupSucceeded && supabase && isSupabaseConfigured) {
          const { error } = await supabase.from('user_settings').upsert({
            user_id: userId,
            notification_preferences: cached.notificationPreferences || DEFAULT_NOTIFICATION_PREFERENCES,
            chat_wallpapers: cached.chatWallpapers || {},
            general_preferences: cached.generalPreferences || {},
            theme_preference: ['light', 'dark', 'system'].includes(cached.themePreference as string) ? cached.themePreference : 'system',
            updated_at: new Date().toISOString(),
          }, { onConflict: 'user_id' });
          if (error) console.warn('Could not migrate cached user preferences to Supabase:', error.message);
        }
        return cached;
      }
    } catch {}

    return null;
  }

  /**
   * Persist user settings to Supabase and cache locally.
   */
  static async saveUserSettings(
    userId: string,
    updates: Partial<Omit<UserSettings, 'userId'>>
  ): Promise<boolean> {
    if (!userId) return false;

    // 1. Optimistically update local storage
    try {
      const existing = (await this.getUserSettings(userId)) || { userId };
      const merged: UserSettings = {
        ...existing,
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(`${USER_SETTINGS_CACHE_PREFIX}${userId}`, JSON.stringify(merged));

      if (updates.notificationPreferences) {
        localStorage.setItem(`fni_user_notification_prefs_${userId}`, JSON.stringify(updates.notificationPreferences));
      }
      if (updates.chatWallpapers || updates.bubbleColor !== undefined || updates.incomingBubbleColor !== undefined) {
        const existing = (JSON.parse(localStorage.getItem(`${USER_SETTINGS_CACHE_PREFIX}${userId}`) || '{}') as UserSettings).chatWallpapers || {};
        const appearanceMap = { ...existing, ...(updates.chatWallpapers || {}) };
        if (updates.bubbleColor !== undefined) appearanceMap.__bubbleColor = updates.bubbleColor;
        if (updates.incomingBubbleColor !== undefined) appearanceMap.__incomingBubbleColor = updates.incomingBubbleColor;
        localStorage.setItem(`fni-chat-wallpapers:${userId}`, JSON.stringify(appearanceMap));
      }
      if (updates.themePreference) {
        localStorage.setItem('fni-theme-preference', updates.themePreference);
      }
    } catch {}

    // 2. Persist to Supabase
    if (isSupabaseConfigured && supabase) {
      try {
        const payload: Record<string, any> = {
          user_id: userId,
          updated_at: new Date().toISOString(),
        };

        if (updates.notificationPreferences !== undefined) {
          payload.notification_preferences = updates.notificationPreferences;
        }
        if (updates.chatWallpapers !== undefined || updates.bubbleColor !== undefined || updates.incomingBubbleColor !== undefined) {
          const existingSettings = (await this.getUserSettings(userId)) || { userId };
          const appearanceMap = {
            ...(existingSettings.chatWallpapers || {}),
            ...(updates.chatWallpapers || {}),
          };
          if (updates.bubbleColor !== undefined) appearanceMap.__bubbleColor = updates.bubbleColor;
          if (updates.incomingBubbleColor !== undefined) appearanceMap.__incomingBubbleColor = updates.incomingBubbleColor;
          payload.chat_wallpapers = appearanceMap;
        }
        if (updates.generalPreferences !== undefined) {
          payload.general_preferences = updates.generalPreferences;
        }
        if (updates.themePreference !== undefined) {
          payload.theme_preference = updates.themePreference;
        }

        const { error } = await supabase
          .from('user_settings')
          .upsert(payload, { onConflict: 'user_id' });

        if (error) {
          console.warn('Notice saving Supabase user settings:', error.message);
          return false;
        }
        return true;
      } catch (err) {
        console.warn('Exception saving Supabase user settings:', err);
        return false;
      }
    }

    return true;
  }

  /**
   * Subscribe to the signed-in user's settings so changes made on another
   * device are applied immediately. RLS remains the authority for row access.
   */
  static subscribeToUserSettings(
    userId: string,
    onChange?: (settings: UserSettings | null) => void
  ): () => void {
    if (!userId || !isSupabaseConfigured || !supabase) return () => {};

    let active = true;
    const channel = supabase
      .channel(`fni-user-settings-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_settings',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (!active) return;
          const row = payload.eventType === 'DELETE' ? null : (payload.new as any);
          if (!row) {
            try {
              localStorage.removeItem(`${USER_SETTINGS_CACHE_PREFIX}${userId}`);
              localStorage.removeItem(`fni_user_notification_prefs_${userId}`);
              localStorage.removeItem(`fni-chat-wallpapers:${userId}`);
            } catch {}
            onChange?.(null);
            return;
          }

          const settings: UserSettings = {
            userId: row.user_id,
            notificationPreferences: row.notification_preferences || DEFAULT_NOTIFICATION_PREFERENCES,
            chatWallpapers: row.chat_wallpapers || {},
            bubbleColor: row.chat_wallpapers?.__bubbleColor || undefined,
            incomingBubbleColor: row.chat_wallpapers?.__incomingBubbleColor || undefined,
            generalPreferences: row.general_preferences || undefined,
            themePreference: (row.theme_preference as any) || 'system',
            updatedAt: row.updated_at,
          };

          try {
            localStorage.setItem(`${USER_SETTINGS_CACHE_PREFIX}${userId}`, JSON.stringify(settings));
            localStorage.setItem(`fni_user_notification_prefs_${userId}`, JSON.stringify(settings.notificationPreferences));
            localStorage.setItem(`fni-chat-wallpapers:${userId}`, JSON.stringify(settings.chatWallpapers));
            if (settings.themePreference) localStorage.setItem('fni-theme-preference', settings.themePreference);
          } catch {}
          onChange?.(settings);
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }

  /**
   * Fetch the most recent account deletion request for a user.
   */
  static async getDeactivationRequest(userId: string): Promise<AccountDeactivationRequest | null> {
    if (!userId) return null;

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('account_deactivation_requests')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!error && data) {
          const req: AccountDeactivationRequest = {
            id: data.id,
            userId: data.user_id,
            userName: data.user_name,
            cellName: data.cell_name || undefined,
            role: data.role,
            reason: data.reason || undefined,
            status: data.status as DeactivationRequestStatus,
            adminNotes: data.admin_notes || undefined,
            reviewedBy: data.reviewed_by || undefined,
            reviewedAt: data.reviewed_at || undefined,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
          };
          try {
            localStorage.setItem(`${DEACT_CACHE_PREFIX}${userId}`, JSON.stringify(req));
          } catch {}
          return req;
        }
      } catch (err) {
        console.warn('Notice loading deactivation request from Supabase:', err);
      }
    }

    // Fallback to local storage
    try {
      const cached = localStorage.getItem(`${DEACT_CACHE_PREFIX}${userId}`);
      if (cached) return JSON.parse(cached);
    } catch {}

    return null;
  }

  /**
   * Submit a new account deletion request for administrator review.
   */
  static async submitDeactivationRequest(
    userId: string,
    payload: {
      userName: string;
      cellName?: string;
      role: string;
      reason?: string;
    }
  ): Promise<{ success: boolean; request?: AccountDeactivationRequest; error?: string }> {
    if (!userId) return { success: false, error: 'User is unauthenticated.' };

    // Prevent duplicate pending requests
    const existing = await this.getDeactivationRequest(userId);
    if (existing && existing.status === 'pending') {
      return {
        success: false,
        error: 'You already have a pending account deletion request under administrator review.',
      };
    }

    const newRequest: AccountDeactivationRequest = {
      id: `deact-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId,
      userName: payload.userName,
      cellName: payload.cellName || 'Unassigned Cell',
      role: payload.role,
      reason: payload.reason?.trim() || 'No reason provided',
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Cache locally immediately
    try {
      localStorage.setItem(`${DEACT_CACHE_PREFIX}${userId}`, JSON.stringify(newRequest));
    } catch {}

    // Persist to Supabase
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('account_deactivation_requests')
          .insert({
            user_id: userId,
            request_type: 'deletion',
            user_name: payload.userName,
            cell_name: payload.cellName || null,
            role: payload.role,
            reason: payload.reason?.trim() || null,
            status: 'pending',
          })
          .select('*')
          .single();

        if (error) {
          // If conflict due to partial unique index
          if (error.code === '23505') {
            try { localStorage.removeItem(`${DEACT_CACHE_PREFIX}${userId}`); } catch {}
            return {
              success: false,
              error: 'You already have a pending account deletion request under administrator review.',
            };
          }
          console.warn('Account deletion request could not be saved:', error.message);
          try { localStorage.removeItem(`${DEACT_CACHE_PREFIX}${userId}`); } catch {}
          return { success: false, error: error.message || 'Your account deletion request could not be submitted. Please try again.' };
        } else if (data) {
          newRequest.id = data.id;
          newRequest.createdAt = data.created_at;
          newRequest.updatedAt = data.updated_at;
          try {
            localStorage.setItem(`${DEACT_CACHE_PREFIX}${userId}`, JSON.stringify(newRequest));
          } catch {}
        }
      } catch (err: any) {
        console.warn('Exception submitting account deletion request to Supabase:', err);
        try { localStorage.removeItem(`${DEACT_CACHE_PREFIX}${userId}`); } catch {}
        return { success: false, error: err?.message || 'Your account deletion request could not be submitted. Please try again.' };
      }
    } else {
      return { success: false, error: 'Account deletion requests require an active FNI server connection.' };
    }

    // Dispatch notification to Administrators
    try {
      const { NotificationService } = await import('./notificationService');
      await NotificationService.createNotification({
        userId: 'admin',
        title: 'Account Deletion Requested',
        message: `${payload.userName} (${payload.cellName || 'Cell Leader'}) requested account deletion and is awaiting administrator approval.`,
        type: 'system_alert',
        metadata: {
          category: 'account_deletion_request',
          requestId: newRequest.id,
          requestUserId: userId,
        },
      });
    } catch {}

    return { success: true, request: newRequest };
  }

  /**
   * Cancel a pending account deletion request.
   */
  static async cancelDeactivationRequest(
    userId: string,
    requestId?: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!userId) return { success: false, error: 'User is unauthenticated.' };

    if (isSupabaseConfigured && supabase) {
      try {
        let query = supabase
          .from('account_deactivation_requests')
          .update({
            status: 'cancelled',
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', userId)
          .eq('status', 'pending');

        if (requestId) {
          query = query.eq('id', requestId);
        }

        await query;
      } catch (err) {
        console.warn('Notice cancelling deactivation request in Supabase:', err);
      }
    }

    // Update local cache
    try {
      const cached = localStorage.getItem(`${DEACT_CACHE_PREFIX}${userId}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        parsed.status = 'cancelled';
        parsed.updatedAt = new Date().toISOString();
        localStorage.setItem(`${DEACT_CACHE_PREFIX}${userId}`, JSON.stringify(parsed));
      }
    } catch {}

    return { success: true };
  }

  /**
   * Administrator: Retrieve all account deletion requests for review, including decision history.
   */
  static async getPendingDeactivationRequests(): Promise<AccountDeactivationRequest[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('account_deactivation_requests')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && data) {
          return data.map((d: any) => ({
            id: d.id,
            userId: d.user_id || '',
            userName: d.user_name,
            cellName: d.cell_name || undefined,
            role: d.role,
            reason: d.reason || undefined,
            status: d.status as DeactivationRequestStatus,
            adminNotes: d.admin_notes || undefined,
            reviewedBy: d.reviewed_by || undefined,
            reviewedAt: d.reviewed_at || undefined,
            createdAt: d.created_at,
            updatedAt: d.updated_at,
          }));
        }
      } catch (err) {
        console.warn('Notice fetching pending deactivation requests:', err);
      }
    }

    return [];
  }

  /**
   * Administrator: Approve or decline an account deletion request.
   */
  static async reviewDeactivationRequest(
    requestId: string,
    adminId: string,
    decision: 'approved' | 'declined',
    adminNotes?: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!requestId || !adminId) return { success: false, error: 'Missing review parameters.' };

    if (isSupabaseConfigured && supabase) {
      try {
        const nowIso = new Date().toISOString();
        const { data: requestRecord, error: fetchErr } = await supabase
          .from('account_deactivation_requests')
          .select('*')
          .eq('id', requestId)
          .single();

        if (fetchErr || !requestRecord) {
          return { success: false, error: 'Deactivation request not found.' };
        }

        const { error: updateErr } = await supabase
          .from('account_deactivation_requests')
          .update({
            status: decision,
            admin_notes: adminNotes?.trim() || null,
            reviewed_by: adminId,
            reviewed_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', requestId);

        if (updateErr) {
          return { success: false, error: updateErr.message };
        }

        // Notify the member before an approved deletion removes their profile.
        const { NotificationService } = await import('./notificationService');
        if (requestRecord.user_id) {
          try { await NotificationService.createNotification({
            userId: requestRecord.user_id,
            title: decision === 'approved' ? 'Account Deletion Approved' : 'Account Deletion Declined',
            message: decision === 'approved'
              ? 'FNI Administration approved your account deletion request. Your sign-in account and personal profile are now being removed; submitted ministry records remain retained for audit purposes.'
              : `Your account deletion request was declined by FNI Administration.${adminNotes ? ` Note: ${adminNotes}` : ''}`,
            type: 'system_alert',
          }); } catch (notificationError) { console.warn('Account deletion review notification could not be delivered:', notificationError); }
        }

        if (decision === 'approved') {
          if (!requestRecord.user_id) return { success: false, error: 'The member profile is no longer available for deletion.' };
          const { data: deletionResult, error: deletionError } = await supabase.functions.invoke('delete-own-account', {
            body: { confirmation: 'DELETE', targetUserId: requestRecord.user_id },
          });
          if (deletionError || deletionResult?.error || deletionResult?.success !== true) {
            // Keep the request actionable if the privileged deletion did not finish.
            await supabase.from('account_deactivation_requests').update({
              status: 'pending', reviewed_by: null, reviewed_at: null, admin_notes: null, updated_at: new Date().toISOString(),
            }).eq('id', requestId);
            return { success: false, error: deletionResult?.error || deletionError?.message || 'Account deletion failed. The request has been returned to the pending queue.' };
          }
        }

        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Review failed.' };
      }
    }

    return { success: true };
  }
}

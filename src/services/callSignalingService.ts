import { supabase } from '../lib/supabase';
import {
  CallSession,
  CallParticipant,
  CallHistoryRecord,
  CallType,
  CallMode,
  CallStatus,
  CallBlockedUser,
} from '../types/calling';
import { NotificationService } from './notificationService';

export class CallSignalingService {
  // Generate a distinct room ID
  static generateRoomId(prefix: 'direct' | 'group' | 'cell' = 'direct'): string {
    const randomHex = Math.random().toString(36).substring(2, 10);
    return `fni-${prefix}-${Date.now().toString(36)}-${randomHex}`;
  }

  // ---------------------------------------------------------------------------
  // 1. INITIATE DIRECT CALL (1-on-1)
  // ---------------------------------------------------------------------------
  static async initiateCall(params: {
    callerId: string;
    callerName: string;
    callerAvatar?: string;
    callerCell?: string;
    receiverId: string;
    receiverName: string;
    receiverAvatar?: string;
    callType: CallType;
  }): Promise<CallSession> {
    if (!supabase) throw new Error('Supabase client is not available.');

    // Only read the current caller's own block list here. The recipient's
    // device checks its own block list when the incoming call arrives.
    const isBlocked = await this.isUserBlocked(params.callerId, params.receiverId);
    if (isBlocked) {
      throw new Error('Unblock this person before placing a call.');
    }

    const roomId = this.generateRoomId('direct');
    const newSession: Partial<CallSession> = {
      caller_id: params.callerId,
      caller_name: params.callerName,
      caller_avatar: params.callerAvatar,
      caller_cell: params.callerCell,
      receiver_id: params.receiverId,
      receiver_name: params.receiverName,
      receiver_avatar: params.receiverAvatar,
      room_id: roomId,
      call_type: params.callType,
      call_mode: 'direct',
      status: 'ringing',
      started_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('call_sessions')
      .insert(newSession)
      .select()
      .single();

    if (error || !data) {
      console.error('Call session could not be persisted:', error);
      throw error || new Error('The call could not be started. Please try again.');
    }

    const session = data as CallSession;
    this.dispatchCallNotifications(session);
    return session;
  }

  // Dispatch background & push notifications for incoming call
  private static async dispatchCallNotifications(session: CallSession) {
    if (!session.receiver_id) return;

    try {
      // In-app Notification
      await NotificationService.createNotification({
        userId: session.receiver_id,
        type: 'incoming_call',
        title: `Incoming ${session.call_type === 'video' ? 'Video' : 'Voice'} Call`,
        message: `${session.caller_name} is calling you on FNI Cells Connect`,
        metadata: {
          targetTab: 'messages',
          callId: session.id,
          roomId: session.room_id,
          callType: session.call_type,
          callerName: session.caller_name,
        },
      });

      // The authenticated push function delivers the system notification to
      // the receiver's registered devices. Do not notify the caller locally.
    } catch (e) {
      console.warn('Failed to dispatch call notification:', e);
    }
  }

  // ---------------------------------------------------------------------------
  // 2. ANSWER CALL
  // ---------------------------------------------------------------------------
  static async answerCall(sessionId: string): Promise<void> {
    if (!supabase) return;
    const answeredAt = new Date().toISOString();
    await supabase
      .from('call_sessions')
      .update({
        status: 'accepted',
        answered_at: answeredAt,
      })
      .eq('id', sessionId);
  }

  // ---------------------------------------------------------------------------
  // 3. DECLINE OR BUSY CALL
  // ---------------------------------------------------------------------------
  static async declineCall(sessionId: string, reason: 'declined' | 'busy' = 'declined'): Promise<void> {
    if (!supabase) return;
    const endedAt = new Date().toISOString();
    await supabase
      .from('call_sessions')
      .update({
        status: reason,
        ended_at: endedAt,
      })
      .eq('id', sessionId);
  }

  // ---------------------------------------------------------------------------
  // 4. END CALL
  // ---------------------------------------------------------------------------
  static async endCall(session: CallSession, durationSeconds = 0): Promise<void> {
    const endedAt = new Date().toISOString();

    if (supabase) {
      const { data, error } = await supabase
        .from('call_sessions')
        .update({
          status: 'ended',
          ended_at: endedAt,
          duration_seconds: durationSeconds,
        })
        .eq('id', session.id)
        .in('status', ['ringing', 'accepted', 'connected'])
        .select('id')
        .maybeSingle();
      if (error) throw error;
      // Only the device that performs the terminal transition writes history.
      if (!data) return;
    }

    await this.recordCallHistory(session, durationSeconds);
  }

  // ---------------------------------------------------------------------------
  // 5. CALL HISTORY RECORDING
  // ---------------------------------------------------------------------------
  static async recordCallHistory(session: CallSession, durationSeconds: number): Promise<void> {
    if (!supabase) return;

    try {
      // Caller Record (Outgoing)
      const callerRecord: Partial<CallHistoryRecord> = {
        session_id: session.id,
        user_id: session.caller_id,
        peer_id: session.receiver_id,
        peer_name: session.receiver_name || session.room_title || 'FNI Room',
        peer_avatar: session.receiver_avatar,
        direction: 'outgoing',
        call_type: session.call_type,
        call_mode: session.call_mode,
        duration_seconds: durationSeconds,
        room_title: session.room_title,
      };

      // Receiver Record (Incoming or Missed)
      const wasAnswered = Boolean(session.answered_at) || durationSeconds > 0;
      const receiverRecord: Partial<CallHistoryRecord> | null = session.receiver_id
        ? {
            session_id: session.id,
            user_id: session.receiver_id,
            peer_id: session.caller_id,
            peer_name: session.caller_name,
            peer_avatar: session.caller_avatar,
            peer_cell: session.caller_cell,
            direction: wasAnswered ? 'incoming' : 'missed',
            call_type: session.call_type,
            call_mode: session.call_mode,
            duration_seconds: durationSeconds,
            room_title: session.room_title,
          }
        : null;

      const records = [callerRecord];
      if (receiverRecord) records.push(receiverRecord);

      await supabase.from('call_history').insert(records);

      // If missed call, trigger a Missed Call Notification to receiver
      if (session.receiver_id && !wasAnswered) {
        await NotificationService.createNotification({
          userId: session.receiver_id,
          type: 'missed_call',
          title: 'Missed Call',
          message: `Missed ${session.call_type} call from ${session.caller_name}`,
          metadata: {
            targetTab: 'call-history',
          },
        });
      }
    } catch (e) {
      console.warn('Could not persist call history:', e);
    }
  }

  // ---------------------------------------------------------------------------
  // 6. FETCH & MANAGE CALL HISTORY
  // ---------------------------------------------------------------------------
  static async getCallHistory(userId: string): Promise<CallHistoryRecord[]> {
    if (!supabase) return [];
    try {
      const { data, error } = await supabase
        .from('call_history')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return (data as CallHistoryRecord[]) || [];
    } catch (e) {
      console.warn('Failed to load call history:', e);
      return [];
    }
  }

  static async clearCallHistory(userId: string): Promise<boolean> {
    if (!supabase) return false;
    try {
      // 1. Try dedicated RPC
      const { error: rpcError } = await supabase.rpc('fni_clear_call_history');
      if (!rpcError) return true;

      // 2. Direct delete fallback
      const { error } = await supabase
        .from('call_history')
        .delete()
        .eq('user_id', userId);

      if (error) throw error;
      return true;
    } catch (e) {
      console.warn('Failed to clear call history:', e);
      return false;
    }
  }

  static async deleteCallRecord(recordId: string, userId: string): Promise<boolean> {
    if (!supabase) return false;
    try {
      // 1. Try dedicated RPC
      const { error: rpcError } = await supabase.rpc('fni_delete_call_record', { p_record_id: recordId });
      if (!rpcError) return true;

      // 2. Direct delete fallback
      const { error } = await supabase
        .from('call_history')
        .delete()
        .eq('id', recordId)
        .eq('user_id', userId);

      if (error) throw error;
      return true;
    } catch (e) {
      console.warn('Failed to delete call record:', e);
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // 7. GROUP & CELL MEETINGS
  // ---------------------------------------------------------------------------
  static async createGroupMeeting(params: {
    hostId: string;
    hostName: string;
    hostAvatar?: string;
    title: string;
    callType: CallType;
    callMode: 'group' | 'cell';
    cellId?: string;
    invitedMemberIds?: string[];
  }): Promise<CallSession> {
    if (!supabase) throw new Error('Supabase client unavailable');

    const roomId = this.generateRoomId(params.callMode);
    const newSession: Partial<CallSession> = {
      caller_id: params.hostId,
      caller_name: params.hostName,
      caller_avatar: params.hostAvatar,
      room_id: roomId,
      room_title: params.title,
      call_type: params.callType,
      call_mode: params.callMode,
      cell_id: params.cellId,
      status: 'accepted', // Active immediately
      started_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('call_sessions')
      .insert(newSession)
      .select()
      .single();

    if (error || !data) {
      throw error || new Error('Could not create group meeting.');
    }

    const session = data as CallSession;

    // A guarded SECURITY DEFINER RPC loads the real active members and inserts
    // participant rows. Cell meetings automatically include active members of
    // the selected cell; group meetings use the explicitly selected invitees.
    const { error: participantInsertError } = await supabase.rpc('add_call_participants_for_host', {
      p_session_id: session.id,
      p_user_ids: params.invitedMemberIds || [],
    });
    if (participantInsertError) throw participantInsertError;

    const { data: participantRows, error: participantReadError } = await supabase
      .from('call_participants')
      .select('user_id')
      .eq('session_id', session.id);
    if (participantReadError) throw participantReadError;

    // Notify every real participant except the host.
    const invitedIds = Array.from(new Set((participantRows || [])
      .map(row => String(row.user_id))
      .filter(userId => userId !== params.hostId)));
    for (const memberId of invitedIds) {
      NotificationService.createNotification({
        userId: memberId,
        type: 'meeting_started',
        title: `Cell Meeting Started: ${params.title}`,
        message: `${params.hostName} started a ${params.callType} meeting. Tap to join.`,
        metadata: {
          targetTab: 'messages',
          roomId: session.room_id,
          sessionId: session.id,
          callType: params.callType,
        },
      }).catch(() => {});
    }

    return session;
  }

  // ---------------------------------------------------------------------------
  // 8. BLOCK & REPORT USERS
  // ---------------------------------------------------------------------------
  static async blockUser(userId: string, blockedUserId: string, reason?: string, blockedUserName?: string): Promise<void> {
    if (!supabase) throw new Error('Call blocking is unavailable because Supabase is not connected.');
    const { error } = await supabase.from('call_blocked_users').upsert({
      user_id: userId,
      blocked_user_id: blockedUserId,
      blocked_user_name: blockedUserName || null,
      reason,
    }, { onConflict: 'user_id,blocked_user_id' });
    if (error) throw error;
  }

  static async getBlockedUsers(userId: string): Promise<CallBlockedUser[]> {
    if (!supabase) throw new Error('Call blocking is unavailable because Supabase is not connected.');
    const { data, error } = await supabase
      .from('call_blocked_users')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []) as CallBlockedUser[];
  }

  static async unblockUser(userId: string, blockedUserId: string): Promise<void> {
    if (!supabase) throw new Error('Call blocking is unavailable because Supabase is not connected.');
    const { error } = await supabase
      .from('call_blocked_users')
      .delete()
      .eq('user_id', userId)
      .eq('blocked_user_id', blockedUserId);
    if (error) throw error;
  }

  static async isUserBlocked(userId: string, targetUserId: string): Promise<boolean> {
    if (!supabase) throw new Error('Call blocking is unavailable because Supabase is not connected.');
    const { data, error } = await supabase
      .from('call_blocked_users')
      .select('id')
      .eq('user_id', userId)
      .eq('blocked_user_id', targetUserId)
      .maybeSingle();

    if (error) throw error;
    return Boolean(data);
  }

  // ---------------------------------------------------------------------------
  // 9. REALTIME INCOMING CALL LISTENER
  // ---------------------------------------------------------------------------
  static subscribeToIncomingCalls(
    userId: string,
    onIncoming: (session: CallSession) => void,
    onStatusChange?: (session: CallSession) => void
  ) {
    if (!supabase) return () => {};

    const channel = supabase
      .channel(`fni-calls-user-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'call_sessions',
        },
        payload => {
          const session = payload.new as CallSession;
          if (!session) return;

          // Incoming call for this user
          if (session.receiver_id === userId && session.status === 'ringing') {
            onIncoming(session);
          } else if (onStatusChange) {
            onStatusChange(session);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }

  // ---------------------------------------------------------------------------
  // 10. AUDIO SOUND FEEDBACK (Synthesizer via Web Audio API)
  // ---------------------------------------------------------------------------
  private static audioCtx: AudioContext | null = null;
  private static ringInterval: number | null = null;

  private static getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  // Play realistic calling ringback tone (dial tone for caller)
  static startRingbackTone() {
    this.stopRingtone();
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const playBeep = () => {
      try {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.frequency.setValueAtTime(440, ctx.currentTime);
        osc2.frequency.setValueAtTime(480, ctx.currentTime);

        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.8);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start();
        osc2.start();
        osc1.stop(ctx.currentTime + 1.8);
        osc2.stop(ctx.currentTime + 1.8);
      } catch {}
    };

    playBeep();
    this.ringInterval = window.setInterval(playBeep, 4000);
  }

  // Play melodic incoming call chime for receiver
  static startIncomingRingtone() {
    this.stopRingtone();
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const notes = [659.25, 783.99, 987.77, 783.99, 659.25]; // Distinctive FNI incoming-call motif
    const playChime = () => {
      try {
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const startTime = ctx.currentTime + idx * 0.14;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, startTime);

          gain.gain.setValueAtTime(0.16, startTime);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.5);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(startTime);
          osc.stop(startTime + 0.55);
        });
      } catch {}
    };

    playChime();
    this.ringInterval = window.setInterval(playChime, 3000);
  }

  // Stop any active ringtone
  static stopRingtone() {
    if (this.ringInterval) {
      clearInterval(this.ringInterval);
      this.ringInterval = null;
    }
  }

  // Play short call-ended tone
  static playCallEndedTone() {
    this.stopRingtone();
    const ctx = this.getAudioContext();
    if (!ctx) return;

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } catch {}
  }
}

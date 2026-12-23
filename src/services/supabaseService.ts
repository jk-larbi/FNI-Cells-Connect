/**
 * Forerunners Network International (FNI) - Digital Reporting System
 * Supabase Backend Service Adapter
 * 
 * Provides typed, resilient access to Supabase PostgreSQL 15+ database
 * for all 12 platform modules. Seamlessly integrates with the dual-backend
 * architecture, falling back gracefully to Firebase/LocalStorage if Supabase
 * is unconfigured or unavailable.
 * 
 * Features:
 * - Reconciles 'offerings' and 'offering_records'
 * - Reconciles 'soul_target_configs' and 'soul_targets'
 * - Reconciles 'review_logs' status/action and comment/comments
 * - Complete notification schema alignment (user_id, recipient_target, date, type, channel)
 * - Strict identity alignment: profiles.id TEXT + supabase_user_id UUID
 * - Resilient dual-write synchronization via SyncStateService
 */

import { supabase, supabaseUrl, supabaseAnonKey, isSupabaseConfigured } from '../lib/supabase';
import { SyncStateService } from './syncStateService';
import { isTestProfile } from '../utils/profileVisibility';

// Initialize SyncStateService client and online lifecycle listeners if Supabase is configured
if (isSupabaseConfigured && supabase) {
  SyncStateService.setDefaultClient(supabase);
  SyncStateService.initLifecycleListeners();
}
import {
  Cell,
  CellMeetingReport,
  EvangelismReport,
  EvangelismContact,
  OfferingRecord,
  PrivateMessage,
  CommunityMessage,
  InvitationCode,
  TeachingMaterial,
  SoulTargetConfig,
  NotificationItem,
  Profile,
  Region,
  ReportingPeriod,
  SystemSettings,
  ReportStatus,
  UserPinnedChat,
  MessageReactionParticipant,
  CommunityGroup,
  CommunityGroupMember,
  OfficialGroupHistoryRecord,
  UserGroupPreferences,
  CustomSticker,
  ChatFolder,
  ChatFolderCreateInput,
  ChatFolderUpdateInput,
} from '../types';

// ==============================================================================
// FIELD TRANSFORMERS (CAMELCASE <-> SNAKE_CASE)
// ==============================================================================

function mapCellFromDb(row: any): Cell {
  return {
    id: row.firebase_id || row.id,
    name: row.name,
    normalized_name: row.normalized_name,
    location: row.location || row.venue_address,
    meeting_location: row.meeting_location,
    tutorUid: row.tutor_uid,
    code: row.code,
    region_id: row.region_id,
    region_name: row.region_name,
    leader_id: row.leader_id,
    leader_name: row.leader_name,
    leader_phone: row.leader_phone,
    meeting_day: row.meeting_day,
    meeting_time: row.meeting_time,
    venue_address: row.venue_address,
    meeting_latitude: row.meeting_latitude == null ? null : Number(row.meeting_latitude),
    meeting_longitude: row.meeting_longitude == null ? null : Number(row.meeting_longitude),
    total_members: Number(row.total_members || 0),
    active_members: Number(row.active_members || 0),
    new_members: Number(row.new_members || 0),
    requiring_follow_up: Number(row.requiring_follow_up || 0),
    target_attendance: Number(row.target_attendance || 15),
    status: row.status || 'Active',
    is_active: Boolean(row.is_active ?? true),
    is_archived: Boolean(row.is_archived ?? false),
    firebase_id: row.firebase_id || undefined,
    created_at: row.created_at || new Date().toISOString(),
  };
}

function mapCellMeetingReportFromDb(row: any): CellMeetingReport {
  return {
    id: row.id,
    cellId: row.cell_id,
    tutorUid: row.tutor_uid,
    cellName: row.cell_name,
    meetingDate: row.meeting_date,
    meetingLocation: row.meeting_location,
    tutorName: row.tutor_name,
    members: Number(row.members || 0),
    activeMembers: Number(row.active_members || 0),
    attendance: Number(row.attendance || 0),
    newMembers: Number(row.new_members || 0),
    absentees: Number(row.absentees || 0),
    followUpNeeded: Number(row.follow_up_needed || 0),
    offering: row.offering !== undefined && row.offering !== null ? Number(row.offering) : undefined,
    scripturalTheme: row.scriptural_theme,
    scripturesUsed: row.scriptures_used,
    tutorNotes: row.tutor_notes,
    testimonies: row.testimonies,
    tutorExperience: row.tutor_experience,
    status: row.status as ReportStatus,
    submittedAt: row.submitted_at || row.created_at,
    late: Boolean(row.late),
    reviewerComment: row.reviewer_comment,
    reviewedBy: row.reviewed_by,
    reviewedByName: row.reviewed_by_name,
    reviewedAt: row.reviewed_at,
  };
}

function mapEvangelismReportFromDb(row: any): EvangelismReport {
  return {
    id: row.id,
    cellId: row.cell_id,
    tutorUid: row.tutor_uid,
    cellName: row.cell_name,
    tutorName: row.tutor_name,
    date: row.report_date,
    location: row.location,
    teamMembers: Array.isArray(row.team_members) ? row.team_members : [],
    preSetTarget: row.pre_set_target !== undefined ? Number(row.pre_set_target) : undefined,
    peopleSpokenTo: Number(row.people_spoken_to || 0),
    contactsCaptured: Number(row.contacts_captured || 0),
    conversions: Number(row.conversions || 0),
    verifiedSoulsWon: row.verified_souls_won !== undefined ? Number(row.verified_souls_won) : undefined,
    interestedInMinistry: Number(row.interested_in_ministry || 0),
    potentialFollowUps: Number(row.potential_follow_ups || 0),
    scripturalTheme: row.scriptural_theme,
    scripturesUsed: row.scriptures_used,
    messageUsed: row.message_used || '',
    notes: row.notes || '',
    testimonies: row.testimonies,
    status: row.status as ReportStatus,
    submittedAt: row.submitted_at || row.created_at,
    late: Boolean(row.late),
    reviewerComment: row.reviewer_comment,
    reviewedBy: row.reviewed_by,
    reviewedByName: row.reviewed_by_name,
    reviewedAt: row.reviewed_at,
  };
}

function mapEvangelismContactFromDb(row: any): EvangelismContact {
  return {
    id: row.id,
    contactName: row.contact_name,
    name: row.contact_name,
    contactDetails: row.contact_details || row.phone,
    phone: row.phone,
    whatsappNumber: row.whatsapp_number,
    email: row.email,
    dateCaptured: row.date_captured,
    evangelismReportId: row.evangelism_report_id,
    location: row.evangelism_location || row.location,
    evangelismLocation: row.evangelism_location || row.location,
    legacyData: row.legacy_data && typeof row.legacy_data === 'object' ? row.legacy_data : {},
    cellId: row.cell_id,
    cellName: row.cell_name,
    tutorUid: row.tutor_uid,
    tutorName: row.tutor_name,
    assignedToName: row.assigned_to_name,
    followUpStatus: row.follow_up_status,
    notes: row.notes,
    followUpNotes: row.follow_up_notes,
    leadSource: row.lead_source || undefined,
    contactAttempts: row.contact_attempts == null ? undefined : Number(row.contact_attempts),
    discipleshipProgress: row.discipleship_progress || undefined,
    establishedDate: row.established_date || undefined,
    completionDate: row.completion_date || undefined,
    lastFollowUpDate: row.last_follow_up_date,
    nextFollowUpDate: row.next_follow_up_date,
    history: Array.isArray(row.history) ? row.history : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapOfferingRecordFromDb(row: any): OfferingRecord {
  return {
    id: row.id,
    reportId: row.report_id,
    cellId: row.cell_id,
    cellName: row.cell_name,
    tutorUid: row.tutor_uid,
    tutorName: row.tutor_name,
    amount: Number(row.amount || 0),
    currency: row.currency || 'GHS',
    meetingDate: row.meeting_date,
    weekLabel: row.week_label,
    submittedAt: row.submitted_at,
    status: row.status as ReportStatus,
  };
}

function mapPrivateMessageFromDb(row: any): PrivateMessage {
  return {
    id: row.id,
    senderUid: row.sender_uid,
    senderName: row.sender_name,
    senderRole: row.sender_role,
    recipientUid: row.recipient_uid,
    recipientName: row.recipient_name,
    cellId: row.cell_id,
    cellName: row.cell_name,
    content: row.content,
    createdAt: row.created_at,
    isRead: Boolean(row.is_read),
    readAt: row.read_at,
    replyTo: row.reply_to,
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    reactions: {},
    isPinned: Boolean(row.is_pinned),
    pinnedAt: row.pinned_at || undefined,
    pinnedBy: row.pinned_by || undefined,
    pinnedByName: row.pinned_by_name || undefined,
    pinnedNotify: Boolean(row.pinned_notify),
    mentions: Array.isArray(row.mentions) ? row.mentions : [],
    deletedForEveryoneAt: row.deleted_for_everyone_at || undefined,
    editedAt: row.edited_at || undefined,
  };
}

function mapCommunityMessageFromDb(row: any): CommunityMessage {
  return {
    id: row.id,
    senderUid: row.sender_uid,
    senderName: row.sender_name,
    senderRole: row.sender_role,
    cellName: row.cell_name,
    content: row.content,
    category: row.category,
    createdAt: row.created_at,
    replyTo: row.reply_to,
    mentions: Array.isArray(row.mentions) ? row.mentions : [],
    reactions: typeof row.reactions === 'object' && row.reactions !== null ? row.reactions : {},
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    deletedForEveryoneAt: row.deleted_for_everyone_at || undefined,
    editedAt: row.edited_at || undefined,
    isPinned: Boolean(row.is_pinned),
    pinnedAt: row.pinned_at || undefined,
    pinnedBy: row.pinned_by || undefined,
    pinnedByName: row.pinned_by_name || undefined,
    pinnedNotify: Boolean(row.pinned_notify),
    groupId: row.group_id || undefined,
  };
}

function mapInvitationCodeFromDb(row: any): InvitationCode {
  return {
    id: row.id,
    code: row.code,
    createdBy: row.created_by || "",
    createdByName: row.created_by_name || "",
    createdAt: row.created_at || new Date().toISOString(),
    expiresAt: row.expires_at || new Date().toISOString(),
    expiryMinutes: row.expiry_minutes || 60,
    maxUses: row.max_uses || undefined,
    usedCount: row.used_count || 0,
    isRevoked: Boolean(row.is_revoked),
  };
}

function mapTeachingMaterialFromDb(row: any): TeachingMaterial {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    weekLabel: row.week_label,
    documentUrl: row.document_url,
    fileName: row.file_name,
    fileSize: row.file_size,
    fileType: row.file_type,
    textContent: row.text_content,
    status: row.status,
    publishedAt: row.published_at,
    uploadedBy: row.uploaded_by,
    uploadedByName: row.uploaded_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapNotificationFromDb(row: any): NotificationItem {
  return {
    id: row.id,
    user_id: row.user_id || row.recipient_target,
    title: row.title || 'Notification',
    message: row.message,
    type: (row.type || row.notification_type || 'system_alert') as any,
    channel: row.channel || 'in_app',
    is_read: Boolean(row.is_read),
    metadata: row.metadata || {},
    created_at: row.created_at || new Date().toISOString(),
  };
}

// ==============================================================================
// SUPABASE SERVICE CLASS
// ==============================================================================

export class SupabaseService {
  static isAvailable(): boolean {
    return Boolean(isSupabaseConfigured && supabase);
  }

  // --- Cells ---
  static async createAdminCell(name: string): Promise<Cell> {
    if (!this.isAvailable()) throw new Error('Supabase is unavailable. Cell creation cannot be completed safely.');
    const { data, error } = await supabase!.rpc('admin_create_cell', { p_name: name.trim() });
    if (error) throw new Error(error.message || 'Cell creation failed.');
    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.id) throw new Error('The server did not return the new cell.');
    const { data: cellRow, error: cellError } = await supabase!.from('cells').select('*').eq('id', row.id).single();
    if (cellError || !cellRow) throw new Error(cellError?.message || 'The new cell could not be loaded.');
    return mapCellFromDb(cellRow);
  }

  static async getCells(): Promise<Cell[] | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('cells')
        .select('*')
        .order('name', { ascending: true });
      if (error) {
        console.warn('Supabase getCells error:', error.message);
        return null;
      }
      return data ? data.map(mapCellFromDb) : [];
    } catch (err) {
      console.warn('Supabase getCells exception:', err);
      return null;
    }
  }

  static async updateCellLeader(cellId: string, newLeaderId: string | null, reason: string): Promise<void> {
    if (!this.isAvailable()) throw new Error('Supabase is unavailable. Leadership was not changed.');
    const { error } = await supabase!.rpc('admin_update_cell_leader', {
      p_cell_id: cellId,
      p_new_leader_id: newLeaderId,
      p_reason: reason.trim() || null,
    });
    if (error) throw new Error(error.message || 'Cell leadership could not be updated.');
  }

  static async getCellLeadershipHistory(cellId: string): Promise<any[]> {
    if (!this.isAvailable()) throw new Error('Supabase is unavailable. Leadership history cannot be loaded.');
    const { data, error } = await supabase!
      .from('cell_leadership_history')
      .select('*')
      .eq('cell_id', cellId)
      .order('changed_at', { ascending: false });
    if (error) throw new Error(error.message || 'Leadership history could not be loaded.');
    return data || [];
  }

  static async archiveCellRegistrations(cellIds: string[]): Promise<boolean> {
    if (!this.isAvailable() || !cellIds.length) return false;
    try {
      const { error } = await supabase!.rpc('admin_archive_cell_registrations', { p_cell_ids: cellIds });
      if (error) { console.warn('Supabase archiveCellRegistrations error:', error.message); return false; }
      return true;
    } catch (err) { console.warn('Supabase archiveCellRegistrations exception:', err); return false; }
  }

  static async restoreCellRegistrations(cellIds: string[]): Promise<boolean> {
    if (!this.isAvailable() || !cellIds.length) return false;
    try {
      const { error } = await supabase!.rpc('admin_restore_cell_registrations', { p_cell_ids: cellIds });
      if (error) { console.warn('Supabase restoreCellRegistrations error:', error.message); return false; }
      return true;
    } catch (err) { console.warn('Supabase restoreCellRegistrations exception:', err); return false; }
  }

  static async deleteCellRegistrations(cellIds: string[]): Promise<boolean> {
    if (!this.isAvailable() || !cellIds.length) return false;
    try {
      const { error } = await supabase!.rpc('admin_delete_cell_registrations', {
        p_cell_ids: cellIds,
      });
      if (error) {
        console.warn('Supabase deleteCellRegistrations error:', error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.warn('Supabase deleteCellRegistrations exception:', err);
      return false;
    }
  }

  static async getCellById(cellId: string): Promise<Cell | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('cells')
        .select('*')
        .or(`id.eq.${cellId},firebase_id.eq.${cellId}`)
        .maybeSingle();
      if (error) {
        console.warn('Supabase getCellById error:', error.message);
        return null;
      }
      return data ? mapCellFromDb(data) : null;
    } catch (err) {
      console.warn('Supabase getCellById exception:', err);
      return null;
    }
  }

  static async registerCellAndPromoteTutor(input: {
    name: string; location: string; tutorUid: string; leaderName: string; leaderPhone: string;
    regionId?: string; regionName?: string; meetingDay?: string; meetingTime?: string;
    venueAddress?: string; targetAttendance?: number; fullName?: string;
  }): Promise<{ cell: Cell; isExistingAssociated: boolean; duplicatesRemoved: number }> {
    if (!this.isAvailable()) throw new Error('Supabase is unavailable. Cell registration cannot be completed safely.');
    const { data, error } = await supabase!.rpc('register_cell_and_promote_tutor', {
      p_name: input.name,
      p_location: input.location || input.venueAddress || '',
      p_tutor_uid: input.tutorUid,
      p_leader_name: input.leaderName,
      p_leader_phone: input.leaderPhone,
      p_region_id: input.regionId || null,
      p_region_name: input.regionName || null,
      p_meeting_day: input.meetingDay || 'Wednesday',
      p_meeting_time: input.meetingTime || '18:30',
      p_venue_address: input.venueAddress || input.location || null,
      p_target_attendance: Number(input.targetAttendance) || 20,
      p_full_name: input.fullName || input.leaderName,
    });
    if (error) throw new Error(error.message || 'Cell registration failed.');
    const result = Array.isArray(data) ? data[0] : data;
    if (!result?.cell_id) throw new Error('The server did not return the registered cell.');
    const { data: cellRow, error: cellError } = await supabase!.from('cells').select('*').eq('id', result.cell_id).single();
    if (cellError || !cellRow) throw new Error(cellError?.message || 'The registered cell could not be loaded.');
    return {
      cell: mapCellFromDb(cellRow),
      isExistingAssociated: Boolean(result.is_existing_associated),
      duplicatesRemoved: Number(result.duplicates_removed || 0),
    };
  }

  static async upsertCell(cell: Cell): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const payload: any = {
      name: cell.name,
      normalized_name: cell.normalized_name || cell.name.trim().toLowerCase().replace(/[^a-z0-9]/g, ''),
      location: cell.location || cell.venue_address || '',
      meeting_location: cell.meeting_location || '',
      tutor_uid: cell.tutorUid || '',
      code: cell.code || null,
      region_id: cell.region_id || null,
      region_name: cell.region_name || '',
      leader_name: cell.leader_name || '',
      leader_phone: cell.leader_phone || '',
      meeting_day: cell.meeting_day || 'Wednesday',
      meeting_time: cell.meeting_time || '18:30:00',
      venue_address: cell.venue_address || '',
      meeting_latitude: cell.meeting_latitude ?? null,
      meeting_longitude: cell.meeting_longitude ?? null,
      total_members: cell.total_members || 0,
      active_members: cell.active_members || 0,
      new_members: cell.new_members || 0,
      requiring_follow_up: cell.requiring_follow_up || 0,
      status: cell.status || 'Active',
      is_active: cell.is_active ?? true,
      is_archived: cell.is_archived ?? false,
      firebase_id: cell.id,
    };

    try {
      const { error } = await supabase!
        .from('cells')
        .upsert(payload, { onConflict: 'firebase_id' });
      if (error) {
        console.warn('Supabase upsertCell error:', error.message);
        SyncStateService.recordFailedSync({
          table: 'cells',
          id: cell.id,
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('cells', cell.id);
      return true;
    } catch (err: any) {
      console.warn('Supabase upsertCell exception:', err);
      SyncStateService.recordFailedSync({
        table: 'cells',
        id: cell.id,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  // --- Cell Meeting Reports ---
  static async getCellMeetingReports(filters?: { cellId?: string; tutorUid?: string }): Promise<CellMeetingReport[] | null> {
    if (!this.isAvailable()) return null;
    try {
      let query = supabase!.from('cell_meeting_reports').select('*').order('meeting_date', { ascending: false });
      if (filters?.cellId) query = query.eq('cell_id', filters.cellId);
      if (filters?.tutorUid) query = query.eq('tutor_uid', filters.tutorUid);
      const { data, error } = await query;
      if (error) {
        console.warn('Supabase getCellMeetingReports error:', error.message);
        return null;
      }
      return data ? data.map(mapCellMeetingReportFromDb) : [];
    } catch (err) {
      console.warn('Supabase getCellMeetingReports exception:', err);
      return null;
    }
  }

  static async upsertCellMeetingReport(report: CellMeetingReport): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const payload = {
      id: report.id,
      cell_id: report.cellId,
      tutor_uid: report.tutorUid,
      cell_name: report.cellName,
      meeting_date: report.meetingDate,
      meeting_location: report.meetingLocation || null,
      tutor_name: report.tutorName,
      members: report.members || 0,
      active_members: report.activeMembers || 0,
      attendance: report.attendance || 0,
      new_members: report.newMembers || 0,
      absentees: report.absentees || 0,
      follow_up_needed: report.followUpNeeded || 0,
      offering: report.offering !== undefined ? report.offering : 0,
      scriptural_theme: report.scripturalTheme || null,
      scriptures_used: report.scripturesUsed || null,
      tutor_notes: report.tutorNotes || null,
      testimonies: report.testimonies || null,
      tutor_experience: report.tutorExperience || null,
      status: report.status,
      submitted_at: report.submittedAt || new Date().toISOString(),
      late: Boolean(report.late),
      reviewer_comment: report.reviewerComment || null,
      reviewed_by: report.reviewedBy || null,
      reviewed_by_name: report.reviewedByName || null,
      reviewed_at: report.reviewedAt || null,
    };

    try {
      const { error } = await supabase!
        .from('cell_meeting_reports')
        .upsert(payload, { onConflict: 'id' });
      if (error) {
        console.warn('Supabase upsertCellMeetingReport error:', error.message);
        SyncStateService.recordFailedSync({
          table: 'cell_meeting_reports',
          id: report.id,
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('cell_meeting_reports', report.id);
      return true;
    } catch (err: any) {
      console.warn('Supabase upsertCellMeetingReport exception:', err);
      SyncStateService.recordFailedSync({
        table: 'cell_meeting_reports',
        id: report.id,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  // --- Evangelism Reports ---
  static async getEvangelismReports(filters?: { cellId?: string; tutorUid?: string }): Promise<EvangelismReport[] | null> {
    if (!this.isAvailable()) return null;
    try {
      let query = supabase!.from('evangelism_reports').select('*').order('report_date', { ascending: false });
      if (filters?.cellId) query = query.eq('cell_id', filters.cellId);
      if (filters?.tutorUid) query = query.eq('tutor_uid', filters.tutorUid);
      const { data, error } = await query;
      if (error) {
        console.warn('Supabase getEvangelismReports error:', error.message);
        return null;
      }
      return data ? data.map(mapEvangelismReportFromDb) : [];
    } catch (err) {
      console.warn('Supabase getEvangelismReports exception:', err);
      return null;
    }
  }

  static async upsertEvangelismReport(report: EvangelismReport): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const payload = {
      id: report.id,
      cell_id: report.cellId,
      tutor_uid: report.tutorUid,
      cell_name: report.cellName,
      tutor_name: report.tutorName,
      report_date: report.date,
      location: report.location,
      team_members: report.teamMembers || [],
      pre_set_target: report.preSetTarget || 0,
      people_spoken_to: report.peopleSpokenTo || 0,
      contacts_captured: report.contactsCaptured || 0,
      conversions: report.conversions || 0,
      verified_souls_won: report.verifiedSoulsWon || 0,
      interested_in_ministry: report.interestedInMinistry || 0,
      potential_follow_ups: report.potentialFollowUps || 0,
      scriptural_theme: report.scripturalTheme || null,
      scriptures_used: report.scripturesUsed || null,
      message_used: report.messageUsed || '',
      notes: report.notes || '',
      testimonies: report.testimonies || null,
      status: report.status,
      submitted_at: report.submittedAt || new Date().toISOString(),
      late: Boolean(report.late),
      reviewer_comment: report.reviewerComment || null,
      reviewed_by: report.reviewedBy || null,
      reviewed_by_name: report.reviewedByName || null,
      reviewed_at: report.reviewedAt || null,
    };

    try {
      const { error } = await supabase!
        .from('evangelism_reports')
        .upsert(payload, { onConflict: 'id' });
      if (error) {
        console.warn('Supabase upsertEvangelismReport error:', error.message);
        SyncStateService.recordFailedSync({
          table: 'evangelism_reports',
          id: report.id,
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('evangelism_reports', report.id);
      return true;
    } catch (err: any) {
      console.warn('Supabase upsertEvangelismReport exception:', err);
      SyncStateService.recordFailedSync({
        table: 'evangelism_reports',
        id: report.id,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  // --- Evangelism Contacts ---
  static async getEvangelismContacts(filters?: { cellId?: string; tutorUid?: string }): Promise<EvangelismContact[] | null> {
    if (!this.isAvailable()) return null;
    try {
      let query = supabase!.from('evangelism_contacts').select('*').order('date_captured', { ascending: false });
      if (filters?.cellId) query = query.eq('cell_id', filters.cellId);
      if (filters?.tutorUid) query = query.eq('tutor_uid', filters.tutorUid);
      const { data, error } = await query;
      if (error) {
        console.warn('Supabase getEvangelismContacts error:', error.message);
        return null;
      }
      return data ? data.map(mapEvangelismContactFromDb) : [];
    } catch (err) {
      console.warn('Supabase getEvangelismContacts exception:', err);
      return null;
    }
  }

  static async upsertEvangelismContact(contact: EvangelismContact): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const payload = {
      id: contact.id,
      contact_name: contact.contactName || contact.name || 'Unnamed Soul',
      contact_details: contact.contactDetails || contact.phone || null,
      phone: contact.phone || null,
      whatsapp_number: contact.whatsappNumber || null,
      email: contact.email || null,
      date_captured: contact.dateCaptured || new Date().toISOString().split('T')[0],
      evangelism_report_id: contact.evangelismReportId || null,
      evangelism_location: contact.evangelismLocation || contact.location || null,
      legacy_data: contact.legacyData || {},
      cell_id: contact.cellId,
      cell_name: contact.cellName,
      tutor_uid: contact.tutorUid || null,
      tutor_name: contact.tutorName || null,
      assigned_to_name: contact.assignedToName || null,
      follow_up_status: contact.followUpStatus || 'Contacted',
      notes: contact.notes || null,
      follow_up_notes: contact.followUpNotes || null,
      lead_source: contact.leadSource || null,
      contact_attempts: contact.contactAttempts ?? null,
      discipleship_progress: contact.discipleshipProgress == null ? null : String(contact.discipleshipProgress),
      established_date: contact.establishedDate || null,
      completion_date: contact.completionDate || null,
      last_follow_up_date: contact.lastFollowUpDate || null,
      next_follow_up_date: contact.nextFollowUpDate || null,
      history: contact.history || [],
    };

    try {
      const { error } = await supabase!
        .from('evangelism_contacts')
        .upsert(payload, { onConflict: 'id' });
      if (error) {
        console.warn('Supabase upsertEvangelismContact error:', error.message);
        SyncStateService.recordFailedSync({
          table: 'evangelism_contacts',
          id: contact.id,
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('evangelism_contacts', contact.id);
      return true;
    } catch (err: any) {
      console.warn('Supabase upsertEvangelismContact exception:', err);
      SyncStateService.recordFailedSync({
        table: 'evangelism_contacts',
        id: contact.id,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  static async deleteEvangelismContact(id: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      const { error } = await supabase!.from('evangelism_contacts').delete().eq('id', id);
      if (error) {
        SyncStateService.recordFailedSync({
          table: 'evangelism_contacts',
          id,
          action: 'DELETE',
          payload: { id },
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('evangelism_contacts', id);
      return true;
    } catch (err: any) {
      console.warn('Supabase deleteEvangelismContact exception:', err);
      SyncStateService.recordFailedSync({
        table: 'evangelism_contacts',
        id,
        action: 'DELETE',
        payload: { id },
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  // --- Offerings (Dual-Table Reconciliation: 'offerings' <-> 'offering_records') ---
  static async getOfferingRecords(): Promise<OfferingRecord[] | null> {
    if (!this.isAvailable()) return null;
    try {
      // 1. Primary Live Table: 'offerings'
      const { data: offData, error: offError } = await supabase!
        .from('offerings')
        .select('*')
        .order('meeting_date', { ascending: false });

      if (!offError && offData) {
        return offData.map(mapOfferingRecordFromDb);
      }

      // 2. Compatibility Fallback: 'offering_records'
      const { data, error } = await supabase!
        .from('offering_records')
        .select('*')
        .order('meeting_date', { ascending: false });
      if (error) {
        console.warn('Supabase getOfferingRecords error:', error.message);
        return null;
      }
      return data ? data.map(mapOfferingRecordFromDb) : [];
    } catch (err) {
      console.warn('Supabase getOfferingRecords exception:', err);
      return null;
    }
  }

  static async upsertOfferingRecord(offering: OfferingRecord): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const payload = {
      id: offering.id,
      report_id: offering.reportId,
      cell_id: offering.cellId,
      cell_name: offering.cellName,
      tutor_uid: offering.tutorUid || null,
      tutor_name: offering.tutorName || null,
      amount: offering.amount || 0,
      currency: offering.currency || 'GHS',
      meeting_date: offering.meetingDate,
      week_label: offering.weekLabel || null,
      submitted_at: offering.submittedAt || new Date().toISOString(),
      status: offering.status,
    };

    try {
      // Upsert to primary table 'offerings'
      const { error: offErr } = await supabase!
        .from('offerings')
        .upsert(payload, { onConflict: 'id' });

      if (!offErr) {
        SyncStateService.recordSuccessfulSync('offerings', offering.id);
        // Also keep offering_records synchronized if present
        try {
          await supabase!.from('offering_records').upsert(payload, { onConflict: 'id' });
        } catch {}
        return true;
      }

      // Fallback to 'offering_records'
      const { error: recErr } = await supabase!
        .from('offering_records')
        .upsert(payload, { onConflict: 'id' });

      if (!recErr) {
        SyncStateService.recordSuccessfulSync('offering_records', offering.id);
        return true;
      }

      const errMsg = offErr?.message || recErr?.message || 'Failed upserting offering';
      console.warn('Supabase upsertOfferingRecord error:', errMsg);
      SyncStateService.recordFailedSync({
        table: 'offerings',
        id: offering.id,
        payload,
        errorMessage: errMsg,
      });
      return false;
    } catch (err: any) {
      console.warn('Supabase upsertOfferingRecord exception:', err);
      SyncStateService.recordFailedSync({
        table: 'offerings',
        id: offering.id,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  static async uploadChatAttachment(userUid: string, file: File, onProgress?: (progress: number) => void, uploadKey?: string, isRetry = false): Promise<{ name: string; path: string; mimeType: string; size: number }> {
    const extension = file.name.split('.').pop()?.toLowerCase() || '';
    const extensionMime: Record<string, string> = {
      jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
      webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', avif: 'image/avif',
      mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4v: 'video/mp4', '3gp': 'video/3gpp',
      pdf: 'application/pdf', doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xls: 'application/vnd.ms-excel',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ppt: 'application/vnd.ms-powerpoint',
      pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      txt: 'text/plain', csv: 'text/csv', rtf: 'application/rtf', zip: 'application/zip',
      mp3: 'audio/mpeg', m4a: 'audio/mp4', m4b: 'audio/mp4', aac: 'audio/aac',
      ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/opus', weba: 'audio/webm',
      wav: 'audio/wav', flac: 'audio/flac', amr: 'audio/amr', mid: 'audio/midi',
      midi: 'audio/midi', aif: 'audio/aiff', aiff: 'audio/aiff', caf: 'audio/x-caf',
      wma: 'audio/x-ms-wma', '3gpp': 'audio/3gpp',
    };
    const providedMime = (file.type || '').toLowerCase();
    const mimeType = providedMime && providedMime !== 'application/octet-stream'
      ? providedMime
      : extensionMime[extension] || providedMime || 'application/octet-stream';
    if (file.size > 50 * 1024 * 1024) throw new Error(`${file.name || 'This attachment'} is larger than the 50 MB limit.`);

    // Chat media must be stored in the authenticated shared bucket so every signed-in
    // device can retrieve it. Preserve the actual Storage error for the composer instead
    // of swallowing it and leaving the sender with an unexplained failed send.
    if (!this.isAvailable() || !supabase) {
      throw new Error('FNI cloud storage is not available. Check your connection and sign in again.');
    }

    // Read the cached authenticated session once. Avoid an extra getUser network
    // round-trip before starting the binary upload request.
    const { data: authData, error: authError } = await supabase.auth.getSession();
    const session = authData.session;
    const authUid = session?.user?.id;
    const accessToken = session?.access_token;
    if (authError || !authUid || !accessToken) {
      throw new Error('Your FNI session has expired. Sign in again before uploading this attachment.');
    }

    const uploadFile = await this.prepareChatUploadFile(file, mimeType);
    const uploadMimeType = uploadFile.type || mimeType;
    const safeName = (uploadFile.name || file.name || 'attachment').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-90) || 'attachment';
    // Storage RLS scopes the first path segment to auth.uid(), not the profile display ID.
    const stableKey = uploadKey ? uploadKey.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80) : crypto.randomUUID();
    const objectName = `${stableKey}-${safeName}`;
    const path = `${authUid}/${objectName}`;

    try {
      let alreadyUploaded = false;
      if (uploadKey && isRetry) {
        const { data: existingObjects, error: listError } = await supabase.storage.from('fni-chat-media').list(authUid, { search: objectName });
        alreadyUploaded = !listError && Boolean(existingObjects?.some(object => object.name === objectName));
      }
      if (alreadyUploaded) {
        onProgress?.(100);
      } else {
      await new Promise<void>((resolve, reject) => {
        const encodedPath = path.split('/').map(segment => encodeURIComponent(segment)).join('/');
        const request = new XMLHttpRequest();
        request.open('POST', `${supabaseUrl}/storage/v1/object/fni-chat-media/${encodedPath}`);
        request.setRequestHeader('apikey', supabaseAnonKey);
        request.setRequestHeader('Authorization', `Bearer ${accessToken}`);
        request.setRequestHeader('Content-Type', uploadMimeType);
        request.setRequestHeader('cache-control', 'max-age=3600');
        request.setRequestHeader('x-upsert', 'false');
        request.upload.addEventListener('progress', event => {
          if (event.lengthComputable) onProgress?.(Math.min(99, Math.round(event.loaded / event.total * 100)));
        });
        request.addEventListener('load', () => {
          if (request.status >= 200 && request.status < 300) {
            onProgress?.(100);
            resolve();
            return;
          }
          let detail = 'Storage rejected the upload.';
          let responseBody: any = null;
          try { responseBody = JSON.parse(request.responseText); detail = responseBody?.message || detail; } catch { /* retain fallback */ }
          if (isRetry && (request.status === 409 || responseBody?.statusCode === 'Duplicate' || /already exists|duplicate/i.test(detail))) {
            onProgress?.(100);
            resolve();
            return;
          }
          reject(new Error(detail));
        });
        request.addEventListener('error', () => reject(new Error('Network error while uploading attachment.')));
        request.addEventListener('abort', () => reject(new Error('Attachment upload was cancelled.')));
        request.send(uploadFile);
      });
      }

      // Persist the stable private Storage object path, never a short-lived signed URL.
      // Each recipient resolves a fresh signed URL when rendering the attachment.
      return { name: uploadFile.name || safeName, path, mimeType: uploadMimeType, size: uploadFile.size };
    } catch (storageErr: any) {
      console.error('Supabase chat media upload failed:', {
        name: file.name,
        type: mimeType,
        size: file.size,
        message: storageErr?.message || String(storageErr),
        statusCode: storageErr?.statusCode,
      });
      const detail = storageErr?.message || 'Storage rejected the upload.';
      throw new Error(`Could not upload ${file.name || 'attachment'}: ${detail}`);
    }
  }


  /** Resize/compress large browser-decodable images before upload. */
  private static async prepareChatUploadFile(file: File, mimeType: string): Promise<File> {
    if (!mimeType.startsWith('image/') || file.size < 1.5 * 1024 * 1024 || !('createImageBitmap' in window)) {
      return file.type === mimeType ? file : new File([file], file.name, { type: mimeType, lastModified: file.lastModified });
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) return file;
    try {
      const bitmap = await createImageBitmap(file);
      const maxEdge = 1920;
      const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
      if (scale === 1 && file.size < 3 * 1024 * 1024) { bitmap.close(); return file; }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) { bitmap.close(); return file; }
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const outputType = mimeType === 'image/png' ? 'image/png' : 'image/webp';
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, outputType, 0.84));
      if (!blob || blob.size >= file.size) return file;
      const name = outputType === 'image/webp' ? file.name.replace(/\.[^.]+$/, '') + '.webp' : file.name;
      return new File([blob], name, { type: outputType, lastModified: file.lastModified });
    } catch (error) {
      console.warn('FNI image optimization skipped; uploading original:', error);
      return file;
    }
  };

  static async getChatAttachmentUrl(path: string): Promise<string | null> {
    if (!this.isAvailable() || !path) return null;
    let objectPath = path;
    // Compatibility with older messages that stored a signed URL rather than its object path.
    if (/^https?:\/\//i.test(path)) {
      try {
        const parsed = new URL(path);
        const marker = '/storage/v1/object/sign/fni-chat-media/';
        const index = parsed.pathname.indexOf(marker);
        if (index >= 0) objectPath = decodeURIComponent(parsed.pathname.slice(index + marker.length));
        else return path;
      } catch {
        return null;
      }
    }
    if (objectPath.startsWith('data:') || objectPath.startsWith('blob:')) return objectPath;
    const { data, error } = await supabase!.storage.from('fni-chat-media').createSignedUrl(objectPath, 60 * 60 * 24);
    if (error) {
      console.warn('Chat attachment signed URL could not be refreshed:', error.message);
      return null;
    }
    return data.signedUrl;
  }

  static async deleteMessageForEveryone(messageId: string, scope: 'private' | 'community'): Promise<boolean> {
    if (!this.isAvailable() || !messageId) return false;
    const rpc = scope === 'private' ? 'fni_delete_private_message_for_everyone' : 'fni_delete_community_message_for_everyone';
    try {
      const { data, error } = await supabase!.rpc(rpc, { p_message_id: messageId });
      if (error) {
        console.warn('Delete-for-everyone RPC failed:', error.message);
        return false;
      }
      return data === true;
    } catch (error) {
      console.warn('Delete-for-everyone request failed:', error);
      return false;
    }
  }

  // --- Private Messages ---
  static async getPrivateMessages(userUid: string, viewerUid?: string): Promise<PrivateMessage[] | null> {
    if (!this.isAvailable()) return null;
    try {
      // Fetch every page so long-running private conversations are never truncated.
      const rows: any[] = [];
      const pageSize = 500;
      for (let from = 0; ; from += pageSize) {
        let query = supabase!.from('private_messages').select('*');
        // Empty UID is reserved for the administrator inbox; database RLS
        // limits that unfiltered query to active administrators.
        if (userUid) query = query.or(`sender_uid.eq.${userUid},recipient_uid.eq.${userUid}`);
        const { data, error } = await query.order('created_at', { ascending: true }).range(from, from + pageSize - 1);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < pageSize) break;
      }

      const messages = rows.map(mapPrivateMessageFromDb);
      if (!rows.length) return messages;
      const messageIds = rows.map(row => row.id);
      const reactionRows: any[] = [];
      for (let offset = 0; offset < messageIds.length; offset += 500) {
        const { data, error } = await supabase!
          .from('private_message_reactions')
          .select('message_id,user_id,user_name,emoji')
          .in('message_id', messageIds.slice(offset, offset + 500));
        if (error) throw error;
        reactionRows.push(...(data || []));
      }

      const grouped = new Map<string, Record<string, string[]>>();
      reactionRows.forEach(row => {
        const reactions = grouped.get(row.message_id) || {};
        reactions[row.emoji] = [...(reactions[row.emoji] || []), row.user_name];
        grouped.set(row.message_id, reactions);
      });

      const pinOwner = viewerUid || userUid;
      const pinnedIds = new Set<string>();
      if (pinOwner) {
        for (let offset = 0; offset < messageIds.length; offset += 500) {
          const { data, error } = await supabase!
            .from('private_message_pins')
            .select('message_id')
            .eq('user_id', pinOwner)
            .in('message_id', messageIds.slice(offset, offset + 500));
          if (error) throw error;
          (data || []).forEach(row => pinnedIds.add(row.message_id));
        }
      }

      return messages.map(message => ({
        ...message,
        reactions: grouped.get(message.id) || {},
        isPinned: Boolean(message.isPinned || pinnedIds.has(message.id)),
      }));
    } catch (err) {
      console.warn('Private messages could not be loaded:', err);
      return null;
    }
  }

  /**
   * High-performance targeted query for a single direct conversation.
   * Fetches only the active conversation's messages up to limit (default 50)
   * in a single fast query with parallel reactions and pins.
   */
  static async getDirectConversationMessages(
    userA: string,
    userB: string,
    options?: { limit?: number; before?: string; isAdmin?: boolean }
  ): Promise<PrivateMessage[] | null> {
    if (!this.isAvailable()) return null;
    try {
      const limit = Math.min(options?.limit || 50, 100);
      let query = supabase!.from('private_messages').select('*');

      if (options?.isAdmin) {
        query = query.or(
          `and(sender_uid.eq.${userA},recipient_uid.in.('admin',${userB})),and(sender_uid.eq.${userB},recipient_uid.eq.${userA})`
        );
      } else if (userB === 'admin') {
        query = query.or(
          `and(sender_uid.eq.${userA},recipient_uid.eq.admin),and(recipient_uid.eq.${userA},sender_role.in.(admin,super_admin,national_admin))`
        );
      } else if (userA === userB) {
        query = query.eq('sender_uid', userA).eq('recipient_uid', userA);
      } else {
        query = query.or(
          `and(sender_uid.eq.${userA},recipient_uid.eq.${userB}),and(sender_uid.eq.${userB},recipient_uid.eq.${userA})`
        );
      }

      if (options?.before) {
        query = query.lt('created_at', options.before);
      }

      const { data, error } = await query
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) {
        // Fall back gracefully to full query if custom PostgREST filter is restricted
        return this.getPrivateMessages(userA, userB);
      }

      const rows = (data || []).reverse();
      const messages = rows.map(mapPrivateMessageFromDb);
      if (!messages.length) return messages;

      const messageIds = messages.map(m => m.id);

      // Fetch reactions and pins concurrently in single bounded requests
      const [reactionsRes, pinsRes] = await Promise.all([
        supabase!
          .from('private_message_reactions')
          .select('message_id,user_id,user_name,emoji')
          .in('message_id', messageIds),
        supabase!
          .from('private_message_pins')
          .select('message_id')
          .eq('user_id', userB || userA)
          .in('message_id', messageIds),
      ]);

      const groupedReactions = new Map<string, Record<string, string[]>>();
      (reactionsRes.data || []).forEach(row => {
        const reactions = groupedReactions.get(row.message_id) || {};
        reactions[row.emoji] = [...(reactions[row.emoji] || []), row.user_name];
        groupedReactions.set(row.message_id, reactions);
      });

      const pinnedIds = new Set<string>((pinsRes.data || []).map(r => r.message_id));

      return messages.map(message => ({
        ...message,
        reactions: groupedReactions.get(message.id) || message.reactions || {},
        isPinned: pinnedIds.has(message.id) || Boolean(message.isPinned),
      }));
    } catch (err) {
      console.warn('getDirectConversationMessages fallback:', err);
      return this.getPrivateMessages(userA, userB);
    }
  }

  static async getPrivateChatPreference(
    userUid: string,
    conversationId: string
  ): Promise<{ clearedAt: string | null; deletedAt: string | null } | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('private_chat_preferences')
        .select('cleared_at,deleted_at')
        .eq('user_id', userUid)
        .eq('conversation_id', conversationId)
        .maybeSingle();
      if (error) throw error;
      return { clearedAt: data?.cleared_at || null, deletedAt: data?.deleted_at || null };
    } catch (error) {
      console.warn('Could not load personal private-chat settings:', error);
      return null;
    }
  }

  static async savePrivateChatPreference(
    userUid: string,
    conversationId: string,
    updates: { clearedAt?: string | null; deletedAt?: string | null }
  ): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const existing = await this.getPrivateChatPreference(userUid, conversationId);
    if (!existing) return false;
    const payload = {
      user_id: userUid,
      conversation_id: conversationId,
      cleared_at: updates.clearedAt !== undefined ? updates.clearedAt : existing.clearedAt,
      deleted_at: updates.deletedAt !== undefined ? updates.deletedAt : existing.deletedAt,
      updated_at: new Date().toISOString(),
    };
    try {
      const { error } = await supabase!
        .from('private_chat_preferences')
        .upsert(payload, { onConflict: 'user_id,conversation_id' });
      if (error) throw error;
      return true;
    } catch (error) {
      console.warn('Could not save personal private-chat settings:', error);
      return false;
    }
  }

  static async getHiddenPrivateMessageIds(userUid: string): Promise<string[] | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('private_message_hidden_for_user')
        .select('message_id')
        .eq('user_id', userUid);
      if (error) throw error;
      return (data || []).map(row => row.message_id);
    } catch (error) {
      console.warn('Could not load personal message visibility settings:', error);
      return null;
    }
  }

  static async hidePrivateMessageForUser(userUid: string, messageId: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      const { error } = await supabase!
        .from('private_message_hidden_for_user')
        .upsert({ user_id: userUid, message_id: messageId }, { onConflict: 'user_id,message_id' });
      if (error) throw error;
      return true;
    } catch (error) {
      console.warn('Could not hide private message for this user:', error);
      return false;
    }
  }

  static async hideCommunityMessageForUser(userUid: string, messageId: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      const { error } = await supabase!
        .from('community_message_hidden_for_user')
        .upsert({ user_id: userUid, message_id: messageId }, { onConflict: 'user_id,message_id' });
      if (error) throw error;
      return true;
    } catch (error) {
      console.warn('Could not hide community message for this user:', error);
      return false;
    }
  }

  static async getPrivateMessageById(messageId: string): Promise<PrivateMessage | null> {
    if (!this.isAvailable() || !messageId) return null;
    const { data, error } = await supabase!
      .from('private_messages')
      .select('*')
      .eq('id', messageId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapPrivateMessageFromDb(data) : null;
  }

  static async sendPrivateMessage(msg: PrivateMessage): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const payload = {
      id: msg.id,
      sender_uid: msg.senderUid,
      sender_name: msg.senderName,
      sender_role: msg.senderRole,
      recipient_uid: msg.recipientUid,
      recipient_name: msg.recipientName,
      cell_id: msg.cellId || null,
      cell_name: msg.cellName || null,
      content: msg.content,
      created_at: msg.createdAt,
      is_read: Boolean(msg.isRead),
      read_at: msg.readAt || null,
      reply_to: msg.replyTo || null,
      attachments: msg.attachments || [],
      mentions: msg.mentions || [],
      deleted_for_everyone_at: msg.deletedForEveryoneAt || null,
    };

    try {
      // Use a plain INSERT rather than upsert. Upsert requests UPDATE rights
      // on conflict and can be rejected by private-message RLS policies even
      // for a brand-new message. Each message receives a unique generated ID.
      const { error } = await supabase!.from('private_messages').insert(payload);
      if (error) {
        if (error.code === '23505') {
          const { data: existing } = await supabase!.from('private_messages').select('id').eq('id', msg.id).maybeSingle();
          if (existing?.id === msg.id) return true;
        }
        SyncStateService.recordFailedSync({
          table: 'private_messages',
          id: msg.id,
          payload,
          errorMessage: error.message,
        });
        console.warn('Private message insert failed:', error.message);
        throw new Error(error.message || 'Private message insert was rejected.');
      }
      SyncStateService.recordSuccessfulSync('private_messages', msg.id);
      return true;
    } catch (err: any) {
      SyncStateService.recordFailedSync({
        table: 'private_messages',
        id: msg.id,
        payload,
        errorMessage: err?.message || String(err),
      });
      throw new Error(err?.message || 'Private message could not be saved.');
    }
  }

  static async togglePrivateMessageReaction(
    messageId: string,
    userId: string,
    userName: string,
    emoji: string
  ): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      // FNI rule: 1 active reaction per user per message
      const { data: existing, error: lookupError } = await supabase!
        .from('private_message_reactions')
        .select('id, emoji')
        .eq('message_id', messageId)
        .eq('user_id', userId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) {
        if (existing.emoji === emoji) {
          // Toggle off: remove reaction
          const { error } = await supabase!
            .from('private_message_reactions')
            .delete()
            .eq('id', existing.id);
          if (error) throw error;
          return true;
        } else {
          // Replace with newly chosen emoji
          const { error } = await supabase!
            .from('private_message_reactions')
            .update({ emoji, user_name: userName })
            .eq('id', existing.id);
          if (error) throw error;
          return true;
        }
      }
      // Insert new reaction
      const { error } = await supabase!
        .from('private_message_reactions')
        .insert({ message_id: messageId, user_id: userId, user_name: userName, emoji });
      if (error) throw error;
      return true;
    } catch (error) {
      console.warn('Private message reaction failed:', error);
      return false;
    }
  }

  static async setPrivateMessagePin(
    messageId: string,
    _userId: string,
    pinned: boolean
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isAvailable()) return { success: false, error: 'Database unavailable' };
    try {
      // The server verifies that the caller belongs to this conversation and
      // updates the shared pin state atomically. Never treat a failed RPC as success.
      const { data, error } = await supabase!.rpc('set_private_message_pin', {
        p_message_id: messageId,
        p_pinned: pinned,
      });
      if (error) return { success: false, error: error.message || 'Private message pin failed.' };
      if (data !== true) return { success: false, error: 'The private message pin was not saved. Please try again.' };
      return { success: true };
    } catch (error: any) {
      console.warn('Private message pin failed:', error);
      return { success: false, error: error?.message || 'Failed to update private message pin' };
    }
  }

  // --- Community Messages ---
  static async getCommunityMessages(): Promise<CommunityMessage[] | null> {
    if (!this.isAvailable()) return null;
    try {
      // Load the complete conversation in pages; a single .limit(100) meant
      // older messages disappeared even though they still existed in the database.
      const rows: any[] = [];
      const pageSize = 500;
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase!
          .from('community_messages')
          .select('*')
          .order('created_at', { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) return null;
        rows.push(...(data || []));
        if (!data || data.length < pageSize) break;
      }
      const messages = rows.map(mapCommunityMessageFromDb);
      if (rows.length === 0) return messages;

      // Fetch reactions in bounded batches to stay within PostgREST URL limits.
      const reactionRows: any[] = [];
      for (let offset = 0; offset < rows.length; offset += 500) {
        const ids = rows.slice(offset, offset + 500).map(row => row.id);
        const { data, error } = await supabase!
          .from('community_message_reactions')
          .select('message_id,user_id,user_name,emoji')
          .in('message_id', ids);
        if (error || !data) continue;
        reactionRows.push(...data);
      }

      const grouped = new Map<string, Record<string, string[]>>();
      reactionRows.forEach(row => {
        const reactions = grouped.get(row.message_id) || {};
        reactions[row.emoji] = [...(reactions[row.emoji] || []), row.user_name];
        grouped.set(row.message_id, reactions);
      });
      return messages.map(message => ({
        ...message,
        reactions: grouped.get(message.id) || message.reactions || {},
      }));
    } catch (err) {
      return null;
    }
  }

  /**
   * Fast targeted query for community messages with bounded limit (default 50).
   */
  static async getCommunityMessagesOptimized(options?: { limit?: number; before?: string }): Promise<CommunityMessage[] | null> {
    if (!this.isAvailable()) return null;
    try {
      const limit = Math.min(options?.limit || 50, 100);
      let query = supabase!.from('community_messages').select('*');

      if (options?.before) {
        query = query.lt('created_at', options.before);
      }

      const { data, error } = await query
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) {
        return this.getCommunityMessages();
      }

      const rows = (data || []).reverse();
      const messages = rows.map(mapCommunityMessageFromDb);
      if (!messages.length) return messages;

      const messageIds = messages.map(m => m.id);
      const { data: reactionRows } = await supabase!
        .from('community_message_reactions')
        .select('message_id,user_id,user_name,emoji')
        .in('message_id', messageIds);

      const grouped = new Map<string, Record<string, string[]>>();
      (reactionRows || []).forEach(row => {
        const reactions = grouped.get(row.message_id) || {};
        reactions[row.emoji] = [...(reactions[row.emoji] || []), row.user_name];
        grouped.set(row.message_id, reactions);
      });

      return messages.map(m => ({
        ...m,
        reactions: grouped.get(m.id) || m.reactions || {},
      }));
    } catch (err) {
      console.warn('getCommunityMessagesOptimized fallback:', err);
      return this.getCommunityMessages();
    }
  }

  /**
   * Durable reconnect catch-up: fetch every community message newer than the
   * viewer's last cached message. Realtime is an instant-delivery channel, not
   * a history queue, so reconnects must always reconcile against Postgres.
   */
  static async getCommunityMessagesSince(after: string): Promise<CommunityMessage[] | null> {
    if (!this.isAvailable()) return null;
    try {
      const rows: any[] = [];
      const pageSize = 500;
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase!
          .from('community_messages')
          .select('*')
          .gte('created_at', after)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < pageSize) break;
      }

      const messages = rows.map(mapCommunityMessageFromDb);
      const reactionRows: any[] = [];
      for (let offset = 0; offset < rows.length; offset += 500) {
        const ids = rows.slice(offset, offset + 500).map(row => row.id);
        const { data, error } = await supabase!
          .from('community_message_reactions')
          .select('message_id,user_id,user_name,emoji')
          .in('message_id', ids);
        if (error) throw error;
        reactionRows.push(...(data || []));
      }

      const grouped = new Map<string, Record<string, string[]>>();
      reactionRows.forEach(row => {
        const reactions = grouped.get(row.message_id) || {};
        reactions[row.emoji] = [...(reactions[row.emoji] || []), row.user_name];
        grouped.set(row.message_id, reactions);
      });
      return messages.map(message => ({
        ...message,
        reactions: grouped.get(message.id) || message.reactions || {},
      }));
    } catch (error) {
      console.warn('Supabase community message catch-up failed:', error);
      return null;
    }
  }

  static async getCommunityDeletedMessageIds(): Promise<string[] | null> {
    if (!this.isAvailable()) return null;
    try {
      const ids: string[] = [];
      const pageSize = 500;
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase!
          .from('community_messages')
          .select('id')
          .not('deleted_for_everyone_at', 'is', null)
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        ids.push(...(data || []).map(row => row.id));
        if (!data || data.length < pageSize) break;
      }
      return ids;
    } catch (error) {
      console.warn('Could not refresh community deletion tombstones:', error);
      return null;
    }
  }

  static async getCommunityMessageById(messageId: string): Promise<CommunityMessage | null> {
    if (!this.isAvailable() || !messageId) return null;
    const { data, error } = await supabase!
      .from('community_messages')
      .select('*')
      .eq('id', messageId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapCommunityMessageFromDb(data) : null;
  }

  static async sendCommunityMessage(msg: CommunityMessage): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const payload: any = {
      id: msg.id,
      sender_uid: msg.senderUid,
      sender_name: msg.senderName,
      sender_role: msg.senderRole,
      cell_name: msg.cellName || null,
      content: msg.content,
      created_at: msg.createdAt,
      category: msg.category || 'general',
      reply_to: msg.replyTo || null,
      mentions: msg.mentions || [],
      reactions: msg.reactions || {},
      attachments: msg.attachments || [],
      deleted_for_everyone_at: msg.deletedForEveryoneAt || null,
    };
    if (msg.groupId) {
      payload.group_id = msg.groupId;
    }

    try {
      const { error } = await supabase!.from('community_messages').insert(payload);
      if (error) {
        if (error.code === '23505') {
          const { data: existing } = await supabase!.from('community_messages').select('id').eq('id', msg.id).maybeSingle();
          if (existing?.id === msg.id) return true;
        }
        SyncStateService.recordFailedSync({
          table: 'community_messages',
          id: msg.id,
          action: 'INSERT',
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('community_messages', msg.id);
      return true;
    } catch (err: any) {
      SyncStateService.recordFailedSync({
        table: 'community_messages',
        id: msg.id,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  static async toggleCommunityMessageReaction(
    messageId: string,
    userId: string,
    userName: string,
    emoji: string
  ): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      // FNI rule: 1 active reaction per user per message
      const { data: existing, error: lookupError } = await supabase!
        .from('community_message_reactions')
        .select('id, emoji')
        .eq('message_id', messageId)
        .eq('user_id', userId)
        .maybeSingle();
      if (lookupError) return false;

      if (existing) {
        if (existing.emoji === emoji) {
          // Toggle off: remove
          const { error } = await supabase!
            .from('community_message_reactions')
            .delete()
            .eq('id', existing.id);
          return !error;
        } else {
          // Replace
          const { error } = await supabase!
            .from('community_message_reactions')
            .update({ emoji, user_name: userName })
            .eq('id', existing.id);
          return !error;
        }
      }

      // Insert new
      const { error } = await supabase!
        .from('community_message_reactions')
        .insert({
          message_id: messageId,
          user_id: userId,
          user_name: userName,
          emoji,
        });
      return !error;
    } catch (err) {
      console.warn('Community reaction sync notice:', err);
      return false;
    }
  }

  static async setCommunityMessagePin(
    messageId: string,
    pinned: boolean,
    notifyMembers?: boolean,
    _pinnerDetails?: { uid: string; name: string }
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isAvailable()) return { success: false, error: 'Database unavailable' };
    try {
      const { data, error } = await supabase!.rpc('set_community_message_pin', {
        p_message_id: messageId,
        p_pinned: pinned,
        p_notify: Boolean(notifyMembers),
      });
      if (error) return { success: false, error: error.message };
      if (data !== true) return { success: false, error: 'The community pin was not saved. Please try again.' };
      return { success: true };
    } catch (error: any) {
      console.warn('Community message pin update failed:', error);
      return { success: false, error: error?.message || 'Could not update community message pin' };
    }
  }

  static async getMessageReactionParticipants(
    messageId: string,
    isCommunity: boolean
  ): Promise<MessageReactionParticipant[]> {
    if (!this.isAvailable()) return [];
    try {
      const table = isCommunity ? 'community_message_reactions' : 'private_message_reactions';
      const { data: reactions, error } = await supabase!
        .from(table)
        .select('id, message_id, user_id, user_name, emoji, created_at')
        .eq('message_id', messageId);
      if (error || !reactions) return [];

      const userIds = [...new Set(reactions.map((r: any) => r.user_id))];
      const profileMap = new Map<string, { avatarUrl?: string; role?: string }>();
      if (userIds.length > 0) {
        const { data: profiles } = await supabase!
          .from('profiles')
          .select('id, photo_url, role')
          .in('id', userIds);
        (profiles || []).forEach((p: any) => {
          profileMap.set(p.id, { avatarUrl: p.photo_url, role: p.role });
        });
      }

      return reactions.map((r: any) => {
        const prof = profileMap.get(r.user_id);
        return {
          id: r.id,
          message_id: r.message_id,
          user_id: r.user_id,
          user_name: r.user_name || 'Member',
          userId: r.user_id,
          userName: r.user_name || 'Member',
          avatarUrl: prof?.avatarUrl,
          avatar_url: prof?.avatarUrl,
          role: prof?.role,
          emoji: r.emoji,
          createdAt: r.created_at,
          created_at: r.created_at,
        };
      });
    } catch (err) {
      console.warn('Could not fetch reaction participants:', err);
      return [];
    }
  }

  // --- User Pinned Chats ---
  static async getUserPinnedChats(userId: string): Promise<UserPinnedChat[]> {
    if (!this.isAvailable()) {
      try {
        const local = localStorage.getItem(`fni_pinned_chats_${userId}`);
        return local ? JSON.parse(local) : [];
      } catch {
        return [];
      }
    }
    try {
      const { data, error } = await supabase!
        .from('user_pinned_chats')
        .select('*')
        .eq('user_id', userId)
        .order('order_index', { ascending: true })
        .order('pinned_at', { ascending: false });
      if (error) throw error;
      const result: UserPinnedChat[] = (data || []).map((row: any) => ({
        id: row.id,
        user_id: row.user_id,
        chat_id: row.chat_id,
        order_index: row.order_index,
        pinned_at: row.pinned_at,
        userId: row.user_id,
        chatId: row.chat_id,
        orderIndex: row.order_index,
        pinnedAt: row.pinned_at,
      }));
      try {
        localStorage.setItem(`fni_pinned_chats_${userId}`, JSON.stringify(result));
      } catch {}
      return result;
    } catch (err) {
      console.warn('Could not load user pinned chats:', err);
      try {
        const local = localStorage.getItem(`fni_pinned_chats_${userId}`);
        return local ? JSON.parse(local) : [];
      } catch {
        return [];
      }
    }
  }

  static async pinChat(userId: string, chatId: string, orderIndex?: number): Promise<boolean> {
    try {
      const currentPinned = await this.getUserPinnedChats(userId);
      const nextIndex = orderIndex !== undefined ? orderIndex : currentPinned.length;
      if (this.isAvailable()) {
        const { error } = await supabase!
          .from('user_pinned_chats')
          .upsert(
            {
              user_id: userId,
              chat_id: chatId,
              order_index: nextIndex,
              pinned_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,chat_id' }
          );
        if (error) throw error;
      }
      const updated = currentPinned.filter(c => (c.chatId || c.chat_id) !== chatId);
      updated.push({
        id: `pin-${chatId}`,
        user_id: userId,
        chat_id: chatId,
        order_index: nextIndex,
        pinned_at: new Date().toISOString(),
        userId,
        chatId,
        orderIndex: nextIndex,
        pinnedAt: new Date().toISOString(),
      });
      localStorage.setItem(`fni_pinned_chats_${userId}`, JSON.stringify(updated));
      return true;
    } catch (err) {
      console.warn('pinChat failed:', err);
      return false;
    }
  }

  static async unpinChat(userId: string, chatId: string): Promise<boolean> {
    try {
      if (this.isAvailable()) {
        const { error } = await supabase!
          .from('user_pinned_chats')
          .delete()
          .eq('user_id', userId)
          .eq('chat_id', chatId);
        if (error) throw error;
      }
      const current = await this.getUserPinnedChats(userId);
      const updated = current.filter(c => (c.chatId || c.chat_id) !== chatId);
      localStorage.setItem(`fni_pinned_chats_${userId}`, JSON.stringify(updated));
      return true;
    } catch (err) {
      console.warn('unpinChat failed:', err);
      return false;
    }
  }

  static async reorderPinnedChats(
    userId: string,
    orderedChatIds: string[]
  ): Promise<boolean> {
    try {
      if (this.isAvailable()) {
        for (let idx = 0; idx < orderedChatIds.length; idx++) {
          await supabase!
            .from('user_pinned_chats')
            .update({ order_index: idx })
            .eq('user_id', userId)
            .eq('chat_id', orderedChatIds[idx]);
        }
      }
      const current = await this.getUserPinnedChats(userId);
      const reordered = orderedChatIds.map((id, index) => {
        const found = current.find(c => (c.chatId || c.chat_id) === id);
        return found
          ? { ...found, orderIndex: index, order_index: index }
          : {
              id: `pin-${id}`,
              user_id: userId,
              chat_id: id,
              order_index: index,
              pinned_at: new Date().toISOString(),
              userId,
              chatId: id,
              orderIndex: index,
              pinnedAt: new Date().toISOString(),
            };
      });
      localStorage.setItem(`fni_pinned_chats_${userId}`, JSON.stringify(reordered));
      return true;
    } catch (err) {
      console.warn('reorderPinnedChats failed:', err);
      return false;
    }
  }

  // --- Personal Chat Folders ---
  static async getUserChatFolders(userId: string): Promise<ChatFolder[]> {
    if (!userId) return [];
    if (!this.isAvailable()) {
      try {
        const local = localStorage.getItem(`fni_chat_folders_${userId}`);
        return local ? JSON.parse(local) : [];
      } catch {
        return [];
      }
    }
    try {
      const { data, error } = await supabase!
        .from('chat_folders')
        .select('*')
        .eq('user_id', userId)
        .order('position', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) {
        console.warn('getUserChatFolders supabase error, falling back to local cache:', error.message);
        const local = localStorage.getItem(`fni_chat_folders_${userId}`);
        return local ? JSON.parse(local) : [];
      }
      const folders: ChatFolder[] = (data || []).map((row: any) => ({
        id: row.id,
        user_id: row.user_id,
        name: row.name,
        icon: row.icon || 'folder',
        color: row.color || 'blue',
        position: row.position ?? 0,
        included_chat_ids: Array.isArray(row.included_chat_ids) ? row.included_chat_ids : [],
        excluded_chat_ids: Array.isArray(row.excluded_chat_ids) ? row.excluded_chat_ids : [],
        include_all_groups: Boolean(row.include_all_groups),
        include_all_direct: Boolean(row.include_all_direct),
        created_at: row.created_at,
        updated_at: row.updated_at,
      }));
      try {
        localStorage.setItem(`fni_chat_folders_${userId}`, JSON.stringify(folders));
      } catch {}
      return folders;
    } catch (err) {
      console.warn('getUserChatFolders exception:', err);
      try {
        const local = localStorage.getItem(`fni_chat_folders_${userId}`);
        return local ? JSON.parse(local) : [];
      } catch {
        return [];
      }
    }
  }

  static async createChatFolder(
    userId: string,
    input: ChatFolderCreateInput
  ): Promise<{ success: boolean; folder?: ChatFolder; error?: string }> {
    if (!userId || !input.name?.trim()) {
      return { success: false, error: 'User ID and folder name are required.' };
    }
    try {
      const current = await this.getUserChatFolders(userId);
      const nextPos = current.length;
      const newFolder: ChatFolder = {
        id: `folder-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        user_id: userId,
        name: input.name.trim(),
        icon: input.icon || 'folder',
        color: input.color || 'blue',
        position: nextPos,
        included_chat_ids: input.included_chat_ids || [],
        excluded_chat_ids: input.excluded_chat_ids || [],
        include_all_groups: Boolean(input.include_all_groups),
        include_all_direct: Boolean(input.include_all_direct),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      if (this.isAvailable()) {
        const { data, error } = await supabase!
          .from('chat_folders')
          .insert({
            user_id: userId,
            name: newFolder.name,
            icon: newFolder.icon,
            color: newFolder.color,
            position: newFolder.position,
            included_chat_ids: newFolder.included_chat_ids,
            excluded_chat_ids: newFolder.excluded_chat_ids,
            include_all_groups: newFolder.include_all_groups,
            include_all_direct: newFolder.include_all_direct,
          })
          .select()
          .single();

        if (error) {
          console.warn('createChatFolder supabase error, caching locally:', error.message);
        } else if (data) {
          newFolder.id = data.id;
          newFolder.created_at = data.created_at;
          newFolder.updated_at = data.updated_at;

          if (newFolder.included_chat_ids.length > 0) {
            const rows = newFolder.included_chat_ids.map(cid => ({
              folder_id: newFolder.id,
              user_id: userId,
              conversation_id: cid,
              conversation_type: cid === 'community' ? 'community' : cid === 'saved_messages' ? 'saved' : 'direct',
            }));
            const { error: convErr } = await supabase!
              .from('chat_folder_conversations')
              .insert(rows);
            if (convErr) console.warn('chat_folder_conversations insert error:', convErr.message);
          }
        }
      }

      const updated = [...current, newFolder];
      try {
        localStorage.setItem(`fni_chat_folders_${userId}`, JSON.stringify(updated));
      } catch {}

      return { success: true, folder: newFolder };
    } catch (err: any) {
      console.error('createChatFolder failed:', err);
      return { success: false, error: err?.message || 'Failed to create chat folder.' };
    }
  }

  static async updateChatFolder(
    userId: string,
    folderId: string,
    updates: ChatFolderUpdateInput
  ): Promise<{ success: boolean; folder?: ChatFolder; error?: string }> {
    if (!userId || !folderId) {
      return { success: false, error: 'User ID and folder ID are required.' };
    }
    try {
      const current = await this.getUserChatFolders(userId);
      const idx = current.findIndex(f => f.id === folderId);
      if (idx === -1) {
        return { success: false, error: 'Folder not found.' };
      }

      const existing = current[idx];
      const updatedFolder: ChatFolder = {
        ...existing,
        name: updates.name !== undefined ? updates.name.trim() : existing.name,
        icon: updates.icon !== undefined ? updates.icon : existing.icon,
        color: updates.color !== undefined ? updates.color : existing.color,
        position: updates.position !== undefined ? updates.position : existing.position,
        included_chat_ids: updates.included_chat_ids !== undefined ? updates.included_chat_ids : existing.included_chat_ids,
        excluded_chat_ids: updates.excluded_chat_ids !== undefined ? updates.excluded_chat_ids : existing.excluded_chat_ids,
        include_all_groups: updates.include_all_groups !== undefined ? updates.include_all_groups : existing.include_all_groups,
        include_all_direct: updates.include_all_direct !== undefined ? updates.include_all_direct : existing.include_all_direct,
        updated_at: new Date().toISOString(),
      };

      if (this.isAvailable()) {
        const payload: any = {
          updated_at: updatedFolder.updated_at,
        };
        if (updates.name !== undefined) payload.name = updatedFolder.name;
        if (updates.icon !== undefined) payload.icon = updatedFolder.icon;
        if (updates.color !== undefined) payload.color = updatedFolder.color;
        if (updates.position !== undefined) payload.position = updatedFolder.position;
        if (updates.included_chat_ids !== undefined) payload.included_chat_ids = updatedFolder.included_chat_ids;
        if (updates.excluded_chat_ids !== undefined) payload.excluded_chat_ids = updatedFolder.excluded_chat_ids;
        if (updates.include_all_groups !== undefined) payload.include_all_groups = updatedFolder.include_all_groups;
        if (updates.include_all_direct !== undefined) payload.include_all_direct = updatedFolder.include_all_direct;

        const { error } = await supabase!
          .from('chat_folders')
          .update(payload)
          .eq('id', folderId)
          .eq('user_id', userId);

        if (error) {
          console.warn('updateChatFolder supabase error:', error.message);
        } else if (updates.included_chat_ids !== undefined) {
          const { error: delErr } = await supabase!
            .from('chat_folder_conversations')
            .delete()
            .eq('folder_id', folderId);
          if (delErr) {
            console.warn('chat_folder_conversations delete error:', delErr.message);
          }

          if (updatedFolder.included_chat_ids.length > 0) {
            const rows = updatedFolder.included_chat_ids.map(cid => ({
              folder_id: folderId,
              user_id: userId,
              conversation_id: cid,
              conversation_type: cid === 'community' ? 'community' : cid === 'saved_messages' ? 'saved' : 'direct',
            }));
            const { error: insErr } = await supabase!
              .from('chat_folder_conversations')
              .insert(rows);
            if (insErr) {
              console.warn('chat_folder_conversations update insert error:', insErr.message);
            }
          }
        }
      }

      current[idx] = updatedFolder;
      try {
        localStorage.setItem(`fni_chat_folders_${userId}`, JSON.stringify(current));
      } catch {}

      return { success: true, folder: updatedFolder };
    } catch (err: any) {
      console.error('updateChatFolder failed:', err);
      return { success: false, error: err?.message || 'Failed to update folder.' };
    }
  }

  static async deleteChatFolder(
    userId: string,
    folderId: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!userId || !folderId) {
      return { success: false, error: 'User ID and folder ID are required.' };
    }
    try {
      if (this.isAvailable()) {
        const { error } = await supabase!
          .from('chat_folders')
          .delete()
          .eq('id', folderId)
          .eq('user_id', userId);
        if (error) {
          console.warn('deleteChatFolder supabase error:', error.message);
        }
      }

      const current = await this.getUserChatFolders(userId);
      const filtered = current.filter(f => f.id !== folderId);
      try {
        localStorage.setItem(`fni_chat_folders_${userId}`, JSON.stringify(filtered));
      } catch {}

      return { success: true };
    } catch (err: any) {
      console.error('deleteChatFolder failed:', err);
      return { success: false, error: err?.message || 'Failed to delete folder.' };
    }
  }

  static async reorderChatFolders(
    userId: string,
    folderIds: string[]
  ): Promise<boolean> {
    if (!userId || !folderIds || folderIds.length === 0) return false;
    try {
      if (this.isAvailable()) {
        for (let idx = 0; idx < folderIds.length; idx++) {
          const { error: reorderErr } = await supabase!
            .from('chat_folders')
            .update({ position: idx, updated_at: new Date().toISOString() })
            .eq('id', folderIds[idx])
            .eq('user_id', userId);
          if (reorderErr) {
            console.warn('reorderChatFolders update error:', reorderErr.message);
          }
        }
      }

      const current = await this.getUserChatFolders(userId);
      const reordered: ChatFolder[] = [];
      folderIds.forEach((fid, idx) => {
        const found = current.find(f => f.id === fid);
        if (found) {
          reordered.push({ ...found, position: idx });
        }
      });
      current.forEach(f => {
        if (!folderIds.includes(f.id)) {
          reordered.push({ ...f, position: reordered.length });
        }
      });

      try {
        localStorage.setItem(`fni_chat_folders_${userId}`, JSON.stringify(reordered));
      } catch {}

      return true;
    } catch (err) {
      console.warn('reorderChatFolders exception:', err);
      return false;
    }
  }

  static async addChatToFolder(
    userId: string,
    folderId: string,
    chatId: string
  ): Promise<boolean> {
    try {
      const folders = await this.getUserChatFolders(userId);
      const target = folders.find(f => f.id === folderId);
      if (!target) return false;
      if (target.included_chat_ids.includes(chatId)) return true;
      const nextIncluded = [...target.included_chat_ids, chatId];
      const res = await this.updateChatFolder(userId, folderId, { included_chat_ids: nextIncluded });
      return res.success;
    } catch {
      return false;
    }
  }

  static async removeChatFromFolder(
    userId: string,
    folderId: string,
    chatId: string
  ): Promise<boolean> {
    try {
      const folders = await this.getUserChatFolders(userId);
      const target = folders.find(f => f.id === folderId);
      if (!target) return false;
      const nextIncluded = target.included_chat_ids.filter(id => id !== chatId);
      const res = await this.updateChatFolder(userId, folderId, { included_chat_ids: nextIncluded });
      return res.success;
    } catch {
      return false;
    }
  }

  // --- Community Groups & Official Group Designation ---
  static async getCommunityGroups(): Promise<CommunityGroup[]> {
    if (!this.isAvailable()) return [];
    try {
      const { data, error } = await supabase!
        .from('community_groups')
        .select('*')
        .order('is_official', { ascending: false })
        .order('name', { ascending: true });
      if (error) throw error;
      return (data || []).map((row: any) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        avatar_url: row.avatar_url,
        avatarUrl: row.avatar_url,
        category: row.category,
        is_official: Boolean(row.is_official),
        isOfficial: Boolean(row.is_official),
        created_by: row.created_by,
        createdBy: row.created_by,
        created_at: row.created_at,
        createdAt: row.created_at,
        updated_at: row.updated_at,
        updatedAt: row.updated_at,
      }));
    } catch (err) {
      console.warn('getCommunityGroups failed:', err);
      return [];
    }
  }

  static async getOfficialCommunityGroup(): Promise<CommunityGroup | null> {
    const groups = await this.getCommunityGroups();
    return groups.find(group => group.is_official || group.isOfficial) || null;
  }

  static async getCommunityGroupMembers(groupId: string): Promise<CommunityGroupMember[]> {
    if (!this.isAvailable()) return [];
    try {
      const { data, error } = await supabase!
        .from('community_group_members')
        .select('*')
        .eq('group_id', groupId);
      if (error) throw error;
      return (data || []).map((row: any) => ({
        id: row.id,
        group_id: row.group_id,
        groupId: row.group_id,
        user_id: row.user_id,
        userId: row.user_id,
        role: row.role,
        joined_at: row.joined_at,
        joinedAt: row.joined_at,
        is_active: Boolean(row.is_active),
        isActive: Boolean(row.is_active),
      }));
    } catch (err) {
      console.warn('getCommunityGroupMembers error:', err);
      return [];
    }
  }

  static async designateOfficialCommunityGroup(
    newGroupId: string,
    reason?: string
  ): Promise<{ success: boolean; enrolledCount?: number; error?: string }> {
    if (!this.isAvailable()) {
      return { success: false, error: 'Database service unavailable' };
    }
    try {
      const { data, error } = await supabase!.rpc('designate_official_community_group', {
        p_new_group_id: newGroupId,
        p_reason: reason || 'Administrative designation update',
      });
      if (error) throw error;
      return {
        success: true,
        enrolledCount: data?.enrolledCount || 0,
      };
    } catch (err: any) {
      console.error('designateOfficialCommunityGroup failed:', err);
      return {
        success: false,
        error: err?.message || 'Failed to designate official community group',
      };
    }
  }

  static async getOfficialGroupHistory(): Promise<OfficialGroupHistoryRecord[]> {
    if (!this.isAvailable()) return [];
    try {
      const { data, error } = await supabase!
        .from('official_group_history')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []).map((row: any) => ({
        id: row.id,
        previous_group_id: row.previous_group_id || '',
        previous_group_name: row.previous_group_name || 'Previous Group',
        new_group_id: row.new_group_id || '',
        new_group_name: row.new_group_name || 'Official Group',
        changed_by_uid: row.changed_by_uid || row.designated_by || '',
        changed_by_name: row.changed_by_name || 'Admin',
        changed_at: row.changed_at || row.created_at || new Date().toISOString(),
        reason: row.reason,
        previousGroupId: row.previous_group_id,
        previousGroupName: row.previous_group_name,
        newGroupId: row.new_group_id,
        newGroupName: row.new_group_name,
        changedByUid: row.changed_by_uid || row.designated_by,
        changedByName: row.changed_by_name,
        changedAt: row.changed_at || row.created_at,
      }));
    } catch (err) {
      console.warn('getOfficialGroupHistory query notice:', err);
      return [];
    }
  }

  static async updateCommunityGroup(
    groupId: string,
    updates: Partial<CommunityGroup>
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isAvailable()) return { success: false, error: 'Database unavailable' };
    try {
      const payload: any = { updated_at: new Date().toISOString() };
      if (updates.name !== undefined) payload.name = updates.name;
      if (updates.description !== undefined) payload.description = updates.description;
      if (updates.avatar_url !== undefined || updates.avatarUrl !== undefined) {
        payload.avatar_url = updates.avatar_url || updates.avatarUrl;
      }
      if (updates.permissions !== undefined) payload.permissions = updates.permissions;
      if (updates.announcement_mode !== undefined) payload.announcement_mode = updates.announcement_mode;
      if (updates.invite_code !== undefined) payload.invite_code = updates.invite_code;
      if (updates.require_approval !== undefined) payload.require_approval = updates.require_approval;
      if (updates.disappearing_messages !== undefined) payload.disappearing_messages = updates.disappearing_messages;
      if (updates.meeting_schedule !== undefined) payload.meeting_schedule = updates.meeting_schedule;
      if (updates.meeting_location !== undefined) payload.meeting_location = updates.meeting_location;
      if (updates.oversight_contact !== undefined) payload.oversight_contact = updates.oversight_contact;

      const { error } = await supabase!
        .from('community_groups')
        .update(payload)
        .eq('id', groupId);
      if (error) throw error;
      return { success: true };
    } catch (err: any) {
      console.warn('updateCommunityGroup error:', err);
      return { success: false, error: err?.message || 'Failed to update group' };
    }
  }

  static async updateGroupMemberRole(
    groupId: string,
    userId: string,
    role: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isAvailable()) return { success: false, error: 'Database unavailable' };
    try {
      const { error } = await supabase!
        .from('community_group_members')
        .update({ role, is_active: true })
        .match({ group_id: groupId, user_id: userId });
      if (error) throw error;
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to update member role' };
    }
  }

  static async removeGroupMember(
    groupId: string,
    userId: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isAvailable()) return { success: false, error: 'Database unavailable' };
    try {
      const { error } = await supabase!
        .from('community_group_members')
        .delete()
        .match({ group_id: groupId, user_id: userId });
      if (error) throw error;
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to remove member' };
    }
  }

  static async addGroupMember(
    groupId: string,
    userId: string,
    role: string = 'member'
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isAvailable()) return { success: false, error: 'Database unavailable' };
    try {
      const { error } = await supabase!
        .from('community_group_members')
        .upsert({
          group_id: groupId,
          user_id: userId,
          role,
          is_active: true,
          joined_at: new Date().toISOString(),
        }, { onConflict: 'group_id,user_id' });
      if (error) throw error;
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to add member' };
    }
  }

  static async getUserGroupPreferences(
    userId: string,
    groupId: string
  ): Promise<UserGroupPreferences | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('user_group_preferences')
        .select('*')
        .match({ user_id: userId, group_id: groupId })
        .maybeSingle();
      if (error || !data) return null;
      return {
        userId: data.user_id,
        groupId: data.group_id,
        isMuted: Boolean(data.is_muted),
        mutedUntil: data.muted_until,
        notifyMentions: data.notify_mentions ?? true,
        notifyAnnouncements: data.notify_announcements ?? true,
      };
    } catch {
      return null;
    }
  }

  static async saveUserGroupPreferences(
    prefs: UserGroupPreferences
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isAvailable()) return { success: false };
    try {
      const { error } = await supabase!
        .from('user_group_preferences')
        .upsert({
          user_id: prefs.userId,
          group_id: prefs.groupId,
          is_muted: prefs.isMuted,
          muted_until: prefs.mutedUntil || null,
          notify_mentions: prefs.notifyMentions,
          notify_announcements: prefs.notifyAnnouncements,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id,group_id' });
      if (error) throw error;
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message };
    }
  }

  static async getUserCustomStickers(userId: string): Promise<CustomSticker[]> {
    if (!this.isAvailable()) return [];
    try {
      const { data, error } = await supabase!
        .from('user_custom_stickers')
        .select('*')
        .eq('user_id', userId)
        .order('usage_count', { ascending: false });
      if (error || !data) return [];
      return data.map((r: any) => ({
        id: r.id,
        userId: r.user_id,
        stickerType: r.sticker_type,
        imageUrl: r.image_url,
        emoji: r.emoji,
        label: r.label,
        usageCount: r.usage_count,
        createdAt: r.created_at,
      }));
    } catch {
      return [];
    }
  }

  static async saveUserCustomSticker(
    userId: string,
    sticker: Omit<CustomSticker, 'id'> & { id?: string }
  ): Promise<{ success: boolean; sticker?: CustomSticker; error?: string }> {
    if (!this.isAvailable()) return { success: false };
    try {
      const payload: any = {
        user_id: userId,
        sticker_type: sticker.stickerType,
        image_url: sticker.imageUrl || null,
        emoji: sticker.emoji || null,
        label: sticker.label,
        usage_count: sticker.usageCount || 1,
        updated_at: new Date().toISOString(),
      };
      if (sticker.id) payload.id = sticker.id;

      const { data, error } = await supabase!
        .from('user_custom_stickers')
        .upsert(payload)
        .select()
        .single();
      if (error) throw error;
      return {
        success: true,
        sticker: {
          id: data.id,
          userId: data.user_id,
          stickerType: data.sticker_type,
          imageUrl: data.image_url,
          emoji: data.emoji,
          label: data.label,
          usageCount: data.usage_count,
          createdAt: data.created_at,
        },
      };
    } catch (err: any) {
      return { success: false, error: err?.message };
    }
  }

  static async deleteUserCustomSticker(
    userId: string,
    stickerId: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isAvailable()) return { success: false };
    try {
      const { error } = await supabase!
        .from('user_custom_stickers')
        .delete()
        .match({ id: stickerId, user_id: userId });
      if (error) throw error;
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message };
    }
  }

  // --- Invitation Codes ---
  static async getInvitationCodes(): Promise<InvitationCode[] | null> {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const { data, error } = await supabase
        .from("invitation_codes")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) {
        console.warn("Supabase getInvitationCodes error:", error.message);
        return null;
      }
      return data ? data.map(mapInvitationCodeFromDb) : [];
    } catch (err) {
      console.warn("Supabase getInvitationCodes exception:", err);
      return null;
    }
  }

  static async upsertInvitationCode(code: InvitationCode): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase) return false;
    const payload = {
      id: code.id,
      code: code.code,
      created_by: code.createdBy,
      created_by_name: code.createdByName,
      created_at: code.createdAt,
      expires_at: code.expiresAt,
      expiry_minutes: code.expiryMinutes,
      max_uses: code.maxUses || 1,
      used_count: code.usedCount || 0,
      is_revoked: Boolean(code.isRevoked),
    };
    try {
      const { error } = await supabase.from("invitation_codes").upsert(payload, { onConflict: "id" });
      if (error) {
        console.warn("Supabase upsertInvitationCode error:", error.message);
        SyncStateService.recordFailedSync({
          table: "invitation_codes",
          id: code.id,
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync("invitation_codes", code.id);
      return true;
    } catch (err: any) {
      console.warn("Supabase upsertInvitationCode exception:", err);
      SyncStateService.recordFailedSync({
        table: "invitation_codes",
        id: code.id,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  // --- Teaching Materials ---
  static async getTeachingMaterials(): Promise<TeachingMaterial[] | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('teaching_materials')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) return null;
      return data ? data.map(mapTeachingMaterialFromDb) : [];
    } catch (err) {
      return null;
    }
  }

  static async upsertTeachingMaterial(material: TeachingMaterial): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const payload = {
      id: material.id,
      title: material.title,
      description: material.description || '',
      week_label: material.weekLabel,
      document_url: material.documentUrl || null,
      file_name: material.fileName || null,
      file_size: material.fileSize || null,
      file_type: material.fileType || null,
      text_content: material.textContent || null,
      status: material.status || 'published',
      published_at: material.publishedAt || null,
      uploaded_by: material.uploadedBy,
      uploaded_by_name: material.uploadedByName,
    };

    try {
      const { error } = await supabase!.from('teaching_materials').upsert(payload, { onConflict: 'id' });
      if (error) {
        SyncStateService.recordFailedSync({
          table: 'teaching_materials',
          id: material.id,
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('teaching_materials', material.id);
      return true;
    } catch (err: any) {
      SyncStateService.recordFailedSync({
        table: 'teaching_materials',
        id: material.id,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  // --- Soul Target Config (Dual-Table Reconciliation: 'soul_target_configs' <-> 'soul_targets') ---
  // --- Soul Target Config (canonical table: soul_target_configs) ---
  static async getSoulTargetConfig(year: number = 2026): Promise<SoulTargetConfig | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('soul_target_configs')
        .select('*')
        .eq('year', year)
        .maybeSingle();

      if (error || !data) {
        if (error) console.warn('Supabase getSoulTargetConfig error:', error.message);
        return null;
      }
      return {
        id: data.id,
        year: data.year,
        annualTarget: data.annual_target,
        auditHistory: Array.isArray(data.audit_history) ? data.audit_history : [],
        updatedAt: data.updated_at,
        updatedBy: data.updated_by || 'Administrator',
      };
    } catch (err) {
      console.warn('Supabase getSoulTargetConfig exception:', err);
      return null;
    }
  }

  static async upsertSoulTargetConfig(config: SoulTargetConfig): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const payload = {
      id: config.id,
      year: config.year,
      annual_target: config.annualTarget,
      audit_history: config.auditHistory || [],
      updated_by: config.updatedBy || '',
    };

    try {
      const { error } = await supabase!.from('soul_target_configs').upsert(payload, { onConflict: 'year' });
      if (error) {
        console.warn('Supabase upsertSoulTargetConfig error:', error.message);
        SyncStateService.recordFailedSync({
          table: 'soul_target_configs',
          id: String(config.year),
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('soul_target_configs', String(config.year));
      return true;
    } catch (err: any) {
      SyncStateService.recordFailedSync({
        table: 'soul_target_configs',
        id: String(config.year),
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  // --- System Settings ---
  static subscribeToSystemSettings(callback: (settings: SystemSettings) => void): () => void {
    if (!this.isAvailable()) return () => {};
    const channel = supabase!
      .channel(`system-settings-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'system_settings' }, () => {
        void this.getSystemSettings().then(settings => {
          if (settings) callback(settings);
        });
      })
      .subscribe();
    return () => { void supabase!.removeChannel(channel); };
  }

  static async getSystemSettings(): Promise<SystemSettings | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('system_settings')
        .select('*')
        .eq('id', 'global')
        .maybeSingle();
      if (error || !data) return null;
      return {
        id: 'general',
        vision: data.vision || '',
        mission: data.mission || '',
        annualSoulWinningTarget: data.annual_soul_winning_target ?? 5000,
        weeklyDeadline: data.weekly_deadline || 'Sunday at 6:00 PM Ghana Time (Africa/Accra, UTC+0)',
        updatedAt: data.updated_at || new Date().toISOString(),
        updatedBy: data.updated_by || 'Administrator',
      };
    } catch (err) {
      return null;
    }
  }

  static async upsertSystemSettings(settings: SystemSettings): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const nowIso = new Date().toISOString();
    const payload = {
      id: 'global',
      vision: settings.vision,
      mission: settings.mission,
      weekly_deadline: settings.weeklyDeadline,
      annual_soul_target: settings.annualSoulWinningTarget,
      annual_soul_winning_target: settings.annualSoulWinningTarget,
      updated_at: nowIso,
      updated_by: settings.updatedBy || 'Administrator',
    };

    try {
      // 1. Primary direct upsert into system_settings
      const { error } = await supabase!.from('system_settings').upsert(payload, { onConflict: 'id' });
      if (error) {
        // Fallback to SECURITY DEFINER RPC function if direct upsert encounters an RLS edge case
        const { error: rpcError } = await supabase!.rpc('save_fni_core_foundation', {
          p_vision: settings.vision,
          p_mission: settings.mission,
          p_target: settings.annualSoulWinningTarget,
          p_deadline: settings.weeklyDeadline,
          p_updated_by: settings.updatedBy || 'Administrator',
        });

        if (rpcError) {
          SyncStateService.recordFailedSync({
            table: 'system_settings',
            id: 'global',
            payload,
            errorMessage: error.message || rpcError.message,
          });
          return false;
        }
      }
      SyncStateService.recordSuccessfulSync('system_settings', 'global');
      return true;
    } catch (err: any) {
      // Secondary attempt via RPC in case of client or table error
      try {
        const { error: rpcError } = await supabase!.rpc('save_fni_core_foundation', {
          p_vision: settings.vision,
          p_mission: settings.mission,
          p_target: settings.annualSoulWinningTarget,
          p_deadline: settings.weeklyDeadline,
          p_updated_by: settings.updatedBy || 'Administrator',
        });
        if (!rpcError) {
          SyncStateService.recordSuccessfulSync('system_settings', 'global');
          return true;
        }
      } catch {}

      SyncStateService.recordFailedSync({
        table: 'system_settings',
        id: 'global',
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  // --- Device Tokens ---
  static async upsertDeviceToken(data: { id: string; userId: string; token: string; device?: string; platform?: string }): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase) return false;
    const payload: any = {
      id: data.id,
      user_id: data.userId,
      token: data.token,
      device: data.device || "Web",
      platform: data.platform || "Web",
      legacy_data: { kind: data.platform === 'Android' ? 'fcm' : 'webpush' },
      updated_at: new Date().toISOString(),
    };
    try {
      const { error } = await supabase.from("device_tokens").upsert(payload, { onConflict: "token" });
      if (error) {
        console.warn("Supabase upsertDeviceToken error:", error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.warn("Supabase upsertDeviceToken exception:", err);
      return false;
    }
  }

  static async deleteDeviceToken(tokenId: string): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase) return false;
    try {
      const { error } = await supabase.from("device_tokens").delete().eq("id", tokenId);
      if (error) {
        console.warn("Supabase deleteDeviceToken error:", error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.warn("Supabase deleteDeviceToken exception:", err);
      return false;
    }
  }

  // --- Notifications (Multi-Field Alignment) ---
  static async getNotifications(recipientTarget: string): Promise<NotificationItem[] | null> {
    if (!this.isAvailable()) return null;
    try {
      // RLS is the recipient filter. Page the complete inbox so Clear All
      // and the notification centre never silently leave older records behind.
      const rows: any[] = [];
      const pageSize = 500;
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase!
          .from('notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .range(from, from + pageSize - 1);
        if (error) return null;
        rows.push(...(data || []));
        if (!data || data.length < pageSize) break;
      }
      return rows.map(mapNotificationFromDb);
    } catch (err) {
      return null;
    }
  }

  static async insertNotification(item: NotificationItem): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const target = item.user_id || 'all';
    const payload = {
      id: item.id,
      user_id: target,
      title: item.title,
      message: item.message,
      type: item.type || 'system_alert',
      channel: item.channel || 'in_app',
      target_tab: item.metadata?.targetTab || null,
      action_url: item.metadata?.actionUrl || null,
      is_read: Boolean(item.is_read),
      read_at: item.is_read ? new Date().toISOString() : null,
      metadata: item.metadata || {},
      created_at: item.created_at || new Date().toISOString(),
    };

    try {
      const { error } = await supabase!.from('notifications').upsert(payload, { onConflict: 'id' });
      if (error) {
        SyncStateService.recordFailedSync({
          table: 'notifications',
          id: item.id,
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('notifications', item.id);
      return true;
    } catch (err: any) {
      SyncStateService.recordFailedSync({
        table: 'notifications',
        id: item.id,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  // --- Profiles & Avatars ---
  static async updateProfileAvatar(userId: string, avatarDataUrl: string): Promise<string> {
    if (!this.isAvailable()) throw new Error('Profile picture storage is unavailable.');
    const { data: authData, error: authError } = await supabase!.auth.getUser();
    const authUser = authData?.user;
    if (authError || !authUser) throw new Error('Please sign in again before changing your profile picture.');
    if (userId !== authUser.id) {
      const { data: ownProfile, error: profileLookupError } = await supabase!
        .from('profiles')
        .select('id,supabase_user_id')
        .or(`id.eq.${authUser.id},supabase_user_id.eq.${authUser.id}`)
        .maybeSingle();
      if (profileLookupError || !ownProfile || (ownProfile.id !== userId && ownProfile.supabase_user_id !== authUser.id)) {
        throw new Error('You can only change your own profile picture.');
      }
    }

    let storedUrl = '';
    let uploadedPath: string | null = null;
    try {
      if (avatarDataUrl) {
        if (!avatarDataUrl.startsWith('data:image/')) {
          throw new Error('Please choose a valid image file.');
        }
        const imageResponse = await fetch(avatarDataUrl);
        if (!imageResponse.ok) throw new Error('The selected picture could not be processed.');
        const imageBlob = await imageResponse.blob();
        if (!imageBlob.type.startsWith('image/')) throw new Error('The selected file is not a supported image.');
        if (imageBlob.size > 3 * 1024 * 1024) throw new Error('Profile pictures must be 3 MB or smaller.');
        const extension = imageBlob.type === 'image/png' ? 'png' : imageBlob.type === 'image/webp' ? 'webp' : 'jpg';
        uploadedPath = `${authUser.id}/avatar-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
        const { error: uploadError } = await supabase!.storage
          .from('fni-profile-avatars')
          .upload(uploadedPath, imageBlob, {
            contentType: imageBlob.type,
            cacheControl: '31536000',
            upsert: false,
          });
        if (uploadError) throw new Error(`Profile picture upload failed: ${uploadError.message}`);
        const { data: publicData } = supabase!.storage.from('fni-profile-avatars').getPublicUrl(uploadedPath);
        storedUrl = `${publicData.publicUrl}?v=${Date.now()}`;
      }

      const { data: updatedRows, error: updateError } = await supabase!
        .from('profiles')
        .update({ avatar_url: storedUrl || null })
        .or(`id.eq.${authUser.id},supabase_user_id.eq.${authUser.id}`)
        .select('id');
      if (updateError) throw new Error(`Profile picture could not be synchronized: ${updateError.message}`);
      if (!updatedRows?.length) throw new Error('Your profile could not be found. Please sign out and sign in again.');

      SyncStateService.recordSuccessfulSync('profiles', userId);
      return storedUrl;
    } catch (err: any) {
      if (uploadedPath) {
        await supabase!.storage.from('fni-profile-avatars').remove([uploadedPath]).catch(() => undefined);
      }
      SyncStateService.recordFailedSync({
        table: 'profiles',
        id: userId,
        payload: { avatar_url: storedUrl || null },
        errorMessage: err?.message || String(err),
      });
      throw err;
    }
  }

  static async updateProfileBanner(userId: string, bannerUrl: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      const { error } = await supabase!
        .from('profiles')
        .update({ banner_url: bannerUrl })
        .or(`id.eq.${userId},firebase_uid.eq.${userId}`);
      if (error) {
        // Fallback: save to user_settings if banner_url column doesn't exist yet on profiles table
        try {
          await supabase!.from('user_settings').upsert({
            user_id: userId,
            general_preferences: { banner_url: bannerUrl },
            updated_at: new Date().toISOString(),
          });
        } catch (_) {}
      }
      SyncStateService.recordSuccessfulSync('profiles', userId);
      return true;
    } catch (err: any) {
      console.warn('updateProfileBanner notice:', err);
      return false;
    }
  }

  // --- Review Logs & Follow-Ups (Dual Field Reconciliation: status/action & comment/comments) ---
  static async insertReviewLog(log: {
    id?: string;
    reportId: string;
    reportType: string;
    reviewerUid: string;
    reviewerName: string;
    action?: string;
    status?: string;
    comments?: string;
    comment?: string;
    createdAt?: string;
  }): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const actionVal = log.action || log.status || 'Reviewed';
    const commentVal = log.comments || log.comment || null;
    const logId = log.id || `rev-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const payload = {
      id: logId,
      report_id: log.reportId,
      report_type: log.reportType,
      reviewer_uid: log.reviewerUid,
      reviewer_name: log.reviewerName,
      action: actionVal,
      status: actionVal,
      comments: commentVal,
      comment: commentVal,
      created_at: log.createdAt || new Date().toISOString(),
    };

    try {
      const { error } = await supabase!.from('review_logs').upsert(payload, { onConflict: 'id' });
      if (error) {
        SyncStateService.recordFailedSync({
          table: 'review_logs',
          id: logId,
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('review_logs', logId);
      return true;
    } catch (err: any) {
      SyncStateService.recordFailedSync({
        table: 'review_logs',
        id: logId,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  static async getReviewLogs(reportId?: string): Promise<any[] | null> {
    if (!this.isAvailable()) return null;
    try {
      let query = supabase!.from('review_logs').select('*').order('created_at', { ascending: false });
      if (reportId) {
        query = query.eq('report_id', reportId);
      }
      const { data, error } = await query;
      if (error || !data) return null;
      return data.map(r => ({
        id: r.id,
        reportId: r.report_id,
        reportType: r.report_type,
        reviewerUid: r.reviewer_uid,
        reviewerName: r.reviewer_name,
        action: r.action || r.status || 'Reviewed',
        status: r.status || r.action || 'Reviewed',
        comments: r.comments || r.comment || '',
        comment: r.comment || r.comments || '',
        createdAt: r.created_at,
      }));
    } catch {
      return null;
    }
  }

  static async insertFollowUp(followUp: {
    id?: string;
    contactId: string;
    cellId?: string;
    tutorUid?: string;
    notes?: string;
    followUpDate?: string;
    nextFollowUpDate?: string;
    status?: string;
  }): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const followUpId = followUp.id || `flw-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const payload = {
      id: followUpId,
      contact_id: followUp.contactId,
      cell_id: followUp.cellId || null,
      tutor_uid: followUp.tutorUid || null,
      notes: followUp.notes || null,
      follow_up_date: followUp.followUpDate || new Date().toISOString().split('T')[0],
      next_follow_up_date: followUp.nextFollowUpDate || null,
      status: followUp.status || 'Completed',
    };

    try {
      const { error } = await supabase!.from('follow_ups').upsert(payload, { onConflict: 'id' });
      if (error) {
        SyncStateService.recordFailedSync({
          table: 'follow_ups',
          id: followUpId,
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('follow_ups', followUpId);
      return true;
    } catch (err: any) {
      SyncStateService.recordFailedSync({
        table: 'follow_ups',
        id: followUpId,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }

  static async getFollowUps(contactId?: string): Promise<any[] | null> {
    if (!this.isAvailable()) return null;
    try {
      let query = supabase!.from('follow_ups').select('*').order('created_at', { ascending: false });
      if (contactId) {
        query = query.eq('contact_id', contactId);
      }
      const { data, error } = await query;
      return error ? null : data;
    } catch {
      return null;
    }
  }

  // --- Profiles (Preserving profiles.id TEXT + supabase_user_id UUID) ---
  static async getProfile(userId: string): Promise<Profile | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('profiles')
        .select('*')
        .or(`id.eq.${userId},supabase_user_id.eq.${userId}`)
        .maybeSingle();

      if (error || !data) {
        // Fallback for administrator if remote profile query is temporarily blocked by RLS function permissions (e.g. 42501)
        const { data: sessionData } = await supabase!.auth.getSession().catch(() => ({ data: { session: null } }));
        const sessionUser = sessionData?.session?.user;
        const isAdmin =
          userId === '48982f13-43bc-490b-adaa-291a5259704c' ||
          sessionUser?.id === '48982f13-43bc-490b-adaa-291a5259704c' ||
          sessionUser?.email?.toLowerCase() === 'fniadmin@gmail.com';

        if (isAdmin) {
          return {
            id: userId || sessionUser?.id || '48982f13-43bc-490b-adaa-291a5259704c',
            supabase_user_id: sessionUser?.id || '48982f13-43bc-490b-adaa-291a5259704c',
            email: sessionUser?.email || 'fniadmin@gmail.com',
            full_name: sessionUser?.user_metadata?.full_name || 'FNI Administrator',
            role: 'super_admin',
            is_active: true,
            is_onboarded: true,
            must_change_password: false,
            auth_provider: 'credentials',
            created_at: sessionUser?.created_at || new Date().toISOString(),
          };
        }
        return null;
      }
      return {
        id: data.id,
        email: data.email || '',
        username: data.username || undefined,
        full_name: data.full_name,
        phone_number: data.phone_number || undefined,
        role: data.role,
        region_id: data.region_id || undefined,
        region_name: data.region_name || undefined,
        cell_id: data.cell_id || undefined,
        cell_name: data.cell_name || undefined,
        avatar_url: data.avatar_url || undefined,
        is_active: data.is_active ?? true,
        is_onboarded: data.is_onboarded ?? true,
        is_test_account: data.is_test_account ?? false,
        must_change_password: Boolean(data.must_change_password),
        auth_provider: data.auth_provider || 'credentials',
        created_at: data.created_at,
      };
    } catch {
      return null;
    }
  }

  static async getProfiles(): Promise<Profile[] | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (error || !data) return null;
      return data.map((d: any) => ({
        id: d.id,
        email: d.email || '',
        username: d.username || undefined,
        full_name: d.full_name,
        phone_number: d.phone_number || undefined,
        role: d.role,
        region_id: d.region_id || undefined,
        region_name: d.region_name || undefined,
        cell_id: d.cell_id || undefined,
        cell_name: d.cell_name || undefined,
        avatar_url: d.avatar_url || undefined,
        is_active: d.is_active ?? true,
        is_onboarded: d.is_onboarded ?? true,
        is_test_account: d.is_test_account ?? false,
        must_change_password: Boolean(d.must_change_password),
        auth_provider: d.auth_provider || 'credentials',
        created_at: d.created_at,
      })).filter((profile: Profile) => !isTestProfile(profile));
    } catch {
      return null;
    }
  }

  // Return only approved public directory fields; never expose email or phone numbers.
  static async getMemberDirectory(): Promise<Array<{
    id: string;
    full_name: string;
    username?: string;
    role: string;
    cell_name?: string;
    avatar_url?: string;
  }> | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!.rpc('get_member_directory');
      if (error || !data) {
        console.warn('Supabase getMemberDirectory error:', error?.message);
        return null;
      }
      return data.map((row: any) => ({
        id: row.id,
        full_name: row.full_name || 'FNI Member',
        username: row.username || undefined,
        role: row.role || 'tutor',
        cell_name: row.cell_name || undefined,
        avatar_url: row.avatar_url || undefined,
      }));
    } catch (error) {
      console.warn('Supabase getMemberDirectory exception:', error);
      return null;
    }
  }

  static async getCellMembers(cellId: string): Promise<Array<{id:string;cell_id:string;full_name:string;phone_number?:string;status:string;notes?:string;created_at:string}> | null> {
    if (!this.isAvailable()) return null;
    const { data, error } = await supabase!.from('cell_members').select('id,cell_id,full_name,phone_number,status,notes,created_at').eq('cell_id', cellId).order('full_name', { ascending: true });
    if (error || !data) { console.warn('getCellMembers failed:', error?.message); return null; }
    return data as any;
  }

  static async getCellMemberCounts(): Promise<Record<string, { total: number; active: number; followUp: number }> | null> {
    if (!this.isAvailable()) return null;
    const { data, error } = await supabase!.from('cell_members').select('cell_id,status');
    if (error || !data) {
      console.warn('getCellMemberCounts failed:', error?.message);
      return null;
    }
    return data.reduce((counts: Record<string, { total: number; active: number; followUp: number }>, row: any) => {
      const cellId = String(row.cell_id || '');
      if (!cellId) return counts;
      const current = counts[cellId] || (counts[cellId] = { total: 0, active: 0, followUp: 0 });
      current.total += 1;
      if (row.status === 'Active') current.active += 1;
      if (row.status === 'Needs Follow-up') current.followUp += 1;
      return counts;
    }, {});
  }

  static async saveCellMember(member: {id?:string;cell_id:string;full_name:string;phone_number?:string;status:string;notes?:string;created_by?:string}): Promise<void> {
    if (!this.isAvailable()) throw new Error('The member directory requires an active connection.');
    const payload = { ...member, full_name: member.full_name.trim(), phone_number: member.phone_number?.trim() || null, notes: member.notes?.trim() || null };
    const query = member.id
      ? supabase!.from('cell_members').update(payload).eq('id', member.id).eq('cell_id', member.cell_id)
      : supabase!.from('cell_members').insert(payload);
    const { error } = await query;
    if (error) throw new Error(error.message || 'Could not save this cell member.');
  }

  static async deleteCellMember(id: string, cellId: string): Promise<void> {
    if (!this.isAvailable()) throw new Error('The member directory requires an active connection.');
    const { error } = await supabase!.from('cell_members').delete().eq('id', id).eq('cell_id', cellId);
    if (error) throw new Error(error.message || 'Could not remove this cell member.');
  }

  // --- Regions ---
  static async getRegions(): Promise<Region[] | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('regions')
        .select('*')
        .order('name', { ascending: true });

      if (error || !data) return null;
      return data.map((r: any) => ({
        id: r.id,
        name: r.name,
        code: r.code,
        country: r.country,
        state_province: r.state_province || undefined,
        leader_id: r.leader_id || undefined,
        leader_name: r.leader_name || undefined,
        total_cells: r.total_cells || 0,
        active_cells: r.active_cells || 0,
        created_at: r.created_at,
      }));
    } catch {
      return null;
    }
  }

  // --- Reporting Periods ---
  static async getReportingPeriods(): Promise<ReportingPeriod[] | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('reporting_periods')
        .select('*')
        .order('year', { ascending: false })
        .order('week_number', { ascending: false });

      if (error || !data) return null;
      return data.map((p: any) => ({
        id: p.id,
        name: p.name,
        year: p.year,
        week_number: p.week_number,
        start_date: p.start_date,
        end_date: p.end_date,
        submission_deadline: p.submission_deadline,
        is_open: Boolean(p.is_open),
        created_at: p.created_at,
      }));
    } catch {
      return null;
    }
  }

  // --- Audit Logs ---
  static async getAuditLogs(): Promise<any[] | null> {
    if (!this.isAvailable()) return null;
    try {
      const { data, error } = await supabase!
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      return error ? null : data;
    } catch {
      return null;
    }
  }

  static async insertAuditLog(log: {
    id?: string;
    action: string;
    entity_type: string;
    entity_id?: string;
    user_id?: string;
    user_name?: string;
    user_role?: string;
    details?: Record<string, any>;
    ip_address?: string;
  }): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const payload = {
      id: log.id || `aud-${Date.now()}`,
      action: log.action,
      entity_type: log.entity_type,
      entity_id: log.entity_id || null,
      user_id: log.user_id || null,
      user_name: log.user_name || null,
      user_role: log.user_role || null,
      details: log.details || {},
      ip_address: log.ip_address || null,
      created_at: new Date().toISOString(),
    };
    try {
      const { error } = await supabase!.from('audit_logs').insert(payload);
      return !error;
    } catch {
      return false;
    }
  }

  static async upsertProfile(profile: Profile): Promise<boolean> {
    if (!this.isAvailable()) return false;
    const payload: any = {
      id: profile.id, // Primary key: Supabase Auth user UUID for native accounts
      email: profile.email || '',
      username: profile.username || null,
      full_name: profile.full_name,
      phone_number: profile.phone_number || null,
      role: profile.role,
      region_id: profile.region_id || null,
      region_name: profile.region_name || null,
      cell_id: profile.cell_id || null,
      cell_name: profile.cell_name || null,
      avatar_url: profile.avatar_url || null,
      is_active: profile.is_active,
      is_onboarded: profile.is_onboarded,
      must_change_password: Boolean(profile.must_change_password),
      auth_provider: profile.auth_provider || 'credentials',
    };

    if ((profile as any).supabase_user_id) {
      payload.supabase_user_id = (profile as any).supabase_user_id;
    }

    try {
      const { error } = await supabase!
        .from('profiles')
        .upsert(payload, { onConflict: 'id' });
      if (error) {
        console.warn('Supabase upsertProfile error:', error.message);
        SyncStateService.recordFailedSync({
          table: 'profiles',
          id: profile.id,
          payload,
          errorMessage: error.message,
        });
        return false;
      }
      SyncStateService.recordSuccessfulSync('profiles', profile.id);
      return true;
    } catch (err: any) {
      console.warn('Supabase upsertProfile exception:', err);
      SyncStateService.recordFailedSync({
        table: 'profiles',
        id: profile.id,
        payload,
        errorMessage: err?.message || String(err),
      });
      return false;
    }
  }
}

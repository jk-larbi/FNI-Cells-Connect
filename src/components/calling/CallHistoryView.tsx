import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCall } from '../../context/CallContext';
import { useBackHandler } from '../../hooks/useBackHandler';
import { CallSignalingService } from '../../services/callSignalingService';
import { CallHistoryRecord, CallBlockedUser, CallType } from '../../types/calling';
import {
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Video,
  Clock,
  Calendar,
  RotateCcw,
  Search,
  Filter,
  User,
  Shield,
  Users,
  Plus,
  Trash2,
  Bell,
  MapPin,
} from 'lucide-react';
import { CreateMeetingModal } from './CreateMeetingModal';
import { ActivityScheduleService } from '../../services/activityScheduleService';
import { ScheduledActivity } from '../../types';

interface CallHistoryViewProps {
  onBack?: () => void;
}

export const CallHistoryView: React.FC<CallHistoryViewProps> = ({ onBack }) => {
  const { currentUser, isAdmin } = useAuth();
  const { startDirectCall, startCellMeeting } = useCall();
  const [history, setHistory] = useState<CallHistoryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [filter, setFilter] = useState<'all' | 'missed' | 'incoming' | 'outgoing'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [meetingModalMode, setMeetingModalMode] = useState<'instant' | 'scheduled'>('instant');
  const [scheduledActivities, setScheduledActivities] = useState<ScheduledActivity[]>([]);
  const [blockedCallers, setBlockedCallers] = useState<CallBlockedUser[]>([]);
  const [isLoadingBlocked, setIsLoadingBlocked] = useState(false);

  // Back handler support
  useBackHandler(() => {
    if (showClearConfirm) {
      setShowClearConfirm(false);
      return true;
    }
    if (isMeetingModalOpen) {
      setIsMeetingModalOpen(false);
      return true;
    }
    if (onBack) {
      onBack();
      return true;
    }
    return false;
  }, Boolean(showClearConfirm || isMeetingModalOpen || onBack));

  useEffect(() => {
    if (currentUser?.id) {
      loadHistory();
      loadBlockedCallers();
      loadScheduledActivities();
      const unsub = ActivityScheduleService.subscribeToChanges(() => {
        loadScheduledActivities();
      });
      return () => {
        unsub();
      };
    }
  }, [currentUser?.id]);

  const loadScheduledActivities = async () => {
    if (!currentUser?.id) return;
    try {
      const list = await ActivityScheduleService.getScheduledActivities({
        userId: currentUser.id,
        cellId: currentUser.cell_id,
        isAdmin,
      });
      setScheduledActivities(list.filter(a => a.status === 'scheduled' && a.activityType !== 'evangelism'));
    } catch (e) {
      console.warn('Notice loading scheduled activities in CallHistoryView:', e);
    }
  };

  const loadHistory = async () => {
    if (!currentUser?.id) return;
    setIsLoading(true);
    try {
      const records = await CallSignalingService.getCallHistory(currentUser.id);
      setHistory(records);
    } finally {
      setIsLoading(false);
    }
  };

  const loadBlockedCallers = async () => {
    if (!currentUser?.id) return;
    setIsLoadingBlocked(true);
    try {
      setBlockedCallers(await CallSignalingService.getBlockedUsers(currentUser.id));
    } catch (error) {
      console.warn('Unable to load blocked callers:', error);
    } finally {
      setIsLoadingBlocked(false);
    }
  };

  const handleUnblockCaller = async (blockedUserId: string) => {
    if (!currentUser?.id) return;
    try {
      await CallSignalingService.unblockUser(currentUser.id, blockedUserId);
      setBlockedCallers(current => current.filter(item => item.blocked_user_id !== blockedUserId));
    } catch (error: any) {
      alert(error?.message || 'Unable to unblock this caller. Please try again.');
    }
  };

  const filteredHistory = history.filter(record => {
    if (filter !== 'all' && record.direction !== filter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        record.peer_name.toLowerCase().includes(q) ||
        (record.peer_cell && record.peer_cell.toLowerCase().includes(q)) ||
        (record.room_title && record.room_title.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const formatDuration = (seconds: number) => {
    if (seconds === 0) return '0s';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins > 0) {
      return `${mins}m ${secs}s`;
    }
    return `${secs}s`;
  };

  const handleRedial = (record: CallHistoryRecord, callType?: CallType) => {
    if (!record.peer_id) return;
    startDirectCall(
      {
        id: record.peer_id,
        name: record.peer_name,
        avatar: record.peer_avatar,
        cell: record.peer_cell,
      },
      callType || record.call_type
    );
  };

  const handleClearAllHistory = async () => {
    if (!currentUser?.id) return;
    // Optimistic instant clear: close modal & clear list immediately (0ms delay)
    setHistory([]);
    setShowClearConfirm(false);

    try {
      await CallSignalingService.clearCallHistory(currentUser.id);
    } catch (e: any) {
      console.warn('Background call history clear notice:', e);
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (!currentUser?.id) return;
    // Optimistic instant removal: remove row from state immediately
    setHistory(prev => prev.filter(r => r.id !== recordId));

    try {
      await CallSignalingService.deleteCallRecord(recordId, currentUser.id);
    } catch (e: any) {
      console.warn('Background call record delete notice:', e);
    }
  };

  return (
    <div className="fni-calls-meetings-stitch space-y-6 animate-fadeIn">
      {/* Top Header */}
      <div className="fni-calls-page-header flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="fni-calls-eyebrow">FNI ADMIN · SUPABASE BACKED</p>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="fni-calls-title">Calls &amp; Meetings</h1>
            <span className="fni-calls-count">{history.length} call records</span>
          </div>
          <p className="fni-calls-subtitle">Manage ministry meetings, online calls and meeting activities.</p>
        </div>

        <div className="fni-calls-actions flex items-center gap-2">
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="fni-calls-action-clear px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              title="Clear all call history"
            >
              <Trash2 className="w-4 h-4 text-rose-500" />
              <span>Clear History</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMeetingModalMode('scheduled');
              setIsMeetingModalOpen(true);
            }}
            className="fni-calls-action-schedule px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-[#142B4A] text-white text-xs font-bold hover:shadow-md transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Calendar className="w-4 h-4 text-emerald-300" />
            <span>Schedule Meeting</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMeetingModalMode('instant');
              setIsMeetingModalOpen(true);
            }}
            className="fni-calls-action-start px-4 py-2 rounded-xl bg-gradient-to-r from-[#142B4A] to-[#203D63] text-white text-xs font-bold hover:shadow-md transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C6A45A]" />
            <span>Start Now</span>
          </button>
        </div>
      </div>

      {/* Live summary cards — sourced only from the current Supabase-backed records */}
      <section className="fni-calls-metrics" aria-label="Calls and meetings overview">
        {[
          { label: 'Upcoming meetings', value: scheduledActivities.length, note: 'Scheduled activities', icon: Calendar },
          { label: 'Call records', value: history.length, note: 'Recorded calls', icon: Phone },
          { label: 'Group meetings', value: history.filter(record => record.call_mode !== 'direct').length, note: 'Group and cell calls', icon: Users },
          { label: 'Blocked callers', value: blockedCallers.length, note: 'Current account blocks', icon: Shield },
        ].map(metric => {
          const MetricIcon = metric.icon;
          return (
            <article key={metric.label} className="fni-calls-metric">
              <div className="fni-calls-metric-top">
                <span>{metric.label}</span>
                <MetricIcon aria-hidden="true" />
              </div>
              <strong>{metric.value.toLocaleString()}</strong>
              <small>{metric.note}</small>
            </article>
          );
        })}
      </section>

      {/* Upcoming Scheduled Fellowship Meetings */}
      {scheduledActivities.length > 0 && (
        <div className="fni-calls-upcoming space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
                <Calendar className="w-4 h-4" />
              </span>
              <h3 className="text-sm font-bold text-[#142B4A] dark:text-white">Upcoming Scheduled Meetings</h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-bold">
                {scheduledActivities.length}
              </span>
            </div>
            <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
              Automatic 30m &amp; start offline reminders
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {scheduledActivities.map(act => (
              <div
                key={act.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/5 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">{act.title}</h4>
                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold shrink-0">
                      {act.cellName || 'Fellowship'}
                    </span>
                  </div>
                  <div className="mt-1.5 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>
                        {new Date(act.scheduledStartTime).toLocaleString('en-GB', {
                          timeZone: 'Africa/Accra',
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}{' '}
                        GMT
                      </span>
                    </div>
                    {act.location && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        <span className="truncate">{act.location}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-white/5">
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                    <Bell className="w-3 h-3" />
                    <span>Reminders active</span>
                  </span>
                  <div className="flex items-center gap-2">
                    {(act.createdBy === currentUser?.id || isAdmin) && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (confirm('Cancel this scheduled meeting?')) {
                            await ActivityScheduleService.cancelScheduledActivity(act.id, { id: currentUser.id });
                            loadScheduledActivities();
                          }
                        }}
                        className="text-[10px] text-rose-600 hover:text-rose-700 font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        startCellMeeting({
                          cellId: act.cellId || 'general',
                          cellName: act.cellName || act.title,
                          callType: 'video',
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer transition-colors shadow-xs"
                    >
                      Join / Start
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Tabs & Search Bar */}
      <div className="fni-calls-toolbar flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Filter Pills */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-white/5 p-1 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              filter === 'all'
                ? 'bg-white dark:bg-white/10 text-[#142B4A] dark:text-white shadow-xs'
                : 'hover:text-slate-800 dark:hover:text-white'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setFilter('missed')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              filter === 'missed'
                ? 'bg-rose-500 text-white shadow-xs'
                : 'hover:text-slate-800 dark:hover:text-white'
            }`}
          >
            Missed
          </button>
          <button
            type="button"
            onClick={() => setFilter('incoming')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              filter === 'incoming'
                ? 'bg-white dark:bg-white/10 text-[#142B4A] dark:text-white shadow-xs'
                : 'hover:text-slate-800 dark:hover:text-white'
            }`}
          >
            Incoming
          </button>
          <button
            type="button"
            onClick={() => setFilter('outgoing')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              filter === 'outgoing'
                ? 'bg-white dark:bg-white/10 text-[#142B4A] dark:text-white shadow-xs'
                : 'hover:text-slate-800 dark:hover:text-white'
            }`}
          >
            Outgoing
          </button>
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by name or cell..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
      </div>

      <section className="fni-calls-blocked p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#142B4A] dark:text-white">Blocked callers</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">People you have blocked cannot ring you on FNI.</p>
          </div>
          <span className="text-xs font-bold text-slate-500">{blockedCallers.length}</span>
        </div>
        {isLoadingBlocked ? (
          <p className="text-xs text-slate-400">Loading blocked callers…</p>
        ) : blockedCallers.length === 0 ? (
          <p className="text-xs text-slate-400">You have not blocked anyone.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/5">
            {blockedCallers.map(item => (
              <div key={item.id} className="py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">{item.blocked_user_name || 'Blocked caller'}</p>
                  <p className="text-[10px] text-slate-400">Blocked {new Date(item.created_at).toLocaleDateString()}</p>
                </div>
                <button type="button" onClick={() => handleUnblockCaller(item.blocked_user_id)} className="shrink-0 text-xs font-bold text-[#142B4A] dark:text-blue-300 hover:underline">
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* History List */}
      <div className="fni-calls-history overflow-hidden">
        {isLoading ? (
          <div className="py-16 text-center text-xs text-slate-400">Loading call history...</div>
        ) : filteredHistory.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400 space-y-2">
            <Phone className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="font-semibold">No call records found</p>
            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
              Calls made or received through FNI Cells Connect will be securely logged here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/5">
            {filteredHistory.map(record => {
              const isMissed = record.direction === 'missed';
              const isIncoming = record.direction === 'incoming';
              const isOutgoing = record.direction === 'outgoing';
              const isVideo = record.call_type === 'video';

              return (
                <div
                  key={record.id}
                  className="p-4 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors flex items-center justify-between gap-4"
                >
                  {/* Left: Direction Icon & Peer Info */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Direction Icon Badge */}
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        isMissed
                          ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
                          : isIncoming
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                          : 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400'
                      }`}
                    >
                      {isMissed ? (
                        <PhoneMissed className="w-5 h-5" />
                      ) : isIncoming ? (
                        <PhoneIncoming className="w-5 h-5" />
                      ) : (
                        <PhoneOutgoing className="w-5 h-5" />
                      )}
                    </div>

                    {/* Peer Details */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-bold truncate ${
                            isMissed
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {record.peer_name}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded">
                          {isVideo ? <Video className="w-3 h-3" /> : <Phone className="w-3 h-3" />}
                          <span className="capitalize">{record.call_type}</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                        {record.peer_cell && (
                          <>
                            <span>{record.peer_cell}</span>
                            <span>•</span>
                          </>
                        )}
                        <span>{new Date(record.created_at).toLocaleString()}</span>
                        <span>•</span>
                        <span className="font-mono">
                          {isMissed ? 'Missed' : formatDuration(record.duration_seconds)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Quick Action Buttons (Redial & Delete) */}
                  <div className="flex items-center gap-2 shrink-0">
                    {record.peer_id && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRedial(record, 'voice')}
                          className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                          title="Call back (Voice)"
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRedial(record, 'video')}
                          className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                          title="Call back (Video)"
                        >
                          <Video className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteRecord(record.id)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                      title="Delete call record"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Clear Call History Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-sm rounded-2xl bg-white dark:bg-[#162235] border border-slate-200 dark:border-white/10 shadow-2xl p-5 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Clear Call History?</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                This will remove all {history.length} call and meeting logs from your account. This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearAllHistory}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Clear All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Meeting Modal */}
      {isMeetingModalOpen && (
        <CreateMeetingModal
          isOpen={isMeetingModalOpen}
          initialTimingMode={meetingModalMode}
          onClose={() => setIsMeetingModalOpen(false)}
        />
      )}
    </div>
  );
};

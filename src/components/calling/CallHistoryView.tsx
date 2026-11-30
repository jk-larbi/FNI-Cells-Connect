import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCall } from '../../context/CallContext';
import { useBackHandler } from '../../hooks/useBackHandler';
import { CallSignalingService } from '../../services/callSignalingService';
import { CallHistoryRecord, CallBlockedUser, CallType } from '../../types/calling';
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
  const [activeCallsTab, setActiveCallsTab] = useState<'recent' | 'meetings'>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [meetingModalMode, setMeetingModalMode] = useState<'instant' | 'scheduled'>('instant');
  const [scheduledActivities, setScheduledActivities] = useState<ScheduledActivity[]>([]);
  const [blockedCallers, setBlockedCallers] = useState<CallBlockedUser[]>([]);
  const [isLoadingBlocked, setIsLoadingBlocked] = useState(false);

  // Back handler support
  useBackHandler(() => {
    if (isMeetingModalOpen) {
      setIsMeetingModalOpen(false);
      return true;
    }
    if (onBack) {
      onBack();
      return true;
    }
    return false;
  }, Boolean(isMeetingModalOpen || onBack));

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

t React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCall } from '../../context/CallContext';
import { useBackHandler } from '../../hooks/useBackHandler';
import { CallSignalingService } from '../../services/callSignalingService';
import { CallHistoryRecord, CallBlockedUser, CallType } from '../../types/calling';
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
  const [activeCallsTab, setActiveCallsTab] = useState<'recent' | 'meetings'>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [meetingModalMode, setMeetingModalMode] = useState<'instant' | 'scheduled'>('instant');
  const [scheduledActivities, setScheduledActivities] = useState<ScheduledActivity[]>([]);
  const [blockedCallers, setBlockedCallers] = useState<CallBlockedUser[]>([]);
  const [isLoadingBlocked, setIsLoadingBlocked] = useState(false);

  // Back handler support
  useBackHandler(() => {
    if (isMeetingModalOpen) {
      setIsMeetingModalOpen(false);
      return true;
    }
    if (onBack) {
      onBack();
      return true;
    }
    return false;
  }, Boolean(isMeetingModalOpen || onBack));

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
    <div className="fni-calls-meetings-stitch animate-fadeIn">
      <div className="fni-calls-page-header">
        <p className="fni-calls-eyebrow">ADMIN WORKSPACE · SAMPLE DATA</p>
        <h1 className="fni-calls-title">Calls &amp; meetings</h1>
        <p className="fni-calls-subtitle">A simple place for leadership conversations.</p>
      </div>

      <div className="fni-calls-actions">
        <button type="button" className="fni-calls-action-start" onClick={() => {
          setMeetingModalMode('instant');
          setIsMeetingModalOpen(true);
        }}>
          <span>Start a meeting</span>
        </button>
      </div>

      <div className="fni-calls-segmented" role="tablist" aria-label="Calls and meetings">
        <button type="button" role="tab" aria-selected={activeCallsTab === 'recent'} aria-pressed={activeCallsTab === 'recent'} onClick={() => setActiveCallsTab('recent')}>Recent calls</button>
        <button type="button" role="tab" aria-selected={activeCallsTab === 'meetings'} aria-pressed={activeCallsTab === 'meetings'} onClick={() => setActiveCallsTab('meetings')}>Meetings</button>
      </div>

      <div className="fni-calls-reference-list">
        {activeCallsTab === 'recent' ? (
          <>
            {scheduledActivities.slice(0, 1).map(act => (
              <article key={act.id} className="fni-calls-reference-card">
                <h3>{act.title}</h3>
                <p>{new Date(act.scheduledStartTime).toLocaleString('en-GB', { timeZone:'Africa/Accra', day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', hour12:false })}</p>
                <p className="fni-call-detail">{act.location ? `${act.location} · ` : 'Online meeting · '}{act.cellName || 'Leadership'}</p>
                <p className="fni-call-status">Scheduled</p>
                <div className="mt-3 flex items-center gap-3">
                  <button type="button" onClick={() => startCellMeeting({cellId:act.cellId || 'general',cellName:act.cellName || act.title,callType:'video'})}>Join meeting</button>
                  {(act.createdBy === currentUser?.id || isAdmin) && <button type="button" className="text-rose-600" onClick={async () => {
                    if (confirm('Cancel this scheduled meeting?')) {
                      await ActivityScheduleService.cancelScheduledActivity(act.id,{id:currentUser.id});
                      loadScheduledActivities();
                    }
                  }}>Cancel</button>}
                </div>
              </article>
            ))}
            {isLoading ? <div className="fni-calls-empty">Loading recent calls…</div> :
              filteredHistory.length === 0 && scheduledActivities.length === 0 ? (
                <div className="fni-calls-empty">Your recent calls will appear here.</div>
              ) : filteredHistory.map(record => (
                <article key={record.id} className="fni-calls-reference-card">
                  <h3>{record.peer_name || record.room_title || 'FNI call'}</h3>
                  <p>{new Date(record.created_at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</p>
                  <p className="fni-call-detail">{record.direction === 'missed' ? 'Missed' : record.direction === 'incoming' ? 'Incoming' : 'Outgoing'} {record.call_type} call · {formatDuration(record.duration_seconds || 0)}</p>
                  <p className="fni-call-status">{record.direction === 'missed' ? 'Missed' : 'Completed'}</p>
                  <div className="mt-3 flex items-center gap-3">
                    {record.peer_id && <button type="button" onClick={() => handleRedial(record,'audio')}>Call again</button>}
                    {record.peer_id && <button type="button" onClick={() => handleRedial(record,'video')}>Video</button>}
                    <button type="button" className="text-rose-600" onClick={() => handleDeleteRecord(record.id)}>Delete</button>
                  </div>
                </article>
              ))}
          </>
        ) : (
          <>
            {scheduledActivities.length === 0 ? <div className="fni-calls-empty">No meetings are scheduled yet.</div> :
              scheduledActivities.map(act => (
                <article key={act.id} className="fni-calls-reference-card">
                  <h3>{act.title}</h3>
                  <p>{new Date(act.scheduledStartTime).toLocaleString('en-GB',{timeZone:'Africa/Accra',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})}</p>
                  <p className="fni-call-detail">{act.location ? `${act.location} · ` : 'Online meeting · '}{act.cellName || 'Leadership'}</p>
                  <p className="fni-call-status">Scheduled</p>
                  <div className="mt-3 flex items-center gap-3">
                    <button type="button" onClick={() => startCellMeeting({cellId:act.cellId || 'general',cellName:act.cellName || act.title,callType:'video'})}>Join meeting</button>
                    {(act.createdBy === currentUser?.id || isAdmin) && <button type="button" className="text-rose-600" onClick={async () => {
                      if (confirm('Cancel this scheduled meeting?')) {
                        await ActivityScheduleService.cancelScheduledActivity(act.id,{id:currentUser.id});
                        loadScheduledActivities();
                      }
                    }}>Cancel</button>}
                  </div>
                </article>
              ))}
            <div className="fni-calls-reference-card">
              <h3>Blocked callers</h3>
              {isLoadingBlocked ? <p>Loading blocked callers…</p> : blockedCallers.length === 0 ? <p>You have no blocked callers.</p> :
                blockedCallers.map(item => <div key={item.id} className="flex items-center justify-between gap-3 py-2">
                  <div><p>{item.blocked_user_name || 'Blocked caller'}</p><p>Blocked {new Date(item.created_at).toLocaleDateString()}</p></div>
                  <button type="button" onClick={() => handleUnblockCaller(item.blocked_user_id)}>Unblock</button>
                </div>)}
            </div>
          </>
        )}
      </div>

      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-4">
            <h3 className="text-base font-bold text-[#172E4F]">Clear call history?</h3>
            <p className="text-sm text-slate-600">This removes your recorded call history from this account.</p>
            <div className="flex gap-2">
              <button type="button" className="flex-1 rounded-xl border border-slate-200 py-2" onClick={() => setShowClearConfirm(false)}>Cancel</button>
              <button type="button" className="flex-1 rounded-xl bg-rose-600 py-2 text-white" onClick={handleClearAllHistory}>Clear history</button>
            </div>
          </div>
        </div>
      )}
      {isMeetingModalOpen && (
        <CreateMeetingModal
          isOpen={isMeetingModalOpen}
          mode={meetingModalMode}
          onClose={() => setIsMeetingModalOpen(false)}
          onSuccess={() => { setIsMeetingModalOpen(false); loadScheduledActivities(); }}
        />
      )}
    </div>
  );};

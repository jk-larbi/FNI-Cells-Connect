import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock3, UsersRound, ShieldBan, Search, Phone, Video, Trash2, PhoneIncoming, PhoneOutgoing, PhoneMissed, CalendarPlus, Play, Eraser } from 'lucide-react';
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

type HistoryFilter = 'all' | 'missed' | 'incoming' | 'outgoing';

export const CallHistoryView: React.FC<CallHistoryViewProps> = ({ onBack }) => {
  const { currentUser, isAdmin } = useAuth();
  const { startDirectCall, startCellMeeting } = useCall();
  const [history, setHistory] = useState<CallHistoryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [search, setSearch] = useState('');
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [meetingModalMode, setMeetingModalMode] = useState<'instant' | 'scheduled'>('instant');
  const [scheduledActivities, setScheduledActivities] = useState<ScheduledActivity[]>([]);
  const [blockedCallers, setBlockedCallers] = useState<CallBlockedUser[]>([]);
  const [isLoadingBlocked, setIsLoadingBlocked] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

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
    if (!currentUser?.id) return;
    loadHistory();
    loadBlockedCallers();
    loadScheduledActivities();
    const unsub = ActivityScheduleService.subscribeToChanges(loadScheduledActivities);
    return () => unsub();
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
    } catch (error) {
      console.warn('Unable to load scheduled meetings:', error);
    }
  };

  const loadHistory = async () => {
    if (!currentUser?.id) return;
    setIsLoading(true);
    try {
      setHistory(await CallSignalingService.getCallHistory(currentUser.id));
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
      setBlockedCallers(items => items.filter(item => item.blocked_user_id !== blockedUserId));
    } catch (error: any) {
      alert(error?.message || 'Unable to unblock this caller. Please try again.');
    }
  };

  const formatDuration = (seconds: number) => {
    if (!seconds) return '0s';
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return minutes ? `${minutes}m ${remainingSeconds}s` : `${remainingSeconds}s`;
  };

  const formatDate = (value: string) => new Date(value).toLocaleString('en-GB', {
    timeZone: 'Africa/Accra', day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });

  const handleRedial = (record: CallHistoryRecord, callType: CallType) => {
    if (!record.peer_id) return;
    startDirectCall({
      id: record.peer_id,
      name: record.peer_name,
      avatar: record.peer_avatar,
      cell: record.peer_cell,
    }, callType);
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (!currentUser?.id) return;
    const previous = history;
    setHistory(items => items.filter(record => record.id !== recordId));
    const deleted = await CallSignalingService.deleteCallRecord(recordId, currentUser.id);
    if (!deleted) setHistory(previous);
  };

  const handleClearHistory = async () => {
    if (!currentUser?.id || history.length === 0 || isClearing) return;
    if (!window.confirm('Clear all call records from your history? This cannot be undone.')) return;
    setIsClearing(true);
    const cleared = await CallSignalingService.clearCallHistory(currentUser.id);
    if (cleared) setHistory([]);
    else alert('Call history could not be cleared. Please try again.');
    setIsClearing(false);
  };

  const filteredHistory = useMemo(() => {
    const term = search.trim().toLowerCase();
    return history.filter(record => {
      const matchesFilter = filter === 'all' || record.direction === filter;
      const matchesSearch = !term || [record.peer_name, record.room_title, record.call_type, record.direction]
        .some(value => String(value || '').toLowerCase().includes(term));
      return matchesFilter && matchesSearch;
    });
  }, [history, filter, search]);

  const upcomingCount = scheduledActivities.length;
  const groupCount = history.filter(record => record.call_mode === 'group' || record.call_mode === 'cell').length;

  return (
    <div className="fni-calls-meetings-stitch fni-calls-reference-page animate-fadeIn">
      <header className="fni-calls-reference-header">
        <div>
          <p className="fni-calls-eyebrow">FNI ADMIN · SUPABASE BACKED</p>
          <div className="fni-calls-heading-line">
            <h1 className="fni-calls-title">Calls &amp; Meetings</h1>
            <span className="fni-calls-count">{history.length} call records</span>
          </div>
          <p className="fni-calls-subtitle">Manage ministry meetings, online calls and meeting activities.</p>
        </div>
        <div className="fni-calls-reference-actions">
          <button type="button" className="fni-calls-clear" onClick={handleClearHistory} disabled={!history.length || isClearing}>
            <Eraser size={15} aria-hidden="true" />{isClearing ? 'Clearing…' : 'Clear History'}
          </button>
          <button type="button" className="fni-calls-schedule" onClick={() => {
            setMeetingModalMode('scheduled');
            setIsMeetingModalOpen(true);
          }}><CalendarPlus size={16} aria-hidden="true" />Schedule Meeting</button>
          <button type="button" className="fni-calls-start" onClick={() => {
            setMeetingModalMode('instant');
            setIsMeetingModalOpen(true);
          }}><Play size={15} aria-hidden="true" />Start Now</button>
        </div>
      </header>

      <section className="fni-calls-metrics" aria-label="Call and meeting summary">
        <article className="fni-calls-metric">
          <div className="fni-calls-metric-top"><span>Upcoming meetings</span><span className="fni-calls-metric-icon"><CalendarDays size={19} strokeWidth={1.8} /></span></div>
          <strong>{upcomingCount}</strong><small>Scheduled activities</small>
        </article>
        <article className="fni-calls-metric">
          <div className="fni-calls-metric-top"><span>Call records</span><span className="fni-calls-metric-icon"><Clock3 size={19} strokeWidth={1.8} /></span></div>
          <strong>{history.length}</strong><small>Recorded calls</small>
        </article>
        <article className="fni-calls-metric">
          <div className="fni-calls-metric-top"><span>Group meetings</span><span className="fni-calls-metric-icon"><UsersRound size={19} strokeWidth={1.8} /></span></div>
          <strong>{groupCount}</strong><small>Group and cell calls</small>
        </article>
        <article className="fni-calls-metric">
          <div className="fni-calls-metric-top"><span>Blocked callers</span><span className="fni-calls-metric-icon"><ShieldBan size={19} strokeWidth={1.8} /></span></div>
          <strong>{blockedCallers.length}</strong><small>Current account blocks</small>
        </article>
      </section>

      <div className="fni-calls-reference-columns">
        <section className="fni-calls-history fni-calls-reference-history">
          <div className="fni-calls-panel-heading">
            <div><h2>Call records</h2><p>Review and reconnect with recent callers</p></div>
          </div>
          <div className="fni-calls-toolbar">
            <div className="fni-calls-filters" role="group" aria-label="Filter call records">
              {(['all', 'missed', 'incoming', 'outgoing'] as HistoryFilter[]).map(option => (
                <button key={option} type="button" className={filter === option ? 'is-active' : ''}
                  aria-pressed={filter === option} onClick={() => setFilter(option)}>
                  {option === 'all' ? 'All' : option[0].toUpperCase() + option.slice(1)}
                </button>
              ))}
            </div>
            <label className="fni-calls-search">
              <Search size={15} aria-hidden="true" />
              <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by name or cell..." aria-label="Search calls" />
            </label>
          </div>

          <div className="fni-calls-record-list">
            {isLoading ? <div className="fni-calls-empty">Loading call records…</div> :
              filteredHistory.length === 0 ? <div className="fni-calls-empty">{history.length ? 'No calls match your search.' : 'Your call history will appear here.'}</div> :
              filteredHistory.map(record => (
                <article className="fni-calls-record" key={record.id}>
                  <div className={`fni-calls-direction fni-calls-direction-${record.direction}`} aria-hidden="true">
                    {record.direction === 'missed' ? <PhoneMissed size={17} /> : record.direction === 'incoming' ? <PhoneIncoming size={17} /> : <PhoneOutgoing size={17} />}
                  </div>
                  <div className="fni-calls-record-info">
                    <h3>{record.peer_name || record.room_title || 'FNI call'}</h3>
                    <p>{record.direction === 'missed' ? 'Missed' : record.direction === 'incoming' ? 'Incoming' : 'Outgoing'} {record.call_type} call <span>·</span> {formatDate(record.created_at)}</p>
                    <small>{formatDuration(record.duration_seconds || 0)}{record.room_title ? ` · ${record.room_title}` : ''}</small>
                  </div>
                  <div className="fni-calls-record-actions">
                    {record.peer_id && <button type="button" aria-label={`Call ${record.peer_name}`} title="Voice call" onClick={() => handleRedial(record, 'voice')}><Phone size={15} aria-hidden="true" /></button>}
                    {record.peer_id && <button type="button" aria-label={`Video call ${record.peer_name}`} title="Video call" onClick={() => handleRedial(record, 'video')}><Video size={15} aria-hidden="true" /></button>}
                    <button type="button" className="fni-calls-delete-record" aria-label="Delete call record" title="Delete record" onClick={() => handleDeleteRecord(record.id)}><Trash2 size={15} aria-hidden="true" /></button>
                  </div>
                </article>
              ))}
          </div>
          <footer className="fni-calls-history-footer">
            <span>Showing {filteredHistory.length} of {history.length} call records</span>
            <span>Sorted by most recent</span>
          </footer>
        </section>

        <aside className="fni-calls-blocked">
          <div className="fni-calls-panel-heading">
            <div><h2>Blocked callers</h2><p>Manage people you've blocked from calling you</p></div>
            <span className="fni-calls-blocked-count">{blockedCallers.length}</span>
          </div>
          <div className="fni-calls-blocked-list">
            {isLoadingBlocked ? <div className="fni-calls-empty">Loading blocked callers…</div> :
              blockedCallers.length === 0 ? <div className="fni-calls-empty">You have no blocked callers.</div> :
              blockedCallers.map(item => (
                <div className="fni-calls-blocked-person" key={item.id}>
                  <div className="fni-calls-blocked-avatar">{(item.blocked_user_name || 'B').trim().charAt(0).toUpperCase()}</div>
                  <div className="fni-calls-blocked-info"><strong>{item.blocked_user_name || 'Blocked caller'}</strong><small>Blocked {formatDate(item.created_at)}</small></div>
                  <button type="button" onClick={() => handleUnblockCaller(item.blocked_user_id)}>Unblock</button>
                </div>
              ))}
          </div>
        </aside>
      </div>

      {isMeetingModalOpen && (
        <CreateMeetingModal
          isOpen={isMeetingModalOpen}
          initialTimingMode={meetingModalMode}
          onClose={() => { setIsMeetingModalOpen(false); loadScheduledActivities(); }}
        />
      )}
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { PushNotificationService } from '../../services/pushNotificationService';
import { CellService } from '../../services/cellService';
import { ReportService } from '../../services/reportService';
import { FollowUpService } from '../../services/followUpService';
import { getCurrentDeadlineInfo } from '../../utils/deadlineUtil';
import { Cell, CellMeetingReport, EvangelismReport, EvangelismContact, SoulTargetMetrics } from '../../types';
import { SoulTargetService } from '../../services/soulTargetService';
import { LocationSharingPanel } from '../location/LocationSharingPanel';
import {
  Users,
  Flame,
  Clock,
  CheckCircle2,
  Calendar,
  FileText,
  MapPin,
  Bell,
  Heart,
  BookOpen,
  Phone,
  MessageCircle,
  Target,
  CheckSquare,
  Square,
  Quote,
  TrendingUp,
  Smile,
  Sunrise,
  Sun,
  Moon,
  ChevronRight,
  Wheat,
} from 'lucide-react';

interface TutorDashboardViewProps {
  onNavigateToTab: (tab: any) => void;
  onOpenReport?: (reportId: string) => void;
}

export const TutorDashboardView: React.FC<TutorDashboardViewProps> = ({
  onNavigateToTab,
  onOpenReport,
}) => {
  const { currentUser } = useAuth();
  const [cell, setCell] = useState<Cell | null>(null);
  const [meetingReports, setMeetingReports] = useState<CellMeetingReport[]>([]);
  const [evangReports, setEvangReports] = useState<EvangelismReport[]>([]);
  const [contacts, setContacts] = useState<EvangelismContact[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [soulMetrics, setSoulMetrics] = useState<SoulTargetMetrics | null>(null);

  // Push Notifications state
  const { isPushEnabled, isPushSupported, pushPermission, requestPushPermission } = useNotifications();
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [isRequestingPush, setIsRequestingPush] = useState(false);

  // Shepherd Checklist State
  const deadlineInfo = getCurrentDeadlineInfo();
  const checklistStorageKey = `fni_shepherd_checklist_${currentUser?.id || 'tutor'}_${deadlineInfo.periodName}`;

  const [checklist, setChecklist] = useState<{ [key: string]: boolean }>(() => {
    try {
      const saved = localStorage.getItem(checklistStorageKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      // ignore
    }
    return {
      outline: false,
      care: false,
      fellowship: false,
      report: false,
    };
  });

  const toggleChecklistItem = (key: string) => {
    setChecklist(prev => {
      const updated = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(checklistStorageKey, JSON.stringify(updated));
      } catch (e) {
        // ignore
      }
      return updated;
    });
  };

  const handleEnablePush = async () => {
    setIsRequestingPush(true);
    try {
      const res = await requestPushPermission();
      if (res.success) {
        setPushStatusMsg('Push notifications successfully enabled on your device!');
      } else {
        setPushStatusMsg(res.error || 'Failed to enable push notifications');
      }
    } finally {
      setIsRequestingPush(false);
    }
  };

  const handleTestPush = () => {
    const success = PushNotificationService.showLocalNotification('FNI CELLS CONNECT Tutor Alert', {
      body: 'Verified: Tutor notifications active for review feedback and announcements!',
      tag: 'tutor-test-' + Date.now(),
      data: { targetTab: 'my-reports' },
    });
    if (success) {
      setPushStatusMsg('Test notification delivered to your browser / device!');
    } else {
      setPushStatusMsg('Push notification blocked by browser permissions.');
    }
  };

  useEffect(() => {
    // Live Soul Target Tracking Subscription
    const unsubSoul = SoulTargetService.subscribeToLiveSoulTracking(liveM => {
      setSoulMetrics(liveM);
    });

    return () => unsubSoul();
  }, []);

  useEffect(() => {
    async function load() {
      try {
        setIsLoading(true);
        const c = await CellService.getCellForTutor(currentUser);
        setCell(c);
        const [mList, eList, cntList] = await Promise.all([
          ReportService.getCellMeetingReports({ cellId: c.id }),
          ReportService.getEvangelismReports({ cellId: c.id }),
          FollowUpService.getContacts(c.id),
        ]);
        setMeetingReports(mList);
        setEvangReports(eList);
        setContacts(cntList);
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, [currentUser]);

  if (isLoading) {
    return (
      <div className="py-24 text-center text-sm text-[#667085] font-medium flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#142B4A] border-t-transparent animate-spin" />
        <span>Loading your fellowship sanctuary...</span>
      </div>
    );
  }

  if (!cell?.id) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-5 text-center space-y-3">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F5F7FA] border border-[#E3E8EF] flex items-center justify-center">
          <Users className="w-7 h-7 text-[#667085]" />
        </div>
        <h2 className="text-lg font-black text-[#142B4A]">No cell currently assigned</h2>
        <p className="text-sm text-[#667085] leading-relaxed">Your previous test cell has been cleared. Your tutor account is still active, but it is not linked to a cell. Contact an administrator or complete the cell registration process to continue cell reporting.</p>
      </div>
    );
  }

  // Greeting based on time of day in Ghana
  const currentHour = new Date().getHours();
  const greetingIcon =
    currentHour < 12 ? (
      <Sunrise className="w-4 h-4 text-[#C6A45A]" />
    ) : currentHour < 17 ? (
      <Sun className="w-4 h-4 text-[#C6A45A]" />
    ) : (
      <Moon className="w-4 h-4 text-[#C6A45A]" />
    );

  const greetingText =
    currentHour < 12 ? 'Good morning' : currentHour < 17 ? 'Good afternoon' : 'Good evening';

  // Metrics for calculations
  const latestMeeting = meetingReports[0] || null;
  const latestAttendance = Number(latestMeeting?.attendance) || 0;
  const latestAbsent = Number(latestMeeting?.absentees) || 0;
  const totalRoster = latestAttendance + latestAbsent > 0
    ? latestAttendance + latestAbsent
    : (cell?.total_members || cell?.target_attendance || 0);

  // Attendance Vitality Rate
  const attendanceRate = totalRoster > 0
    ? Math.min(100, Math.round((latestAttendance / totalRoster) * 100))
    : 100;

  // Vitality classification
  let vitalityStatus = {
    label: 'Flourishing Fellowship',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
    description: 'High member engagement and faithful attendance.',
  };
  if (attendanceRate < 60) {
    vitalityStatus = {
      label: 'Pastoral Care Required',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      dotClass: 'bg-amber-500',
      description: 'Multiple absentees noted. Reach out to restore connection.',
    };
  } else if (attendanceRate < 80) {
    vitalityStatus = {
      label: 'Steady Growth',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      dotClass: 'bg-blue-500',
      description: 'Good attendance with opportunities for follow-up.',
    };
  }

  // Cell Soul Harvest contribution
  const myCellContribution = soulMetrics?.cellContributions.find(
    c => c.cellId === cell?.id || c.cellName.toLowerCase() === (cell?.name || currentUser.cell_name || '').toLowerCase()
  )?.souls || 0;

  // Cycle submission check
  const hasSubmittedCurrentCycle = meetingReports.length > 0;
  const isLateSubmission = latestMeeting ? latestMeeting.late : false;

  // Pastoral Care Radar: Contacts needing care
  const careContacts = contacts
    .filter(
      c =>
        c.followUpStatus === 'New Contact' ||
        c.followUpStatus === 'Follow-up Pending' ||
        c.followUpStatus === 'Contacted' ||
        c.followUpStatus === 'Follow-up required'
    )
    .slice(0, 3);

  // Count checklist completion
  const completedSteps = Object.values(checklist).filter(Boolean).length;
  const checklistPercent = Math.round((completedSteps / 4) * 100);

  const followUpsDue = contacts.filter(contact =>
    contact.followUpStatus === 'New Contact' ||
    contact.followUpStatus === 'Follow-up Pending' ||
    contact.followUpStatus === 'Follow-up required' ||
    contact.followUpStatus === 'Not contacted'
  ).length;
  const registeredMembers = Number(cell.total_members) || totalRoster;
  const activeMembers = Number(cell.active_members) || 0;
  const targetAttendance = Number(cell.target_attendance) || registeredMembers;

  return (
    <div className="fni-tutor-dashboard space-y-5 sm:space-y-6 text-[#354454] dark:text-[#E8EDF5]">
      <section className="rounded-2xl border border-[#E9EDF1] dark:border-[#2E3B4E] bg-white dark:bg-[#161E2B] p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#785A1B] dark:text-[#D9BD7B]">
              {greetingIcon}
              <span>FNI Tutor Portal</span>
              <span className="text-[#A8B6C8]">•</span>
              <span>{cell?.name || currentUser.cell_name || 'My Cell'}</span>
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[#354454] dark:text-white">
              {greetingText}, {currentUser.full_name?.split(' ')[0] || 'Tutor'}
            </h1>
            <p className="mt-1 text-sm sm:text-base text-[#536273] dark:text-[#A8B6C8]">
              Here is what is happening in {cell?.name || currentUser.cell_name || 'your cell'}.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-sm text-[#536273] dark:text-[#A8B6C8]">
              <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-[#785A1B] dark:text-[#D9BD7B]" />{cell?.location || 'Location not set'}</span>
              <span className="inline-flex items-center gap-1.5"><Calendar className="h-4 w-4 text-[#785A1B] dark:text-[#D9BD7B]" />{cell?.meeting_day || 'Meeting day not set'}</span>
              <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4 text-[#785A1B] dark:text-[#D9BD7B]" />{cell?.meeting_time || 'Time not set'}</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <button type="button" onClick={() => onNavigateToTab('submit-cell-meeting-report')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#8BB5DC] px-4 py-2.5 text-sm font-bold text-[#2B3947] transition hover:bg-[#78A8D4] focus:outline-none focus:ring-2 focus:ring-[#8BB5DC] focus:ring-offset-2 dark:focus:ring-offset-[#161E2B]">
              <FileText className="h-4 w-4" /> Submit Meeting Report
            </button>
            <button type="button" onClick={() => onNavigateToTab('submit-evangelism-report')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#E9EDF1] bg-[#FAFAF8] px-4 py-2.5 text-sm font-bold text-[#354454] transition hover:bg-[#EDF5FC] dark:border-[#2E3B4E] dark:bg-[#1C2636] dark:text-[#E8EDF5] dark:hover:bg-[#253145]">
              <Flame className="h-4 w-4 text-[#785A1B] dark:text-[#D9BD7B]" /> Evangelism Report
            </button>
          </div>
        </div>
      </section>

      <LocationSharingPanel mode="tutor" cellId={cell?.id || null} />

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <article className="rounded-2xl border border-[#E9EDF1] bg-white p-4 dark:border-[#2E3B4E] dark:bg-[#161E2B]">
          <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[#536273] dark:text-[#A8B6C8]">Registered members</span><Users className="h-4 w-4 text-[#6596C5]" /></div>
          <p className="mt-3 text-2xl font-bold tabular-nums">{registeredMembers}</p>
          <p className="mt-1 text-xs text-[#788695] dark:text-[#A8B6C8]">{activeMembers} active members</p>
        </article>
        <article className="rounded-2xl border border-[#E9EDF1] bg-white p-4 dark:border-[#2E3B4E] dark:bg-[#161E2B]">
          <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[#536273] dark:text-[#A8B6C8]">Latest attendance</span><UserCheck className="h-4 w-4 text-[#1F6E43]" /></div>
          <p className="mt-3 text-2xl font-bold tabular-nums">{latestAttendance}</p>
          <p className="mt-1 text-xs text-[#788695] dark:text-[#A8B6C8]">Target: {targetAttendance}</p>
        </article>
        <article className="rounded-2xl border border-[#E9EDF1] bg-white p-4 dark:border-[#2E3B4E] dark:bg-[#161E2B]">
          <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[#536273] dark:text-[#A8B6C8]">Evangelism contacts</span><Heart className="h-4 w-4 text-[#785A1B] dark:text-[#D9BD7B]" /></div>
          <p className="mt-3 text-2xl font-bold tabular-nums">{contacts.length}</p>
          <p className="mt-1 text-xs text-[#788695] dark:text-[#A8B6C8]">{myCellContribution} souls recorded</p>
        </article>
        <article className="rounded-2xl border border-[#E9EDF1] bg-white p-4 dark:border-[#2E3B4E] dark:bg-[#161E2B]">
          <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[#536273] dark:text-[#A8B6C8]">Follow-ups due</span><Bell className="h-4 w-4 text-[#BA1A1A] dark:text-[#FFB4AB]" /></div>
          <p className="mt-3 text-2xl font-bold tabular-nums">{followUpsDue}</p>
          <p className="mt-1 text-xs text-[#788695] dark:text-[#A8B6C8]">Members needing attention</p>
        </article>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="space-y-4 xl:col-span-3">
          <article className="rounded-2xl border border-[#E9EDF1] bg-white p-4 sm:p-5 dark:border-[#2E3B4E] dark:bg-[#161E2B]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className={hasSubmittedCurrentCycle ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DCF2E5] text-[#1F6E43] dark:bg-[#173B2A] dark:text-[#8AD5A6]" : "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5EDD9] text-[#785A1B] dark:bg-[#5D4200]/40 dark:text-[#D9BD7B]"}>
                  {hasSubmittedCurrentCycle ? <CheckCircle2 className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
                </div>
                <div>
                  <h2 className="font-bold text-base">Weekly meeting report</h2>
                  <p className="mt-1 text-sm text-[#536273] dark:text-[#A8B6C8]">{hasSubmittedCurrentCycle ? (isLateSubmission ? 'Your latest report was submitted late.' : 'Your latest report has been submitted.') : 'Your weekly fellowship report is still awaiting submission.'}</p>
                  <p className="mt-1 text-xs text-[#788695] dark:text-[#A8B6C8]">Deadline: Sunday, 6:00 PM · Ghana time</p>
                </div>
              </div>
              <button type="button" onClick={() => onNavigateToTab(hasSubmittedCurrentCycle ? 'my-reports' : 'submit-cell-meeting-report')} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#8BB5DC] px-4 py-2 text-sm font-bold text-[#2B3947] hover:bg-[#78A8D4]">
                {hasSubmittedCurrentCycle ? 'View my reports' : 'Submit report'} <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </article>

          <article className="rounded-2xl border border-[#E9EDF1] bg-white p-4 sm:p-5 dark:border-[#2E3B4E] dark:bg-[#161E2B]">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2"><h2 className="font-bold text-base">Cell attendance</h2><span className={vitalityStatus.badgeClass + " rounded-full border px-2.5 py-1 text-xs font-semibold"}>{vitalityStatus.label}</span></div>
                <p className="mt-1 text-sm text-[#536273] dark:text-[#A8B6C8]">{vitalityStatus.description}</p>
              </div>
              <div className="text-left sm:text-right"><p className="text-3xl font-bold tabular-nums">{attendanceRate}%</p><p className="text-xs text-[#788695] dark:text-[#A8B6C8]">{latestAttendance} present · {latestAbsent} absent</p></div>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#E9EDF1] dark:bg-[#253145]"><div className="h-full rounded-full bg-[#6596C5] transition-all" style={{ width: attendanceRate + '%' }} /></div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#EDF5FC] p-3 dark:bg-[#1C2636]"><p className="text-xs text-[#536273] dark:text-[#A8B6C8]">Present</p><p className="mt-1 text-xl font-bold">{latestAttendance}</p></div>
              <div className="rounded-xl bg-[#FAFAF8] p-3 dark:bg-[#1C2636]"><p className="text-xs text-[#536273] dark:text-[#A8B6C8]">Absent</p><p className="mt-1 text-xl font-bold">{latestAbsent}</p></div>
            </div>
          </article>

          <article className="rounded-2xl border border-[#E9EDF1] bg-white p-4 sm:p-5 dark:border-[#2E3B4E] dark:bg-[#161E2B]">
            <div className="flex items-center justify-between gap-3"><div><h2 className="font-bold text-base">Shepherd's checklist</h2><p className="mt-1 text-sm text-[#536273] dark:text-[#A8B6C8]">{completedSteps} of 4 completed this cycle</p></div><span className="text-lg font-bold text-[#785A1B] dark:text-[#D9BD7B]">{checklistPercent}%</span></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#E9EDF1] dark:bg-[#253145]"><div className="h-full rounded-full bg-[#D9A72E] transition-all" style={{ width: checklistPercent + '%' }} /></div>
            <div className="mt-4 space-y-2">
              {[
                { key: 'outline', title: 'Prepare the meeting outline', navTab: 'materials', action: 'Open materials' },
                { key: 'care', title: 'Check on members', navTab: 'follow-ups', action: 'View follow-ups' },
                { key: 'fellowship', title: 'Lead the cell fellowship', navTab: null, action: null },
                { key: 'report', title: 'Submit the weekly report', navTab: 'submit-cell-meeting-report', action: 'Submit report' },
              ].map(item => (
                <div key={item.key} className="flex items-center gap-3 rounded-xl border border-[#E9EDF1] p-3 dark:border-[#2E3B4E]">
                  <button type="button" aria-label={"Mark " + item.title + (checklist[item.key] ? " incomplete" : " complete")} onClick={() => toggleChecklistItem(item.key)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDF5FC] text-[#354454] dark:bg-[#253145] dark:text-[#E8EDF5]">
                    {checklist[item.key] ? <CheckSquare className="h-5 w-5 text-[#1F6E43] dark:text-[#8AD5A6]" /> : <Square className="h-5 w-5" />}
                  </button>
                  <span className={checklist[item.key] ? "min-w-0 flex-1 text-sm text-[#788695] line-through dark:text-[#A8B6C8]" : "min-w-0 flex-1 text-sm font-medium"}>{item.title}</span>
                  {item.navTab && <button type="button" onClick={() => onNavigateToTab(item.navTab)} className="shrink-0 text-xs font-semibold text-[#486F96] hover:underline dark:text-[#8BB5DC]">{item.action}</button>}
                </div>
              ))}
            </div>
          </article>
        </div>

        <div className="space-y-4 xl:col-span-2">
          <article className="rounded-2xl border border-[#E9EDF1] bg-white p-4 sm:p-5 dark:border-[#2E3B4E] dark:bg-[#161E2B]">
            <div className="flex items-center justify-between gap-3"><div><h2 className="font-bold text-base">Soul-winning progress</h2><p className="mt-1 text-sm text-[#536273] dark:text-[#A8B6C8]">Your cell's contribution to the FNI harvest</p></div><Target className="h-5 w-5 text-[#785A1B] dark:text-[#D9BD7B]" /></div>
            <p className="mt-4 text-3xl font-bold tabular-nums">{myCellContribution}</p>
            <p className="text-xs text-[#788695] dark:text-[#A8B6C8]">Souls recorded for {cell?.name || 'your cell'}</p>
            <div className="mt-4 rounded-xl bg-[#F5EDD9] p-3 text-sm text-[#785A1B] dark:bg-[#5D4200]/30 dark:text-[#F5EDD9]">FNI ministry-wide target: 5,000 souls. Live verified total: {soulMetrics ? soulMetrics.verifiedSoulsWon.toLocaleString() : '—'}.</div>
            <button type="button" onClick={() => onNavigateToTab('submit-evangelism-report')} className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#D9BD7B] px-4 py-2 text-sm font-bold text-[#785A1B] hover:bg-[#F5EDD9] dark:text-[#D9BD7B] dark:hover:bg-[#5D4200]/30">Record outreach report <ChevronRight className="h-4 w-4" /></button>
          </article>

          <article className="rounded-2xl border border-[#E9EDF1] bg-white p-4 sm:p-5 dark:border-[#2E3B4E] dark:bg-[#161E2B]">
            <div className="flex items-center justify-between gap-3"><div><h2 className="font-bold text-base">Pastoral care radar</h2><p className="mt-1 text-sm text-[#536273] dark:text-[#A8B6C8]">{followUpsDue} contacts need attention</p></div><button type="button" onClick={() => onNavigateToTab('follow-ups')} className="text-xs font-semibold text-[#486F96] hover:underline dark:text-[#8BB5DC]">View all</button></div>
            <div className="mt-3 space-y-2">
              {careContacts.length === 0 ? <p className="rounded-xl bg-[#EDF5FC] p-3 text-sm text-[#536273] dark:bg-[#1C2636] dark:text-[#A8B6C8]">No pending follow-ups at the moment.</p> : careContacts.map((contact, index) => {
                const name = contact.contactName || contact.name || 'Fellowship Member';
                const phone = contact.phone || '';
                const cleanPhone = phone.replace(/[^0-9]/g, '');
                const waText = encodeURIComponent('Hello ' + name + '! Thinking of you and praying for you. We missed you at fellowship and look forward to seeing you soon! - Tutor ' + currentUser.full_name);
                return (
                  <div key={name + '-' + index} className="flex items-center gap-3 rounded-xl border border-[#E9EDF1] p-3 dark:border-[#2E3B4E]">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#DCEAF6] text-sm font-bold text-[#354454] dark:bg-[#253145] dark:text-[#E8EDF5]">{name.charAt(0).toUpperCase()}</div>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{name}</p><p className="truncate text-xs text-[#788695] dark:text-[#A8B6C8]">{contact.followUpStatus}</p></div>
                    {cleanPhone && <a href={"https://wa.me/" + cleanPhone + "?text=" + waText} target="_blank" rel="noreferrer" aria-label={"Message " + name + " on WhatsApp"} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#DCF2E5] text-[#1F6E43] hover:bg-[#C7EBD5] dark:bg-[#173B2A] dark:text-[#8AD5A6]"><MessageCircle className="h-4 w-4" /></a>}
                  </div>
                );
              })}
            </div>
          </article>

          <article className="rounded-2xl border border-[#E9EDF1] bg-white p-4 sm:p-5 dark:border-[#2E3B4E] dark:bg-[#161E2B]">
            <h2 className="font-bold text-base">Recent reports</h2>
            <p className="mt-1 text-sm text-[#536273] dark:text-[#A8B6C8]">{meetingReports.length + evangReports.length} reports in your history</p>
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#FAFAF8] p-3 dark:bg-[#1C2636]"><span className="text-sm font-medium">Meeting reports</span><span className="text-sm font-bold tabular-nums">{meetingReports.length}</span></div>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#FAFAF8] p-3 dark:bg-[#1C2636]"><span className="text-sm font-medium">Evangelism reports</span><span className="text-sm font-bold tabular-nums">{evangReports.length}</span></div>
            </div>
            <button type="button" onClick={() => onNavigateToTab('my-reports')} className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#E9EDF1] px-4 py-2 text-sm font-bold hover:bg-[#EDF5FC] dark:border-[#2E3B4E] dark:hover:bg-[#253145]">Open report history <ChevronRight className="h-4 w-4" /></button>
          </article>
        </div>
      </section>

      <section className="rounded-2xl border border-[#E9EDF1] bg-white p-4 sm:p-5 dark:border-[#2E3B4E] dark:bg-[#161E2B]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className={isPushEnabled ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DCF2E5] text-[#1F6E43] dark:bg-[#173B2A] dark:text-[#8AD5A6]" : "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5EDD9] text-[#785A1B] dark:bg-[#5D4200]/30 dark:text-[#D9BD7B]"}><Bell className="h-5 w-5" /></div>
            <div>
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-bold text-base">Tutor notifications</h2><span className={isPushEnabled ? "rounded-full bg-[#DCF2E5] px-2.5 py-1 text-xs font-semibold text-[#1F6E43] dark:bg-[#173B2A] dark:text-[#8AD5A6]" : "rounded-full bg-[#F5EDD9] px-2.5 py-1 text-xs font-semibold text-[#785A1B] dark:bg-[#5D4200]/30 dark:text-[#D9BD7B]"}>{isPushEnabled ? 'Enabled on this device' : 'Not enabled'}</span></div>
              <p className="mt-1 text-sm text-[#536273] dark:text-[#A8B6C8]">{isPushEnabled ? 'You can receive report feedback and announcements on this device.' : !isPushSupported ? (PushNotificationService.getSupportMessage() || 'Device notifications are unavailable here. In-app alerts remain available.') : pushPermission === 'denied' ? 'Notifications are blocked in your browser settings.' : 'Enable device alerts for report feedback, reminders and announcements.'}</p>
              {pushStatusMsg && <p className="mt-2 rounded-lg bg-[#EDF5FC] px-3 py-2 text-xs text-[#354454] dark:bg-[#1C2636] dark:text-[#E8EDF5]">{pushStatusMsg}</p>}
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            {isPushEnabled ? <button type="button" onClick={handleTestPush} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#E9EDF1] px-4 py-2 text-sm font-semibold hover:bg-[#EDF5FC] dark:border-[#2E3B4E] dark:hover:bg-[#253145]"><Bell className="h-4 w-4" /> Test alert</button> : isPushSupported && pushPermission !== 'denied' ? <button type="button" onClick={handleEnablePush} disabled={isRequestingPush} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#8BB5DC] px-4 py-2 text-sm font-bold text-[#2B3947] hover:bg-[#78A8D4] disabled:opacity-60"><Bell className="h-4 w-4" /> {isRequestingPush ? 'Enabling…' : 'Enable alerts'}</button> : null}
          </div>
        </div>
      </section>
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { useBackHandler } from '../../hooks/useBackHandler';
import { useAuth } from '../../context/AuthContext';
import { ReportService } from '../../services/reportService';
import { UnifiedReportItem, CellMeetingReport, EvangelismReport } from '../../types';
import {
  FileCheck,
  Search,
  Filter,
  Eye,
  Edit2,
  Clock,
  AlertCircle,
  CheckCircle2,
  X,
  Send,
  FileText,
  Flame,
  MessageSquare,
} from 'lucide-react';

interface MyReportsViewProps {
  initialReportId?: string;
  onClearInitialReportId?: () => void;
  onEditMeetingReport?: (report: CellMeetingReport) => void;
  onEditEvangelismReport?: (report: EvangelismReport) => void;
  onBack?: () => void;
}

export const MyReportsView: React.FC<MyReportsViewProps> = ({
  initialReportId,
  onClearInitialReportId,
  onEditMeetingReport,
  onEditEvangelismReport,
  onBack,
}) => {
  const { currentUser } = useAuth();
  const [reports, setReports] = useState<UnifiedReportItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'all' | 'meeting' | 'evangelism'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectingItem, setInspectingItem] = useState<UnifiedReportItem | null>(null);

  // Back navigation interceptor: closes detail modal before leaving view
  useBackHandler(() => {
    if (inspectingItem) {
      setInspectingItem(null);
      if (onClearInitialReportId) onClearInitialReportId();
      return true;
    }
    return false;
  }, Boolean(inspectingItem));

  const handleBackNavigation = () => {
    if (inspectingItem) {
      setInspectingItem(null);
      if (onClearInitialReportId) onClearInitialReportId();
    } else if (onBack) {
      onBack();
    }
  };

  const loadData = async () => {
    try {
      setIsLoading(true);
      const queue = await ReportService.getUnifiedReviewQueue({
        reportType: typeFilter,
        cellId: currentUser.cell_id || undefined,
        tutorUid: currentUser.id,
      });
      setReports(queue);
      if (initialReportId) {
        const found = queue.find(r => r.id === initialReportId);
        if (found) {
          setInspectingItem(found);
          if (onClearInitialReportId) {
            onClearInitialReportId();
          }
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [typeFilter, currentUser]);

  useEffect(() => {
    const handleCloudChange = (event: Event) => {
      const table = (event as CustomEvent).detail?.table;
      if (table === '*' || ['cell_meeting_reports', 'evangelism_reports'].includes(table)) void loadData();
    };
    window.addEventListener('fni:cloud-data-changed', handleCloudChange);
    return () => window.removeEventListener('fni:cloud-data-changed', handleCloudChange);
  }, [typeFilter, currentUser]);

  useEffect(() => {
    if (initialReportId && reports.length > 0) {
      const found = reports.find(r => r.id === initialReportId);
      if (found) {
        setInspectingItem(found);
        if (onClearInitialReportId) {
          onClearInitialReportId();
        }
      }
    }
  }, [initialReportId, reports]);

  const filtered = reports.filter(r => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      r.cellName.toLowerCase().includes(q) ||
      r.tutorName.toLowerCase().includes(q) ||
      (r.reportType === 'evangelism' && (r as any).location?.toLowerCase().includes(q));

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'Approved' && (r.status === 'Approved' || r.status === 'approved')) ||
      (statusFilter === 'Needs Correction' && (r.status === 'Needs Correction' || r.status === 'needs_revision')) ||
      (statusFilter === 'Newly Submitted' && (r.status === 'Newly Submitted' || r.status === 'submitted' || r.status === 'under_review'));

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="fni-my-reports space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-[#142B4A] tracking-tight">
            My Submitted Returns
          </h1>
          <p className="text-xs text-[#667085] mt-0.5">
            History of cell meeting reports and evangelism outreaches filed for your fellowship cell.
          </p>
        </div>
      </div>

      {/* ── Section Tab Switcher ── */}
      <div className="fni-tutor-report-type-tabs flex items-center gap-0 border border-[#E3E8EF] rounded-2xl overflow-hidden shadow-sm bg-white dark:bg-[#111c2d]">
        {/* ALL */}
        <button
          onClick={() => setTypeFilter('all')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold transition-all border-r border-[#E3E8EF] ${
            typeFilter === 'all'
              ? 'bg-[#142B4A] text-white'
              : 'bg-white text-[#667085] hover:bg-[#F5F7FA]'
          }`}
        >
          <FileCheck className="w-3.5 h-3.5" />
          <span>All Returns</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
            typeFilter === 'all' ? 'bg-[#C6A45A] text-[#142B4A]' : 'bg-[#E3E8EF] text-[#667085]'
          }`}>
            {reports.length}
          </span>
        </button>
        {/* CELL MEETINGS */}
        <button
          onClick={() => setTypeFilter('meeting')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold transition-all border-r border-[#E3E8EF] ${
            typeFilter === 'meeting'
              ? 'bg-[#142B4A] text-white'
              : 'bg-white text-[#667085] hover:bg-[#F5F7FA]'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Cell Meeting Reports</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
            typeFilter === 'meeting' ? 'bg-[#C6A45A] text-[#142B4A]' : 'bg-[#E3E8EF] text-[#667085]'
          }`}>
            {reports.filter(r => r.reportType === 'meeting').length}
          </span>
        </button>
        {/* EVANGELISM */}
        <button
          onClick={() => setTypeFilter('evangelism')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold transition-all ${
            typeFilter === 'evangelism'
              ? 'bg-[#C6A45A] text-[#142B4A]'
              : 'bg-white text-[#667085] hover:bg-[#FDF8EE]'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          <span>Evangelism Reports</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
            typeFilter === 'evangelism' ? 'bg-[#142B4A] text-[#C6A45A]' : 'bg-[#E3E8EF] text-[#667085]'
          }`}>
            {reports.filter(r => r.reportType === 'evangelism').length}
          </span>
        </button>
      </div>

      {/* Section header banner */}
      {typeFilter !== 'all' && (
        <div className={`flex items-center gap-3 px-5 py-3 rounded-2xl border ${
          typeFilter === 'meeting'
            ? 'bg-[#F0F5FA] border-[#142B4A]/20 text-[#142B4A]'
            : 'bg-[#FDF8EE] border-[#C6A45A]/30 text-[#8B6914]'
        }`}>
          {typeFilter === 'meeting'
            ? <FileText className="w-4 h-4 shrink-0" />
            : <Flame className="w-4 h-4 shrink-0" />}
          <div>
            <div className="text-xs font-black">
              {typeFilter === 'meeting' ? 'Cell Meeting Reports' : 'Evangelism Outreach Reports'}
            </div>
            <div className="text-[11px] opacity-75 mt-0.5">
              {typeFilter === 'meeting'
                ? 'Showing only your weekly cell meeting returns. Use tabs above to switch sections.'
                : 'Showing only your evangelism outreach records. Use tabs above to switch sections.'}
            </div>
          </div>
        </div>
      )}

      {/* Search + Status filters */}
      <div className="bg-white p-3 rounded-2xl border border-[#E3E8EF] shadow-sm flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#667085] absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search your returns..."
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-[#E3E8EF] focus:outline-none focus:ring-2 focus:ring-[#142B4A]/20 focus:border-[#142B4A] text-[#182230] bg-white"
          />
        </div>
        <div className="fni-tutor-report-status-tabs flex items-center gap-1.5">
          {(['all', 'Newly Submitted', 'Approved', 'Needs Correction'] as const).map(st => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                statusFilter === st
                  ? 'bg-[#142B4A] text-white'
                  : 'bg-[#F5F7FA] text-[#667085] hover:text-[#182230]'
              }`}
            >
              {st === 'all' ? 'All' : st === 'Newly Submitted' ? 'Pending' : st === 'Needs Correction' ? 'Returned' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Report cards — shared Reports visual language */}
      <section className="fni-tutor-report-results" aria-label="Your submitted reports">
        <div className="fni-tutor-report-results-heading">
          <div>
            <h2>My reports</h2>
            <p>Track every report you have submitted for your cell.</p>
          </div>
          <span>{filtered.length} {filtered.length === 1 ? 'report' : 'reports'}</span>
        </div>

        {isLoading ? (
          <div className="fni-tutor-report-empty" role="status">Loading your reports…</div>
        ) : filtered.length === 0 ? (
          <div className="fni-tutor-report-empty">
            <FileCheck className="w-7 h-7" />
            <strong>No reports found</strong>
            <span>Try changing the filter or clearing your search.</span>
          </div>
        ) : (
          <div className="fni-tutor-report-list">
            {filtered.map(item => {
              const isMeeting = item.reportType === 'meeting';
              const isNeedsCorrection = item.status === 'Needs Correction' || item.status === 'needs_revision';
              const isApproved = item.status === 'Approved' || item.status === 'approved';
              const isPending = item.status === 'Newly Submitted' || item.status === 'submitted' || item.status === 'under_review';
              const statusLabel = isNeedsCorrection ? 'Returned for correction' : isApproved ? 'Approved' : isPending ? 'Awaiting review' : item.status;
              const metric = isMeeting
                ? `${Number((item as any).attendance || 0).toLocaleString()} attendees`
                : `${Number((item as any).conversions || 0).toLocaleString()} souls won`;
              const reportDate = isMeeting ? (item as any).meetingDate : (item as any).date;

              return (
                <button
                  key={item.id}
                  type="button"
                  className={`fni-tutor-report-card ${isNeedsCorrection ? 'is-returned' : isApproved ? 'is-approved' : 'is-pending'}`}
                  onClick={() => setInspectingItem(item)}
                >
                  <span className="fni-tutor-report-card-content">
                    <span className="fni-tutor-report-card-title">
                      {isMeeting ? 'Cell Meeting Report' : 'Evangelism Report'}
                    </span>
                    <span className="fni-tutor-report-card-meta">
                      {reportDate || 'Date not set'} · {item.cellName}
                    </span>
                    <span className="fni-tutor-report-card-metric">{metric}</span>
                    <span className={`fni-tutor-report-card-status ${isNeedsCorrection ? 'is-returned' : isApproved ? 'is-approved' : 'is-pending'}`}>
                      {statusLabel}
                    </span>
                  </span>
                  <span className="fni-tutor-report-card-arrow" aria-hidden="true">›</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* INSPECTION / CORRECTION MODAL */}
      {inspectingItem && (
        <div className="fixed inset-0 z-50 bg-[#142B4A]/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-xl border border-[#E3E8EF] max-h-[90vh] overflow-y-auto custom-scrollbar space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-[#E3E8EF]">
              <div>
                <h3 className="text-base font-bold text-[#142B4A]">
                  {inspectingItem.reportType === 'meeting' ? 'Cell Meeting Report' : 'Evangelism Report'}
                </h3>
                <p className="text-xs text-[#667085] mt-0.5">
                  Submitted: {new Date(inspectingItem.submittedAt).toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => setInspectingItem(null)}
                className="p-1 rounded-lg text-[#667085] hover:text-[#182230]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Review outcome banner */}
            {inspectingItem.reviewerComment && (
              <div className="p-3.5 bg-amber-50 rounded-xl border border-[#D99A32]/40 text-xs">
                <div className="font-bold text-[#D99A32] mb-1 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Administrator Feedback:
                </div>
                <p className="italic text-[#182230]">"{inspectingItem.reviewerComment}"</p>
                {inspectingItem.reviewedByName && (
                  <div className="text-[10px] text-[#667085] mt-1">
                    Reviewed by {inspectingItem.reviewedByName}
                  </div>
                )}
              </div>
            )}

            {/* Report Vital Metrics */}
            {inspectingItem.reportType === 'meeting' ? (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-[#F5F7FA] rounded-xl border border-[#E3E8EF]">
                  <div className="text-[10px] text-[#667085]">Attendance Count</div>
                  <div className="text-base font-bold text-[#182230]">{(inspectingItem as any).attendance}</div>
                </div>
                <div className="p-3 bg-[#F5F7FA] rounded-xl border border-[#E3E8EF]">
                  <div className="text-[10px] text-[#667085]">Members Count</div>
                  <div className="text-base font-bold text-[#182230]">{(inspectingItem as any).members}</div>
                </div>
                <div className="p-3 bg-[#F5F7FA] rounded-xl border border-[#E3E8EF]">
                  <div className="text-[10px] text-[#667085]">New Members</div>
                  <div className="text-base font-bold text-[#23845B]">{(inspectingItem as any).newMembers || 0}</div>
                </div>
                <div className="p-3 bg-[#F5F7FA] rounded-xl border border-[#E3E8EF]">
                  <div className="text-[10px] text-[#667085]">Follow-up Required</div>
                  <div className="text-base font-bold text-[#D99A32]">{(inspectingItem as any).followUpNeeded || 0}</div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-[#F5F7FA] rounded-xl border border-[#E3E8EF]">
                  <div className="text-[10px] text-[#667085]">Conversions</div>
                  <div className="text-base font-bold text-[#23845B]">+{(inspectingItem as any).conversions}</div>
                </div>
                <div className="p-3 bg-[#F5F7FA] rounded-xl border border-[#E3E8EF]">
                  <div className="text-[10px] text-[#667085]">People Spoken To</div>
                  <div className="text-base font-bold text-[#182230]">{(inspectingItem as any).peopleSpokenTo}</div>
                </div>
              </div>
            )}

            <div className="pt-3 flex items-center justify-between gap-3 border-t border-[#E3E8EF]">
              {(inspectingItem.status === 'Needs Correction' || inspectingItem.status === 'needs_revision') && onEditMeetingReport && inspectingItem.reportType === 'meeting' ? (
                <button
                  type="button"
                  onClick={() => {
                    const rep = inspectingItem as any;
                    onEditMeetingReport(rep);
                    setInspectingItem(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#C74646] hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit & Resubmit Return</span>
                </button>
              ) : <div />}

              <button
                type="button"
                onClick={() => setInspectingItem(null)}
                className="px-4 py-2 rounded-xl bg-[#142B4A] text-white text-xs font-bold hover:bg-[#203D63] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

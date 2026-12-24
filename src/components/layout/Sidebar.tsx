import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { AppNavTab } from '../../types';
import { ICON_STYLES, IconColorKey } from '../../utils/iconColors';
import {
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  X,
  LogOut,
  Moon,
  Sun,
  Monitor,
  LayoutDashboard, Users, FileText, Heart, Wallet, MoreHorizontal,
  ClipboardPlus, HandHeart, GraduationCap, Contact, Headset, MessagesSquare,
  Video, History, Bell, UserCircle, UserCog, MapPin, CalendarDays,
  ClipboardList, ClipboardCheck, BarChart3, BookOpen,
} from 'lucide-react';
import {
  TelegramDeadlinesIcon,
  TelegramReportsIcon,
} from '../common/TelegramSettingsIcons';

const ADMIN_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  grid_view: LayoutDashboard,
  group: Users,
  groups: Users,
  description: FileText,
  favorite_border: Heart,
  account_balance_wallet: Wallet,
  more_horiz: MoreHorizontal,
  assignment_add: ClipboardPlus,
  volunteer_activism: HandHeart,
  school: GraduationCap,
  contact_phone: Contact,
  support_agent: Headset,
  forum: MessagesSquare,
  videocam: Video,
  history: History,
  notifications: Bell,
  account_circle: UserCircle,
  supervisor_account: UserCog,
  location_on: MapPin,
  event: CalendarDays,
  assignment: ClipboardList,
  quiz: ClipboardCheck,
  analytics: BarChart3,
  menu_book: BookOpen,
};

const AdminMaterialIcon: React.FC<{ name: string; className?: string }> = ({ name, className = '' }) => {
  const Icon = ADMIN_ICON_MAP[name] || FileText;
  return <Icon aria-hidden="true" className={className} />;
};

interface SidebarProps {
  currentTab: AppNavTab;
  onSelectTab: (tab: AppNavTab) => void;
  isOpen: boolean; // mobile drawer state
  onCloseMobile: () => void;
  unreadCount?: number;
  onOpenAccountSettings?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isOverlayMode?: boolean;
}

interface SidebarNavItem {
  id: AppNavTab | 'reports-dropdown';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  colorKey: IconColorKey;
  isExpandable?: boolean;
  badge?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  isOpen,
  onCloseMobile,
  unreadCount = 0,
  onOpenAccountSettings,
  isCollapsed = false,
  onToggleCollapse,
  isOverlayMode = false,
}) => {
  const { currentUser, logout, isAdmin } = useAuth();
  const { theme, themePreference, setThemePreference, toggleTheme } = useTheme();
  const sidebarRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseMobileRef = useRef(onCloseMobile);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() => (
    typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
  ));
  const isCompact = isCollapsed && isDesktopViewport && !isOverlayMode;

  useEffect(() => {
    const updateViewport = () => {
      setIsDesktopViewport(window.matchMedia('(min-width: 768px)').matches);
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    onCloseMobileRef.current = onCloseMobile;
  }, [onCloseMobile]);

  const [isReportsExpanded, setIsReportsExpanded] = useState<boolean>(() => {
    return currentTab === 'report-review' || currentTab === 'report-history' || currentTab === 'report-deadlines';
  });

  useEffect(() => {
    if (!isOpen) return;
    const shouldTrapFocus = isOverlayMode || window.matchMedia('(max-width: 767px)').matches;
    if (!shouldTrapFocus) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMobileRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = sidebarRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [isOpen, isOverlayMode]);

  useEffect(() => {
    const sidebar = sidebarRef.current;
    if (!sidebar) return;
    if (!isOpen && (!isDesktopViewport || isOverlayMode)) {
      sidebar.setAttribute('inert', '');
    } else {
      sidebar.removeAttribute('inert');
    }
  }, [isOpen, isDesktopViewport, isOverlayMode]);

  useEffect(() => {
    if (currentTab === 'report-review' || currentTab === 'report-history' || currentTab === 'report-deadlines') {
      setIsReportsExpanded(true);
    }
  }, [currentTab]);

  // Administrator Navigation
  // Keep the administrator drawer concise with dedicated section pages.
  const adminNavItems: SidebarNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: (props: any) => <AdminMaterialIcon name="grid_view" {...props} />, colorKey: 'gold' },
    { id: 'cells-hub', label: 'Cells & Members', icon: (props: any) => <AdminMaterialIcon name="group" {...props} />, colorKey: 'teal' },
    { id: 'reports-hub', label: 'Reports', icon: (props: any) => <AdminMaterialIcon name="description" {...props} />, colorKey: 'emerald' },
    { id: 'evangelism', label: 'Evangelism', icon: (props: any) => <AdminMaterialIcon name="favorite_border" {...props} />, colorKey: 'flame' },
    { id: 'ministry-hub', label: 'Pastoral Care', icon: (props: any) => <AdminMaterialIcon name="account_balance_wallet" {...props} />, colorKey: 'slate' },
    { id: 'messages' as AppNavTab, label: 'Messaging', icon: (props: any) => <AdminMaterialIcon name="forum" {...props} />, colorKey: 'azure' },
    { id: 'call-history', label: 'Calls', icon: (props: any) => <AdminMaterialIcon name="videocam" {...props} />, colorKey: 'purple' },
    { id: 'learning-portal', label: 'Learning', icon: (props: any) => <AdminMaterialIcon name="school" {...props} />, colorKey: 'purple' },
    { id: 'learning-quizzes', label: 'Quizzes', icon: (props: any) => <AdminMaterialIcon name="quiz" {...props} />, colorKey: 'emerald' },
    { id: 'analytics', label: 'Analytics', icon: (props: any) => <AdminMaterialIcon name="analytics" {...props} />, colorKey: 'blue' },
    { id: 'quiet-time', label: 'Quiet Time', icon: (props: any) => <AdminMaterialIcon name="menu_book" {...props} />, colorKey: 'gold' },
    { id: 'more-hub', label: 'Administration', icon: (props: any) => <AdminMaterialIcon name="more_horiz" {...props} />, colorKey: 'slate' },
  ];

  // Tutor Navigation
  const tutorNavItems: SidebarNavItem[] = [
    { id: 'my-dashboard' as AppNavTab, label: 'Dashboard', icon: (props: any) => <AdminMaterialIcon name="grid_view" {...props} />, colorKey: 'gold' },
    { id: 'my-cell' as AppNavTab, label: 'Cells & Members', icon: (props: any) => <AdminMaterialIcon name="groups" {...props} />, colorKey: 'teal' },
    { id: 'submit-cell-meeting-report' as AppNavTab, label: 'Submit Meeting Report', icon: (props: any) => <AdminMaterialIcon name="assignment_add" {...props} />, colorKey: 'emerald' },
    { id: 'submit-evangelism-report' as AppNavTab, label: 'Submit Evangelism Report', icon: (props: any) => <AdminMaterialIcon name="volunteer_activism" {...props} />, colorKey: 'flame' },
    { id: 'my-reports' as AppNavTab, label: 'Reports', icon: (props: any) => <AdminMaterialIcon name="description" {...props} />, colorKey: 'emerald' },
    { id: 'learning-portal' as AppNavTab, label: 'Learning', icon: (props: any) => <AdminMaterialIcon name="school" {...props} />, isExpandable: true, colorKey: 'purple' },
    { id: 'learning-quizzes' as AppNavTab, label: 'Quizzes', icon: (props: any) => <AdminMaterialIcon name="quiz" {...props} />, colorKey: 'emerald' },
    { id: 'quiet-time' as AppNavTab, label: 'Quiet Time', icon: (props: any) => <AdminMaterialIcon name="menu_book" {...props} />, colorKey: 'gold' },
    { id: 'evangelism-contacts' as AppNavTab, label: 'Evangelism Contacts', icon: (props: any) => <AdminMaterialIcon name="contact_phone" {...props} />, colorKey: 'teal' },
    { id: 'follow-ups' as AppNavTab, label: 'Pastoral Care', icon: (props: any) => <AdminMaterialIcon name="support_agent" {...props} />, colorKey: 'teal' },
    { id: 'messages' as AppNavTab, label: 'Messaging', icon: (props: any) => <AdminMaterialIcon name="forum" {...props} />, colorKey: 'azure' },
    { id: 'call-history' as AppNavTab, label: 'Calls', icon: (props: any) => <AdminMaterialIcon name="videocam" {...props} />, colorKey: 'purple' },
    { id: 'cell-activity-history' as AppNavTab, label: 'Cell Activity History', icon: (props: any) => <AdminMaterialIcon name="history" {...props} />, colorKey: 'blue' },
  ];

  const reportsSubItems: Array<Omit<SidebarNavItem, 'id' | 'isExpandable' | 'badge'> & { id: AppNavTab }> = [
    { id: 'report-review' as AppNavTab, label: 'Review', icon: (props: any) => <AdminMaterialIcon name="description" {...props} />, colorKey: 'emerald' },
    { id: 'report-history' as AppNavTab, label: 'Report History', icon: (props: any) => <AdminMaterialIcon name="history" {...props} />, colorKey: 'blue' },
    { id: 'report-deadlines' as AppNavTab, label: 'Deadline Settings', icon: (props: any) => <AdminMaterialIcon name="event" {...props} />, colorKey: 'flame' },
  ];



  const navItems = isAdmin ? adminNavItems : tutorNavItems;
  const mainIds = isAdmin
    ? ['dashboard', 'cells-hub', 'reports-hub', 'messages', 'call-history', 'learning-portal', 'learning-quizzes', 'analytics', 'quiet-time']
    : ['my-dashboard', 'my-cell', 'submit-cell-meeting-report', 'submit-evangelism-report', 'my-reports', 'learning-portal', 'learning-quizzes', 'quiet-time', 'evangelism-contacts', 'messages', 'call-history', 'cell-activity-history'];
  const managementIds = isAdmin
    ? ['evangelism', 'ministry-hub', 'more-hub']
    : ['follow-ups'];
  const navSections = [
    { title: 'MAIN', items: navItems.filter(item => mainIds.includes(item.id)) },
    { title: 'MANAGEMENT', items: navItems.filter(item => managementIds.includes(item.id)) },
  ];
  const roleLabel = String(currentUser?.role || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, character => character.toUpperCase());

  return (
    <>
      {/* Mobile drawer backdrop */}
      {isOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className={`fixed inset-0 z-40 border-0 bg-black/60 p-0 backdrop-blur-[2px] transition-opacity motion-reduce:transition-none ${
            isOverlayMode ? 'block' : 'md:hidden'
          }`}
          onClick={onCloseMobile}
        />
      )}

      {/* Navigation drawer */}
      <aside
        ref={sidebarRef}
        id="fni-navigation-drawer"
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label="Main navigation"
        aria-hidden={!isOpen && (!isDesktopViewport || isOverlayMode) ? true : undefined}
        className={`fni-navigation-sidebar fixed top-0 bottom-0 left-0 z-50 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl transition-transform duration-200 ease-out motion-reduce:transition-none ${
          isOpen
            ? 'translate-x-0'
            : isOverlayMode
            ? '-translate-x-full'
            : '-translate-x-full md:translate-x-0'
        } ${
          isCompact ? 'w-[85vw] max-w-[420px] md:w-[76px]' : 'w-[85vw] max-w-[420px] md:w-[300px]'
        }`}
      >
        <div className={`fni-navigation-brand flex shrink-0 items-center justify-between border-b px-4 py-4 ${isCompact ? 'md:flex-col md:gap-3 md:px-2' : 'gap-3'}`}>
          {!isCompact ? (
            <div className="flex min-w-0 items-center gap-3">
              <img
                src={`${import.meta.env.BASE_URL}fni-official-logo.jpg`}
                alt="Forerunners Network International"
                className="h-14 w-14 shrink-0 rounded-full object-cover"
              />
              <div className="min-w-0">
                <div className="text-[15px] font-bold leading-tight tracking-wide">FNI CELLS<br />CONNECT</div>
                <div className="mt-1 text-[11px] leading-tight">Forerunners Network International</div>
              </div>
            </div>
          ) : (
            <img
              src={`${import.meta.env.BASE_URL}fni-official-logo.jpg`}
              alt="Forerunners Network International"
              className="h-11 w-11 rounded-full object-cover"
            />
          )}

          <div className="flex shrink-0 items-center gap-1">
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="fni-navigation-icon-button hidden h-9 w-9 items-center justify-center rounded-full transition md:flex"
                title={isCompact ? 'Expand navigation' : 'Collapse navigation rail'}
                aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {isCompact ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            )}
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onCloseMobile}
              className="fni-navigation-icon-button flex h-10 w-10 items-center justify-center rounded-lg transition md:hidden"
              aria-label="Close navigation menu"
              title="Close navigation menu"
            >
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="fni-navigation-scroll min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-3">
          {!isCompact && (
            <button
              type="button"
              onClick={onOpenAccountSettings}
              className="fni-navigation-profile flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition"
              aria-label={`Open profile for ${currentUser?.full_name || 'current user'}`}
            >
              <span className="fni-navigation-avatar h-16 w-16 shrink-0 overflow-hidden rounded-full border-2">
                {currentUser?.avatar_url ? (
                  <img src={currentUser.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-lg font-bold" aria-hidden="true">
                    {currentUser?.full_name?.split(/\s+/).map(part => part[0]).slice(0, 2).join('') || 'FN'}
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-bold">{currentUser?.full_name || 'Guest User'}</span>
                <span className="fni-navigation-role mt-1 inline-flex max-w-full truncate rounded-full px-2.5 py-1 text-xs font-semibold">{roleLabel}</span>
                <span className="fni-navigation-cell mt-1.5 flex min-w-0 items-center gap-1.5 truncate text-sm">
                  <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{currentUser?.cell_name || 'No cell assigned'}</span>
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </button>
          )}

          {navSections.map(section => section.items.length > 0 && (
            <section key={section.title} className="fni-navigation-section">
              {!isCompact && <h2 className="fni-navigation-section-title px-3 pb-1 pt-2 text-sm font-semibold">{section.title}</h2>}
              <nav aria-label={section.title === 'MAIN' ? 'Main navigation' : 'Management navigation'} className="space-y-1">
            {section.items.map(item => {
              const Icon = item.icon;
              const isLearning = item.id === 'learning-portal';
              const isLearningActive = currentTab === 'learning-portal' || (currentTab.startsWith('learning-') && currentTab !== 'learning-quizzes');

              const isReports = item.id === 'reports-dropdown';
              const isReportsActive = currentTab === 'report-review' || currentTab === 'report-history' || currentTab === 'report-deadlines';

              let isActive = currentTab === item.id;
              if (isAdmin) {
                switch (item.id) {
                  case 'cells-hub':
                    isActive = ['cells-hub', 'cell-management', 'cell-leaders', 'cell-location-history'].includes(currentTab);
                    break;
                  case 'reports-hub':
                    isActive = ['reports-hub', 'report-review', 'report-history', 'received-reports', 'report-deadlines'].includes(currentTab);
                    break;
                  case 'ministry-hub':
                    isActive = ['ministry-hub', 'follow-ups', 'finance', 'materials'].includes(currentTab);
                    break;
                  case 'more-hub':
                    isActive = ['more-hub', 'cell-activity-history', 'location-sharing'].includes(currentTab);
                    break;
                  case 'learning-portal':
                    isActive = isLearningActive;
                    break;
                  default:
                    isActive = currentTab === item.id;
                }
              } else if (isLearning) {
                isActive = isLearningActive;
              } else if (isReports) {
                isActive = isReportsActive;
              }

              // Collapsed Slim Rail Item
              if (isCompact) {
                return (
                  <div key={item.id} className="relative group flex justify-center py-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (isReports) onSelectTab('report-review');
                        else if (isLearning) onSelectTab('learning-portal');
                        else onSelectTab(item.id as AppNavTab);
                        onCloseMobile();
                      }}
                      className={`relative flex items-center justify-center w-11 h-11 rounded-2xl transition-all duration-150 cursor-pointer ${
                        isActive
                          ? 'fni-navigation-item-active'
                          : 'fni-navigation-item-inactive'
                      }`}
                      aria-label={item.label}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl transition-colors">
                        <Icon className="w-6 h-6 shrink-0" />
                      </span>
                      {item.badge && item.badge > 0 ? (
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#C74646] ring-2 ring-white dark:ring-[#0d1624]" />
                      ) : null}
                    </button>

                    {/* Reference Floating Blue Tooltip Pill */}
                    <div className="fni-sidebar-tooltip bg-[#142B4A] dark:bg-blue-600 text-white font-bold text-xs py-1.5 px-3 rounded-xl shadow-2xl border border-white/10 flex items-center gap-1.5">
                      <span>{item.label}</span>
                      {item.badge && item.badge > 0 && (
                        <span className="inline-flex min-w-5 h-5 px-1 items-center justify-center rounded-full bg-[#B42318] text-white text-[10px] leading-none font-extrabold tabular-nums ring-2 ring-white dark:ring-[#142B4A]" style={{ backgroundColor: '#B42318', color: '#FFFFFF', WebkitTextFillColor: '#FFFFFF' }}>
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              // Expanded State: Reports Dropdown
              if (isReports) {
                return (
                  <div key={item.id} className="space-y-1">
                    <div
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                        isReportsActive
                          ? 'fni-navigation-item-active'
                          : 'fni-navigation-item-inactive'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTab('report-review');
                          setIsReportsExpanded(true);
                          onCloseMobile();
                        }}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isReportsActive
                            ? 'text-white'
                              : ''
                        } transition-colors`}>
                          {isAdmin ? <AdminMaterialIcon name="description" className="w-4 h-4 shrink-0" /> : <TelegramReportsIcon className="w-4 h-4 shrink-0" />}
                        </span>
                        <span className="truncate">Reports</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsReportsExpanded(prev => !prev);
                        }}
                        className="p-1 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
                        title={isReportsExpanded ? 'Collapse sub-menu' : 'Expand sub-menu'}
                      >
                        {isReportsExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-[#C6A45A]" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {isReportsExpanded && (
                      <div className="pl-4 pr-1 py-1 space-y-1 border-l-2 border-[#C6A45A]/40 ml-3.5 my-1 animate-fade-in">
                        {reportsSubItems.map(sub => {
                          const SubIcon = sub.icon;
                          const isSubActive = currentTab === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                onSelectTab(sub.id);
                                onCloseMobile();
                              }}
                              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-all cursor-pointer ${
                                isSubActive
                                  ? 'fni-navigation-item-active font-bold'
                                    : 'fni-navigation-item-inactive'
                              }`}
                            >
                              <span className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                                isSubActive
                                  ? 'bg-[#142B4A]/15 text-[#C6A45A]'
                                  : `${ICON_STYLES[sub.colorKey].bg} ${ICON_STYLES[sub.colorKey].text}`
                              } transition-colors`}>
                                <SubIcon className="w-3.5 h-3.5 shrink-0" />
                              </span>
                              <span className="truncate">{sub.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              // Standard Expanded Menu Item
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectTab(item.id as AppNavTab);
                    onCloseMobile();
                  }}
                  className={`group relative w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${
                    isActive
                      ? 'fni-navigation-item-active'
                        : 'fni-navigation-item-inactive'
                  }`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors">
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                    </span>
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge && item.badge > 0 ? (
                    <span className="fni-navigation-badge inline-flex min-w-5 h-5 px-1 items-center justify-center rounded-full text-[10px] leading-none font-extrabold tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
            </section>
          ))}

          {!isCompact && (
            <div className="fni-navigation-deadline flex items-start gap-2.5 rounded-xl border p-3 text-xs">
              <TelegramDeadlinesIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold">Reporting Deadline</div>
                <div className="mt-0.5">Sunday 6:00 PM GMT · Africa/Accra</div>
              </div>
            </div>
          )}

          <section className="fni-navigation-section">
            {!isCompact && <h2 className="fni-navigation-section-title px-3 pb-1 pt-2 text-sm font-semibold">ACCOUNT</h2>}
            <nav aria-label="Account navigation" className="space-y-1">
              <AccountNavigationItem
                icon={Bell}
                label="Notifications"
                badge={unreadCount}
                active={currentTab === 'notifications'}
                collapsed={isCompact}
                onClick={() => {
                  onSelectTab('notifications');
                  onCloseMobile();
                }}
              />
              <AccountNavigationItem
                icon={UserCog}
                label="Settings"
                active={isAdmin ? currentTab === 'settings' : false}
                collapsed={isCompact}
                onClick={() => {
                  if (isAdmin) onSelectTab('settings');
                  else onOpenAccountSettings?.();
                  onCloseMobile();
                }}
              />
              <AccountNavigationItem
                icon={UserCircle}
                label="Profile"
                active={currentTab === 'my-account'}
                collapsed={isCompact}
                onClick={() => {
                  if (isAdmin) onOpenAccountSettings?.();
                  else onSelectTab('my-account');
                  onCloseMobile();
                }}
              />
            </nav>
          </section>
        </div>

        <div className={`fni-navigation-footer shrink-0 border-t p-3 ${isCompact ? 'md:px-2' : ''}`}>
          {!isCompact ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">Theme</span>
                <div role="group" aria-label="Theme preference" className="fni-navigation-theme-control flex rounded-full border p-1">
                  <ThemePreferenceButton label="Light" value="light" selected={themePreference === 'light'} onSelect={setThemePreference} icon={Sun} />
                  <ThemePreferenceButton label="Dark" value="dark" selected={themePreference === 'dark'} onSelect={setThemePreference} icon={Moon} />
                  <ThemePreferenceButton label="System" value="system" selected={themePreference === 'system'} onSelect={setThemePreference} icon={Monitor} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="fni-navigation-logout flex min-h-12 w-full items-center gap-3 rounded-2xl border px-4 text-left font-semibold transition"
              >
                <LogOut className="h-5 w-5" aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button type="button" onClick={toggleTheme} className="fni-navigation-icon-button flex h-11 w-11 items-center justify-center rounded-xl transition" aria-label="Toggle theme">
                {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
              <button type="button" onClick={() => void logout()} className="fni-navigation-logout flex h-11 w-11 items-center justify-center rounded-xl border transition" aria-label="Logout">
                <LogOut className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

type ThemePreference = 'light' | 'dark' | 'system';

const ThemePreferenceButton: React.FC<{
  label: string;
  value: ThemePreference;
  selected: boolean;
  onSelect: (value: ThemePreference) => void;
  icon: React.ComponentType<{ className?: string }>;
}> = ({ label, value, selected, onSelect, icon: Icon }) => (
  <button
    type="button"
    onClick={() => onSelect(value)}
    aria-label={`${label} theme`}
    aria-pressed={selected}
    title={`${label} theme`}
    className={`fni-navigation-theme-option flex h-9 w-9 items-center justify-center rounded-full transition ${selected ? 'is-selected' : ''}`}
  >
    <Icon className="h-4 w-4" aria-hidden="true" />
  </button>
);

const AccountNavigationItem: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  collapsed: boolean;
  badge?: number;
  onClick: () => void;
}> = ({ icon: Icon, label, active, collapsed, badge = 0, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`fni-navigation-item group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
      active ? 'fni-navigation-item-active' : 'fni-navigation-item-inactive'
    } ${collapsed ? 'justify-center px-2' : ''}`}
    aria-current={active ? 'page' : undefined}
    aria-label={collapsed ? label : undefined}
    title={collapsed ? label : undefined}
  >
    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
    {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
    {badge > 0 && (
      <span className="fni-navigation-badge inline-flex min-w-5 h-5 px-1 items-center justify-center rounded-full text-[10px] leading-none font-extrabold tabular-nums">
        {badge > 99 ? '99+' : badge}
      </span>
    )}
  </button>
);

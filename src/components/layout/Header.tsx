import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { getCurrentDeadlineInfo } from '../../utils/deadlineUtil';
import { Menu, Bell, PlusCircle, Calendar, Clock, ArrowLeft, LogOut } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

interface HeaderProps {
  onToggleSidebar: () => void;
  isSidebarOpen?: boolean;
  showAccountActions?: boolean;
  onOpenNotifications: () => void;
  onNavigateToForm?: () => void;
  onOpenAccountSettings?: () => void;
  canGoBack?: boolean;
  onGoBack?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleSidebar,
  isSidebarOpen = false,
  showAccountActions = false,
  onOpenNotifications,
  onNavigateToForm,
  onOpenAccountSettings,
  canGoBack = false,
  onGoBack,
}) => {
  const { currentUser, logout, isAdmin } = useAuth();
  const { unreadCount } = useNotifications();
  const deadlineInfo = getCurrentDeadlineInfo();

  return (
    <header className={`sticky top-0 z-30 min-h-14 sm:h-16 flex items-center justify-between gap-2 px-2.5 sm:px-6 fni-glass-header fni-tutor-stitch-header transition-all safe-top shadow-xs`}>
      {/* Left: Mobile toggle & Back button & Deadline badge */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
        <button
          onClick={onToggleSidebar}
          className="md:hidden inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] hover:brightness-95 active:scale-95 transition-all cursor-pointer shrink-0 shadow-xs"
          aria-label="Open left navigation menu"
          aria-expanded={isSidebarOpen}
          aria-controls="fni-navigation-drawer"
          title="Open left navigation menu"
        >
          <Menu aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2.25} />
          <span className="hidden sm:inline text-xs font-bold tracking-wide">Menu</span>
        </button>

        <div className="md:hidden w-7 h-7 rounded-lg overflow-hidden border border-[#E3E8EF] dark:border-[#26384d] bg-[#142B4A] flex items-center justify-center shrink-0">
          <img
            src={`${import.meta.env.BASE_URL}fni-official-logo.jpg`}
            alt="FNI Logo"
            className="w-full h-full object-cover"
          />
        </div>

        {canGoBack && onGoBack && (
          <button
            type="button"
            onClick={onGoBack}
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2 py-1.5 sm:px-3 rounded-xl bg-[#142B4A]/5 hover:bg-[#142B4A]/10 text-[#142B4A] dark:bg-white/10 dark:text-white text-xs font-bold transition-all border border-[#142B4A]/15 dark:border-white/10 cursor-pointer group shadow-2xs shrink-0"
            title="Go back to previous screen"
            aria-label="Go back to previous screen"
          >
            <ArrowLeft aria-hidden="true" className="h-[18px] w-[18px]" />
            <span className="font-semibold hidden xs:inline">Back</span>
          </button>
        )}

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {showAccountActions && <ThemeToggle placement="inline" />}
          <div className="hidden xs:flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1 rounded-full bg-[#F5F7FA] dark:bg-[#152238] text-[#142B4A] dark:text-slate-200 font-bold text-xs border border-[#E3E8EF] dark:border-[#26384d] shrink-0 whitespace-nowrap">
            <Calendar aria-hidden="true" className="h-4 w-4" />
            <span>
              <span className="hidden md:inline">Cycle: </span>
              <strong>{deadlineInfo.periodName}</strong>
            </span>
            <span className="w-2 h-2 rounded-full bg-[#23845B] animate-pulse ml-0.5 shrink-0" />
          </div>

          <div className="hidden xl:flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5F7FA] dark:bg-[#152238] text-[#667085] dark:text-slate-400 font-medium text-xs border border-[#E3E8EF] dark:border-[#26384d] shrink-0 whitespace-nowrap">
            <Clock aria-hidden="true" className="h-4 w-4" />
            <span>Deadline: <strong className="text-[#142B4A] dark:text-white">{deadlineInfo.deadlineFormatted}</strong></span>
          </div>
        </div>
      </div>

      {/* Right: Quick actions, notifications, profile */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {!isAdmin && onNavigateToForm && (
          <button
            onClick={onNavigateToForm}
            className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#142B4A] hover:bg-[#203D63] text-white font-bold text-xs shadow-2xs transition-all shrink-0 whitespace-nowrap"
            title="Submit Weekly Fellowship Return"
          >
            <PlusCircle aria-hidden="true" className="h-4 w-4" />
            <span>Submit Return</span>
          </button>
        )}

        {showAccountActions && (
          <>
            <button
              onClick={onOpenNotifications}
              className="relative inline-flex min-h-11 min-w-11 items-center justify-center p-2 sm:p-2.5 rounded-full bg-[#F5F7FA] dark:bg-[#152238] text-[#00A3E0] dark:text-[#38BDF8] hover:bg-sky-50 dark:hover:bg-sky-950/30 transition-colors border border-[#E3E8EF] dark:border-[#26384d]"
              title="Notifications & Dispatches"
              aria-label="Notifications"
            >
              <Bell aria-hidden="true" className="h-5 w-5" />
              {unreadCount > 0 && (
                <span
                  aria-label={`${unreadCount} unread notifications`}
                  className="absolute -top-0.5 -right-0.5 z-10 inline-flex min-w-5 h-5 px-1 rounded-full items-center justify-center border-2 border-white dark:border-[#152238] bg-[#B42318] text-white text-[10px] leading-none font-extrabold tabular-nums shadow-md"
                  style={{ backgroundColor: '#B42318', color: '#FFFFFF', WebkitTextFillColor: '#FFFFFF' }}
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
            <button
              onClick={onOpenAccountSettings}
              className="flex min-h-11 items-center gap-1.5 sm:gap-2 pl-1 sm:pl-2 text-left hover:opacity-90 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[#229ED9] rounded-full"
              title="Account Settings"
            >
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#142B4A] text-[#C6A45A] text-xs font-bold flex items-center justify-center shadow-sm overflow-hidden shrink-0">
                {currentUser?.avatar_url ? (
                  <img src={currentUser.avatar_url} alt={currentUser.full_name || 'Profile'} className="w-full h-full object-cover" />
                ) : currentUser?.full_name ? (
                  currentUser.full_name.split(' ').map(n => n[0]).slice(0, 2).join('')
                ) : (
                  'FN'
                )}
              </div>
              <div className="hidden lg:block text-left">
                <div className="text-xs font-bold text-[#182230] dark:text-white leading-tight">{currentUser?.full_name}</div>
                <div className="text-[10px] font-medium text-[#667085] dark:text-slate-400">
                  {isAdmin ? 'System Administrator' : currentUser?.cell_name || 'Cell Leader'}
                </div>
              </div>
            </button>
            <button
              onClick={logout}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 sm:gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-full sm:rounded-xl bg-[#FFF5F5] hover:bg-[#FEE4E2] text-[#C74646] hover:text-[#B42318] border border-[#FECDCA] text-xs font-bold transition-all cursor-pointer shadow-2xs shrink-0"
              title="Sign out of your account"
              aria-label="Sign out"
            >
              <LogOut aria-hidden="true" className="h-4 w-4" />
              <span className="hidden sm:inline font-bold">Logout</span>
            </button>
          </>
        )}
      </div>
    </header>
  );
};

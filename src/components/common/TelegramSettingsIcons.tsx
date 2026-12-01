import React from 'react';
import { UserRound, Palette, ShieldCheck, Bell, Database, BatteryCharging, FolderOpen, MonitorSmartphone, Languages, SlidersHorizontal, CircleHelp, FileText, AlertTriangle, LogOut, MoreHorizontal, LayoutDashboard, UsersRound, ClipboardList, GraduationCap, Flame, UserRoundCheck, Wallet, MessagesSquare, Video, BarChart3, History, MapPin, Clock3, BookOpenCheck, ClipboardCheck, CalendarDays, LibraryBig, CirclePlus } from 'lucide-react';

/**
 * Shared FNI icon aliases.
 * All legacy TelegramSettingsIcons consumers now render standard Lucide app icons.
 * Keeping these named exports avoids changing screen behavior or navigation wiring.
 */
export interface IconProps {
  className?: string;
}

export const TelegramProfileIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <UserRound aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramAppearanceIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <Palette aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramPrivacyIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <ShieldCheck aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramNotificationsIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <Bell aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramDataStorageIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <Database aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramPowerSavingIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <BatteryCharging aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramFoldersIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <FolderOpen aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramDevicesIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <MonitorSmartphone aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramLanguageIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <Languages aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramAdvancedIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <SlidersHorizontal aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramHelpIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <CircleHelp aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramShieldPolicyIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <ShieldCheck aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramTermsIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <FileText aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramDeactivationIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <AlertTriangle aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramLogoutIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <LogOut aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramMoreIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <MoreHorizontal aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramDashboardIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <LayoutDashboard aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramCellsIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <UsersRound aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramReportsIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <ClipboardList aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramLearningIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <GraduationCap aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramEvangelismIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <Flame aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramFollowUpsIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <UserRoundCheck aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramFinanceIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <Wallet aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramMessagesIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <MessagesSquare aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramCallsIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <Video aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramAnalyticsIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <BarChart3 aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramHistoryIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <History aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramLocationIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <MapPin aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramDeadlinesIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <Clock3 aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramAssignmentsIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <BookOpenCheck aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramQuizzesIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <ClipboardCheck aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramEventsIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <CalendarDays aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramMaterialsIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <LibraryBig aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramPlusReportIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <CirclePlus aria-hidden="true" className={className} strokeWidth={2} />;
export const TelegramUsersIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => <UsersRound aria-hidden="true" className={className} strokeWidth={2} />;

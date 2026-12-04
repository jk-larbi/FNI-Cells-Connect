import React from 'react';
import {
  ArrowRight, BarChart3, CircleHelp, History, LogOut, MapPin,
  Settings2, ShieldCheck, UserCircle,
} from 'lucide-react';
import { AppNavTab } from '../../types';
import { useAuth } from '../../context/AuthContext';
import './adminWorkflowResponsive.css';

type AdminSettingsTab = 'system' | 'security' | 'audit';

interface MoreSettingsViewProps {
  onNavigate: (tab: AppNavTab) => void;
  onOpenAdminSettings: (tab: AdminSettingsTab) => void;
  onOpenAccountSettings: () => void;
  onOpenHelp: () => void;
}

interface MoreAction {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
}

const ActionRow: React.FC<{ item: MoreAction }> = ({ item }) => {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={item.onClick}
      className="fni-more-action group flex min-h-[76px] w-full items-center gap-3 border-b border-[#DCE3EC] bg-white px-4 py-3 text-left transition-colors hover:bg-[#F7F9FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8E6C23] last:border-b-0 sm:rounded-xl sm:border sm:px-4 dark:border-[#354863] dark:bg-[#161E2B] dark:hover:bg-[#1C2636] dark:focus-visible:ring-[#EEC068]"
    >
      <span className="fni-more-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E4ECF7] text-[#142842] dark:bg-[#253145] dark:text-[#D4E3FF]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="fni-more-title block text-sm font-semibold text-[#142842] dark:text-[#E8EDF5]">{item.title}</span>
        <span className="fni-more-description mt-0.5 block text-xs leading-relaxed text-[#5A6B7C] dark:text-[#A8B6C8]">{item.description}</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-[#8E6C23] transition-transform group-hover:translate-x-0.5 dark:text-[#EEC068]" aria-hidden="true" />
    </button>
  );
};

const ActionGroup: React.FC<{ title: string; items: MoreAction[] }> = ({ title, items }) => (
  <section className="fni-more-group space-y-2.5">
    <h2 className="px-1 font-['Libre_Franklin'] text-xs font-bold uppercase tracking-[0.12em] text-[#8E6C23] dark:text-[#EEC068]">{title}</h2>
    <div className="fni-more-group-list overflow-hidden rounded-xl border border-[#DCE3EC] bg-white sm:grid sm:grid-cols-2 sm:gap-0 sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent dark:border-[#354863] dark:bg-[#161E2B] dark:sm:border-0 dark:sm:bg-transparent">
      {items.map(item => <ActionRow key={item.title} item={item} />)}
    </div>
  </section>
);

export const MoreSettingsView: React.FC<MoreSettingsViewProps> = ({
  onNavigate,
  onOpenAdminSettings,
  onOpenAccountSettings,
  onOpenHelp,
}) => {
  const { logout } = useAuth();

  // More is reserved for destinations that are not already present in the
  // hamburger navigation or inside its Cells, Reports and Ministry hubs.
  const administrationItems: MoreAction[] = [
    { title: 'Ministry settings', description: 'Manage ministry vision, mission and central targets.', icon: Settings2, onClick: () => onOpenAdminSettings('system') },
    { title: 'Security & access', description: 'Manage administrator security and account protections.', icon: ShieldCheck, onClick: () => onOpenAdminSettings('security') },
    { title: 'Audit trail', description: 'Review recorded administrator and system actions.', icon: History, onClick: () => onOpenAdminSettings('audit') },
    { title: 'Account & profile', description: 'Update your administrator profile, password and preferences.', icon: UserCircle, onClick: onOpenAccountSettings },
    { title: 'Location sharing', description: 'Review and control your location sharing.', icon: MapPin, onClick: () => onNavigate('location-sharing') },
    { title: 'Help & support', description: 'Find help, support information and app guidance.', icon: CircleHelp, onClick: onOpenHelp },
  ];

  const workspaceItems: MoreAction[] = [
    { title: 'Analytics', description: 'Review ministry activity and progress analytics.', icon: BarChart3, onClick: () => onNavigate('analytics') },
  ];

  return (
    <section aria-labelledby="fni-more-heading" className="fni-more-settings mx-auto w-full max-w-5xl space-y-6 pb-4 text-[#25384A] dark:text-[#E8EDF5]">
      <header className="fni-more-header border-b border-[#DCE3EC] pb-4 sm:rounded-xl sm:border sm:bg-white sm:px-6 sm:py-5 dark:border-[#354863] dark:sm:bg-[#161E2B]">
        <p className="font-['Libre_Franklin'] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8E6C23] dark:text-[#EEC068]">FNI CELLS CONNECT</p>
        <h1 id="fni-more-heading" className="mt-1 font-['Libre_Franklin'] text-2xl font-bold tracking-tight text-[#142842] sm:text-[28px] dark:text-[#F1F5F9]">More</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#5A6B7C] dark:text-[#B5C2D0]">Find analytics, workspace settings and support.</p>
      </header>
      <ActionGroup title="Insights" items={workspaceItems} />
      <ActionGroup title="Administration" items={administrationItems} />
      <button type="button" onClick={() => void logout()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-800 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 dark:border-red-900 dark:bg-[#1e293b] dark:text-red-200 dark:hover:bg-red-950">
        <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
      </button>
    </section>
  );
};

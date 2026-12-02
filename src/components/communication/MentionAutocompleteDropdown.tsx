import React, { useEffect, useState, useRef } from 'react';
import { BookOpen } from 'lucide-react';
import { BIBLE_BOT_ID } from '../../services/bibleBotService';

export interface MentionUser {
  id: string;
  fullName: string;
  role?: string;
  avatarUrl?: string;
  cellName?: string;
}

export interface MentionAutocompleteDropdownProps {
  isOpen: boolean;
  query: string;
  users: MentionUser[];
  onSelect: (user: MentionUser) => void;
  onClose: () => void;
}

export const MentionAutocompleteDropdown: React.FC<MentionAutocompleteDropdownProps> = ({
  isOpen, query, users, onSelect, onClose,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const cleanQuery = query.toLowerCase().trim();
  const filteredUsers = users.filter(user => {
    if (!cleanQuery) return true;
    if (user.id === BIBLE_BOT_ID) {
      return 'fni bible bot'.includes(cleanQuery) || 'biblebot'.includes(cleanQuery) || 'scripture'.includes(cleanQuery);
    }
    return user.fullName.toLowerCase().includes(cleanQuery);
  }).slice(0, 8);

  useEffect(() => { setSelectedIndex(0); }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSelectedIndex(previous => (previous + 1) % Math.max(filteredUsers.length, 1));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSelectedIndex(previous => (previous - 1 + Math.max(filteredUsers.length, 1)) % Math.max(filteredUsers.length, 1));
      } else if (event.key === 'Enter' || event.key === 'Tab') {
        if (filteredUsers.length) {
          event.preventDefault();
          onSelect(filteredUsers[selectedIndex] || filteredUsers[0]);
        }
      } else if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredUsers, selectedIndex, onSelect, onClose]);

  if (!isOpen || !filteredUsers.length) return null;

  return (
    <div ref={dropdownRef}
      className="absolute bottom-full left-0 right-0 mb-2 max-h-64 overflow-y-auto rounded-xl bg-white dark:bg-[#121B29] border border-[#DCE3EC] dark:border-[#222F42] shadow-xl z-50 divide-y divide-slate-100 dark:divide-[#222F42] animate-in fade-in slide-in-from-bottom-2 duration-150">
      <div className="px-3 py-1.5 text-xs font-semibold text-slate-500 dark:text-[#8F9FB5] bg-[#F7F9FC] dark:bg-[#151F2E] flex items-center justify-between">
        <span>Mention (@) or Bots</span>
        <span className="text-[10px] text-slate-400 dark:text-[#7B8FA8]">↑↓ navigate · Enter choose</span>
      </div>
      <div className="py-1">
        {filteredUsers.map((user, index) => {
          const selected = index === selectedIndex;
          const isBibleBot = user.id === BIBLE_BOT_ID;
          return (
            <button key={user.id} type="button" onClick={() => onSelect(user)}
              onMouseEnter={() => setSelectedIndex(index)}
              className={`w-full px-3 py-2 flex items-center gap-3 text-left transition-colors ${selected
                ? 'bg-[#E9EEF8] dark:bg-[#1E314C] text-[#142842] dark:text-[#F8FAFC]'
                : 'hover:bg-slate-50 dark:hover:bg-[#182334] text-[#26364A] dark:text-[#E2E8F0]'}`}>
              {isBibleBot ? (
                <span className="w-8 h-8 rounded-full bg-[#142B4A] dark:bg-[#8BB5DC] text-[#E5B85C] dark:text-[#0F2138] flex items-center justify-center shrink-0 border border-[#C6A45A]/40">
                  <BookOpen className="w-4 h-4" />
                </span>
              ) : user.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.fullName} className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200 dark:border-[#2B3D54]" />
              ) : (
                <span className="w-8 h-8 rounded-full bg-[#E9EEF8] dark:bg-[#1E314C] text-[#173B8F] dark:text-[#8BB5DC] font-semibold flex items-center justify-center text-xs shrink-0 border border-[#DCE3EC] dark:border-[#2B3D54]">
                  {user.fullName.split(' ').map(part => part[0]).join('').substring(0, 2).toUpperCase() || 'U'}
                </span>
              )}
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold truncate">{user.fullName}</span>
                  {user.role && <span className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full ${isBibleBot
                    ? 'bg-[#F5EDD9] dark:bg-[#5D4200]/60 text-[#785A1B] dark:text-[#E5B85C]'
                    : 'bg-slate-100 dark:bg-[#1C2636] text-slate-600 dark:text-[#A8B7CC]'}`}>{user.role}</span>}
                </span>
                {user.cellName && <span className="block text-xs text-slate-500 dark:text-[#8F9FB5] truncate">{user.cellName}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

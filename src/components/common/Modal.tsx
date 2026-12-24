import React, { useEffect, useId } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';
  fullScreenOnMobile?: boolean;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth,
  size,
  fullScreenOnMobile = true,
}) => {
  const effectiveMaxWidth = maxWidth || size || 'lg';
  const titleId = useId();
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleEsc);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '4xl': 'max-w-4xl',
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto custom-scrollbar overscroll-contain">
      <div className={`flex min-h-screen ${fullScreenOnMobile ? 'items-stretch sm:items-center p-0 sm:p-6' : 'items-center p-3 sm:p-6'} justify-center text-center`}>
        <div
          className="fixed inset-0 bg-[rgba(11,20,26,0.68)] backdrop-blur-xs transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
        <div
          className={`relative transform overflow-hidden ${
            fullScreenOnMobile
              ? 'rounded-none sm:rounded-3xl m-0 sm:my-8 h-dvh sm:h-auto max-h-none sm:max-h-[92vh] border-0 sm:border'
              : 'rounded-3xl sm:my-8 max-h-[92vh] border'
          } fni-glass-card fni-modal-surface bg-[var(--popover)] text-[var(--popover-foreground)] text-left shadow-2xl transition-all w-full ${maxWidthClasses[effectiveMaxWidth]} border-[var(--border)] flex flex-col`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div
            className={`flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5 sm:px-6 sm:py-4 bg-[var(--surface-secondary)] text-[var(--foreground)] shrink-0 ${
              fullScreenOnMobile ? 'pt-[max(0.875rem,env(safe-area-inset-top))] sm:pt-4' : ''
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 shrink-0" title="Window controls">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56] border border-[#E0443E]/50 shadow-2xs" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E] border border-[#DEA123]/50 shadow-2xs" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F] border border-[#1AAB29]/50 shadow-2xs" />
              </div>
              <div className="min-w-0">
                <h3 id={titleId} className="text-base font-bold text-[var(--foreground)] truncate">{title}</h3>
                {subtitle && <p className="text-xs text-[var(--muted-foreground)] font-medium mt-0.5">{subtitle}</p>}
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-full p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
              aria-label="Close modal dialog"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div
            className={`p-4 sm:p-6 overflow-y-auto custom-scrollbar overscroll-contain flex-1 text-[var(--foreground)] ${
              fullScreenOnMobile ? 'pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-6' : ''
            }`}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Loader2, Plus, Send, X } from 'lucide-react';
import {
  BIBLE_VERSIONS,
  BibleLookupResult,
  BibleVersionCode,
  extractVersionSuffix,
  formatBibleShareMessage,
  lookupScripture,
} from '../../services/bibleBotService';

interface BibleBotGatewayProps {
  isOpen: boolean;
  initialQuery?: string;
  onClose: () => void;
  onSendScripture: (text: string) => void | Promise<void>;
  onInsertScripture: (text: string) => void;
}

const QUICK_REFERENCES = ['John 3:16', 'Psalm 23:1-3', 'Romans 8:28', 'Philippians 4:13'];

export const BibleBotGateway: React.FC<BibleBotGatewayProps> = ({
  isOpen, initialQuery = '', onClose, onSendScripture, onInsertScripture,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [version, setVersion] = useState<BibleVersionCode>('KJV');
  const [result, setResult] = useState<BibleLookupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setResult(null);
      setError(null);
      setLoading(false);
      return;
    }
    setQuery(initialQuery);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [isOpen, initialQuery]);

  useEffect(() => {
    if (!isOpen) return;
    if (!query.trim()) {
      setResult(null);
      setError(null);
      setLoading(false);
      return;
    }
    const parsed = extractVersionSuffix(query, version);
    const selectedVersion = parsed.detectedInlineVersion ? parsed.version : version;
    if (parsed.detectedInlineVersion && parsed.version !== version) setVersion(parsed.version);

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const timer = window.setTimeout(() => {
      void lookupScripture(query, selectedVersion, controller.signal)
        .then(value => {
          if (!controller.signal.aborted) {
            setResult(value);
            setError(null);
            setLoading(false);
          }
        })
        .catch(reason => {
          if (controller.signal.aborted || reason?.name === 'AbortError') return;
          setResult(null);
          setError(reason instanceof Error ? reason.message : 'Scripture lookup failed.');
          setLoading(false);
        });
    }, 300);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [isOpen, query, version]);

  if (!isOpen) return null;
  const formatted = result ? formatBibleShareMessage(result) : '';

  return (
    <section className="mb-2.5 overflow-hidden rounded-2xl border border-[#DCE3EC] bg-white shadow-lg dark:border-[#2B3A4D] dark:bg-[#121B29]" aria-label="FNI Bible Bot">
      <div className="flex items-center justify-between gap-2 border-b border-[#E6E9EF] bg-[#F7F9FC] px-3.5 py-2.5 dark:border-[#222F42] dark:bg-[#151F2E]">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#142B4A] text-[#E5B85C] dark:bg-[#8BB5DC] dark:text-[#0F2138]"><BookOpen className="h-4 w-4" /></span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#142842] dark:text-[#F1F5F9]">FNI Bible Bot</p>
            <p className="text-[10px] text-[#647184] dark:text-[#A8B7CC]">Scripture lookup</p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close Bible Bot" className="rounded-full p-1.5 text-slate-500 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10"><X className="h-4 w-4" /></button>
      </div>
      <div className="space-y-3 p-3">
        <div className="flex flex-wrap gap-2 sm:flex-nowrap">
          <input ref={inputRef} value={query} onChange={event => setQuery(event.target.value)}
            onKeyDown={event => { if (event.key === 'Escape') onClose(); if (event.key === 'Enter' && result && !loading) { event.preventDefault(); onClose(); void onSendScripture(formatted); } }}
            placeholder="Enter a reference, e.g. John 3:16 KJV" aria-label="Bible reference"
            className="min-w-0 flex-1 rounded-xl border border-[#DCE3EC] bg-white px-3 py-2 text-sm text-[#142842] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8BB5DC] dark:border-[#2B3D54] dark:bg-[#0D1420] dark:text-[#F1F5F9]" />
          <select value={version} onChange={event => setVersion(event.target.value as BibleVersionCode)} aria-label="Bible version"
            className="rounded-xl border border-[#DCE3EC] bg-white px-3 py-2 text-xs font-semibold text-[#142842] dark:border-[#2B3D54] dark:bg-[#0D1420] dark:text-[#F1F5F9]">
            {BIBLE_VERSIONS.map(item => <option key={item.code} value={item.code}>{item.code}</option>)}
          </select>
        </div>
        {!query.trim() && <div className="flex flex-wrap gap-1.5">
          {QUICK_REFERENCES.map(reference => <button key={reference} type="button" onClick={() => setQuery(reference)}
            className="rounded-full border border-[#DCE3EC] bg-[#F7F9FC] px-2.5 py-1 text-[11px] font-semibold text-[#173B8F] dark:border-[#2B3D54] dark:bg-[#182334] dark:text-[#8BB5DC]">{reference}</button>)}
        </div>}
        {loading && <p className="flex items-center gap-2 py-1 text-xs text-[#647184] dark:text-[#A8B7CC]"><Loader2 className="h-4 w-4 animate-spin" />Looking up scripture…</p>}
        {error && !loading && <p role="alert" className="text-xs text-red-600 dark:text-red-300">{error}</p>}
        {result && !loading && <div className="space-y-3">
          <div className="rounded-xl border border-[#DCE3EC] bg-[#F7F9FC] p-3 dark:border-[#2B3D54] dark:bg-[#151F2E]">
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#142842] dark:text-[#F1F5F9]">{result.reference} <span className="text-[#8A6727] dark:text-[#E5B85C]">{result.version}</span></p>
              <span className="text-[10px] text-[#647184] dark:text-[#A8B7CC]">{result.verseCount} verse{result.verseCount === 1 ? '' : 's'}</span>
            </div>
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#26364A] dark:text-[#DCE6F3]">{result.text}</p>
            <p className="mt-2 text-[10px] text-[#718096] dark:text-[#8FA2B9]">Text source: bible-api.com</p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => { onClose(); onInsertScripture(formatted); }} className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3EC] bg-white px-3 py-2 text-xs font-semibold text-[#26364A] dark:border-[#2B3D54] dark:bg-[#182334] dark:text-[#E2E8F0]"><Plus className="h-3.5 w-3.5" />Insert into message</button>
            <button type="button" onClick={() => { onClose(); void onSendScripture(formatted); }} className="inline-flex items-center gap-1.5 rounded-xl bg-[#142B4A] px-3.5 py-2 text-xs font-bold text-white dark:bg-[#8BB5DC] dark:text-[#142842]"><Send className="h-3.5 w-3.5" />Send Scripture</button>
          </div>
        </div>}
      </div>
    </section>
  );
};

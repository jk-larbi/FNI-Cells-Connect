import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Highlighter, Loader2, Minus, Plus, Search, Send, StickyNote, X } from 'lucide-react';
import { BIBLE_BOOKS, BIBLE_VERSIONS, BibleLookupResult, BibleVersionCode, extractVersionSuffix, formatBibleShareMessage, lookupScripture } from '../../services/bibleBotService';

interface BibleBotGatewayProps {
  isOpen: boolean;
  initialQuery?: string;
  onClose: () => void;
  onSendScripture: (text: string) => void | Promise<void>;
  onInsertScripture: (text: string) => void;
}
type Tab = 'read' | 'search' | 'saved';
interface SavedVerse { id: string; reference: string; version: BibleVersionCode; text: string; bookmark: boolean; highlight: boolean; note: string; }
const QUICK = ['John 3:16', 'Psalm 23:1-3', 'Romans 8:28', 'Philippians 4:13'];
const STORE = 'fni-bible-reader-saved-v1';
const locationOf = (ref: string) => { const m = ref.match(/^(.+?)\s+(\d+)/); return m ? { book: m[1], chapter: Number(m[2]) } : { book: 'John', chapter: 1 }; };

export const BibleBotGateway: React.FC<BibleBotGatewayProps> = ({ isOpen, initialQuery = '', onClose, onSendScripture, onInsertScripture }) => {
  const [query, setQuery] = useState(initialQuery || 'John 1');
  const [version, setVersion] = useState<BibleVersionCode>('KJV');
  const [result, setResult] = useState<BibleLookupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('read');
  const [selected, setSelected] = useState<number | null>(null);
  const [fontSize, setFontSize] = useState(17);
  const [saved, setSaved] = useState<SavedVerse[]>([]);
  const [note, setNote] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const location = useMemo(() => locationOf(result?.reference || query), [result?.reference, query]);
  const verse = result?.verses.find(item => item.verse === selected) || null;
  const verseRef = verse ? `${location.book} ${location.chapter}:${verse.verse}` : result?.reference || query;
  const savedId = `${result?.version}:${verseRef}`;
  const savedVerse = saved.find(item => item.id === savedId);

  useEffect(() => {
    if (!isOpen) { setResult(null); setError(null); setLoading(false); setSelected(null); return; }
    setQuery(initialQuery.trim() || 'John 1');
    setTab(initialQuery.trim() ? 'search' : 'read');
    try { setSaved(JSON.parse(localStorage.getItem(STORE) || '[]') as SavedVerse[]); } catch { setSaved([]); }
    requestAnimationFrame(() => searchRef.current?.focus());
  }, [isOpen, initialQuery]);

  useEffect(() => {
    if (!isOpen || !query.trim()) return;
    const parsed = extractVersionSuffix(query, version);
    const selectedVersion = parsed.detectedInlineVersion ? parsed.version : version;
    if (parsed.detectedInlineVersion && parsed.version !== version) setVersion(parsed.version);
    const controller = new AbortController();
    setLoading(true); setError(null);
    const timer = window.setTimeout(() => {
      void lookupScripture(query, selectedVersion, controller.signal).then(value => {
        if (!controller.signal.aborted) { setResult(value); setSelected(null); setError(null); setLoading(false); }
      }).catch(reason => {
        if (controller.signal.aborted || reason?.name === 'AbortError') return;
        setResult(null); setError(reason instanceof Error ? reason.message : 'Scripture lookup failed.'); setLoading(false);
      });
    }, 260);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [isOpen, query, version]);

  useEffect(() => { if (isOpen) try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* Storage can be unavailable. */ } }, [isOpen, saved]);
  if (!isOpen) return null;

  const setSavedFlag = (kind: 'bookmark' | 'highlight' | 'note') => {
    if (!verse || !result) return;
    setSaved(previous => {
      const existing = previous.find(item => item.id === savedId);
      const next: SavedVerse = {
        id: savedId, reference: verseRef, version: result.version, text: verse.text,
        bookmark: kind === 'bookmark' ? !existing?.bookmark : Boolean(existing?.bookmark),
        highlight: kind === 'highlight' ? !existing?.highlight : Boolean(existing?.highlight),
        note: kind === 'note' ? note.trim() : existing?.note || '',
      };
      const rest = previous.filter(item => item.id !== savedId);
      return next.bookmark || next.highlight || next.note ? [next, ...rest] : rest;
    });
    if (kind === 'note') setNote('');
  };
  const goChapter = (step: -1 | 1) => {
    let index = BIBLE_BOOKS.findIndex(book => book.toLowerCase() === location.book.toLowerCase());
    if (index < 0) index = BIBLE_BOOKS.indexOf('John');
    const chapter = location.chapter + step;
    if (chapter < 1) { if (index > 0) setQuery(`${BIBLE_BOOKS[index - 1]} 1`); return; }
    if (chapter > 150) { if (index < BIBLE_BOOKS.length - 1) setQuery(`${BIBLE_BOOKS[index + 1]} 1`); return; }
    setQuery(`${BIBLE_BOOKS[index]} ${chapter}`);
  };
  const share = verse && result ? `📖 ${verseRef} (${result.version})\n“${verse.text}”` : result ? formatBibleShareMessage(result) : '';
  const copy = (value: string) => { if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(value); };

  return <div className="fixed inset-0 z-[150] flex items-end justify-center bg-[#07111F]/65 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <style>{`@keyframes fniBibleEnter{from{opacity:0;transform:translateY(18px) scale(.99)}to{opacity:1;transform:translateY(0) scale(1)}}.fni-bible-enter{animation:fniBibleEnter .24s ease-out both}@media(prefers-reduced-motion:reduce){.fni-bible-enter{animation:none}}`}</style>
    <section role="dialog" aria-modal="true" aria-labelledby="fni-bible-title" onKeyDown={e => { if (e.key === 'Escape') onClose(); }} className="fni-bible-enter flex h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[26px] border border-[#DCE3EC] bg-[#FBFCFE] shadow-2xl dark:border-[#2B3A4D] dark:bg-[#0D1420] sm:h-[min(880px,92vh)] sm:rounded-[26px]">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E6EAF0] bg-white px-4 py-3.5 dark:border-[#263447] dark:bg-[#121B29] sm:px-6">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#142B4A] text-[#E5B85C]"><BookOpen className="h-5 w-5"/></span><div><h2 id="fni-bible-title" className="text-sm font-bold text-[#142842] dark:text-[#F1F5F9] sm:text-base">FNI Bible</h2><p className="text-[11px] text-[#718096] dark:text-[#A8B7CC]">Read · Search · Reflect</p></div></div>
        <div className="flex items-center gap-2"><select aria-label="Bible translation" value={version} onChange={e => setVersion(e.target.value as BibleVersionCode)} className="max-w-[135px] rounded-xl border border-[#DCE3EC] bg-[#F7F9FC] px-2.5 py-2 text-xs font-bold text-[#26364A] dark:border-[#2B3D54] dark:bg-[#182334] dark:text-[#E2E8F0]">{BIBLE_VERSIONS.map(v => <option key={v.code} value={v.code}>{v.code} · {v.name}</option>)}</select><button type="button" onClick={onClose} aria-label="Close Bible reader" className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"><X className="h-5 w-5"/></button></div>
      </header>
      <nav className="flex shrink-0 items-center gap-1 border-b border-[#E6EAF0] bg-white px-4 dark:border-[#263447] dark:bg-[#121B29] sm:px-6">
        {([{id:'read',label:'Read',icon:BookOpen},{id:'search',label:'Search',icon:Search},{id:'saved',label:`Saved · ${saved.length}`,icon:Bookmark}] as const).map(item => { const Icon=item.icon; return <button key={item.id} type="button" onClick={() => setTab(item.id)} className={`relative flex items-center gap-2 px-4 py-3 text-xs font-semibold ${tab===item.id?'text-[#173B8F] dark:text-[#8BB5DC]':'text-[#718096] dark:text-[#9BAAC0]'}`}><Icon className="h-4 w-4"/>{item.label}{tab===item.id&&<span className="absolute inset-x-4 bottom-0 h-0.5 rounded bg-[#D9A72E]"/>}</button>; })}
        <div className="ml-auto flex items-center"><button type="button" onClick={() => setFontSize(s => Math.max(14,s-1))} aria-label="Decrease font size" className="rounded-lg p-2 text-[#718096] hover:bg-slate-100 dark:hover:bg-white/10"><Minus className="h-4 w-4"/></button><button type="button" onClick={() => setFontSize(s => Math.min(24,s+1))} aria-label="Increase font size" className="rounded-lg p-2 text-[#718096] hover:bg-slate-100 dark:hover:bg-white/10"><Plus className="h-4 w-4"/></button></div>
      </nav>
      {tab!=='saved' && <div className="shrink-0 border-b border-[#E8EDF3] bg-[#FBFCFE]/95 px-4 py-3 backdrop-blur dark:border-[#263447] dark:bg-[#0D1420]/95 sm:px-6">
        {tab==='read' ? <div className="flex flex-wrap items-center gap-2"><div className="relative min-w-[145px] flex-1"><select aria-label="Choose Bible book" value={location.book} onChange={e => setQuery(`${e.target.value} 1`)} className="w-full appearance-none rounded-xl border border-[#DCE3EC] bg-white px-3 py-2.5 pr-8 text-sm font-semibold text-[#142842] dark:border-[#2B3D54] dark:bg-[#182334] dark:text-white">{BIBLE_BOOKS.map(book => <option key={book}>{book}</option>)}</select><ChevronDown className="pointer-events-none absolute right-2.5 top-3 h-4 w-4 text-[#718096]"/></div><div className="relative w-24"><select aria-label="Choose chapter" value={location.chapter} onChange={e => setQuery(`${location.book} ${e.target.value}`)} className="w-full appearance-none rounded-xl border border-[#DCE3EC] bg-white px-3 py-2.5 pr-7 text-sm font-semibold text-[#142842] dark:border-[#2B3D54] dark:bg-[#182334] dark:text-white">{Array.from({length:150},(_,i)=>i+1).map(ch => <option key={ch} value={ch}>Ch. {ch}</option>)}</select><ChevronDown className="pointer-events-none absolute right-2 top-3 h-4 w-4 text-[#718096]"/></div><div className="ml-auto flex gap-1"><button type="button" onClick={() => goChapter(-1)} aria-label="Previous chapter" className="rounded-xl border border-[#DCE3EC] bg-white p-2.5 text-[#52647A] dark:border-[#2B3D54] dark:bg-[#182334] dark:text-[#C6D2E2]"><ChevronLeft className="h-4 w-4"/></button><button type="button" onClick={() => goChapter(1)} aria-label="Next chapter" className="rounded-xl border border-[#DCE3EC] bg-white p-2.5 text-[#52647A] dark:border-[#2B3D54] dark:bg-[#182334] dark:text-[#C6D2E2]"><ChevronRight className="h-4 w-4"/></button></div></div> :
        <form className="flex gap-2" onSubmit={e => {e.preventDefault();setQuery(query.trim());}}><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8998AA]"/><input ref={searchRef} value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a passage, e.g. John 3:16" aria-label="Search scripture" className="w-full rounded-xl border border-[#DCE3EC] bg-white py-3 pl-9 pr-3 text-sm text-[#142842] outline-none focus:ring-2 focus:ring-[#8BB5DC]/40 dark:border-[#2B3D54] dark:bg-[#182334] dark:text-white"/></div><button type="submit" className="rounded-xl bg-[#142B4A] px-4 text-xs font-bold text-white dark:bg-[#8BB5DC] dark:text-[#142842]">Find</button></form>}
      </div>}
      <main className="min-h-0 flex-1 overflow-y-auto">
        {tab==='saved' ? <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#A17A2C]">Your collection</p><h3 className="mt-1 text-xl font-bold text-[#142842] dark:text-white">Saved verses</h3><p className="mt-1 text-xs text-[#718096] dark:text-[#A8B7CC]">Saved on this device, including your personal notes.</p>{saved.length===0?<div className="mt-5 rounded-2xl border border-dashed border-[#CBD5E1] px-5 py-12 text-center dark:border-[#34445A]"><Bookmark className="mx-auto h-8 w-8 text-[#A9B5C4]"/><p className="mt-3 text-sm font-semibold text-[#334155] dark:text-white">Nothing saved yet</p><p className="mt-1 text-xs text-[#718096]">Select a verse while reading to bookmark, highlight or add a note.</p><button type="button" onClick={()=>setTab('read')} className="mt-4 rounded-xl bg-[#142B4A] px-4 py-2.5 text-xs font-bold text-white dark:bg-[#8BB5DC] dark:text-[#142842]">Start reading</button></div>:<div className="mt-5 space-y-3">{saved.map(item=><article key={item.id} className="rounded-2xl border border-[#E0E7EF] bg-white p-4 dark:border-[#2B3D54] dark:bg-[#151F2E]"><div className="flex justify-between gap-3"><div><p className="text-xs font-bold text-[#173B8F] dark:text-[#8BB5DC]">{item.reference} · {item.version}</p><p className="mt-2 text-sm leading-7 text-[#26364A] dark:text-[#DCE6F3]">{item.text}</p></div><button type="button" aria-label="Remove saved verse" onClick={()=>setSaved(items=>items.filter(v=>v.id!==item.id))} className="rounded-lg p-2 text-[#8795A7] hover:bg-slate-100 dark:hover:bg-white/10"><X className="h-4 w-4"/></button></div>{item.note&&<p className="mt-3 rounded-xl bg-[#F7F3E9] p-3 text-xs text-[#705B31] dark:bg-[#3A321F] dark:text-[#E5D5A9]"><StickyNote className="mr-1 inline h-3.5 w-3.5"/>{item.note}</p>}<div className="mt-3 flex gap-2">{item.bookmark&&<span className="rounded-full bg-[#EDF3FF] px-2.5 py-1 text-[10px] text-[#31579A] dark:bg-[#1D3456] dark:text-[#A9C8F0]">Bookmarked</span>}{item.highlight&&<span className="rounded-full bg-[#FBF2D9] px-2.5 py-1 text-[10px] text-[#89691E] dark:bg-[#40371F] dark:text-[#E5C66F]">Highlighted</span>}</div></article>)}</div>}</div>:
        <div className="mx-auto max-w-3xl px-4 pb-8 pt-5 sm:px-8">
          {tab==='search'&&<div className="mb-5"><p className="mb-2 text-[10px] font-bold uppercase tracking-[.16em] text-[#A17A2C]">Popular passages</p><div className="flex flex-wrap gap-2">{QUICK.map(ref=><button key={ref} type="button" onClick={()=>{setQuery(ref);setTab('read');}} className="rounded-full border border-[#DCE3EC] bg-white px-3 py-2 text-xs font-semibold text-[#31579A] dark:border-[#2B3D54] dark:bg-[#182334] dark:text-[#A9C8F0]">{ref}</button>)}</div></div>}
          {loading&&<div className="flex items-center gap-3 rounded-2xl border border-[#E0E7EF] bg-white px-4 py-5 text-sm text-[#718096] dark:border-[#2B3D54] dark:bg-[#151F2E]"><Loader2 className="h-5 w-5 animate-spin text-[#A17A2C]"/>Opening scripture…</div>}
          {error&&!loading&&<div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">{error}</div>}
          {result&&!loading&&<div className="overflow-hidden rounded-[22px] border border-[#E0E7EF] bg-white shadow-sm dark:border-[#2B3D54] dark:bg-[#121B29]"><div className="border-b border-[#E8EDF3] bg-gradient-to-r from-[#F5F8FC] to-[#FBF8EF] px-5 py-5 dark:border-[#263447] dark:from-[#18283C] dark:to-[#282619] sm:px-7"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#A17A2C]">Holy Bible · {result.versionName}</p><h3 className="mt-1 font-serif text-2xl font-bold text-[#142842] dark:text-white sm:text-3xl">{result.reference}</h3><p className="mt-1 text-[11px] text-[#718096] dark:text-[#A8B7CC]">{result.verseCount} verses · Tap a verse to save, highlight or make a note</p></div><div className="px-3 py-4 sm:px-7 sm:py-6">{result.verses.map(v=>{const ref=`${location.book} ${location.chapter}:${v.verse}`;const item=saved.find(s=>s.id===`${result.version}:${ref}`);const active=selected===v.verse;return <button key={v.verse} type="button" aria-pressed={active} onClick={()=>{setSelected(active?null:v.verse);setNote(item?.note||'');}} style={{fontSize}} className={`mb-1 block w-full rounded-xl border px-3 py-2.5 text-left font-serif leading-[1.9] transition-colors ${active?'border-[#D9A72E]/70 bg-[#FBF5E6] dark:bg-[#332D1D]':item?.highlight?'border-transparent bg-[#FBF2D9]/80 dark:bg-[#3A321F]/80':'border-transparent hover:bg-[#F5F8FC] dark:hover:bg-[#192638]'}`}><span className="mr-2 inline-flex min-w-[1.2rem] align-baseline font-sans text-[11px] font-bold text-[#A17A2C]">{v.verse}</span><span className="text-[#26364A] dark:text-[#DCE6F3]">{v.text}</span>{item?.bookmark&&<Bookmark className="ml-2 inline h-3.5 w-3.5 fill-[#D9A72E] text-[#A17A2C]"/>}</button>;})}</div></div>}
          {result&&!loading&&verse&&<div className="sticky bottom-2 mt-3 rounded-2xl border border-[#DCE3EC] bg-white/95 p-3 shadow-xl backdrop-blur dark:border-[#34445A] dark:bg-[#182334]/95"><div className="mb-2 flex items-center justify-between"><p className="text-xs font-bold text-[#142842] dark:text-white">{verseRef}</p><button type="button" onClick={()=>setSelected(null)} aria-label="Close verse actions" className="rounded-lg p-1 text-[#718096]"><X className="h-4 w-4"/></button></div><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>setSavedFlag('bookmark')} className="inline-flex items-center gap-1.5 rounded-xl bg-[#F1F5F9] px-3 py-2 text-[11px] font-semibold text-[#42536A] dark:bg-[#26364B] dark:text-[#DCE6F3]"><Bookmark className="h-3.5 w-3.5"/>{savedVerse?.bookmark?'Bookmarked':'Bookmark'}</button><button type="button" onClick={()=>setSavedFlag('highlight')} className="inline-flex items-center gap-1.5 rounded-xl bg-[#F1F5F9] px-3 py-2 text-[11px] font-semibold text-[#42536A] dark:bg-[#26364B] dark:text-[#DCE6F3]"><Highlighter className="h-3.5 w-3.5"/>{savedVerse?.highlight?'Highlighted':'Highlight'}</button><button type="button" onClick={()=>copy(share)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#F1F5F9] px-3 py-2 text-[11px] font-semibold text-[#42536A] dark:bg-[#26364B] dark:text-[#DCE6F3]"><Copy className="h-3.5 w-3.5"/>Copy</button></div><div className="mt-2 flex gap-2"><input value={note} onChange={e=>setNote(e.target.value)} placeholder="Add a personal note…" aria-label="Personal verse note" className="min-w-0 flex-1 rounded-xl border border-[#DCE3EC] bg-[#FBFCFE] px-3 py-2 text-xs text-[#26364A] outline-none focus:ring-2 focus:ring-[#8BB5DC] dark:border-[#34445A] dark:bg-[#101A28] dark:text-white"/><button type="button" disabled={!note.trim()} onClick={()=>setSavedFlag('note')} className="rounded-xl bg-[#F5EDD9] px-3 py-2 text-[11px] font-bold text-[#785A1B] disabled:opacity-40 dark:bg-[#493B1C] dark:text-[#F0D68C]"><StickyNote className="mr-1 inline h-3.5 w-3.5"/>Save note</button></div></div>}
          {result&&!loading&&<div className="mt-4 flex flex-wrap items-center justify-between gap-2"><p className="text-[10px] text-[#8998AA]">Text source: bible-api.com</p><div className="flex gap-2"><button type="button" onClick={()=>{onClose();onInsertScripture(share);}} className="rounded-xl border border-[#DCE3EC] bg-white px-3 py-2.5 text-xs font-semibold text-[#26364A] dark:border-[#34445A] dark:bg-[#182334] dark:text-[#E2E8F0]">Insert</button><button type="button" onClick={()=>{onClose();void onSendScripture(share);}} className="inline-flex items-center gap-1.5 rounded-xl bg-[#142B4A] px-3.5 py-2.5 text-xs font-bold text-white dark:bg-[#8BB5DC] dark:text-[#142842]"><Send className="h-3.5 w-3.5"/>Send Scripture</button></div></div>}
        </div>}
      </main>
      <footer className="flex shrink-0 items-center justify-between border-t border-[#E6EAF0] bg-white px-4 py-2.5 dark:border-[#263447] dark:bg-[#121B29] sm:px-6"><p className="text-[10px] text-[#8998AA]">FNI Cells Connect · Bible study space</p><button type="button" onClick={()=>{setTab('read');setQuery('John 1');}} className="text-[11px] font-semibold text-[#31579A] hover:underline dark:text-[#A9C8F0]">Back to reading</button></footer>
    </section>
  </div>;
};

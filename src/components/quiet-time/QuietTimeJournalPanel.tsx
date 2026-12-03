import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, NotebookPen, Search, Send, BookOpen, MessageCircle, Clock3 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { NotificationService } from '../../services/notificationService';

type Entry = {
  id: string; tutor_id: string; tutor_name: string; cell_name: string | null;
  date_of_quiet_time: string; topic: string; scripture: string; resource: string;
  insight: string; key_takeaways: string; reflections: string; prayer: string;
  status: string; submitted_at: string;
};
type Reply = { id: string; entry_id: string; sender_id: string; sender_name: string; sender_role: string; message: string; created_at: string };
const EMPTY = { topic: '', scripture: '', resource: '', insight: '', key_takeaways: '', reflections: '', prayer: '' };
const createRecordId = () => {
  const cryptoApi = typeof window !== 'undefined' ? window.crypto : undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  if (cryptoApi?.getRandomValues) cryptoApi.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};
const today = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Accra', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) => parts.find(item => item.type === type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};
const dateLabel = (value: string) => new Date(value + (value.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-GH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Accra' });
const stamp = (value: string) => new Date(value).toLocaleString('en-GH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Accra' });

export const QuietTimeJournalPanel: React.FC = () => {
  const { currentUser, isAdmin } = useAuth();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [date, setDate] = useState(today());
  const [search, setSearch] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!supabase) { setError('Quiet Time journal is unavailable without a service connection.'); setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const base = supabase.from('quiet_time_journal_entries').select('*').order('date_of_quiet_time', { ascending: false }).order('submitted_at', { ascending: false });
      const { data, error: entryError } = isAdmin ? await base : await base.eq('tutor_id', currentUser?.id || '');
      if (entryError) throw entryError;
      const { data: messages, error: replyError } = await supabase.from('quiet_time_journal_replies').select('*').order('created_at', { ascending: true });
      if (replyError) throw replyError;
      setEntries((data || []) as Entry[]); setReplies((messages || []) as Reply[]);
    } catch (e: any) { setError(e.message || 'Could not load Quiet Time journal records.'); }
    finally { setLoading(false); }
  }, [isAdmin, currentUser?.id]);

  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    if (!supabase || !currentUser?.id) return;
    if (!form.topic.trim() || !form.scripture.trim() || !form.insight.trim()) {
      setError('Please complete Topic, Scripture and Insight before submitting.'); return;
    }
    setSaving(true); setError('');
    try {
      const { error: insertError } = await supabase.from('quiet_time_journal_entries').insert({
        id: createRecordId(), tutor_id: currentUser.id, tutor_name: currentUser.full_name || 'Tutor',
        cell_name: (currentUser as any).cell_name || null, date_of_quiet_time: date, ...form, status: 'submitted',
      });
      if (insertError) throw insertError;
      await NotificationService.createNotification({
        userId: 'admin', title: 'New Quiet Time journal submitted',
        message: (currentUser.full_name || 'A tutor') + ' submitted a Quiet Time for ' + dateLabel(date) + '.',
        type: 'learning_announcement', channel: 'in_app',
        metadata: { category: 'learning', targetTab: 'quiet-time', journalSubmission: true },
      });
      setForm(EMPTY); setDate(today()); await load();
    } catch (e: any) { setError(e.message || 'Unable to submit your Quiet Time.'); }
    finally { setSaving(false); }
  };

  const reply = async (entry: Entry) => {
    if (!supabase || !currentUser?.id) return;
    const message = (replyDrafts[entry.id] || '').trim();
    if (!message) return;
    setSaving(true); setError('');
    try {
      const { error: insertError } = await supabase.from('quiet_time_journal_replies').insert({
        id: createRecordId(), entry_id: entry.id, sender_id: currentUser.id,
        sender_name: currentUser.full_name || (isAdmin ? 'FNI Admin' : 'Tutor'),
        sender_role: isAdmin ? 'admin' : 'tutor', message,
      });
      if (insertError) throw insertError;
      if (isAdmin) await supabase.from('quiet_time_journal_entries').update({ status: 'responded' }).eq('id', entry.id);
      await NotificationService.createNotification({
        userId: isAdmin ? entry.tutor_id : 'admin',
        title: isAdmin ? 'Admin responded to your Quiet Time' : 'Quiet Time follow-up received',
        message: isAdmin ? 'FNI Leadership has responded to your Quiet Time journal.' : (currentUser.full_name || 'A tutor') + ' sent a follow-up on a Quiet Time journal.',
        type: 'learning_announcement', channel: 'in_app',
        metadata: { category: 'learning', targetTab: 'quiet-time', journalEntryId: entry.id },
      });
      setReplyDrafts(v => ({ ...v, [entry.id]: '' })); await load();
    } catch (e: any) { setError(e.message || 'Unable to send your response.'); }
    finally { setSaving(false); }
  };

  const visibleEntries = useMemo(() => entries.filter(e => [
    e.tutor_name, e.cell_name || '', e.date_of_quiet_time, e.topic, e.scripture, e.resource,
    e.insight, e.key_takeaways, e.reflections, e.prayer,
  ].join(' ').toLowerCase().includes(search.toLowerCase())), [entries, search]);

  const field = (title: string, value: string) => value ? <div className="rounded-xl bg-slate-50 dark:bg-[#0b1420] p-3"><p className="text-[11px] font-bold uppercase tracking-wide text-[#B18A32]">{title}</p><p className="mt-1 text-sm leading-6 whitespace-pre-wrap text-slate-700 dark:text-slate-200">{value}</p></div> : null;

  if (loading) return <div className="rounded-2xl bg-white dark:bg-[#111d2b] p-5 text-sm text-slate-500">Loading journal records…</div>;

  return <section className="fni-quiet-time-journal space-y-4">
    <div className="fni-quiet-time-hero fni-quiet-time-journal-hero rounded-2xl bg-white text-[#142B4A] border border-[#DCE5F0] p-5 sm:p-6 shadow-sm">
      <div className="flex items-center gap-2 text-[#8A6720]"><NotebookPen size={19}/><span className="text-xs font-extrabold uppercase tracking-[.14em] text-[#8A6720]">Personal devotional journal</span></div>
      <h2 className="mt-2 text-xl font-extrabold tracking-tight text-[#142B4A]">{isAdmin ? 'Tutor Quiet Time submissions' : 'My Quiet Time journal'}</h2>
      <p className="mt-1 text-sm leading-6 text-[#536273]">{isAdmin ? 'Review, search and respond to submitted Quiet Time records.' : 'Write your reflection, submit it privately to FNI leadership and keep a searchable record.'}</p>
      <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold text-[#536273]"><span className="inline-flex items-center gap-1"><BookOpen size={13}/>{entries.length} saved records</span>{isAdmin && <span>{entries.filter(e=>e.status==='submitted').length} awaiting response</span>}</div>
    </div>

    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-200">{error}</div>}

    {!isAdmin && <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111d2b] p-4 sm:p-6 space-y-4">
      <div><h3 className="font-bold">New Quiet Time submission</h3><p className="text-xs text-slate-500 mt-1">Your entry is saved with the date you select and the exact time it is submitted.</p></div>
      <label className="block space-y-1"><span className="text-sm font-semibold">Date of Quiet Time</span><input type="date" value={date} max={today()} onChange={e=>setDate(e.target.value)} className="w-full sm:max-w-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0b1420] p-3 text-sm"/></label>
      {([
        ['topic','1. Topic','What was the focus of your Quiet Time?'],
        ['scripture','2. Scripture','Write the main scripture and supporting passages.'],
        ['resource','3. Resource','Books, messages, links or other resources used.'],
        ['insight','4. Insight','What did the Word reveal or illuminate to you?'],
        ['key_takeaways','5. Key Takeaways','List the truths, instructions or lessons you are taking away.'],
        ['reflections','6. Questions','Write your answers, personal reflections and questions for leadership.'],
        ['prayer','7. Prayer','Write your prayer, declarations or response to the Word.'],
      ] as const).map(([key,label,placeholder])=><label key={key} className="block space-y-1.5"><span className="text-sm font-semibold">{label}</span><textarea value={form[key]} onChange={e=>setForm(v=>({...v,[key]:e.target.value}))} rows={key==='insight'||key==='key_takeaways'||key==='reflections'?4:2} placeholder={placeholder} className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0b1420] p-3 text-sm"/></label>)}
      <button disabled={saving} onClick={submit} className="rounded-xl bg-[#173B8F] text-white px-5 py-3 text-sm font-semibold inline-flex items-center gap-2"><Send size={15}/>{saving?'Submitting…':'Submit Quiet Time to Admin'}</button>
    </div>}

    <div className="space-y-3">
      <div><h3 className="font-bold">{isAdmin ? 'Submission archive' : 'My saved Quiet Time records'}</h3><p className="text-xs text-slate-500">Search by date, topic, scripture{isAdmin ? ', tutor or cell' : ''}.</p></div>
      <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={isAdmin?'Search tutor, cell, date, topic or scripture…':'Search your records by date, topic or scripture…'} className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111d2b] py-3 pl-10 pr-3 text-sm"/></div>
      {visibleEntries.map(entry => {
        const thread = replies.filter(r=>r.entry_id===entry.id);
        const adminReplied = thread.some(r=>r.sender_role==='admin');
        return <article key={entry.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111d2b] p-4 space-y-3">
          <div className="flex flex-wrap justify-between gap-2"><div><p className="text-xs font-bold text-[#B18A32] inline-flex items-center gap-1"><CalendarDays size={13}/>{dateLabel(entry.date_of_quiet_time)}</p><h4 className="mt-1 font-bold">{entry.topic}</h4><p className="text-xs text-slate-500">{entry.scripture}</p>{isAdmin&&<p className="mt-1 text-xs text-slate-500">{entry.tutor_name} · {entry.cell_name||'Cell not specified'}</p>}</div><span className="h-fit rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs capitalize">{entry.status.replace(/_/g,' ')}</span></div>
          {field('3. Resource',entry.resource)}{field('4. Insight',entry.insight)}{field('5. Key Takeaways',entry.key_takeaways)}{field('6. Questions / Reflections',entry.reflections)}{field('7. Prayer',entry.prayer)}
          <p className="text-[11px] text-slate-500 inline-flex items-center gap-1"><Clock3 size={12}/>Submitted {stamp(entry.submitted_at)}</p>
          <div className="space-y-2">{thread.map(r=><div key={r.id} className="rounded-xl bg-blue-50 dark:bg-blue-950/40 p-3 text-sm"><p className="text-[11px] font-bold text-slate-500">{r.sender_name} · {stamp(r.created_at)}</p><p className="mt-1 whitespace-pre-wrap">{r.message}</p></div>)}</div>
          {isAdmin && <div className="space-y-2"><textarea value={replyDrafts[entry.id]||''} onChange={e=>setReplyDrafts(v=>({...v,[entry.id]:e.target.value}))} rows={2} placeholder="Write a private response to this tutor…" className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0b1420] p-3 text-sm"/><button disabled={saving||!(replyDrafts[entry.id]||'').trim()} onClick={()=>reply(entry)} className="rounded-xl bg-[#173B8F] text-white px-4 py-2 text-sm font-semibold inline-flex items-center gap-2"><Send size={14}/>Send admin response</button></div>}
          {!isAdmin && adminReplied && <div className="space-y-2"><p className="text-xs font-semibold text-[#173B8F] dark:text-blue-300 inline-flex items-center gap-1"><MessageCircle size={13}/>Continue conversation</p><textarea value={replyDrafts[entry.id]||''} onChange={e=>setReplyDrafts(v=>({...v,[entry.id]:e.target.value}))} rows={2} placeholder="Send a follow-up to the admin…" className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0b1420] p-3 text-sm"/><button disabled={saving||!(replyDrafts[entry.id]||'').trim()} onClick={()=>reply(entry)} className="rounded-xl bg-[#173B8F] text-white px-4 py-2 text-sm font-semibold">Send follow-up</button></div>}
        </article>;
      })}
      {!visibleEntries.length&&<div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">{entries.length?'No records match your search.':'No Quiet Time records have been submitted yet.'}</div>}
    </div>
  </section>;
};

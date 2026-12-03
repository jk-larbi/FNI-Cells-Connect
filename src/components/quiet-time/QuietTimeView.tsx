import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookHeart, CalendarDays, CheckCircle2, ChevronLeft, Clock3, MessageCircle, Plus, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { NotificationService } from '../../services/notificationService';
import { QuietTimeJournalPanel } from './QuietTimeJournalPanel';

type QuietTimeNote = {
  id: string; topic: string; scripture: string; resource: string; insight: string;
  key_takeaways: string; prayer: string; status: 'draft' | 'scheduled' | 'published' | 'archived';
  scheduled_at: string | null; published_at: string | null; created_at: string;
};
type QuietTimeQuestion = { id: string; note_id: string; question: string; sort_order: number };
type QuietTimeSubmission = {
  id: string; note_id: string; question_id: string; tutor_id: string; tutor_name: string;
  cell_name: string | null; answer: string; status: string; created_at: string;
};
type QuietTimeReply = { id: string; submission_id: string; sender_id: string; sender_name: string; sender_role: string; message: string; created_at: string };

const EMPTY_FORM = { topic: '', scripture: '', resource: '', insight: '', key_takeaways: '', prayer: '' };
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
const dateLabel = (value?: string | null) => value ? new Date(value).toLocaleDateString('en-GH', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export const QuietTimeView: React.FC = () => {
  const { currentUser, isAdmin } = useAuth();
  const [notes, setNotes] = useState<QuietTimeNote[]>([]);
  const [questions, setQuestions] = useState<QuietTimeQuestion[]>([]);
  const [submissions, setSubmissions] = useState<QuietTimeSubmission[]>([]);
  const [replies, setReplies] = useState<QuietTimeReply[]>([]);
  const [selected, setSelected] = useState<QuietTimeNote | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [form, setForm] = useState(EMPTY_FORM);
  const [questionDrafts, setQuestionDrafts] = useState<string[]>(['']);
  const [scheduledAt, setScheduledAt] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [adminInbox, setAdminInbox] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!supabase) { setError('Quiet Time requires a connection to the FNI service.'); setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const query = supabase.from('quiet_time_notes').select('*').order('created_at', { ascending: false });
      const { data, error: fetchError } = isAdmin ? await query : await query.eq('status', 'published').or('published_at.is.null,published_at.lte.' + new Date().toISOString());
      if (fetchError) throw fetchError;
      setNotes((data || []) as QuietTimeNote[]);
      if (isAdmin) {
        const [{ data: qs, error: qError }, { data: subs, error: subError }, { data: msgs, error: msgError }] = await Promise.all([
          supabase.from('quiet_time_questions').select('*').order('sort_order'),
          supabase.from('quiet_time_submissions').select('*').order('created_at', { ascending: false }),
          supabase.from('quiet_time_replies').select('*').order('created_at', { ascending: true }),
        ]);
        if (qError) throw qError; if (subError) throw subError; if (msgError) throw msgError;
        setQuestions((qs || []) as QuietTimeQuestion[]);
        setSubmissions((subs || []) as QuietTimeSubmission[]); setReplies((msgs || []) as QuietTimeReply[]);
      } else {
        const [{ data: qs, error: qError }, { data: subs, error: subError }, { data: msgs, error: msgError }] = await Promise.all([
          supabase.from('quiet_time_questions').select('*').order('sort_order'),
          supabase.from('quiet_time_submissions').select('*').eq('tutor_id', currentUser?.id || '').order('created_at', { ascending: false }),
          supabase.from('quiet_time_replies').select('*').order('created_at', { ascending: true }),
        ]);
        if (qError) throw qError; if (subError) throw subError; if (msgError) throw msgError;
        setQuestions((qs || []) as QuietTimeQuestion[]); setSubmissions((subs || []) as QuietTimeSubmission[]); setReplies((msgs || []) as QuietTimeReply[]);
      }
    } catch (e: any) { setError(e.message || 'Unable to load Quiet Time.'); }
    finally { setLoading(false); }
  }, [isAdmin, currentUser?.id]);

  useEffect(() => { void load(); }, [load]);

  const selectedQuestions = useMemo(() => questions.filter(q => q.note_id === selected?.id), [questions, selected]);
  const selectedSubmissions = useMemo(() => submissions.filter(s => s.note_id === selected?.id), [submissions, selected]);

  const createNote = async (publish: boolean) => {
    if (!supabase || !currentUser?.id) return;
    if (!form.topic.trim() || !form.scripture.trim() || !form.insight.trim()) { setError('Topic, Scripture and Insight are required.'); return; }
    setSaving(true); setError('');
    try {
      const status = scheduledAt && !publish ? 'scheduled' : publish ? 'published' : 'draft';
      const scheduledIso = scheduledAt ? new Date(scheduledAt).toISOString() : null;
      const publishedAt = status === 'published' ? new Date().toISOString() : null;
      const { data: note, error: noteError } = await supabase.from('quiet_time_notes').insert({
        ...form, id: createRecordId(), status, scheduled_at: scheduledIso, published_at: publishedAt,
        created_by: currentUser.id, created_by_name: currentUser.full_name || 'FNI Admin',
      }).select().single();
      if (noteError) throw noteError;
      const questionRows = questionDrafts.flatMap((question, index) => question.trim() ? [{
        id: createRecordId(), note_id: note.id, question: question.trim(), sort_order: index,
      }] : []);
      if (questionRows.length) {
        const { error: questionError } = await supabase.from('quiet_time_questions').insert(questionRows);
        if (questionError) throw questionError;
      }
      if (status === 'published') {
        await NotificationService.createNotification({
          userId: 'all', title: 'New Quiet Time: ' + note.topic,
          message: 'A new Quiet Time devotional is available. Open Quiet Time to read and reflect.',
          type: 'learning_announcement', channel: 'in_app',
          metadata: { category: 'learning', targetTab: 'quiet-time', quietTimeId: note.id },
        });
      }
      setForm(EMPTY_FORM); setQuestionDrafts(['']); setScheduledAt(''); setEditorOpen(false);
      await load();
    } catch (e: any) { setError(e.message || 'Unable to save Quiet Time.'); }
    finally { setSaving(false); }
  };

  const submitAnswer = async (question: QuietTimeQuestion) => {
    if (!supabase || !currentUser?.id || !selected) return;
    const answer = (answers[question.id] || '').trim();
    if (!answer) return;
    setSaving(true); setError('');
    try {
      const { error: insertError } = await supabase.from('quiet_time_submissions').insert({
        id: createRecordId(), note_id: selected.id, question_id: question.id,
        tutor_id: currentUser.id, tutor_name: currentUser.full_name || 'Tutor',
        cell_name: (currentUser as any).cell_name || null, answer, status: 'awaiting_admin_response',
      });
      if (insertError) throw insertError;
      await NotificationService.createNotification({
        userId: 'admin', title: 'Quiet Time response received',
        message: (currentUser.full_name || 'A tutor') + ' submitted an answer to "' + selected.topic + '".',
        type: 'learning_announcement', channel: 'in_app',
        metadata: { category: 'learning', targetTab: 'quiet-time', quietTimeId: selected.id },
      });
      setAnswers(prev => ({ ...prev, [question.id]: '' })); await load();
    } catch (e: any) { setError(e.message || 'Unable to submit your answer.'); }
    finally { setSaving(false); }
  };

  const sendReply = async (submission: QuietTimeSubmission) => {
    if (!supabase || !currentUser?.id) return;
    const message = (replyDrafts[submission.id] || '').trim();
    if (!message) return;
    setSaving(true); setError('');
    try {
      const { error: replyError } = await supabase.from('quiet_time_replies').insert({
        id: createRecordId(), submission_id: submission.id, sender_id: currentUser.id,
        sender_name: currentUser.full_name || (isAdmin ? 'FNI Admin' : 'Tutor'),
        sender_role: isAdmin ? 'admin' : 'tutor', message,
      });
      if (replyError) throw replyError;
      await supabase.from('quiet_time_submissions').update({ status: isAdmin ? 'admin_responded' : 'follow_up_received' }).eq('id', submission.id);
      await NotificationService.createNotification({
        userId: isAdmin ? submission.tutor_id : 'admin',
        title: isAdmin ? 'Your Quiet Time question has a reply' : 'Quiet Time follow-up received',
        message: isAdmin ? 'FNI Leadership has responded to your reflection. Open Quiet Time to read the response.' : (currentUser.full_name || 'A tutor') + ' sent a follow-up in a Quiet Time conversation.',
        type: 'learning_announcement', channel: 'in_app',
        metadata: { category: 'learning', targetTab: 'quiet-time', quietTimeId: submission.note_id, submissionId: submission.id },
      });
      setReplyDrafts(prev => ({ ...prev, [submission.id]: '' })); await load();
    } catch (e: any) { setError(e.message || 'Unable to send response.'); }
    finally { setSaving(false); }
  };

  const section = (title: string, content: string, icon?: React.ReactNode) => (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111d2b] p-4 sm:p-5 space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-bold text-[#173B8F] dark:text-blue-300">{icon}{title}</h3>
      <div className="text-sm leading-7 whitespace-pre-wrap text-slate-700 dark:text-slate-200">{content || 'Not provided.'}</div>
    </section>
  );

  if (loading) return <div className="py-16 text-center text-sm text-slate-500">Loading Quiet Time…</div>;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 pb-8">
      <header className="fni-quiet-time-hero fni-quiet-time-primary-hero rounded-3xl bg-white text-[#142B4A] border border-[#DCE5F0] p-5 sm:p-7 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[#8A6720]"><BookHeart size={20}/><span className="text-xs font-extrabold uppercase tracking-[.18em] text-[#8A6720]">FNI Spiritual Growth</span></div>
          {isAdmin && <button onClick={() => { setEditorOpen(v => !v); setAdminInbox(false); setSelected(null); }} className="rounded-xl bg-[#142B4A] text-white px-3 py-2 text-xs font-bold inline-flex items-center gap-2"><Plus size={15}/>Create note</button>}
        </div>
        <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#142B4A]">Quiet Time</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#536273]">Study the Word, reflect on its truth and grow together in Christ.</p>
        {isAdmin && <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => {setAdminInbox(false);setEditorOpen(false);setSelected(null);}} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${!adminInbox ? 'bg-[#142B4A] text-white' : 'bg-[#EEF2F7] text-[#34465D]'}`}>Devotionals</button><button onClick={() => {setAdminInbox(true);setEditorOpen(false);setSelected(null);}} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${adminInbox ? 'bg-[#142B4A] text-white' : 'bg-[#EEF2F7] text-[#34465D]'}`}>Responses ({submissions.filter(s => s.status !== 'resolved').length})</button></div>}
      </header>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 text-red-700 dark:bg-red-950/30 dark:border-red-900 dark:text-red-200 px-4 py-3 text-sm">{error}</div>}

      <QuietTimeJournalPanel />

      {editorOpen && isAdmin && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111d2b] p-4 sm:p-6 space-y-4">
          <div><h2 className="text-lg font-bold">Create Quiet Time</h2><p className="text-xs text-slate-500 mt-1">Use the official seven-part FNI outline in this exact order.</p></div>
          {(['topic','scripture','resource','insight','key_takeaways'] as const).map((key, index) => {
            const labels = ['1. Topic','2. Scripture','3. Resource','4. Insight','5. Key Takeaways'];
            return <label key={key} className="block space-y-1.5"><span className="text-sm font-semibold">{labels[index]}</span><textarea value={form[key]} onChange={e => setForm(v => ({...v,[key]:e.target.value}))} rows={key === 'insight' || key === 'key_takeaways' ? 5 : 3} className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0b1420] p-3 text-sm outline-none focus:ring-2 focus:ring-[#173B8F]" placeholder={key === 'topic' ? 'Enter the devotional topic' : key === 'scripture' ? 'Main scripture and supporting passages' : key === 'resource' ? 'Books, articles, links or supporting materials' : key === 'insight' ? 'Write the main teaching and insight' : 'List the key takeaways'}/></label>;
          })}
          <div className="space-y-2"><h3 className="text-sm font-bold">6. Questions</h3>{questionDrafts.map((q,i)=><div key={i} className="flex gap-2"><textarea value={q} onChange={e=>setQuestionDrafts(v=>v.map((x,j)=>j===i?e.target.value:x))} rows={2} className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0b1420] p-3 text-sm" placeholder={`Reflection question ${i+1}`}/><button type="button" onClick={()=>setQuestionDrafts(v=>v.filter((_,j)=>j!==i))} className="text-xs text-red-500" aria-label="Remove question">Remove</button></div>)}<button type="button" onClick={()=>setQuestionDrafts(v=>[...v,''])} className="text-sm font-semibold text-[#173B8F] dark:text-blue-300">+ Add question</button></div>
          <label className="block space-y-1.5"><span className="text-sm font-semibold">7. Prayer</span><textarea value={form.prayer} onChange={e=>setForm(v=>({...v,prayer:e.target.value}))} rows={4} className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0b1420] p-3 text-sm" placeholder="Prayer points or concluding prayer"/></label>
          <label className="block space-y-1.5"><span className="text-sm font-semibold">Schedule publication (Ghana time)</span><input type="datetime-local" value={scheduledAt} onChange={e=>setScheduledAt(e.target.value)} className="w-full sm:max-w-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0b1420] p-3 text-sm"/></label>
          <div className="flex flex-wrap gap-2"><button disabled={saving} onClick={()=>createNote(false)} className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm font-semibold">Save draft / schedule</button><button disabled={saving || !!scheduledAt} onClick={()=>createNote(true)} className="rounded-xl bg-[#173B8F] text-white px-4 py-2.5 text-sm font-semibold">{saving?'Saving…':'Publish now'}</button><button onClick={()=>setEditorOpen(false)} className="px-3 py-2 text-sm text-slate-500">Cancel</button></div>
          {scheduledAt && <p className="text-xs text-amber-600">A future date saves this note as Scheduled. Automatic publication requires the Quiet Time scheduler migration/function to be deployed.</p>}
        </section>
      )}

      {selected && !editorOpen && !adminInbox && (
        <div className="space-y-4">
          <button onClick={()=>setSelected(null)} className="inline-flex items-center gap-2 text-sm font-semibold text-[#173B8F] dark:text-blue-300"><ChevronLeft size={17}/>All Quiet Time notes</button>
          <div className="rounded-2xl bg-slate-50 dark:bg-[#111d2b] p-4 sm:p-6"><p className="text-xs text-slate-500">Published {dateLabel(selected.published_at)}</p><h2 className="mt-2 text-2xl font-bold">{selected.topic}</h2></div>
          {section('1. Topic',selected.topic)}
          {section('2. Scripture',selected.scripture)}
          {section('3. Resource',selected.resource)}
          {section('4. Insight',selected.insight)}
          {section('5. Key Takeaways',selected.key_takeaways)}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111d2b] p-4 sm:p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#173B8F] dark:text-blue-300">6. Questions</h3>
            {selectedQuestions.map(q=> {
              const own = selectedSubmissions.filter(s=>s.question_id===q.id && s.tutor_id===currentUser?.id);
              return <div key={q.id} className="border-t border-slate-100 dark:border-slate-700 pt-3 space-y-3"><p className="font-semibold text-sm">{q.question}</p>
                {own.map(sub=>{const thread=replies.filter(r=>r.submission_id===sub.id);const adminHasReplied=thread.some(r=>r.sender_role==='admin');return <div key={sub.id} className="rounded-xl bg-slate-50 dark:bg-[#0b1420] p-3 space-y-2"><p className="text-[11px] font-bold uppercase text-slate-500">Your answer</p><p className="text-sm whitespace-pre-wrap">{sub.answer}</p><div className="space-y-2">{thread.map(r=><div key={r.id} className={`rounded-lg p-3 text-sm ${r.sender_role==='admin'?'bg-blue-50 dark:bg-blue-950/40':'bg-white dark:bg-slate-800'}`}><p className="text-[11px] font-bold text-slate-500">{r.sender_name} · {dateLabel(r.created_at)}</p><p className="whitespace-pre-wrap mt-1">{r.message}</p></div>)}</div>{adminHasReplied?<><textarea value={replyDrafts[sub.id]||''} onChange={e=>setReplyDrafts(v=>({...v,[sub.id]:e.target.value}))} rows={2} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111d2b] p-2 text-sm" placeholder="Reply in this private conversation…"/><button disabled={saving || !(replyDrafts[sub.id]||'').trim()} onClick={()=>sendReply(sub)} className="rounded-lg bg-[#173B8F] text-white px-3 py-2 text-xs font-semibold inline-flex items-center gap-2"><Send size={13}/>Send reply</button></>:<p className="text-xs text-slate-500">Your answer has been sent. FNI leadership will respond here.</p>}</div>})}
                {!isAdmin && own.length===0 && <div className="space-y-2"><textarea value={answers[q.id]||''} onChange={e=>setAnswers(v=>({...v,[q.id]:e.target.value}))} rows={3} className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0b1420] p-3 text-sm" placeholder="Write your reflection and submit it privately to FNI leadership…"/><button disabled={saving || !(answers[q.id]||'').trim()} onClick={()=>submitAnswer(q)} className="rounded-xl bg-[#173B8F] text-white px-4 py-2 text-sm font-semibold">Submit answer</button></div>}
              </div>;
            })}
            {!selectedQuestions.length && <p className="text-sm text-slate-500">No reflection questions were added to this note.</p>}
          </section>
          {section('7. Prayer',selected.prayer,<Sparkles size={15}/>)}
        </div>
      )}

      {adminInbox && isAdmin && (
        <section className="space-y-3"><h2 className="text-lg font-bold">Participant responses</h2>{submissions.map(sub=>{const note=notes.find(n=>n.id===sub.note_id);const q=questions.find(x=>x.id===sub.question_id);return <div key={sub.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111d2b] p-4 space-y-3"><div className="flex justify-between gap-3"><div><p className="font-bold text-sm">{sub.tutor_name}</p><p className="text-xs text-slate-500">{sub.cell_name||'Cell not specified'} · {note?.topic||'Quiet Time'}</p></div><span className="text-[11px] rounded-full bg-amber-50 text-amber-700 px-2 py-1 h-fit">{sub.status.replace(/_/g,' ')}</span></div><p className="text-sm font-semibold">{q?.question}</p><p className="text-sm whitespace-pre-wrap rounded-xl bg-slate-50 dark:bg-[#0b1420] p-3">{sub.answer}</p><div className="space-y-2">{replies.filter(r=>r.submission_id===sub.id).map(r=><div key={r.id} className="rounded-lg bg-blue-50 dark:bg-blue-950/40 p-3 text-sm"><p className="text-[11px] font-bold text-slate-500">{r.sender_name} · {dateLabel(r.created_at)}</p><p className="mt-1 whitespace-pre-wrap">{r.message}</p></div>)}</div><textarea value={replyDrafts[sub.id]||''} onChange={e=>setReplyDrafts(v=>({...v,[sub.id]:e.target.value}))} rows={2} className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0b1420] p-3 text-sm" placeholder="Write a personal response…"/><button disabled={saving || !(replyDrafts[sub.id]||'').trim()} onClick={()=>sendReply(sub)} className="rounded-xl bg-[#173B8F] text-white px-4 py-2 text-sm font-semibold inline-flex items-center gap-2"><Send size={14}/>Send response</button></div>;})}{!submissions.length&&<p className="rounded-xl bg-slate-50 dark:bg-[#111d2b] p-5 text-sm text-slate-500">No participant answers have been submitted yet.</p>}</section>
      )}

      {!selected && !editorOpen && !adminInbox && (
        <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-lg font-bold">{isAdmin?'Published and scheduled notes':'Your devotionals'}</h2><span className="text-xs text-slate-500">{notes.length} notes</span></div>{notes.map(note=><button key={note.id} onClick={()=>setSelected(note)} className="w-full text-left rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111d2b] p-4 hover:border-[#C6A45A] transition-colors"><div className="flex items-center justify-between gap-3"><span className="text-[11px] font-bold uppercase tracking-wide text-[#B18A32]">{note.status}</span><span className="text-xs text-slate-500 inline-flex items-center gap-1"><CalendarDays size={13}/>{dateLabel(note.published_at||note.scheduled_at||note.created_at)}</span></div><h3 className="mt-2 text-base font-bold">{note.topic}</h3><p className="mt-1 text-sm text-slate-500 line-clamp-2">{note.scripture}</p><span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#173B8F] dark:text-blue-300">Open devotional <MessageCircle size={13}/></span></button>)}{!notes.length&&<div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center"><BookHeart className="mx-auto text-[#C6A45A]" size={28}/><p className="mt-3 font-semibold">No Quiet Time notes yet</p><p className="mt-1 text-sm text-slate-500">{isAdmin?'Create your first devotional note.':'Published devotionals will appear here.'}</p></div>}</section>
      )}
    </div>
  );
};

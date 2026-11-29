import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageCircle, Send, LockKeyhole, Globe2, Search, ArrowLeft, CheckCircle2, Clock3, ShieldCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import './learningDiscussionsStitch.css';

type Visibility = 'public' | 'admin_private';
type Status = 'open' | 'answered' | 'closed';
type Thread = { id:string; title:string; body:string; visibility:Visibility; status:Status; category:string; author_id:string; author_name:string; created_at:string; updated_at:string; replies?:Reply[] };
type Reply = { id:string; discussion_id:string; author_id:string; author_name:string; body:string; is_admin_reply:boolean; created_at:string };

export const LearningDiscussionsView: React.FC = () => {
  const { currentUser, isAdmin } = useAuth();
  const [threads,setThreads]=useState<Thread[]>([]);
  const [selected,setSelected]=useState<Thread|null>(null);
  const [replies,setReplies]=useState<Reply[]>([]);
  const [filter,setFilter]=useState<'all'|'public'|'private'|'mine'>('all');
  const [search,setSearch]=useState('');
  const [title,setTitle]=useState('');
  const [body,setBody]=useState('');
  const [visibility,setVisibility]=useState<Visibility>('public');
  const [category,setCategory]=useState('general');
  const [reply,setReply]=useState('');
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');

  const load=useCallback(async()=>{
    if(!supabase){setError('Discussion service is unavailable. Check your connection.');setLoading(false);return;}
    setLoading(true);setError('');
    const {data,error:err}=await supabase.from('learning_discussions').select('*').order('updated_at',{ascending:false});
    if(err){setError(err.message);setLoading(false);return;}
    setThreads((data||[]) as Thread[]);setLoading(false);
  },[]);
  const loadReplies=useCallback(async(id:string)=>{
    if(!supabase)return;
    const {data,error:err}=await supabase.from('learning_discussion_replies').select('*').eq('discussion_id',id).order('created_at',{ascending:true});
    if(err){setError(err.message);return;} setReplies((data||[]) as Reply[]);
  },[]);
  useEffect(()=>{void load(); if(!supabase)return;
    const channel=supabase.channel('learning-discussions-live')
      .on('postgres_changes',{event:'*',schema:'public',table:'learning_discussions'},()=>void load())
      .on('postgres_changes',{event:'*',schema:'public',table:'learning_discussion_replies'},()=>{if(selected)void loadReplies(selected.id);})
      .subscribe();
    return()=>{void supabase.removeChannel(channel);};
  },[load,loadReplies,selected?.id]);

  const visible=useMemo(()=>threads.filter(t=>{
    if(filter==='public'&&t.visibility!=='public')return false;
    if(filter==='private'&&t.visibility!=='admin_private')return false;
    if(filter==='mine'&&t.author_id!==currentUser?.id)return false;
    return !search.trim()||[t.title,t.body,t.author_name,t.category].join(' ').toLowerCase().includes(search.toLowerCase());
  }),[threads,filter,search,currentUser?.id]);

  const createThread=async()=>{
    if(!supabase||!currentUser?.id||!title.trim()||!body.trim())return;
    setSaving(true);setError('');
    const {data, error:err}=await supabase.from('learning_discussions').insert({
      title:title.trim(),body:body.trim(),visibility,category,author_id:currentUser.id,
      author_name:currentUser.full_name||'FNI Tutor',status:'open'
    }).select('*').single();
    if(err)setError(err.message);
    else {setTitle('');setBody('');setVisibility('public');setCategory('general');await load();if(data){setSelected(data as Thread);setReplies([]);}}
    setSaving(false);
  };
  const sendReply=async()=>{
    if(!supabase||!currentUser?.id||!selected||!reply.trim())return;
    setSaving(true);setError('');
    const {error:err}=await supabase.from('learning_discussion_replies').insert({
      discussion_id:selected.id,author_id:currentUser.id,author_name:currentUser.full_name|| (isAdmin?'FNI Admin':'FNI Tutor'),
      body:reply.trim(),is_admin_reply:Boolean(isAdmin)
    });
    if(err)setError(err.message);else{setReply('');await loadReplies(selected.id);await load();}
    setSaving(false);
  };
  const changeStatus=async(status:Status)=>{
    if(!supabase||!selected||!isAdmin)return;
    const {error:err}=await supabase.from('learning_discussions').update({status,updated_at:new Date().toISOString()}).eq('id',selected.id);
    if(err)setError(err.message);else{setSelected({...selected,status});await load();}
  };
  const openThread=async(t:Thread)=>{setSelected(t);await loadReplies(t.id);};

  if(selected)return <div className="fni-discussions">
    <div className="fni-discussions-top"><button onClick={()=>setSelected(null)} className="fni-discussions-back"><ArrowLeft size={17}/> All discussions</button><span className={selected.visibility==='admin_private'?'private':'public'}>{selected.visibility==='admin_private'?<><LockKeyhole size={13}/> Private to admin</>:<><Globe2 size={13}/> Community</>}</span></div>
    <article className="fni-discussion-detail">
      <div className="fni-discussion-meta"><span>{selected.category.replace('_',' ')}</span><span>{new Date(selected.created_at).toLocaleString()}</span></div>
      <h2>{selected.title}</h2><p className="fni-discussion-body">{selected.body}</p>
      <div className="fni-discussion-author">Asked by <strong>{selected.author_name}</strong></div>
      {isAdmin&&<div className="fni-discussion-status-tools"><span>Status</span>{(['open','answered','closed'] as Status[]).map(s=><button key={s} className={selected.status===s?'active':''} onClick={()=>void changeStatus(s)}>{s}</button>)}</div>}
    </article>
    <h3 className="fni-discussion-replies-heading"><MessageCircle size={17}/> Replies <span>{replies.length}</span></h3>
    <div className="fni-discussion-replies">{replies.map(r=><div key={r.id} className={r.is_admin_reply?'fni-discussion-reply admin':'fni-discussion-reply'}><div><strong>{r.author_name}</strong>{r.is_admin_reply&&<span className="admin-tag"><ShieldCheck size={12}/> Admin</span>}<time>{new Date(r.created_at).toLocaleString()}</time></div><p>{r.body}</p></div>)}{!replies.length&&<p className="fni-discussion-empty">No replies yet. Be the first to respond.</p>}</div>
    <div className="fni-discussion-reply-box"><textarea value={reply} onChange={e=>setReply(e.target.value)} rows={3} placeholder="Write a helpful response..." /><button disabled={saving||!reply.trim()} onClick={()=>void sendReply()}><Send size={15}/> Reply</button></div>
    {error&&<p className="fni-discussion-error">{error}</p>}
  </div>;

  return <div className="fni-discussions">
    <header className="fni-discussions-heading"><div><span className="fni-discussions-eyebrow">LEARNING Q&amp;A</span><h2>Questions &amp; Discussions</h2><p>Share learning questions with fellow tutors or contact the admin privately.</p></div><button onClick={()=>void load()} aria-label="Refresh discussions"><RefreshCw size={17}/></button></header>
    <section className="fni-discussion-compose">
      <label>Ask a Question</label><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Give your question a clear title"/>
      <textarea value={body} onChange={e=>setBody(e.target.value)} rows={3} placeholder="Describe your question or what you need help with..."/>
      <div className="fni-discussion-compose-row"><select value={category} onChange={e=>setCategory(e.target.value)}><option value="general">General</option><option value="assignment">Assignment</option><option value="quiz">Quiz</option><option value="scripture">Scripture</option><option value="ministry">Ministry</option><option value="technical">Technical support</option></select>
      <select value={visibility} onChange={e=>setVisibility(e.target.value as Visibility)}><option value="public">Public — all tutors can see</option><option value="admin_private">Private — only me and admin</option></select>
      <button disabled={saving||!title.trim()||!body.trim()} onClick={()=>void createThread()}><Send size={15}/> Post Question</button></div>
    </section>
    <div className="fni-discussion-tools"><div className="fni-discussion-filters">{(['all','public','private','mine'] as const).map(f=><button key={f} onClick={()=>setFilter(f)} className={filter===f?'active':''}>{f==='all'?'All':f==='public'?'Community':f==='private'?'Private to admin':'My questions'}</button>)}</div><div className="fni-discussion-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search questions"/></div></div>
    {error&&<p className="fni-discussion-error">{error}</p>}
    {loading?<p className="fni-discussion-empty">Loading discussions…</p>:visible.length===0?<p className="fni-discussion-empty">No questions here yet. Start the conversation.</p>:<div className="fni-discussion-list">{visible.map(t=><button key={t.id} className="fni-discussion-card" onClick={()=>void openThread(t)}><div className="fni-discussion-card-top"><span className={t.visibility==='admin_private'?'private':'public'}>{t.visibility==='admin_private'?<><LockKeyhole size={12}/> Private</>:<><Globe2 size={12}/> Community</>}</span><span className={'status '+t.status}>{t.status==='answered'?<CheckCircle2 size={12}/>:<Clock3 size={12}/>} {t.status}</span></div><h3>{t.title}</h3><p>{t.body}</p><div className="fni-discussion-card-foot"><span>{t.author_name} · {new Date(t.created_at).toLocaleDateString()}</span><span>Open discussion <ArrowLeft size={12}/></span></div></button>)}</div>}
  </div>;
};

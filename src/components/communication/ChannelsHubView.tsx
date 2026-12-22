import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Bell, Check, ChevronRight, Megaphone, MoreHorizontal, Pin, Plus, Radio, Search, Send, ShieldCheck, Users, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';

type Channel = {
  id: string;
  name: string;
  description: string | null;
  avatar_url: string | null;
  visibility: 'public' | 'private';
  created_by: string;
  created_at: string;
  updated_at: string;
};

type ChannelPost = {
  id: string;
  channel_id: string;
  sender_uid: string;
  sender_name: string;
  content: string;
  is_pinned: boolean;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
};

type Props = { onBack: () => void };

const formatTime = (value: string) => new Date(value).toLocaleString([], {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

export const ChannelsHubView: React.FC<Props> = ({ onBack }) => {
  const { currentUser, isAdmin } = useAuth();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [memberRoles, setMemberRoles] = useState<Record<string, string>>({});
  const [memberCounts, setMemberCounts] = useState<Record<string, number>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [posts, setPosts] = useState<ChannelPost[]>([]);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [mobileDetail, setMobileDetail] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  const selectedChannel = useMemo(
    () => channels.find(channel => channel.id === selectedId) || null,
    [channels, selectedId],
  );
  const canPublish = Boolean(selectedChannel && currentUser?.id && (
    isAdmin || selectedChannel.created_by === currentUser.id || memberRoles[selectedChannel.id] === 'admin'
  ));
  const filteredChannels = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return channels;
    return channels.filter(channel =>
      channel.name.toLowerCase().includes(query) ||
      (channel.description || '').toLowerCase().includes(query)
    );
  }, [channels, search]);

  const loadChannels = useCallback(async () => {
    if (!currentUser?.id) return;
    setError(null);
    try {
      const [channelResult, membershipResult, countResult] = await Promise.all([
        supabase.from('fni_channels').select('*').order('updated_at', { ascending: false }),
        supabase.from('fni_channel_subscribers').select('channel_id,role').eq('user_id', currentUser.id),
        supabase.from('fni_channel_subscribers').select('channel_id'),
      ]);
      if (channelResult.error) throw channelResult.error;
      if (membershipResult.error) throw membershipResult.error;
      if (countResult.error) throw countResult.error;
      const channelRows = (channelResult.data || []) as Channel[];
      const memberships = membershipResult.data || [];
      const counts: Record<string, number> = {};
      (countResult.data || []).forEach((row: any) => {
        counts[row.channel_id] = (counts[row.channel_id] || 0) + 1;
      });
      const roles: Record<string, string> = {};
      memberships.forEach((row: any) => { roles[row.channel_id] = row.role; });
      setChannels(channelRows);
      setJoinedIds(new Set(memberships.map((row: any) => row.channel_id)));
      setMemberRoles(roles);
      setMemberCounts(counts);
      if (selectedId && !channelRows.some(channel => channel.id === selectedId)) setSelectedId(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Channels could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id, selectedId]);

  const loadPosts = useCallback(async (channelId: string) => {
    setPostsLoading(true);
    try {
      const { data, error: queryError } = await supabase
        .from('fni_channel_messages')
        .select('*')
        .eq('channel_id', channelId)
        .is('deleted_at', null)
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: true });
      if (queryError) throw queryError;
      setPosts((data || []) as ChannelPost[]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Channel posts could not be loaded.');
    } finally {
      setPostsLoading(false);
    }
  }, []);

  useEffect(() => { void loadChannels(); }, [loadChannels]);

  useEffect(() => {
    if (!selectedId || !joinedIds.has(selectedId)) {
      setPosts([]);
      return;
    }
    void loadPosts(selectedId);
    const realtime = supabase
      .channel('fni-channel-posts-' + selectedId)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'fni_channel_messages',
        filter: 'channel_id=eq.' + selectedId,
      }, () => { void loadPosts(selectedId); })
      .subscribe();
    return () => { void supabase.removeChannel(realtime); };
  }, [selectedId, joinedIds, loadPosts]);

  const joinChannel = async (channel: Channel) => {
    if (!currentUser?.id || working) return;
    setWorking(true);
    setError(null);
    try {
      const { error: insertError } = await supabase.from('fni_channel_subscribers').insert({
        channel_id: channel.id, user_id: currentUser.id, role: 'subscriber',
      });
      if (insertError && insertError.code !== '23505') throw insertError;
      await loadChannels();
      setSelectedId(channel.id);
      setMobileDetail(true);
      setNotice('You are now following ' + channel.name + '.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not join this channel.');
    } finally {
      setWorking(false);
    }
  };

  const createChannel = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!currentUser?.id || !newName.trim() || working) return;
    setWorking(true);
    setError(null);
    try {
      const { data, error: createError } = await supabase.from('fni_channels').insert({
        name: newName.trim(),
        description: newDescription.trim() || null,
        visibility: 'public',
        created_by: currentUser.id,
      }).select('*').single();
      if (createError) throw createError;
      const { error: memberError } = await supabase.from('fni_channel_subscribers').insert({
        channel_id: data.id, user_id: currentUser.id, role: 'admin',
      });
      if (memberError) throw memberError;
      setCreateOpen(false);
      setNewName('');
      setNewDescription('');
      await loadChannels();
      setSelectedId(data.id);
      setMobileDetail(true);
      setNotice('Channel created. You can now publish updates.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Channel could not be created.');
    } finally {
      setWorking(false);
    }
  };

  const publishPost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedChannel || !currentUser?.id || !draft.trim() || !canPublish || working) return;
    setWorking(true);
    setError(null);
    try {
      const { error: insertError } = await supabase.from('fni_channel_messages').insert({
        channel_id: selectedChannel.id,
        sender_uid: currentUser.id,
        sender_name: currentUser.full_name || currentUser.name || 'FNI Administrator',
        content: draft.trim(),
      });
      if (insertError) throw insertError;
      setDraft('');
      await loadPosts(selectedChannel.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your update could not be published.');
    } finally {
      setWorking(false);
    }
  };

  const togglePin = async (post: ChannelPost) => {
    if (!selectedChannel || !canPublish) return;
    const { error: updateError } = await supabase.from('fni_channel_messages')
      .update({ is_pinned: !post.is_pinned })
      .eq('id', post.id);
    if (updateError) setError(updateError.message);
    else await loadPosts(selectedChannel.id);
  };

  const deletePost = async (post: ChannelPost) => {
    if (!selectedChannel || !canPublish) return;
    const { error: updateError } = await supabase.from('fni_channel_messages')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', post.id);
    if (updateError) setError(updateError.message);
    else await loadPosts(selectedChannel.id);
  };

  const saveEdit = async (post: ChannelPost) => {
    if (!selectedChannel || !editingText.trim()) return;
    const { error: updateError } = await supabase.from('fni_channel_messages')
      .update({ content: editingText.trim(), edited_at: new Date().toISOString() })
      .eq('id', post.id);
    if (updateError) setError(updateError.message);
    else {
      setEditingPostId(null);
      setEditingText('');
      await loadPosts(selectedChannel.id);
    }
  };

  return (
    <div className="fni-channels-hub h-full min-h-0 w-full flex flex-col bg-[#F4F6F9] dark:bg-[#0F172A] text-[#142B4A] dark:text-slate-100">
      <div className="h-14 shrink-0 flex items-center gap-3 px-4 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#111C2D]">
        <button type="button" onClick={mobileDetail ? () => setMobileDetail(false) : onBack} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="font-bold text-sm">FNI Channels</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Broadcast updates and ministry announcements</div>
        </div>
        {isAdmin && (
          <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-2 rounded-xl bg-[#142B4A] text-white px-3 py-2 text-xs font-semibold hover:bg-[#203D63]">
            <Plus className="w-4 h-4 text-[#D9BD7B]" /> New channel
          </button>
        )}
      </div>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <aside className={(mobileDetail ? 'hidden md:flex' : 'flex') + ' w-full md:w-[320px] lg:w-[360px] shrink-0 flex-col border-r border-slate-200 dark:border-white/10 bg-white dark:bg-[#111C2D]'}>
          <div className="p-3 border-b border-slate-100 dark:border-white/10">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <input aria-label="Search channels" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search channels" className="w-full rounded-xl bg-slate-100 dark:bg-[#1E293B] pl-9 pr-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#C6A45A]" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? <div className="p-6 text-sm text-slate-500">Loading channels…</div> : filteredChannels.length === 0 ? (
              <div className="p-7 text-center">
                <div className="mx-auto mb-3 w-12 h-12 rounded-2xl bg-[#EEF2F7] dark:bg-[#1E293B] flex items-center justify-center"><Radio className="w-6 h-6 text-[#A88743]" /></div>
                <div className="font-semibold text-sm">No channels yet</div>
                <p className="mt-1 text-xs text-slate-500">Official FNI announcements and updates will appear here.</p>
              </div>
            ) : filteredChannels.map(channel => {
              const joined = joinedIds.has(channel.id);
              const selected = selectedId === channel.id;
              return (
                <button key={channel.id} type="button" onClick={() => { setSelectedId(channel.id); setMobileDetail(true); setNotice(null); }} className={'w-full flex items-center gap-3 p-3 text-left border-b border-slate-100 dark:border-white/5 transition-colors ' + (selected ? 'bg-[#EEF2F7] dark:bg-[#1E293B]' : 'hover:bg-slate-50 dark:hover:bg-white/5')}>
                  <div className="w-11 h-11 rounded-2xl shrink-0 bg-[#142B4A] text-[#D9BD7B] flex items-center justify-center"><Megaphone className="w-5 h-5" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5"><span className="font-semibold text-sm truncate">{channel.name}</span><ShieldCheck className="w-3.5 h-3.5 text-[#A88743] shrink-0" /></div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{channel.description || 'FNI broadcast channel'}</div>
                    <div className="text-[10px] text-slate-400 mt-1">{(memberCounts[channel.id] || 0).toLocaleString()} followers {joined ? '· Following' : ''}</div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
              );
            })}
          </div>
        </aside>

        <section className={(mobileDetail ? 'flex' : 'hidden md:flex') + ' flex-1 min-w-0 flex-col bg-[#F4F6F9] dark:bg-[#0F172A]'}>
          {!selectedChannel ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
              <div className="w-16 h-16 rounded-3xl bg-white dark:bg-[#1E293B] shadow-sm flex items-center justify-center"><Radio className="w-8 h-8 text-[#A88743]" /></div>
              <h2 className="mt-4 font-bold text-lg">Choose an FNI channel</h2>
              <p className="mt-1 max-w-sm text-sm text-slate-500">Follow official channels to receive ministry announcements, important updates and resources.</p>
            </div>
          ) : (
            <>
              <div className="shrink-0 flex items-center gap-3 p-3.5 bg-white dark:bg-[#111C2D] border-b border-slate-200 dark:border-white/10">
                <div className="w-10 h-10 rounded-2xl bg-[#142B4A] text-[#D9BD7B] flex items-center justify-center"><Megaphone className="w-5 h-5" /></div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm truncate">{selectedChannel.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{(memberCounts[selectedChannel.id] || 0).toLocaleString()} followers · Broadcast channel</div>
                </div>
                <button type="button" className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10" title="Channel information"><MoreHorizontal className="w-5 h-5" /></button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 space-y-3">
                {postsLoading ? <div className="text-sm text-slate-500 text-center py-8">Loading posts…</div> : posts.length === 0 ? (
                  <div className="h-full min-h-48 flex flex-col items-center justify-center text-center">
                    <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#1E293B] flex items-center justify-center"><Megaphone className="w-6 h-6 text-[#A88743]" /></div>
                    <div className="mt-3 font-semibold text-sm">No announcements yet</div>
                    <p className="mt-1 text-xs text-slate-500">Published updates will appear here.</p>
                  </div>
                ) : posts.map(post => (
                  <article key={post.id} className="max-w-3xl mx-auto w-full rounded-2xl bg-white dark:bg-[#172437] border border-slate-200 dark:border-white/10 shadow-sm p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-8 h-8 rounded-full bg-[#142B4A] text-[#D9BD7B] flex items-center justify-center"><Megaphone className="w-4 h-4" /></div>
                      <div className="min-w-0 flex-1"><div className="font-semibold text-xs">{post.sender_name}</div><div className="text-[10px] text-slate-400">{formatTime(post.created_at)}{post.edited_at ? ' · edited' : ''}</div></div>
                      {post.is_pinned && <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8E6C23]"><Pin className="w-3 h-3" /> Pinned</span>}
                      {canPublish && <div className="flex items-center gap-1">
                        <button type="button" onClick={() => togglePin(post)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10" title={post.is_pinned ? 'Unpin post' : 'Pin post'}><Pin className="w-4 h-4" /></button>
                        <button type="button" onClick={() => { setEditingPostId(post.id); setEditingText(post.content); }} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-xs">Edit</button>
                        <button type="button" onClick={() => deletePost(post)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 text-xs">Delete</button>
                      </div>}
                    </div>
                    {editingPostId === post.id ? (
                      <div className="space-y-2"><textarea value={editingText} onChange={event => setEditingText(event.target.value)} rows={3} className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] p-3 text-sm outline-none focus:ring-2 focus:ring-[#C6A45A]" /><div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingPostId(null)} className="px-3 py-2 rounded-lg text-xs">Cancel</button><button type="button" onClick={() => saveEdit(post)} className="px-3 py-2 rounded-lg bg-[#142B4A] text-white text-xs">Save edit</button></div></div>
                    ) : <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-slate-100">{post.content}</p>}
                  </article>
                ))}
              </div>
              {joinedIds.has(selectedChannel.id) ? (
                canPublish ? (
                  <form onSubmit={publishPost} className="shrink-0 p-3 bg-white dark:bg-[#111C2D] border-t border-slate-200 dark:border-white/10">
                    <div className="max-w-3xl mx-auto flex items-end gap-2">
                      <textarea aria-label="Write a channel announcement" value={draft} onChange={event => setDraft(event.target.value)} rows={1} placeholder="Write an announcement…" className="flex-1 min-h-11 max-h-32 resize-y rounded-2xl bg-slate-100 dark:bg-[#1E293B] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#C6A45A]" />
                      <button type="submit" disabled={!draft.trim() || working} className="w-11 h-11 shrink-0 rounded-2xl bg-[#142B4A] text-white flex items-center justify-center disabled:opacity-50" aria-label="Publish announcement"><Send className="w-4 h-4 text-[#D9BD7B]" /></button>
                    </div>
                    <div className="max-w-3xl mx-auto mt-1 text-[10px] text-slate-400">Only channel administrators can publish posts.</div>
                  </form>
                ) : <div className="shrink-0 p-3 text-center text-xs text-slate-500 bg-white dark:bg-[#111C2D] border-t border-slate-200 dark:border-white/10">You are following this channel. Only administrators can publish updates.</div>
              ) : (
                <div className="shrink-0 p-3 bg-white dark:bg-[#111C2D] border-t border-slate-200 dark:border-white/10 flex justify-center">
                  <button type="button" onClick={() => joinChannel(selectedChannel)} disabled={working} className="inline-flex items-center gap-2 rounded-xl bg-[#142B4A] text-white px-5 py-3 text-sm font-semibold disabled:opacity-50"><Bell className="w-4 h-4 text-[#D9BD7B]" /> Follow channel</button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {(error || notice) && <div role={error ? 'alert' : 'status'} className={'shrink-0 px-4 py-2 text-xs ' + (error ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200' : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200')}>{error || notice}<button type="button" onClick={() => { setError(null); setNotice(null); }} className="float-right" aria-label="Dismiss message"><X className="w-4 h-4" /></button></div>}

      {createOpen && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="fni-channel-create-title">
          <form onSubmit={createChannel} className="w-full max-w-md rounded-2xl bg-white dark:bg-[#172437] border border-slate-200 dark:border-white/10 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between"><div><h2 id="fni-channel-create-title" className="font-bold">Create announcement channel</h2><p className="text-xs text-slate-500 mt-1">Create a broadcast space for FNI updates.</p></div><button type="button" onClick={() => setCreateOpen(false)} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Close"><X className="w-4 h-4" /></button></div>
            <label className="block text-xs font-semibold">Channel name<input required maxLength={70} value={newName} onChange={event => setNewName(event.target.value)} placeholder="e.g. FNI General Announcements" className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] px-3 py-3 text-sm outline-none focus:ring-2 focus:ring-[#C6A45A]" /></label>
            <label className="block text-xs font-semibold">Description<textarea maxLength={240} rows={3} value={newDescription} onChange={event => setNewDescription(event.target.value)} placeholder="What will members receive from this channel?" className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] px-3 py-3 text-sm outline-none focus:ring-2 focus:ring-[#C6A45A]" /></label>
            <div className="rounded-xl bg-[#F4F6F9] dark:bg-[#0F172A] p-3 text-xs text-slate-500 flex gap-2"><ShieldCheck className="w-4 h-4 text-[#A88743] shrink-0" /> Public to active FNI members. Only channel administrators can publish announcements.</div>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2.5 rounded-xl text-sm">Cancel</button><button type="submit" disabled={!newName.trim() || working} className="px-4 py-2.5 rounded-xl bg-[#142B4A] text-white text-sm font-semibold disabled:opacity-50">{working ? 'Creating…' : 'Create channel'}</button></div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ChannelsHubView;

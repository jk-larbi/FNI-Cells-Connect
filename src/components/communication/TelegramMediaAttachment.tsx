import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Download, FileText, Forward, Pause, Play, X } from 'lucide-react';
import { ChatAttachment } from '../../types';

interface TelegramMediaAttachmentProps {
  attachment: ChatAttachment;
  url: string;
  onOpenImage: (url: string, name: string) => void;
  onSave: (url: string, name: string) => void;
  onForward?: () => void;
  sentAt?: string;
  isMine?: boolean;
  isVoiceNote?: boolean;
  onRetry?: () => void;
}

const WAVEFORM_BARS = [8, 13, 19, 11, 23, 16, 27, 14, 20, 10, 25, 17, 12, 22, 15, 28, 18, 11, 24, 16, 20, 9, 18, 25, 13, 21, 10, 17, 26, 14, 22, 12, 19, 8, 16, 24];

const formatMediaTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60).toString().padStart(2, '0');
  return minutes + ':' + remainder;
};

export const TelegramMediaAttachment: React.FC<TelegramMediaAttachmentProps> = ({
  attachment,
  url,
  onOpenImage,
  onSave,
  onForward,
  sentAt,
  isMine = false,
  isVoiceNote = false,
  onRetry,
}) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [previewOpen, setPreviewOpen] = useState(false);
  const mime = (attachment.mimeType || '').toLowerCase();
  const name = attachment.name || 'Shared file';
  const extension = name.includes('.') ? name.split('.').pop()!.toUpperCase() : 'FILE';
  // Some iOS share sheets report an empty or generic MIME type. Extension
  // fallbacks keep the correct Telegram-style renderer available regardless.
  const isImage = mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|heic|heif|bmp|avif)$/i.test(name);
  const isVideo = mime.startsWith('video/') || /\.(mp4|mov|webm|m4v|3gp|mkv)$/i.test(name);
  const isAudio = mime.startsWith('audio/') || /\.(mp3|m4a|m4b|aac|ogg|oga|opus|wav|flac|amr|mid|midi|aiff|caf|wma)$/i.test(name);
  const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(name);
  const isTextPreview = /\.(txt|csv|log|md|json)$/i.test(name) || mime.startsWith('text/');
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const uploadPending = attachment.uploadStatus === 'pending' || attachment.uploadStatus === 'uploading';
  const uploadFailed = attachment.uploadStatus === 'failed';
  const uploadIndicator = () => uploadPending || uploadFailed ? (
    <div className={'flex items-center gap-2 rounded-lg px-2 py-1.5 text-[10px] ' + (uploadFailed ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200' : 'bg-slate-100/90 text-slate-700 dark:bg-slate-900/70 dark:text-slate-100')}>
      <span className="min-w-0 flex-1">{uploadFailed ? 'Upload failed' : attachment.uploadStatus === 'pending' ? 'Preparing…' : 'Uploading ' + Math.max(0, Math.min(100, attachment.uploadProgress || 0)) + '%'}</span>
      {uploadPending && <span className="h-1.5 w-16 overflow-hidden rounded-full bg-black/15 dark:bg-white/15"><span className="block h-full rounded-full bg-[#267BAA] dark:bg-[#8BB5DC]" style={{ width: Math.max(0, Math.min(100, attachment.uploadProgress || 0)) + '%' }} /></span>}
      {uploadFailed && onRetry && <button type="button" onClick={event => { event.stopPropagation(); onRetry(); }} className="shrink-0 rounded-md bg-red-700 px-2 py-1 font-bold text-white dark:bg-red-300 dark:text-slate-950">Retry</button>}
    </div>
  ) : null;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const updateTime = () => setCurrentTime(audio.currentTime || 0);
    const updateDuration = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const ended = () => { setPlaying(false); setCurrentTime(0); };
    audio.addEventListener('timeupdate', updateTime);
    audio.addEventListener('loadedmetadata', updateDuration);
    audio.addEventListener('durationchange', updateDuration);
    audio.addEventListener('ended', ended);
    return () => {
      audio.removeEventListener('timeupdate', updateTime);
      audio.removeEventListener('loadedmetadata', updateDuration);
      audio.removeEventListener('durationchange', updateDuration);
      audio.removeEventListener('ended', ended);
    };
  }, [url]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio || !url) return;
    if (audio.paused) {
      try { await audio.play(); setPlaying(true); }
      catch { setPlaying(false); }
    } else {
      audio.pause();
      setPlaying(false);
    }
  };

  const seekAudio = (event: React.MouseEvent<HTMLButtonElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const save = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (url) onSave(url, name);
  };

  if (!url) {
    return <div className="rounded-xl bg-black/[0.06] dark:bg-white/[0.07] px-3 py-4 text-xs text-slate-500 dark:text-slate-300">Loading attachment…</div>;
  }

  if (isImage) {
    return (
      <div role="button" tabIndex={0} onClick={() => onOpenImage(url, name)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpenImage(url, name); } }} aria-label={'Open image ' + name} className="block relative max-w-full overflow-hidden rounded-xl bg-black/5 dark:bg-black/20 cursor-zoom-in">
        <img src={url} alt={name} loading="lazy" className="block max-w-full max-h-[420px] w-auto h-auto object-contain" />
        <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-1 text-[10px] text-white">{sentAt || 'View photo'}</span>
        {uploadIndicator() && <span className="absolute bottom-2 left-2 right-20">{uploadIndicator()}</span>}
      </div>
    );
  }

  if (isVideo) {
    return (
      <div className="w-full max-w-[min(100%,420px)] overflow-hidden rounded-xl bg-black">
        <video src={url} controls playsInline preload="metadata" className="block max-h-[420px] w-full object-contain" />
        {uploadIndicator() && <div className="px-2 pt-2">{uploadIndicator()}</div>}
        <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] text-white/85"><span className="min-w-0 truncate">{name}</span><button type="button" onClick={save} className="shrink-0 inline-flex items-center gap-1 hover:text-white"><Download className="h-3.5 w-3.5" /> Save</button></div>
      </div>
    );
  }

  if (isAudio) {
    return (
      <div className="w-full min-w-[230px] max-w-[340px] rounded-2xl border border-[#C9DDED] bg-[#EAF3FB] px-3 py-2.5 text-[#2B3947] shadow-sm dark:border-[#34485F] dark:bg-[#1C2B3A] dark:text-[#F3F6FA]" onClick={event => event.stopPropagation()} onContextMenu={event => event.stopPropagation()}>
        <audio ref={audioRef} src={url} preload="metadata" className="hidden" />
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => void togglePlayback()} aria-label={playing ? 'Pause audio' : 'Play audio'} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#267BAA] text-white shadow-md ring-2 ring-white/80 active:scale-95 dark:bg-[#2AABEE] dark:ring-[#30465B]">
            {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
          </button>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center gap-1.5 min-w-0"><AudioLines className="h-4 w-4 shrink-0 text-[#267BAA] dark:text-[#8BB5DC]" /><span className="truncate text-xs font-bold">{isVoiceNote ? 'Voice message' : name}</span></div>
            <button type="button" onClick={seekAudio} aria-label="Seek audio" className="flex h-7 w-full items-center justify-between gap-[2px]">
              {WAVEFORM_BARS.map((height, index) => <span key={index} className={'w-[3px] shrink-0 rounded-full transition-colors ' + (index / WAVEFORM_BARS.length * 100 <= progress ? 'bg-[#267BAA] dark:bg-[#2AABEE]' : 'bg-[#8FA9BE] dark:bg-white/45')} style={{ height: height + 'px' }} />)}
            </button>
            <div className="mt-0.5 flex items-center justify-between text-[10px] font-medium text-[#536A7D] dark:text-white/75 tabular-nums"><span>{formatMediaTime(currentTime)}</span><span>{formatMediaTime(duration)}</span></div>
          </div>
          <button type="button" onClick={() => setSpeed(value => value >= 2 ? 1 : value === 1 ? 1.5 : 2)} className="shrink-0 rounded-md bg-[#D4E6F4] px-1.5 py-1 text-[10px] font-bold text-[#315B7D] dark:bg-white/10 dark:text-white/90" aria-label={'Playback speed ' + speed + ' times'}>{speed}x</button>
        </div>
        {uploadIndicator()}
        <div className="mt-2 flex items-center justify-end gap-3 border-t border-[#C9DDED] pt-2 dark:border-white/10">
          {!isVoiceNote && <button type="button" onClick={save} className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#315B7D] hover:text-[#174C70] dark:text-[#8BB5DC] dark:hover:text-white"><Download className="h-3 w-3" /> Save audio</button>}
          {onForward && <button type="button" onClick={event => { event.stopPropagation(); onForward(); }} className="inline-flex items-center gap-1 text-[10px] font-bold text-[#315B7D] hover:text-[#174C70] dark:text-[#8BB5DC] dark:hover:text-white" aria-label="Forward voice message"><Forward className="h-3.5 w-3.5" /> Forward</button>}
        </div>
      </div>
    );
  }

  const canPreview = isPdf || isTextPreview;
  return (
    <>
      <div className="flex w-full min-w-0 max-w-[min(100%,380px)] items-center gap-3 rounded-xl border border-slate-200/80 bg-white/90 p-3 shadow-sm dark:border-white/10 dark:bg-[#172536]/90">
        <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg border border-[#D7E5F2] bg-[#EAF3FB] text-[#315B7D] dark:border-[#34485F] dark:bg-[#203247] dark:text-[#B9D7F1]"><FileText className="h-5 w-5" /><span className="mt-0.5 text-[8px] font-extrabold">{extension.slice(0, 5)}</span></div>
        <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{name}</p><p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{extension} · {attachment.size ? (attachment.size / 1024 / 1024 >= 1 ? (attachment.size / 1024 / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(attachment.size / 1024)) + ' KB') : 'File'}</p>{uploadIndicator()}</div>
        <div className="flex shrink-0 items-center gap-1">
          {canPreview && <button type="button" onClick={() => setPreviewOpen(true)} className="rounded-lg px-2 py-1.5 text-[10px] font-semibold text-[#267BAA] hover:bg-[#EAF3FB] dark:text-[#8BB5DC] dark:hover:bg-white/10">Preview</button>}
          <button type="button" onClick={save} aria-label={'Download ' + name} className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/15"><Download className="h-4 w-4" /></button>
        </div>
      </div>
      {previewOpen && (
        <div className="fixed inset-0 z-[160] flex flex-col bg-black/95 p-3 sm:p-5" role="dialog" aria-modal="true" aria-label={'Preview ' + name}>
          <header className="flex shrink-0 items-center justify-between gap-3 pb-3 text-white"><div className="min-w-0"><p className="truncate text-sm font-semibold">{name}</p><p className="text-[10px] text-white/60">{extension} preview</p></div><div className="flex items-center gap-2"><button type="button" onClick={save} className="rounded-full bg-white/15 px-3 py-2 text-xs font-semibold">Download</button><button type="button" onClick={() => setPreviewOpen(false)} aria-label="Close preview" className="rounded-full bg-white/15 p-2"><X className="h-4 w-4" /></button></div></header>
          {isPdf ? <iframe title={'PDF preview: ' + name} src={url + '#toolbar=1&navpanes=0'} className="min-h-0 flex-1 w-full rounded-lg bg-white" /> : <iframe title={'Text preview: ' + name} src={url} className="min-h-0 flex-1 w-full rounded-lg bg-white" />}
        </div>
      )}
    </>
  );
};

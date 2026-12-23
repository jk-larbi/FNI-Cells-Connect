import React, { useEffect, useRef, useState } from 'react';
import { useCall } from '../../context/CallContext';
import { useAuth } from '../../context/AuthContext';
import { getCallPeerDetails } from '../../types/calling';
import { IncomingCallModal } from './IncomingCallModal';
import { ActiveVoiceCallModal } from './ActiveVoiceCallModal';
import { ActiveVideoCallModal } from './ActiveVideoCallModal';
import { GroupMeetingModal } from './GroupMeetingModal';
import { Phone, Video, Mic, MicOff, Maximize2, PhoneOff, Grip } from 'lucide-react';

type MiniCallPosition = { x: number; y: number };
type DragState = { pointerId: number; offsetX: number; offsetY: number };

export const CallOverlay: React.FC = () => {
  const {
    activeSession,
    incomingSession,
    isCallMinimized,
    setIsCallMinimized,
    callDuration,
    isMuted,
    toggleMicrophone,
    endCall,
    localStream,
    remoteStream,
    remoteParticipants,
  } = useCall();
  const { currentUser } = useAuth();

  const miniWidgetRef = useRef<HTMLDivElement | null>(null);
  const miniVideoRef = useRef<HTMLVideoElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [miniPosition, setMiniPosition] = useState<MiniCallPosition | null>(null);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const miniVideoStream = activeSession?.call_type === 'video'
    ? (remoteStream?.getVideoTracks().some(track => track.readyState === 'live')
      ? remoteStream
      : remoteParticipants.find(participant => participant.stream?.getVideoTracks().some(track => track.readyState === 'live'))?.stream || localStream)
    : null;

  useEffect(() => {
    setMiniPosition(null);
  }, [activeSession?.id]);

  useEffect(() => {
    const video = miniVideoRef.current;
    if (!video) return;
    if (!miniVideoStream) {
      video.srcObject = null;
      return;
    }
    if (video.srcObject !== miniVideoStream) video.srcObject = miniVideoStream;
    void video.play().catch(() => {});
    return () => {
      if (video.srcObject === miniVideoStream) video.srcObject = null;
    };
  }, [miniVideoStream]);

  useEffect(() => {
    if (!miniPosition) return;
    const keepWidgetInView = () => {
      const rect = miniWidgetRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMiniPosition(current => current ? ({
        x: Math.max(8, Math.min(current.x, window.innerWidth - rect.width - 8)),
        y: Math.max(8, Math.min(current.y, window.innerHeight - rect.height - 8)),
      }) : current);
    };
    window.addEventListener('resize', keepWidgetInView);
    return () => window.removeEventListener('resize', keepWidgetInView);
  }, [miniPosition]);

  const handleDragStart = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    const rect = miniWidgetRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
    };
    setMiniPosition({ x: rect.left, y: rect.top });
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleDragMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const rect = miniWidgetRef.current?.getBoundingClientRect();
    const width = rect?.width || 228;
    const height = rect?.height || 92;
    setMiniPosition({
      x: Math.max(8, Math.min(event.clientX - drag.offsetX, window.innerWidth - width - 8)),
      y: Math.max(8, Math.min(event.clientY - drag.offsetY, window.innerHeight - height - 8)),
    });
  };

  const handleDragEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const peerName = activeSession ? getCallPeerDetails(activeSession, currentUser?.id).name : 'FNI Call';
  const isVideoCall = activeSession?.call_type === 'video';

  return (
    <>
      {incomingSession && <IncomingCallModal />}

      {activeSession && !isCallMinimized && (
        <>
          {activeSession.call_mode === 'group' || activeSession.call_mode === 'cell' ? (
            <GroupMeetingModal />
          ) : activeSession.call_type === 'video' ? (
            <ActiveVideoCallModal />
          ) : (
            <ActiveVoiceCallModal />
          )}
        </>
      )}

      {activeSession && isCallMinimized && (
        <div
          ref={miniWidgetRef}
          className={`fixed z-[100000] overflow-hidden rounded-2xl border border-white/20 bg-[#142B4A] text-white shadow-2xl ring-1 ring-black/20 select-none ${isVideoCall ? 'w-[228px]' : 'w-[236px]'}`}
          style={miniPosition
            ? { left: miniPosition.x, top: miniPosition.y, right: 'auto', bottom: 'auto', touchAction: 'none' }
            : { right: '12px', bottom: 'calc(env(safe-area-inset-bottom, 0px) + 84px)', touchAction: 'none' }}
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
        >
          {isVideoCall && (
            <div className="relative h-[126px] w-full bg-slate-950">
              <video ref={miniVideoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
              {!miniVideoStream && (
                <div className="absolute inset-0 flex items-center justify-center text-white/80">
                  <Video className="h-8 w-8" />
                </div>
              )}
              <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-1 text-[10px] font-semibold text-white">
                {formatTime(callDuration)}
              </span>
            </div>
          )}

          <div
            className="flex items-center justify-between gap-2 px-3 py-2.5 cursor-grab active:cursor-grabbing"
            style={{ touchAction: 'none' }}
            aria-label="Drag the minimized call anywhere on the screen"
          >
            <div className="flex min-w-0 items-center gap-2">
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#C6A45A]/20 text-[#E8D29B]">
                {isVideoCall ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-[#142B4A] bg-emerald-400" />
              </div>
              <div className="min-w-0 text-left">
                <p className="max-w-[105px] truncate text-xs font-bold leading-tight">{peerName}</p>
                <span className="text-[10px] font-mono font-semibold text-emerald-300">{formatTime(callDuration)}</span>
              </div>
              <Grip className="h-3.5 w-3.5 shrink-0 text-white/40" />
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={toggleMicrophone}
                className={`rounded-full p-2 transition-colors ${isMuted ? 'bg-rose-500 text-white' : 'text-slate-200 hover:bg-white/10'}`}
                title={isMuted ? 'Unmute' : 'Mute'}
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setIsCallMinimized(false)}
                className="rounded-full p-2 text-slate-200 transition-colors hover:bg-white/10"
                title="Restore call"
                aria-label="Restore call"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void endCall()}
                className="rounded-full bg-rose-600 p-2 text-white transition-colors hover:bg-rose-700"
                title="End call"
                aria-label="End call"
              >
                <PhoneOff className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

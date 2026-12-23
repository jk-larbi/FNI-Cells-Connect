import React, { useRef, useEffect, useState } from 'react';
import { useCall } from '../../context/CallContext';
import { useAuth } from '../../context/AuthContext';
import { getCallPeerDetails } from '../../types/calling';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  RotateCcw,
  X,
  ChevronLeft,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  MessageSquare,
  Signal,
  Send,
  ExternalLink,
} from 'lucide-react';

export const ActiveVideoCallModal: React.FC = () => {
  const {
    activeSession,
    connectionState,
    callDuration,
    localStream,
    remoteStream,
    isMuted,
    isVideoEnabled,
    isSpeakerOn,
    toggleMicrophone,
    toggleCamera,
    toggleSpeaker,
    flipCamera,
    endCall,
    setIsCallMinimized,
  } = useCall();

  const { currentUser } = useAuth();

  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const callingLocalVideoRef = useRef<HTMLVideoElement | null>(null);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFillScreen, setIsFillScreen] = useState(false);
  const [isSwapped, setIsSwapped] = useState(false);
  const [isInCallChatOpen, setIsInCallChatOpen] = useState(false);
  const [quickMessageText, setQuickMessageText] = useState('');
  const [quickMessagesList, setQuickMessagesList] = useState<Array<{ id: string; sender: string; text: string; time: string }>>([
    {
      id: 'welcome',
      sender: 'System',
      text: 'Encrypted peer-to-peer ministerial video call connected.',
      time: 'Now',
    },
  ]);

  const autoHideTimeoutRef = useRef<number | null>(null);

  // Request fullscreen on devices supporting it to take over the entire display
  useEffect(() => {
    const requestFs = async () => {
      try {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
      } catch {}
    };
    requestFs();

    return () => {
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      } catch {}
    };
  }, []);

  // Call connection state helpers
  const isCallConnected =
    connectionState === 'connected' ||
    activeSession?.status === 'connected' ||
    activeSession?.status === 'accepted';

  const isCalling = !isCallConnected;

  // Check whether remote participant has published and enabled a video track
  const hasRemoteVideo = Boolean(
    remoteStream &&
    remoteStream.getVideoTracks().length > 0 &&
    remoteStream.getVideoTracks().some(t => t.enabled && t.readyState === 'live')
  );

  const hasLocalVideo = Boolean(
    isVideoEnabled &&
    localStream &&
    localStream.getVideoTracks().length > 0 &&
    localStream.getVideoTracks().some(t => t.enabled && t.readyState === 'live')
  );

  // Dedicated callback ref for remote video element - ensures instant attachment as soon as element is mounted
  const setRemoteVideoEl = (el: HTMLVideoElement | null) => {
    remoteVideoRef.current = el;
    if (el) {
      const stream = isSwapped ? localStream : remoteStream;
      if (stream && stream.getVideoTracks().length > 0) {
        if (el.srcObject !== stream) {
          el.srcObject = stream;
        }
        const p = el.play();
        if (p !== undefined) {
          p.catch(() => {
            el.muted = true;
            el.play().catch(() => {});
          });
        }
      } else {
        el.srcObject = null;
      }
    }
  };

  // Dedicated callback ref for local PiP video element
  const setLocalPipVideoEl = (el: HTMLVideoElement | null) => {
    localVideoRef.current = el;
    if (el) {
      const stream = isSwapped ? remoteStream : localStream;
      if (stream && stream.getVideoTracks().length > 0) {
        if (el.srcObject !== stream) {
          el.srcObject = stream;
        }
        const p = el.play();
        if (p !== undefined) {
          p.catch(() => {
            el.muted = true;
            el.play().catch(() => {});
          });
        }
      } else {
        el.srcObject = null;
      }
    }
  };

  // Also maintain useEffect to sync when streams, swap, or connection state changes
  useEffect(() => {
    if (remoteVideoRef.current) {
      const stream = isSwapped ? localStream : remoteStream;
      if (stream && stream.getVideoTracks().length > 0) {
        if (remoteVideoRef.current.srcObject !== stream) {
          remoteVideoRef.current.srcObject = stream;
        }
        const p = remoteVideoRef.current.play();
        if (p !== undefined) {
          p.catch(() => {
            if (remoteVideoRef.current) {
              remoteVideoRef.current.muted = true;
              remoteVideoRef.current.play().catch(() => {});
            }
          });
        }
      } else {
        remoteVideoRef.current.srcObject = null;
      }
    }

    if (localVideoRef.current) {
      const stream = isSwapped ? remoteStream : localStream;
      if (stream && stream.getVideoTracks().length > 0) {
        if (localVideoRef.current.srcObject !== stream) {
          localVideoRef.current.srcObject = stream;
        }
        const p = localVideoRef.current.play();
        if (p !== undefined) {
          p.catch(() => {
            if (localVideoRef.current) {
              localVideoRef.current.muted = true;
              localVideoRef.current.play().catch(() => {});
            }
          });
        }
      } else {
        localVideoRef.current.srcObject = null;
      }
    }

    if (callingLocalVideoRef.current && isCalling) {
      if (localStream && localStream.getVideoTracks().length > 0) {
        callingLocalVideoRef.current.srcObject = localStream;
        callingLocalVideoRef.current.play().catch(() => {});
      } else {
        callingLocalVideoRef.current.srcObject = null;
      }
    }
  }, [remoteStream, localStream, isSwapped, isCallConnected, hasRemoteVideo, hasLocalVideo, isCalling]);

  // Auto-hide controls after inactivity
  useEffect(() => {
    const resetAutoHideTimer = () => {
      if (autoHideTimeoutRef.current) {
        window.clearTimeout(autoHideTimeoutRef.current);
      }
      if (!isInCallChatOpen) {
        autoHideTimeoutRef.current = window.setTimeout(() => {
          setControlsVisible(false);
        }, 5000);
      }
    };

    if (controlsVisible) {
      resetAutoHideTimer();
    }

    return () => {
      if (autoHideTimeoutRef.current) {
        window.clearTimeout(autoHideTimeoutRef.current);
      }
    };
  }, [controlsVisible, isInCallChatOpen]);

  if (!activeSession || activeSession.call_type !== 'video' || activeSession.call_mode !== 'direct') {
    return null;
  }

  const peerName = getCallPeerDetails(activeSession, currentUser?.id).name;
  const myName = currentUser?.full_name || 'You';
  const myShortName = myName.split(' ')[0] || 'Me';

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleScreenTap = (e: React.MouseEvent) => {
    // Prevent toggling when clicking controls
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('.interactive-control')) {
      return;
    }
    setControlsVisible(prev => !prev);
  };

  const handleSendQuickMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickMessageText.trim()) return;

    const newMsg = {
      id: Date.now().toString(),
      sender: myShortName,
      text: quickMessageText.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setQuickMessagesList(prev => [...prev, newMsg]);
    setQuickMessageText('');
  };

  return (
    <div
      onClick={handleScreenTap}
      className="fixed inset-0 w-screen h-screen h-[100dvh] z-[99999] flex flex-col justify-between bg-black animate-fadeIn select-none overflow-hidden touch-manipulation m-0 p-0 border-0"
    >
      {/* ── 1. BACKGROUND VIDEO (FULL VIEWPORT EDGE-TO-EDGE) ── */}
      <div className="absolute inset-0 w-full h-full bg-slate-950 flex items-center justify-center overflow-hidden pointer-events-none">
        {/* If in active call and connected */}
        {isCallConnected ? (
          (isSwapped ? hasLocalVideo : hasRemoteVideo) ? (
            <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
              {/* Subtle ambient blur behind letterbox/pillarbox when in natural framing mode */}
              {!isFillScreen && (
                <video
                  ref={el => {
                    if (el) {
                      const stream = isSwapped ? localStream : remoteStream;
                      if (stream && el.srcObject !== stream) {
                        el.srcObject = stream;
                        el.play().catch(() => {});
                      }
                    }
                  }}
                  autoPlay
                  playsInline
                  muted
                  aria-hidden="true"
                  className={`absolute inset-0 w-full h-full object-cover filter blur-3xl opacity-30 pointer-events-none scale-110 ${isSwapped ? 'transform -scale-x-100' : ''}`}
                />
              )}
              <video
                ref={setRemoteVideoEl}
                autoPlay
                playsInline
                muted
                className={`relative z-10 w-full h-full ${isFillScreen ? 'object-cover' : 'object-contain'} ${isSwapped ? 'transform -scale-x-100' : ''}`}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-4 text-slate-300 p-6 text-center pointer-events-auto">
              <div className="relative">
                <div className="w-28 h-28 rounded-full bg-gradient-to-br from-[#142B4A] to-[#203D63] border-4 border-[#C6A45A]/40 flex items-center justify-center text-3xl font-black text-white shadow-2xl">
                  {(isSwapped ? myShortName : peerName).slice(0, 2).toUpperCase()}
                </div>
              </div>
              <h2 className="text-xl font-black text-white tracking-tight">{isSwapped ? myName : peerName}</h2>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/60 border border-white/10 text-xs font-semibold text-slate-300">
                <VideoOff className="w-3.5 h-3.5 text-slate-400" />
                <span>Camera turned off</span>
              </div>
            </div>
          )
        ) : (
          /* While Calling / Ringing: Local camera takes over background screen in natural framing */
          <>
            {isVideoEnabled && localStream ? (
              <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                <video
                  ref={el => {
                    if (el && localStream && el.srcObject !== localStream) {
                      el.srcObject = localStream;
                      el.play().catch(() => {});
                    }
                  }}
                  autoPlay
                  playsInline
                  muted
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover filter blur-3xl opacity-25 pointer-events-none scale-110 transform -scale-x-100"
                />
                <video
                  ref={callingLocalVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`relative z-10 w-full h-full ${isFillScreen ? 'object-cover' : 'object-contain'} transform -scale-x-100`}
                />
              </div>
            ) : (
              <div className="w-full h-full bg-gradient-to-b from-[#0B1528] via-[#142B4A] to-[#0A101D]" />
            )}

            {/* Dark vignette gradient overlay for crisp legibility */}
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/20 to-black/80 pointer-events-none" />

            {/* Central Calling Card with Pulsating Ring Animations */}
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 flex flex-col items-center justify-center gap-4 text-center px-6 pointer-events-auto">
              <div className="relative">
                {/* Glowing pulsating rings */}
                <div className="absolute -inset-4 rounded-full bg-sky-500/20 animate-ping pointer-events-none" />
                <div className="absolute -inset-2 rounded-full border-2 border-sky-400/40 animate-pulse pointer-events-none" />
                <div className="relative w-28 h-28 rounded-full bg-gradient-to-br from-[#142B4A] to-[#203D63] border-4 border-white/20 flex items-center justify-center text-3xl font-black text-white shadow-2xl">
                  {peerName.slice(0, 2).toUpperCase()}
                </div>
              </div>

              <div>
                <h2 className="text-2xl font-black text-white tracking-tight drop-shadow-md">{peerName}</h2>
                <div className="mt-2 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-black/60 text-xs font-bold text-sky-400 backdrop-blur-md border border-white/15 shadow-xl">
                  <Signal className="w-3.5 h-3.5 animate-pulse text-sky-400" />
                  <span>
                    {connectionState === 'initiating' || activeSession.status === 'ringing'
                      ? 'Ringing...'
                      : 'Connecting secure video link...'}
                  </span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── 2. TOP FLOATING BAR (FNI CALL STATUS & CONTROLS) ── */}
      <div
        className={`relative z-30 flex items-center justify-between px-4 sm:px-6 transition-opacity duration-300 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        style={{
          paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        }}
      >
        {/* Left: < Back Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsCallMinimized(true);
          }}
          className="interactive-control inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md border border-white/10 text-white text-sm font-semibold transition-all active:scale-95 cursor-pointer shadow-lg"
          title="Minimize call and return to portal"
        >
          <ChevronLeft className="w-4 h-4 text-white" />
          <span>Back</span>
        </button>

        {/* Center: Live Call Timer */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-xs font-mono font-bold text-white shadow-lg">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{isCalling ? (activeSession.status === 'ringing' ? 'Ringing...' : 'Calling...') : formatTime(callDuration)}</span>
        </div>

        {/* Right: Natural Framing vs Zoomed Fill Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsFillScreen(prev => !prev);
          }}
          className={`interactive-control inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-md border transition-all active:scale-95 cursor-pointer shadow-lg text-xs font-semibold ${
            !isFillScreen
              ? 'bg-sky-500/90 text-white border-sky-400/50 shadow-sky-500/30'
              : 'bg-black/40 hover:bg-black/60 border-white/10 text-white'
          }`}
          title={!isFillScreen ? 'Currently: Natural Framing (Head & Shoulders). Tap to Fill Screen' : 'Currently: Fill Screen (Zoomed). Tap for Natural Framing'}
        >
          {isFillScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{!isFillScreen ? 'Head & Shoulders' : 'Fill'}</span>
        </button>
      </div>

      {/* ── 3. LOWER SECTION: REMOTE NAME BADGE + LOCAL PiP PREVIEW (BOTTOM-LEFT) ── */}
      {!isCalling && (
        <div className="relative z-20 px-4 sm:px-6 mt-auto flex flex-col items-start gap-2 pointer-events-none">
          {/* Remote Participant Badge (Placed right above the PiP window) */}
          <div
            className={`interactive-control pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-white shadow-xl transition-opacity duration-300 ${
              controlsVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {/* Mute indicator */}
            <MicOff className="w-3.5 h-3.5 text-white/80 shrink-0" />
            <span className="text-xs font-bold tracking-tight">{peerName}</span>
            <span className="text-xs" title="FNI Fellowship Minister">🕎</span>
          </div>

          {/* Local Picture-in-Picture Preview Window (Tap to swap streams) */}
          <div
            className="interactive-control pointer-events-auto relative w-24 sm:w-32 aspect-3/4 rounded-2xl overflow-hidden bg-slate-900 border-2 border-sky-400 shadow-2xl shadow-sky-950/50 transition-transform active:scale-95 cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              // Tap to swap full screen and PiP stream
              setIsSwapped(prev => !prev);
            }}
            title="Tap to swap with main video"
          >
            {(isSwapped ? hasRemoteVideo : hasLocalVideo) ? (
              <video
                ref={setLocalPipVideoEl}
                autoPlay
                playsInline
                muted={!isSwapped}
                className={`w-full h-full object-cover ${!isSwapped ? 'transform -scale-x-100' : ''}`}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-slate-800 text-slate-400 text-xs p-2 text-center">
                <VideoOff className="w-5 h-5 mb-1 text-slate-500" />
                <span className="text-[10px] font-semibold">Camera Off</span>
              </div>
            )}

            {/* Local Name Badge Inside PiP Window at the bottom */}
            <div className="absolute inset-x-0 bottom-0 py-1 px-1.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between text-white">
              <span className="text-[10px] font-bold truncate max-w-[55px]">
                {isSwapped ? peerName.split(' ')[0] : myShortName}...
              </span>
              {isMuted ? (
                <MicOff className="w-3 h-3 text-rose-400 shrink-0" />
              ) : (
                <Mic className="w-3 h-3 text-sky-400 shrink-0" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── 4. BOTTOM FLOATING CIRCULAR CONTROL DOCK (FNI CALL CONTROLS) ── */}
      <div
        className={`relative z-30 pt-3 transition-opacity duration-300 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        style={{
          paddingBottom: 'max(1.25rem, calc(env(safe-area-inset-bottom) + 0.75rem))',
        }}
      >
        <div className="flex items-center justify-center gap-3 sm:gap-4 px-4 max-w-md mx-auto">
          {/* Button 1: Switch / Flip Camera */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              flipCamera();
            }}
            className="interactive-control w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 active:bg-white/30 backdrop-blur-md border border-white/20 text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-lg"
            title="Flip front / rear camera"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          {/* Button 2: Camera Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleCamera();
            }}
            className={`interactive-control w-12 h-12 rounded-full backdrop-blur-md flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-lg ${
              isVideoEnabled
                ? 'bg-blue-600/90 hover:bg-blue-600 text-white border border-blue-400/30'
                : 'bg-white/15 hover:bg-white/25 text-white/70 border border-white/20'
            }`}
            title={isVideoEnabled ? 'Turn camera off' : 'Turn camera on'}
          >
            {isVideoEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>

          {/* Button 3: HERO Microphone Toggle (Center Prominent Blue Button) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleMicrophone();
            }}
            className={`interactive-control w-14 h-14 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-2xl ${
              !isMuted
                ? 'bg-sky-500 hover:bg-sky-400 text-white ring-4 ring-sky-500/30 shadow-sky-500/50'
                : 'bg-white/20 hover:bg-white/30 text-white ring-4 ring-white/15'
            }`}
            title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
          >
            {isMuted ? <MicOff className="w-6 h-6 text-white" /> : <Mic className="w-6 h-6 text-white" />}
          </button>

          {/* Button 4: Speakerphone / Audio Output Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleSpeaker();
            }}
            className={`interactive-control w-12 h-12 rounded-full backdrop-blur-md flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-lg ${
              isSpeakerOn
                ? 'bg-sky-500 text-white border border-sky-400'
                : 'bg-white/15 hover:bg-white/25 text-white/70 border border-white/20'
            }`}
            title={isSpeakerOn ? 'Speakerphone active' : 'Earpiece / Headset audio'}
          >
            {isSpeakerOn ? <Volume2 className="w-5 h-5 text-white" /> : <VolumeX className="w-5 h-5 text-white/70" />}
          </button>

          {/* Button 5: In-Call Chat / Messages */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsInCallChatOpen(prev => !prev);
            }}
            className={`interactive-control w-12 h-12 rounded-full backdrop-blur-md flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-lg ${
              isInCallChatOpen
                ? 'bg-sky-500 text-white border border-sky-400'
                : 'bg-white/15 hover:bg-white/25 text-white border border-white/20'
            }`}
            title="In-call chat"
          >
            <MessageSquare className="w-5 h-5" />
          </button>

          {/* Button 5: End Call (High visibility red accent / phone icon) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              endCall();
            }}
            className="interactive-control w-12 h-12 rounded-full bg-rose-600 hover:bg-rose-700 active:bg-rose-800 backdrop-blur-md border border-rose-500/40 text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-lg shadow-rose-950/60"
            title="End video call"
          >
            <X className="w-6 h-6" />
          </button>
        </div>
      </div>

      {/* ── 5. IN-CALL QUICK CHAT SLIDE-UP DRAWER ── */}
      {isInCallChatOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="interactive-control absolute inset-x-0 bottom-0 z-40 bg-slate-900/95 backdrop-blur-2xl border-t border-white/15 rounded-t-3xl max-h-[60vh] flex flex-col shadow-2xl animate-slideUp overflow-hidden"
          style={{
            paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
          }}
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-white/5">
            <div className="flex items-center gap-2 text-white">
              <MessageSquare className="w-4 h-4 text-sky-400" />
              <h4 className="text-xs font-bold">In-Call Messages ({peerName})</h4>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsCallMinimized(true);
                }}
                className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-semibold px-2 py-1 rounded-lg hover:bg-white/5"
                title="Open complete messenger"
              >
                <span>Full Chat</span>
                <ExternalLink className="w-3 h-3" />
              </button>

              <button
                type="button"
                onClick={() => setIsInCallChatOpen(false)}
                className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white"
                title="Close chat drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Message List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 custom-scrollbar min-h-[140px] max-h-[220px]">
            {quickMessagesList.map(msg => (
              <div
                key={msg.id}
                className={`flex flex-col text-xs ${
                  msg.sender === myShortName ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`px-3 py-2 rounded-2xl max-w-[85%] text-left ${
                    msg.sender === myShortName
                      ? 'bg-sky-600 text-white rounded-br-xs'
                      : 'bg-white/10 text-white rounded-bl-xs'
                  }`}
                >
                  <div className="text-[10px] font-bold opacity-75 mb-0.5">{msg.sender}</div>
                  <p className="leading-snug">{msg.text}</p>
                  <span className="text-[9px] opacity-60 mt-1 block text-right">{msg.time}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Quick Message Input */}
          <form onSubmit={handleSendQuickMessage} className="px-4 py-2 border-t border-white/10 flex items-center gap-2 bg-black/30">
            <input
              type="text"
              value={quickMessageText}
              onChange={(e) => setQuickMessageText(e.target.value)}
              placeholder="Send quick in-call message..."
              className="flex-1 px-3 py-2 rounded-full bg-white/10 border border-white/15 text-white placeholder-white/40 text-xs focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={!quickMessageText.trim()}
              className="w-8 h-8 rounded-full bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-transform active:scale-95"
            >
              <Send className="w-3.5 h-3.5 ml-0.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

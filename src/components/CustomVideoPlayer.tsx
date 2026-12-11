import { useState, useEffect, useRef, useCallback } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  RotateCcw,
  RotateCw,
  PictureInPicture2,
  Camera,
  Gauge,
  BookmarkPlus,
} from "lucide-react";
import { Language, t } from "../lib/i18n";
import { TimestampBookmark } from "../lib/useLibrary";
import { getLocalMediaObjectUrl, isLocalMediaRef } from "../lib/localMediaStore";

interface CustomVideoPlayerProps {
  episodeId: string;
  src: string;
  title: string;
  poster?: string;
  playbackSpeed: number;
  onChangeSpeed: (speed: number) => void;
  onVideoElementReady?: (el: HTMLVideoElement | null) => void;
  onCaptureScreenshot?: () => void;
  onFallbackToDrive?: () => void;
  onEnded?: () => void;
  bookmarks?: TimestampBookmark[];
  seekToSeconds?: { seconds: number; nonce: number } | null;
  onBookmarkCurrentTime?: (seconds: number) => void;
  isDriveStream?: boolean;
  phoneMode?: boolean;
  language: Language;
}

const SPEED_LIST = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

function formatTimecode(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const whole = Math.floor(sec);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export default function CustomVideoPlayer({
  episodeId,
  src,
  title,
  poster,
  playbackSpeed,
  onChangeSpeed,
  onVideoElementReady,
  onCaptureScreenshot,
  onFallbackToDrive,
  onEnded,
  bookmarks = [],
  seekToSeconds = null,
  onBookmarkCurrentTime,
  isDriveStream = false,
  phoneMode = false,
  language,
}: CustomVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const hideHudTimerRef = useRef<number | null>(null);
  const didRestorePosRef = useRef(false);
  const pendingSeekRef = useRef<number | null>(null);

  const [resolvedSrc, setResolvedSrc] = useState<string>(() =>
    isLocalMediaRef(src) ? "" : src
  );
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem("conan_player_volume"));
      return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 1;
    } catch {
      return 1;
    }
  });
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [hoverTime, setHoverTime] = useState<{ pct: number; time: number } | null>(null);
  const [skipBadge, setSkipBadge] = useState<"-10" | "+10" | null>(null);

  // Resolve IndexedDB or direct stream source
  useEffect(() => {
    let active = true;
    let createdObjectUrl: string | null = null;
    didRestorePosRef.current = false;
    setIsLoading(true);
    setSourceError(null);
    setCurrentTime(0);
    setDuration(0);
    setBufferedPct(0);

    if (isLocalMediaRef(src)) {
      setResolvedSrc("");
      void getLocalMediaObjectUrl(src).then((objUrl) => {
        if (!active) {
          if (objUrl) URL.revokeObjectURL(objUrl);
          return;
        }
        if (objUrl) {
          createdObjectUrl = objUrl;
          setResolvedSrc(objUrl);
        } else {
          setIsLoading(false);
          setSourceError(
            language === "ar"
              ? "تعذر العثور على الفيديو المحلي في هذا المتصفح. يرجى إعادة استيراده أو استخدام رابط بث."
              : "Local video file was not found in this browser's storage."
          );
        }
      });
    } else {
      setResolvedSrc(src);
    }

    return () => {
      active = false;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [src, language]);

  useEffect(() => {
    onVideoElementReady?.(videoRef.current);
    return () => onVideoElementReady?.(null);
  }, [onVideoElementReady, resolvedSrc]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, resolvedSrc]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
      videoRef.current.muted = isMuted;
    }
    try {
      localStorage.setItem("conan_player_volume", String(volume));
    } catch {
      /* ignore */
    }
  }, [volume, isMuted]);

  const scheduleHideHud = useCallback(() => {
    setHudVisible(true);
    if (hideHudTimerRef.current) {
      window.clearTimeout(hideHudTimerRef.current);
    }
    hideHudTimerRef.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setHudVisible(false);
        setShowSpeedMenu(false);
      }
    }, 2600);
  }, []);

  // Handle jump-to-timestamp requests from Deduction Scene Bookmarks
  useEffect(() => {
    if (!seekToSeconds) return;
    const targetSec = Math.max(0, seekToSeconds.seconds);
    const vid = videoRef.current;
    if (vid && vid.readyState >= 1) {
      const clamped = vid.duration ? Math.min(targetSec, Math.max(0, vid.duration - 0.5)) : targetSec;
      vid.currentTime = clamped;
      setCurrentTime(clamped);
      didRestorePosRef.current = true;
      pendingSeekRef.current = null;
      void vid.play().catch(() => {});
      scheduleHideHud();
    } else {
      pendingSeekRef.current = targetSec;
    }
  }, [seekToSeconds, scheduleHideHud]);

  useEffect(() => {
    return () => {
      if (hideHudTimerRef.current) window.clearTimeout(hideHudTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const togglePlay = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play().catch(() => {});
    } else {
      vid.pause();
    }
    scheduleHideHud();
  }, [scheduleHideHud]);

  const skipSeconds = useCallback(
    (delta: number) => {
      const vid = videoRef.current;
      if (!vid) return;
      const target = Math.max(0, Math.min(vid.duration || 0, vid.currentTime + delta));
      vid.currentTime = target;
      setCurrentTime(target);
      setSkipBadge(delta < 0 ? "-10" : "+10");
      window.setTimeout(() => setSkipBadge(null), 550);
      scheduleHideHud();
    },
    [scheduleHideHud]
  );

  const toggleFullscreen = useCallback(() => {
    const host = containerRef.current;
    if (!host) return;
    if (!document.fullscreenElement) {
      void host.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const vid = videoRef.current as (HTMLVideoElement & {
      requestPictureInPicture?: () => Promise<unknown>;
    }) | null;
    if (!vid) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (vid.requestPictureInPicture) {
        await vid.requestPictureInPicture();
      }
    } catch {
      /* ignore unsupported PiP */
    }
  }, []);

  // Player-specific keyboard controls (Space, K, M, F, J, L)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const key = e.key.toLowerCase();
      if (e.code === "Space" || key === "k") {
        e.preventDefault();
        togglePlay();
      } else if (key === "m") {
        e.preventDefault();
        setIsMuted((prev) => !prev);
      } else if (key === "f") {
        e.preventDefault();
        toggleFullscreen();
      } else if (key === "j") {
        e.preventDefault();
        skipSeconds(-10);
      } else if (key === "l") {
        e.preventDefault();
        skipSeconds(10);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, toggleFullscreen, skipSeconds]);

  const handleSeekByPointer = (clientX: number) => {
    const bar = progressBarRef.current;
    const vid = videoRef.current;
    if (!bar || !vid || !duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const nextTime = ratio * duration;
    vid.currentTime = nextTime;
    setCurrentTime(nextTime);
    scheduleHideHud();
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      dir="ltr"
      onMouseMove={scheduleHideHud}
      onTouchStart={scheduleHideHud}
      className="relative w-full h-full bg-black select-none overflow-hidden group"
    >
      {resolvedSrc && !sourceError && (
        <video
          ref={videoRef}
          key={resolvedSrc}
          src={resolvedSrc}
          poster={poster || undefined}
          autoPlay
          playsInline
          onClick={togglePlay}
          onDoubleClick={toggleFullscreen}
          onPlay={() => {
            setIsPlaying(true);
            scheduleHideHud();
          }}
          onPause={() => {
            setIsPlaying(false);
            setHudVisible(true);
          }}
          onLoadedMetadata={(e) => {
            const vid = e.currentTarget;
            vid.playbackRate = playbackSpeed;
            vid.volume = volume;
            vid.muted = isMuted;
            setDuration(vid.duration || 0);
            if (pendingSeekRef.current !== null) {
              const target = vid.duration
                ? Math.min(pendingSeekRef.current, Math.max(0, vid.duration - 0.5))
                : pendingSeekRef.current;
              vid.currentTime = target;
              setCurrentTime(target);
              didRestorePosRef.current = true;
              pendingSeekRef.current = null;
            } else if (!didRestorePosRef.current) {
              didRestorePosRef.current = true;
              try {
                const savedPos = Number(localStorage.getItem(`conan_video_pos_${episodeId}`));
                if (
                  Number.isFinite(savedPos) &&
                  savedPos > 5 &&
                  vid.duration > 30 &&
                  savedPos < vid.duration - 10
                ) {
                  vid.currentTime = savedPos;
                }
              } catch {
                /* ignore */
              }
            }
          }}
          onLoadedData={() => setIsLoading(false)}
          onWaiting={() => setIsLoading(true)}
          onCanPlay={() => setIsLoading(false)}
          onTimeUpdate={(e) => {
            const vid = e.currentTarget;
            setCurrentTime(vid.currentTime);
            if (vid.buffered.length > 0 && vid.duration > 0) {
              const end = vid.buffered.end(vid.buffered.length - 1);
              setBufferedPct(Math.min(100, (end / vid.duration) * 100));
            }
            if (Math.floor(vid.currentTime) % 4 === 0) {
              try {
                localStorage.setItem(
                  `conan_video_pos_${episodeId}`,
                  String(Math.floor(vid.currentTime))
                );
              } catch {
                /* ignore */
              }
            }
          }}
          onProgress={(e) => {
            const vid = e.currentTarget;
            if (vid.buffered.length > 0 && vid.duration > 0) {
              const end = vid.buffered.end(vid.buffered.length - 1);
              setBufferedPct(Math.min(100, (end / vid.duration) * 100));
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
            setHudVisible(true);
            onEnded?.();
          }}
          onError={() => {
            setIsLoading(false);
            setSourceError(
              isDriveStream
                ? t(language, "driveDirectFallbackMsg")
                : language === "ar"
                ? "تعذر تشغيل ملف الفيديو عبر مشغل moktada. تأكد من أن صيغة الملف مدعومة (MP4 / WebM)."
                : "Could not play this video file in moktada player. Ensure it uses MP4 or WebM encoding."
            );
          }}
          className="w-full h-full object-contain bg-black cursor-pointer"
        />
      )}

      {/* Top Subtle Brand Badge inside moktada Player */}
      <div
        className={`absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none transition-opacity duration-300 z-20 ${
          hudVisible || !isPlaying ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-md border border-red-500/40 text-[11px] font-mono text-slate-200 max-w-full">
          <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
          <span className="font-bold text-white tracking-wide shrink-0">moktada</span>
          {!phoneMode && (
            <>
              <span className="text-slate-500 shrink-0">·</span>
              <span className="truncate max-w-[180px] sm:max-w-[340px]" dir="auto">
                {title}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Loading Spinner */}
      {isLoading && !sourceError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 pointer-events-none z-10">
          <div className="w-11 h-11 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {/* Source Error Overlay */}
      {sourceError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#07090E]/95 p-5 text-center z-20">
          <p className="text-xs sm:text-sm font-medium text-red-400 max-w-md leading-relaxed">
            {sourceError}
          </p>
          {onFallbackToDrive && (
            <button
              type="button"
              onClick={onFallbackToDrive}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>{t(language, "switchToDrive")}</span>
            </button>
          )}
        </div>
      )}

      {/* Center Play Button Overlay when Paused */}
      {!isPlaying && !isLoading && !sourceError && (
        <button
          type="button"
          data-sfx="none"
          onClick={togglePlay}
          aria-label="Play"
          className={`absolute inset-0 m-auto rounded-full bg-red-600/95 hover:bg-red-500 text-white flex items-center justify-center shadow-2xl border border-white/25 transition-transform hover:scale-105 cursor-pointer z-20 ${
            phoneMode ? "w-12 h-12" : "w-16 h-16"
          }`}
        >
          <Play className={`${phoneMode ? "w-5 h-5" : "w-7 h-7"} fill-current ml-0.5`} />
        </button>
      )}

      {/* Skip -10s / +10s Visual Feedback Indicator */}
      {skipBadge && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <div className="px-4 py-2 rounded-xl bg-black/80 border border-red-500/40 text-white font-mono text-sm font-bold shadow-xl">
            {skipBadge === "-10" ? "↺ -10s" : "+10s ↻"}
          </div>
        </div>
      )}

      {/* Bottom Bespoke moktada HUD Controls */}
      {!sourceError && (
        <div
          className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/75 to-transparent pt-8 pb-2.5 ${
            phoneMode ? "px-2.5" : "px-3 sm:px-4 pb-3"
          } transition-opacity duration-300 ${
            hudVisible || !isPlaying ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          {/* Seek / Scrub Bar */}
          <div
            ref={progressBarRef}
            onClick={(e) => handleSeekByPointer(e.clientX)}
            onMouseMove={(e) => {
              const bar = progressBarRef.current;
              if (!bar || !duration) return;
              const rect = bar.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              setHoverTime({ pct: ratio * 100, time: ratio * duration });
            }}
            onMouseLeave={() => setHoverTime(null)}
            className="relative h-4 flex items-center cursor-pointer group/bar mb-1.5"
          >
            {hoverTime && (
              <div
                className="absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded bg-[#0D121D] border border-white/15 text-[10px] font-mono text-white pointer-events-none shadow-lg"
                style={{ left: `${hoverTime.pct}%` }}
              >
                {formatTimecode(hoverTime.time)}
              </div>
            )}

            <div className="w-full h-1.5 group-hover/bar:h-2 rounded-full bg-white/20 overflow-hidden transition-all relative">
              <div
                className="absolute inset-y-0 left-0 bg-white/30"
                style={{ width: `${bufferedPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-red-600"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {duration > 0 &&
              bookmarks.map((bm) => {
                const pct = Math.max(0, Math.min(100, (bm.seconds / duration) * 100));
                return (
                  <button
                    key={bm.id}
                    type="button"
                    data-sfx="chime"
                    onClick={(e) => {
                      e.stopPropagation();
                      const vid = videoRef.current;
                      if (!vid) return;
                      vid.currentTime = bm.seconds;
                      setCurrentTime(bm.seconds);
                      void vid.play().catch(() => {});
                      scheduleHideHud();
                    }}
                    title={`${formatTimecode(bm.seconds)} · ${bm.label}`}
                    aria-label={`${t(language, "jumpToScene")}: ${bm.label}`}
                    style={{ left: `${pct}%` }}
                    className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-amber-400 hover:bg-amber-300 border border-black/80 shadow z-10 transition-transform hover:scale-125 cursor-pointer"
                  />
                );
              })}

            <div
              className="absolute w-3.5 h-3.5 rounded-full bg-red-500 border-2 border-white shadow -translate-x-1/2 opacity-0 group-hover/bar:opacity-100 transition-opacity pointer-events-none"
              style={{ left: `${progressPct}%` }}
            />
          </div>

          {/* Controls Row */}
          <div className="flex items-center justify-between gap-2 text-white">
            {/* Left Playback + Volume + Time */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
              <button
                type="button"
                data-sfx="none"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pause" : "Play"}
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-white cursor-pointer transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => skipSeconds(-10)}
                title="-10s (J)"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => skipSeconds(10)}
                title="+10s (L)"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer transition-colors"
              >
                <RotateCw className="w-4 h-4" />
              </button>

              {/* Volume Control */}
              <div className="flex items-center gap-1.5 group/vol">
                <button
                  type="button"
                  onClick={() => setIsMuted((prev) => !prev)}
                  title="Mute (M)"
                  className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-red-400" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setVolume(val);
                    if (val > 0 && isMuted) setIsMuted(false);
                  }}
                  aria-label="Volume"
                  className="hidden sm:block w-16 md:w-20 accent-red-600 cursor-pointer h-1"
                />
              </div>

              {/* Timecode */}
              <span className="text-[11px] font-mono tabular-nums text-slate-300 ms-1 whitespace-nowrap">
                {formatTimecode(currentTime)} <span className="text-slate-500">/</span>{" "}
                {formatTimecode(duration)}
              </span>
            </div>

            {/* Right Bookmark, Speed, Screenshot, PiP, Fullscreen */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 relative">
              {onBookmarkCurrentTime && (
                <button
                  type="button"
                  data-sfx="success"
                  onClick={() => onBookmarkCurrentTime(videoRef.current?.currentTime || currentTime)}
                  title={t(language, "bookmarkScene")}
                  aria-label={t(language, "bookmarkScene")}
                  className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-amber-400 hover:text-amber-300 cursor-pointer transition-colors"
                >
                  <BookmarkPlus className="w-4 h-4" />
                </button>
              )}

              {onCaptureScreenshot && (
                <button
                  type="button"
                  data-sfx="shutter"
                  onClick={onCaptureScreenshot}
                  title="Screenshot (S)"
                  className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-200 hover:text-red-400 cursor-pointer transition-colors"
                >
                  <Camera className="w-4 h-4" />
                </button>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowSpeedMenu((prev) => !prev)}
                  className="h-8 px-2 rounded-lg hover:bg-white/10 inline-flex items-center gap-1 text-[11px] font-mono text-slate-200 hover:text-white cursor-pointer"
                >
                  <Gauge className="w-3.5 h-3.5 text-red-400" />
                  <span>{playbackSpeed}x</span>
                </button>
                {showSpeedMenu && (
                  <div className="absolute bottom-10 right-0 bg-[#0D121D] border border-white/15 rounded-lg shadow-2xl p-1 flex flex-col gap-0.5 z-30 min-w-[78px]">
                    {SPEED_LIST.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => {
                          onChangeSpeed(spd);
                          setShowSpeedMenu(false);
                        }}
                        className={`px-2.5 py-1 text-[11px] font-mono rounded text-center cursor-pointer ${
                          playbackSpeed === spd
                            ? "bg-red-600 text-white font-bold"
                            : "text-slate-300 hover:bg-white/10"
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {typeof document !== "undefined" && document.pictureInPictureEnabled && (
                <button
                  type="button"
                  onClick={togglePiP}
                  title="Picture-in-Picture"
                  className="hidden sm:flex w-8 h-8 rounded-lg hover:bg-white/10 items-center justify-center text-slate-200 hover:text-white cursor-pointer transition-colors"
                >
                  <PictureInPicture2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={toggleFullscreen}
                title="Fullscreen (F)"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer transition-colors"
              >
                {isFullscreen ? (
                  <Minimize className="w-4 h-4" />
                ) : (
                  <Maximize className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

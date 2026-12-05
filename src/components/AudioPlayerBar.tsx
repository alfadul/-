import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  Play,
  Repeat,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Track } from '../data';

interface AudioPlayerBarProps {
  currentTrack: Track;
  currentSegmentIndex: number;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  autoAdvance: boolean;
  isMuted: boolean;
  errorMessage: string | null;
  hasPrevTrack: boolean;
  hasNextTrack: boolean;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSeek: (seconds: number) => void;
  onChangeRate: (rate: number) => void;
  onToggleAutoAdvance: () => void;
  onToggleMute: () => void;
  onRetry: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  currentTrack,
  currentSegmentIndex,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  playbackRate,
  autoAdvance,
  isMuted,
  errorMessage,
  hasPrevTrack,
  hasNextTrack,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onSeek,
  onChangeRate,
  onToggleAutoAdvance,
  onToggleMute,
  onRetry,
}) => {
  const rates = [0.85, 1, 1.15, 1.3];
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <footer
      className="fixed bottom-0 inset-x-0 z-40 border-t border-[#D6CEBE] bg-[#FBF9F5]/95 backdrop-blur-md"
      aria-label="مشغّل الكتاب الصوتي"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3">
        {errorMessage && (
          <div className="mb-2 flex items-center justify-between gap-3 border border-[#9A3412]/30 bg-[#9A3412]/5 px-3 py-1.5 text-xs text-[#9A3412]">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={onRetry}
              className="font-semibold underline underline-offset-4 hover:text-[#7C2D12] cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-6">
          {/* Track info */}
          <div className="min-w-0 md:w-72 flex items-center justify-between md:block">
            <div className="min-w-0">
              <p className="text-[11px] text-stone-500 truncate">
                المسار {currentTrack.number} · الفقرة {currentSegmentIndex + 1} من{' '}
                {currentTrack.narrationSegments.length} · راوٍ شايقي واحد
              </p>
              <p className="font-serif text-base font-bold text-[#1C1917] truncate">
                {currentTrack.title}
              </p>
            </div>
          </div>

          {/* Core playback controls & scrub bar */}
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={onPrevTrack}
                disabled={!hasPrevTrack}
                title="المسار السابق"
                className="p-1.5 text-stone-700 hover:text-[#9A3412] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                disabled={isBuffering}
                aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                className="w-10 h-10 rounded-full bg-[#1C1917] text-[#FBF9F5] hover:bg-[#9A3412] disabled:opacity-70 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {isBuffering ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4 -translate-x-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onNextTrack}
                disabled={!hasNextTrack}
                title="المسار التالي"
                className="p-1.5 text-stone-700 hover:text-[#9A3412] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-mono text-stone-500" dir="ltr">
              <span className="w-10 text-right tabular-nums">{formatTime(currentTime)}</span>
              <div className="relative flex-1 h-5 flex items-center">
                <div className="w-full h-1 bg-[#E5DEC9] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#9A3412] transition-all duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={duration || 1}
                  step={0.1}
                  value={Math.min(currentTime, duration || 1)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="تقديم أو تأخير الصوت"
                  className="absolute inset-0 w-full opacity-0 cursor-pointer"
                />
              </div>
              <span className="w-10 tabular-nums">{formatTime(duration)}</span>
            </div>
          </div>

          {/* Speed, auto-advance & mute */}
          <div className="flex items-center justify-between md:justify-end gap-2 text-xs">
            <div className="flex items-center border border-[#D6CEBE] bg-[#F3EFE6]/60">
              {rates.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChangeRate(r)}
                  className={`px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    playbackRate === r
                      ? 'bg-[#1C1917] text-[#FBF9F5]'
                      : 'text-stone-600 hover:text-[#1C1917]'
                  }`}
                >
                  {r}×
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleAutoAdvance}
              title="التشغيل المتتابع التلقائي للفصول"
              className={`flex items-center gap-1 px-2.5 py-1.5 border transition-colors cursor-pointer ${
                autoAdvance
                  ? 'border-[#9A3412] text-[#9A3412] bg-[#9A3412]/5'
                  : 'border-[#D6CEBE] text-stone-600 hover:text-[#1C1917]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">متتابع</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              title={isMuted ? 'إلغاء الكتم' : 'كتم الصوت'}
              className="p-1.5 border border-[#D6CEBE] text-stone-700 hover:text-[#1C1917] transition-colors cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};

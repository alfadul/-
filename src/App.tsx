import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Headphones,
  Loader2,
  Pause,
  Play,
  Search,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import {
  ALL_TRACKS,
  BOOK_RIGHTS,
  CHAPTERS,
  SHAIGIYA_GLOSSARY,
  getChapterById,
  getTrackById,
  type Track,
} from './data';
import { ArchivalHeroIllustration, BookEmblemSvg } from './components/HeritageMotif';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { GlossaryView } from './components/GlossaryView';
import { DialectStudioView } from './components/DialectStudioView';
import { RightsAndSourceView } from './components/RightsAndSourceView';

type ActiveTab = 'audiobook' | 'glossary' | 'studio' | 'rights';

const STORAGE_LISTENED_KEY = 'shaigiya_audiobook_listened_v1';
const STORAGE_LAST_TRACK_KEY = 'shaigiya_audiobook_last_track_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('audiobook');
  const [searchQuery, setSearchQuery] = useState('');

  const [currentTrackId, setCurrentTrackId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LAST_TRACK_KEY);
      if (saved && getTrackById(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return ALL_TRACKS[0].id;
  });

  const [listenedIds, setListenedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_LISTENED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [currentSegmentIndex, setCurrentSegmentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDownloadingTrack, setIsDownloadingTrack] = useState(false);
  const [activeSampleKey, setActiveSampleKey] = useState<string | null>(null);
  const [fullBookJob, setFullBookJob] = useState<{
    jobId: string;
    status: 'processing' | 'ready' | 'error';
    totalSegments: number;
    completedSegments: number;
    currentTrackTitle: string;
    fileSizeBytes: number;
    error?: string;
  } | null>(null);
  const [isStartingFullBook, setIsStartingFullBook] = useState(false);
  const [isDownloadingCached, setIsDownloadingCached] = useState(false);
  const [cachedTrackIds, setCachedTrackIds] = useState<string[]>([]);
  const [hasPart1Mp3, setHasPart1Mp3] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sampleAudioRef = useRef<HTMLAudioElement | null>(null);
  const blobCacheRef = useRef<Map<string, string>>(new Map());
  const inflightFetchRef = useRef<Map<string, Promise<string>>>(new Map());
  const playRequestIdRef = useRef(0);
  const autoTriggeredDownloadRef = useRef<string | null>(null);
  const quotaLimitedRef = useRef(false);

  const currentTrack: Track = useMemo(
    () => getTrackById(currentTrackId) || ALL_TRACKS[0],
    [currentTrackId]
  );

  const currentChapter = useMemo(
    () => getChapterById(currentTrack.chapterId) || CHAPTERS[0],
    [currentTrack.chapterId]
  );

  const currentTrackIndex = useMemo(
    () => ALL_TRACKS.findIndex((t) => t.id === currentTrack.id),
    [currentTrack.id]
  );

  const hasPrevTrack = currentTrackIndex > 0;
  const hasNextTrack = currentTrackIndex < ALL_TRACKS.length - 1;

  // Persist listened & last track
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LAST_TRACK_KEY, currentTrack.id);
    } catch {
      // ignore
    }
  }, [currentTrack.id]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LISTENED_KEY, JSON.stringify(listenedIds));
    } catch {
      // ignore
    }
  }, [listenedIds]);

  const markTrackListened = useCallback((trackId: string) => {
    setListenedIds((prev) => (prev.includes(trackId) ? prev : [...prev, trackId]));
  }, []);

  const toggleTrackListened = useCallback((trackId: string) => {
    setListenedIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [...prev, trackId]
    );
  }, []);

  // Sync server cache status on mount
  useEffect(() => {
    const payload = {
      tracks: ALL_TRACKS.map((t) => ({
        id: t.id,
        segments: t.narrationSegments,
      })),
    };
    fetch('/api/tts/cache-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (Array.isArray(data.cachedTrackIds)) setCachedTrackIds(data.cachedTrackIds);
        if (typeof data.hasPart1Mp3 === 'boolean') setHasPart1Mp3(data.hasPart1Mp3);
        if (typeof data.quotaLimited === 'boolean') quotaLimitedRef.current = data.quotaLimited;
      })
      .catch(() => {
        // ignore startup cache check failure
      });
  }, []);

  // Fetch & cache WAV blob URL for a text segment
  const fetchSegmentAudioUrl = useCallback(async (text: string): Promise<string> => {
    const trimmed = text.trim();
    const cached = blobCacheRef.current.get(trimmed);
    if (cached) return cached;

    const existingPromise = inflightFetchRef.current.get(trimmed);
    if (existingPromise) return existingPromise;

    const fetchPromise = (async () => {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
      });

      if (!response.ok) {
        let msg = 'تعذر توليد الصوت الشايقي لهذا المقطع.';
        try {
          const errJson = await response.json();
          if (errJson?.quotaExceeded) {
            quotaLimitedRef.current = true;
          }
          if (errJson?.error) msg = errJson.error;
        } catch {
          // keep default message
        }
        throw new Error(msg);
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      blobCacheRef.current.set(trimmed, objectUrl);
      return objectUrl;
    })();

    inflightFetchRef.current.set(trimmed, fetchPromise);
    try {
      return await fetchPromise;
    } finally {
      inflightFetchRef.current.delete(trimmed);
    }
  }, []);

  // Quietly prefetch next segment in the background (skip uncached tracks during quota cooldown)
  const prefetchNextSegment = useCallback(
    (track: Track, segIndex: number) => {
      const nextText = track.narrationSegments[segIndex + 1];
      if (nextText) {
        if (quotaLimitedRef.current && !cachedTrackIds.includes(track.id)) return;
        fetchSegmentAudioUrl(nextText).catch(() => {
          // ignore background prefetch errors
        });
        return;
      }
      const idx = ALL_TRACKS.findIndex((t) => t.id === track.id);
      const nextTrack = idx >= 0 ? ALL_TRACKS[idx + 1] : undefined;
      if (nextTrack?.narrationSegments[0]) {
        if (quotaLimitedRef.current && !cachedTrackIds.includes(nextTrack.id)) return;
        fetchSegmentAudioUrl(nextTrack.narrationSegments[0]).catch(() => {
          // ignore background prefetch errors
        });
      }
    },
    [cachedTrackIds, fetchSegmentAudioUrl]
  );

  // Play specific track + segment index
  const playTrackSegment = useCallback(
    async (track: Track, segmentIdx: number) => {
      const text = track.narrationSegments[segmentIdx];
      if (!text) return;

      // Stop any glossary/studio sample audio
      if (sampleAudioRef.current) {
        sampleAudioRef.current.pause();
        setActiveSampleKey(null);
      }

      const requestId = ++playRequestIdRef.current;
      setCurrentTrackId(track.id);
      setCurrentSegmentIndex(segmentIdx);
      setErrorMessage(null);
      setIsBuffering(true);
      setCurrentTime(0);
      setDuration(0);

      try {
        const url = await fetchSegmentAudioUrl(text);
        if (requestId !== playRequestIdRef.current) return;

        if (!audioRef.current) {
          audioRef.current = new Audio();
        }
        const audio = audioRef.current;
        audio.src = url;
        audio.playbackRate = playbackRate;
        audio.muted = isMuted;

        await audio.play();
        if (requestId !== playRequestIdRef.current) return;

        setIsPlaying(true);
        setIsBuffering(false);
        prefetchNextSegment(track, segmentIdx);
      } catch (err) {
        if (requestId !== playRequestIdRef.current) return;
        setIsBuffering(false);
        setIsPlaying(false);
        setErrorMessage(
          err instanceof Error ? err.message : 'تعذر تشغيل المقطع الصوتي حالياً.'
        );
      }
    },
    [fetchSegmentAudioUrl, isMuted, playbackRate, prefetchNextSegment]
  );

  // Sync audio element events & auto-advance
  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;

    const handleTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const handleLoadedMetadata = () => setDuration(audio.duration || 0);
    const handleEnded = () => {
      const nextSeg = currentSegmentIndex + 1;
      if (nextSeg < currentTrack.narrationSegments.length) {
        playTrackSegment(currentTrack, nextSeg);
      } else {
        markTrackListened(currentTrack.id);
        if (autoAdvance && hasNextTrack) {
          const nextTrack = ALL_TRACKS[currentTrackIndex + 1];
          playTrackSegment(nextTrack, 0);
        } else {
          setIsPlaying(false);
        }
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [
    autoAdvance,
    currentSegmentIndex,
    currentTrack,
    currentTrackIndex,
    hasNextTrack,
    markTrackListened,
    playTrackSegment,
  ]);

  // Apply playbackRate & mute changes immediately
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
      audioRef.current.muted = isMuted;
    }
  }, [playbackRate, isMuted]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    const cache = blobCacheRef.current;
    return () => {
      audioRef.current?.pause();
      sampleAudioRef.current?.pause();
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const handleTogglePlay = () => {
    const audio = audioRef.current;
    if (isPlaying && audio) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    if (audio && audio.src && !errorMessage && audio.currentTime > 0 && audio.currentTime < (audio.duration || Infinity)) {
      audio.play().then(() => setIsPlaying(true)).catch(() => {
        playTrackSegment(currentTrack, currentSegmentIndex);
      });
      return;
    }
    playTrackSegment(currentTrack, currentSegmentIndex);
  };

  const handleSelectTrack = (track: Track, startPlaying = true) => {
    setCurrentTrackId(track.id);
    setCurrentSegmentIndex(0);
    setCurrentTime(0);
    setDuration(0);
    setErrorMessage(null);
    if (startPlaying) {
      playTrackSegment(track, 0);
    } else if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      setIsPlaying(false);
    }
  };

  const handlePrevTrack = () => {
    if (!hasPrevTrack) return;
    handleSelectTrack(ALL_TRACKS[currentTrackIndex - 1], true);
  };

  const handleNextTrack = () => {
    if (!hasNextTrack) return;
    handleSelectTrack(ALL_TRACKS[currentTrackIndex + 1], true);
  };

  const handleSeek = (seconds: number) => {
    if (audioRef.current && Number.isFinite(seconds)) {
      audioRef.current.currentTime = seconds;
      setCurrentTime(seconds);
    }
  };

  const handleSpeakSample = async (text: string, key: string) => {
    if (audioRef.current && isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
    if (sampleAudioRef.current) {
      sampleAudioRef.current.pause();
    }

    setActiveSampleKey(key);
    try {
      const url = await fetchSegmentAudioUrl(text);
      const sampleAudio = new Audio(url);
      sampleAudio.playbackRate = playbackRate;
      sampleAudio.muted = isMuted;
      sampleAudioRef.current = sampleAudio;
      sampleAudio.onended = () => setActiveSampleKey(null);
      sampleAudio.onerror = () => setActiveSampleKey(null);
      await sampleAudio.play();
    } catch (err) {
      setActiveSampleKey(null);
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذر تشغيل النموذج الصوتي.'
      );
    }
  };

  const handleDownloadTrackMp3 = async () => {
    if (isDownloadingTrack) return;
    setIsDownloadingTrack(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/tts/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          segments: currentTrack.narrationSegments,
          title: currentTrack.title,
          format: 'mp3',
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'تعذر تجهيز ملف المسار الصوتي.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${currentTrack.id}-${currentTrack.title.replace(/\s+/g, '-')}.mp3`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذر تحميل المسار الصوتي.'
      );
    } finally {
      setIsDownloadingTrack(false);
    }
  };

  const triggerFullBookFileDownload = useCallback((jobId: string) => {
    const link = document.createElement('a');
    link.href = `/api/tts/full-book/download/${jobId}`;
    link.download = 'شذرات-من-تاريخ-وتراث-المقل-والحجير-كامل.mp3';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, []);

  const handleStartFullBookMp3 = async () => {
    if (isStartingFullBook || fullBookJob?.status === 'processing') return;
    if (fullBookJob?.status === 'ready') {
      triggerFullBookFileDownload(fullBookJob.jobId);
      return;
    }

    setIsStartingFullBook(true);
    setErrorMessage(null);
    try {
      const payload = ALL_TRACKS.map((t) => ({
        id: t.id,
        title: t.title,
        segments: t.narrationSegments,
      }));
      const res = await fetch('/api/tts/full-book/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracks: payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر بدء تجهيز الكتاب الصوتي الكامل.');
      }
      setFullBookJob(data);
      if (data.status === 'ready') {
        autoTriggeredDownloadRef.current = data.jobId;
        triggerFullBookFileDownload(data.jobId);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذر بدء تجهيز الكتاب الصوتي الكامل.'
      );
    } finally {
      setIsStartingFullBook(false);
    }
  };

  useEffect(() => {
    if (!fullBookJob || fullBookJob.status !== 'processing') return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/tts/full-book/status/${fullBookJob.jobId}`);
        if (!res.ok) return;
        const data = await res.json();
        setFullBookJob(data);
        if (data.status === 'ready' && autoTriggeredDownloadRef.current !== data.jobId) {
          autoTriggeredDownloadRef.current = data.jobId;
          triggerFullBookFileDownload(data.jobId);
        }
      } catch {
        // ignore transient poll error
      }
    }, 1200);

    return () => window.clearInterval(timer);
  }, [fullBookJob, triggerFullBookFileDownload]);

  const handleDownloadCachedMp3 = async () => {
    if (isDownloadingCached) return;
    setIsDownloadingCached(true);
    setErrorMessage(null);
    try {
      const payload = ALL_TRACKS.map((t) => ({
        id: t.id,
        title: t.title,
        segments: t.narrationSegments,
      }));
      const res = await fetch('/api/tts/cached-mp3', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracks: payload }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'تعذر تجهيز الأجزاء المحفوظة.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'شذرات-المقل-والحجير-الأجزاء-الجاهزة.mp3';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذر تنزيل الأجزاء الجاهزة.'
      );
    } finally {
      setIsDownloadingCached(false);
    }
  };

  // Filtered chapters & tracks for sidebar search
  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return CHAPTERS;
    return CHAPTERS.map((chap) => ({
      ...chap,
      tracks: chap.tracks.filter(
        (t) =>
          t.title.includes(q) ||
          t.subtitle.includes(q) ||
          t.narrationSegments.some((seg) => seg.includes(q))
      ),
    })).filter((chap) => chap.tracks.length > 0);
  }, [searchQuery]);

  // Related glossary terms for active track
  const relatedGlossary = useMemo(() => {
    const terms = currentTrack.highlightedTerms || [];
    if (terms.length === 0) return [];
    return SHAIGIYA_GLOSSARY.filter((entry) =>
      terms.some((term) => entry.term.includes(term) || term.includes(entry.term))
    );
  }, [currentTrack.highlightedTerms]);

  const listenedPercent = Math.round((listenedIds.length / ALL_TRACKS.length) * 100);

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917] pb-32">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#D6CEBE] bg-[#FBF9F5]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Wordmark & Emblem */}
          <button
            type="button"
            onClick={() => setActiveTab('audiobook')}
            className="flex items-center gap-3 text-right cursor-pointer shrink-0"
          >
            <BookEmblemSvg className="w-9 h-9" />
            <div>
              <span className="font-serif text-lg sm:text-xl font-bold text-[#1C1917] block leading-none">
                شَذَرات المَقَل والحِجِير
              </span>
              <span className="text-[11px] text-stone-500 mt-1 block">
                الكتاب الصوتي باللهجة الشايقية
              </span>
            </div>
          </button>

          {/* Zone 2: Navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm" aria-label="التنقل الرئيسي">
            {(
              [
                { id: 'audiobook', label: 'الكتاب الصوتي' },
                { id: 'glossary', label: 'قاموس اللهجة' },
                { id: 'studio', label: 'المُدقِّق الشايقي' },
                { id: 'rights', label: 'الحقوق والمصدر' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === item.id
                    ? 'border-[#9A3412] text-[#9A3412] font-semibold'
                    : 'border-transparent text-stone-600 hover:text-[#1C1917]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary CTA */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('audiobook');
              handleTogglePlay();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#1C1917] text-[#FBF9F5] text-xs sm:text-sm font-medium hover:bg-[#9A3412] transition-colors cursor-pointer shrink-0"
          >
            {isBuffering ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Headphones className="w-4 h-4" />
            )}
            <span>
              {isPlaying
                ? 'إيقاف الاستماع'
                : listenedIds.length > 0
                ? 'متابعة الاستماع'
                : 'ابدأ الاستماع'}
            </span>
          </button>
        </div>

        {/* Mobile Nav Strip */}
        <div className="md:hidden border-t border-[#EBE6DF] px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto text-xs">
          {(
            [
              { id: 'audiobook', label: 'الكتاب الصوتي' },
              { id: 'glossary', label: 'قاموس اللهجة' },
              { id: 'studio', label: 'المُدقِّق الشايقي' },
              { id: 'rights', label: 'الحقوق والمصدر' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-2 py-1 border-b-2 whitespace-nowrap cursor-pointer ${
                activeTab === item.id
                  ? 'border-[#9A3412] text-[#9A3412] font-semibold'
                  : 'border-transparent text-stone-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'audiobook' && (
          <>
            {/* Editorial Book Cover & Preserved Rights Hero */}
            <section className="border-b border-[#D6CEBE] bg-[#F3EFE6]/55">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 lg:py-9">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-8 space-y-3">
                    <p className="text-xs text-stone-500 tracking-wide">
                      نسخة صوتية مسموعة باللهجة السودانية الشايقية · صوت راوٍ شايقي واحد ·
                      ٢٧ مساراً · {listenedPercent}٪ منجز
                    </p>
                    <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[#1C1917] leading-tight">
                      {BOOK_RIGHTS.title}
                    </h1>
                    <p className="font-serif text-lg sm:text-xl text-[#9A3412]">
                      {BOOK_RIGHTS.subtitle} — تأليف الأستاذ {BOOK_RIGHTS.author}
                    </p>
                    <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-3xl">
                      تحرير: {BOOK_RIGHTS.editor} · الناشر: {BOOK_RIGHTS.publisher} (
                      {BOOK_RIGHTS.edition}) · ردمك:{' '}
                      <span dir="ltr" className="font-mono text-xs">
                        {BOOK_RIGHTS.isbn}
                      </span>{' '}
                      · خط: {BOOK_RIGHTS.calligrapher} · غلاف: {BOOK_RIGHTS.coverAndLayout} ·{' '}
                      <button
                        type="button"
                        onClick={() => setActiveTab('rights')}
                        className="text-[#9A3412] underline underline-offset-4 hover:text-[#7C2D12] cursor-pointer"
                      >
                        بيان حفظ الحقوق الكامل والكتاب الأصلي
                      </button>
                    </p>

                    {/* Full Book MP3 Download Action & Live Progress */}
                    <div className="pt-2 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleStartFullBookMp3}
                        disabled={isStartingFullBook || fullBookJob?.status === 'processing'}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#9A3412] text-[#FBF9F5] text-sm font-medium hover:bg-[#7C2D12] disabled:opacity-75 transition-colors cursor-pointer"
                      >
                        {isStartingFullBook || fullBookJob?.status === 'processing' ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>
                              جاري تجهيز الكتاب الكامل (MP3):{' '}
                              {fullBookJob
                                ? `${fullBookJob.completedSegments} / ${fullBookJob.totalSegments}`
                                : '...'}
                            </span>
                          </>
                        ) : (
                          <>
                            <Download className="w-4 h-4" />
                            <span>
                              {fullBookJob?.status === 'ready'
                                ? 'تنزيل الكتاب الصوتي كاملاً (MP3) الآن'
                                : 'تجهيز وتحميل الكتاب كاملاً (MP3)'}
                            </span>
                          </>
                        )}
                      </button>

                      {hasPart1Mp3 && fullBookJob?.status !== 'ready' && (
                        <a
                          href="/assets/shatharat-almaqal-walhijeer-part1.mp3"
                          download="شذرات-المقل-والحجير-الجزء-الأول.mp3"
                          className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#1C1917] bg-[#FBF9F5] text-[#1C1917] text-sm font-medium hover:bg-[#1C1917] hover:text-[#FBF9F5] transition-colors"
                        >
                          <Download className="w-4 h-4" />
                          <span>تحميل الأجزاء الجاهزة فوراً (MP3 · ١٠.٥ MB)</span>
                        </a>
                      )}

                      {fullBookJob?.status === 'processing' && (
                        <span className="text-xs text-stone-600">
                          الحالي: {fullBookJob.currentTrackTitle} (
                          {Math.round(
                            (fullBookJob.completedSegments /
                              Math.max(1, fullBookJob.totalSegments)) *
                              100
                          )}
                          ٪)
                        </span>
                      )}

                      {fullBookJob?.status === 'ready' && (
                        <a
                          href={`/api/tts/full-book/download/${fullBookJob.jobId}`}
                          download="شذرات-من-تاريخ-وتراث-المقل-والحجير-كامل.mp3"
                          className="text-xs text-[#14532D] font-medium underline underline-offset-4"
                        >
                          الملف جاهز ({(fullBookJob.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB) — اضغط هنا للتحميل المباشر
                        </a>
                      )}

                      {fullBookJob?.status === 'error' && (
                        <div className="w-full mt-2 border border-[#9A3412]/30 bg-[#FBF9F5] p-3 text-xs text-[#9A3412] flex flex-wrap items-center justify-between gap-3">
                          <span className="leading-relaxed">
                            {fullBookJob.error || 'تعذر تجهيز الملف الكامل.'}
                          </span>
                          <button
                            type="button"
                            onClick={handleDownloadCachedMp3}
                            disabled={isDownloadingCached}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1C1917] text-[#FBF9F5] hover:bg-[#9A3412] transition-colors cursor-pointer shrink-0"
                          >
                            {isDownloadingCached ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>جاري التجميع...</span>
                              </>
                            ) : (
                              <>
                                <Download className="w-3.5 h-3.5" />
                                <span>تنزيل الفصول المولَّدة حتى الآن (MP3)</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-4 flex justify-center lg:justify-end">
                    <ArchivalHeroIllustration />
                  </div>
                </div>
              </div>
            </section>

            {/* Asymmetric 30% Chapter Rail / 70% Synchronized Reading & Audio Stage */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Sidebar: Chapters & Tracks Explorer */}
                <aside className="lg:col-span-4 border border-[#D6CEBE] bg-[#FBF9F5] lg:sticky lg:top-20 max-h-[calc(100vh-11rem)] flex flex-col">
                  <div className="p-4 border-b border-[#EBE6DF]">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-serif text-xl font-bold text-[#1C1917]">
                        فهرس الفصول والمسارات
                      </h2>
                      <span className="text-xs text-stone-500">
                        {listenedIds.length} / {ALL_TRACKS.length}
                      </span>
                    </div>

                    <div className="relative">
                      <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="ابحث في الفصول والقصص..."
                        className="w-full pr-9 pl-3 py-2 bg-[#F3EFE6]/60 border border-[#D6CEBE] text-xs sm:text-sm text-[#1C1917] placeholder:text-stone-400 focus:outline-none focus:border-[#9A3412]"
                      />
                    </div>
                  </div>

                  <div className="overflow-y-auto divide-y divide-[#EBE6DF]">
                    {filteredChapters.length === 0 ? (
                      <div className="p-6 text-center text-sm text-stone-500">
                        لا توجد نتائج مطابقة للبحث.
                      </div>
                    ) : (
                      filteredChapters.map((chapter) => (
                        <div key={chapter.id} className="py-3">
                          <div className="px-4 pb-2">
                            <p className="text-[11px] text-[#9A3412] font-semibold">
                              {chapter.indexLabel} · {chapter.periodOrScope}
                            </p>
                            <h3 className="font-serif text-base font-bold text-[#1C1917]">
                              {chapter.title}
                            </h3>
                          </div>

                          <ul className="space-y-0.5">
                            {chapter.tracks.map((track) => {
                              const isActive = track.id === currentTrack.id;
                              const isListened = listenedIds.includes(track.id);

                              return (
                                <li key={track.id}>
                                  <button
                                    type="button"
                                    onClick={() => handleSelectTrack(track, true)}
                                    className={`w-full text-right px-4 py-2.5 flex items-start gap-3 transition-colors cursor-pointer ${
                                      isActive
                                        ? 'bg-[#F3EFE6] text-[#1C1917]'
                                        : 'hover:bg-[#F3EFE6]/50 text-stone-700'
                                    }`}
                                  >
                                    <span
                                      className={`font-serif text-sm font-bold pt-0.5 shrink-0 ${
                                        isActive ? 'text-[#9A3412]' : 'text-stone-400'
                                      }`}
                                    >
                                      {track.number}
                                    </span>

                                    <div className="min-w-0 flex-1">
                                      <p
                                        className={`text-sm leading-snug ${
                                          isActive ? 'font-bold text-[#1C1917]' : 'font-medium'
                                        }`}
                                      >
                                        {track.title}
                                      </p>
                                      <p className="text-[11px] text-stone-500 mt-0.5 truncate">
                                        {track.pageRange} · نحو {track.estimatedMinutes} د
                                        {track.hasPoetry ? ' · يتضمن شعراً' : ''}
                                        {cachedTrackIds.includes(track.id) ? ' · جاهز صوتياً' : ''}
                                      </p>
                                    </div>

                                    {isListened && (
                                      <CheckCircle2
                                        className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5"
                                        aria-label="مسموع"
                                      />
                                    )}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ))
                    )}
                  </div>
                </aside>

                {/* Main Reading & Listening Stage */}
                <article className="lg:col-span-8">
                  <div className="max-w-3xl">
                    {/* Track Metadata & Header */}
                    <div className="border-b border-[#D6CEBE] pb-6 mb-6">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 mb-2">
                        <span className="text-[#9A3412] font-semibold">
                          {currentChapter.indexLabel}
                        </span>
                        <span>·</span>
                        <span>المسار {currentTrack.number}</span>
                        <span>·</span>
                        <span>{currentTrack.pageRange}</span>
                        <span>·</span>
                        <span>قرابة {currentTrack.estimatedMinutes} دقائق</span>
                        <span>·</span>
                        <span>صوت الراوي الشايقي الواحد</span>
                      </div>

                      <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1C1917] leading-snug">
                        {currentTrack.title}
                      </h2>
                      <p className="mt-2 text-base text-stone-600 leading-relaxed">
                        {currentTrack.subtitle}
                      </p>

                      {/* Track Action Bar */}
                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleTogglePlay}
                          disabled={isBuffering}
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1C1917] text-[#FBF9F5] text-sm font-medium hover:bg-[#9A3412] disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          {isBuffering ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>جاري التجهيز بالصوت الشايقي...</span>
                            </>
                          ) : isPlaying ? (
                            <>
                              <Pause className="w-4 h-4" />
                              <span>إيقاف مؤقت</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-4 h-4" />
                              <span>استمع لهذا المسار</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={handleDownloadTrackMp3}
                          disabled={isDownloadingTrack}
                          className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#D6CEBE] bg-[#FBF9F5] text-stone-700 text-sm hover:border-[#1C1917] hover:text-[#1C1917] disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {isDownloadingTrack ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>جاري تجميع الصوت...</span>
                            </>
                          ) : (
                            <>
                              <Download className="w-4 h-4" />
                              <span>تنزيل المسار (MP3)</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleTrackListened(currentTrack.id)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 border text-sm transition-colors cursor-pointer ${
                            listenedIds.includes(currentTrack.id)
                              ? 'border-[#14532D]/40 bg-[#14532D]/5 text-[#14532D]'
                              : 'border-[#D6CEBE] text-stone-600 hover:text-[#1C1917]'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {listenedIds.includes(currentTrack.id)
                              ? 'تم الاستماع'
                              : 'تحديد كمسموع'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Synchronized Read-Along Shaigiya Narration Script */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between text-xs text-stone-500">
                        <span>النص المسموع المُصحَّح باللهجة السودانية الشايقية</span>
                        <span>اضغط على أي فقرة لبدء السماع منها مباشرة</span>
                      </div>

                      {currentTrack.narrationSegments.map((segment, idx) => {
                        const isActiveSeg = currentSegmentIndex === idx;
                        const isActivePlaying = isActiveSeg && (isPlaying || isBuffering);

                        return (
                          <button
                            key={`${currentTrack.id}-seg-${idx}`}
                            type="button"
                            onClick={() => playTrackSegment(currentTrack, idx)}
                            className={`w-full text-right block p-5 sm:p-6 border transition-all cursor-pointer ${
                              isActiveSeg
                                ? 'bg-[#F3EFE6]/90 border-[#9A3412]/50 shadow-xs'
                                : 'bg-[#FBF9F5] border-[#E5DEC9] hover:border-[#C5B9A5]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3 mb-2 text-xs">
                              <span
                                className={
                                  isActiveSeg ? 'text-[#9A3412] font-semibold' : 'text-stone-400'
                                }
                              >
                                الفقرة {idx + 1} من {currentTrack.narrationSegments.length}
                              </span>

                              <span
                                className={`inline-flex items-center gap-1 ${
                                  isActivePlaying ? 'text-[#9A3412]' : 'text-stone-400'
                                }`}
                              >
                                {isActiveSeg && isBuffering ? (
                                  <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>جاري التوليد...</span>
                                  </>
                                ) : isActivePlaying ? (
                                  <>
                                    <Volume2 className="w-3.5 h-3.5" />
                                    <span>قيد السماع الآن</span>
                                  </>
                                ) : (
                                  <>
                                    <Play className="w-3 h-3" />
                                    <span>اسمع من هنا</span>
                                  </>
                                )}
                              </span>
                            </div>

                            <p className="font-serif text-lg sm:text-xl leading-loose text-[#1C1917]">
                              {segment}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Margin Glossary Notes for this Track */}
                    {relatedGlossary.length > 0 && (
                      <div className="mt-8 border border-[#D6CEBE] bg-[#F3EFE6]/50 p-5">
                        <div className="flex items-center justify-between border-b border-[#DED6C6] pb-2.5 mb-3">
                          <h3 className="font-serif text-lg font-bold text-[#1C1917]">
                            حواشي ومفردات شايقية وردت في هذا المسار
                          </h3>
                          <button
                            type="button"
                            onClick={() => setActiveTab('glossary')}
                            className="text-xs text-[#9A3412] hover:underline underline-offset-4 cursor-pointer"
                          >
                            القاموس الكامل
                          </button>
                        </div>
                        <dl className="space-y-3 text-sm">
                          {relatedGlossary.map((item) => (
                            <div key={item.term}>
                              <dt className="font-bold text-[#1C1917] inline">{item.term}: </dt>
                              <dd className="text-stone-700 inline leading-relaxed">
                                {item.meaning}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    )}

                    {/* Track Stepper Footer */}
                    <div className="mt-8 pt-6 border-t border-[#D6CEBE] flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={handlePrevTrack}
                        disabled={!hasPrevTrack}
                        className="inline-flex items-center gap-2 text-sm text-stone-700 hover:text-[#9A3412] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                        <span>
                          {hasPrevTrack
                            ? `السابق: ${ALL_TRACKS[currentTrackIndex - 1].title}`
                            : 'بداية الكتاب'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleNextTrack}
                        disabled={!hasNextTrack}
                        className="inline-flex items-center gap-2 text-sm font-medium text-[#9A3412] hover:text-[#7C2D12] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <span>
                          {hasNextTrack
                            ? `التالي: ${ALL_TRACKS[currentTrackIndex + 1].title}`
                            : 'نهاية الكتاب'}
                        </span>
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Permanent Preserved Rights Colophon */}
                    <div className="mt-10 border-t border-[#EBE6DF] pt-5 flex items-start gap-3 text-xs text-stone-500 leading-relaxed">
                      <ShieldCheck className="w-4 h-4 text-[#9A3412] shrink-0 mt-0.5" />
                      <p>
                        جميع الحقوق الأدبية والفكرية محفوظة للمؤلف{' '}
                        <strong className="text-stone-700">{BOOK_RIGHTS.author}</strong> وللناشر{' '}
                        <strong className="text-stone-700">{BOOK_RIGHTS.publisher}</strong> (
                        {BOOK_RIGHTS.edition} · إيداع {BOOK_RIGHTS.depositNumber}). لتحرير
                        ومعاينة المرجع الأصلي انتقل إلى قسم{' '}
                        <button
                          type="button"
                          onClick={() => setActiveTab('rights')}
                          className="text-[#9A3412] underline underline-offset-4 cursor-pointer"
                        >
                          الحقوق والمصدر
                        </button>
                        .
                      </p>
                    </div>
                  </div>
                </article>
              </div>
            </section>
          </>
        )}

        {activeTab === 'glossary' && (
          <GlossaryView
            onSpeakSample={handleSpeakSample}
            activeSpeakingKey={activeSampleKey}
          />
        )}

        {activeTab === 'studio' && (
          <DialectStudioView
            onSpeakSample={handleSpeakSample}
            activeSpeakingKey={activeSampleKey}
          />
        )}

        {activeTab === 'rights' && (
          <RightsAndSourceView
            onListenRightsTrack={() => {
              setActiveTab('audiobook');
              handleSelectTrack(ALL_TRACKS[0], true);
            }}
          />
        )}
      </main>

      {/* Persistent Bottom Player Dock */}
      <AudioPlayerBar
        currentTrack={currentTrack}
        currentSegmentIndex={currentSegmentIndex}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        duration={duration}
        playbackRate={playbackRate}
        autoAdvance={autoAdvance}
        isMuted={isMuted}
        errorMessage={errorMessage}
        hasPrevTrack={hasPrevTrack}
        hasNextTrack={hasNextTrack}
        onTogglePlay={handleTogglePlay}
        onPrevTrack={handlePrevTrack}
        onNextTrack={handleNextTrack}
        onSeek={handleSeek}
        onChangeRate={setPlaybackRate}
        onToggleAutoAdvance={() => setAutoAdvance((v) => !v)}
        onToggleMute={() => setIsMuted((m) => !m)}
        onRetry={() => playTrackSegment(currentTrack, currentSegmentIndex)}
      />
    </div>
  );
}

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Linking, Platform, useColorScheme, useWindowDimensions } from 'react-native';
import {
  extractStationIdFromUrl,
  fetchStationById,
  lastStation,
  loadFavorites,
  loadFootprint,
  loadPrefs,
  markBroken,
  pushRecent,
  resolveAim,
  savePrefs,
  setFavorite,
  shuffleStation,
  tuneAtLocation,
  type CountryChoice,
} from './radio';
import { createTranslator, detectLocale, moodName, type TFunc } from './i18n';
import { useAudio } from './useAudio';
import { getTheme, type Palette } from './theme';
import type { Footprint, MoodPreset, Station } from './types';

export type BookTab = 'favorites' | 'history' | 'countries';
export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'reconnecting' | 'failed';

const AIM_ATTEMPT_LIMIT = 5;
const BACK_STACK_LIMIT = 30;
const RECONNECT_DELAYS_MS = [1500, 3000, 5000] as const;
const EMPTY_FOOTPRINT: Footprint = { latest: null, countryCount: 0, stationCount: 0, countries: [], recent: [] };

export type ToastAction = '' | 'retune' | 'filters' | 'undo' | 'nearby';

export interface ToastState {
  text: string;
  action: ToastAction;
  undoStation?: Station;
  rev: number;
}

export interface RadioContextValue {
  // Environment
  theme: Palette;
  uiTheme: Palette;
  isZh: boolean;
  t: TFunc;
  wide: boolean;
  reducedMotion: boolean;
  utcOffset: number;
  // Navigation / sheets
  libraryOpen: boolean;
  openLibrary: () => void;
  openCountries: () => void;
  closeLibrary: () => void;
  bookTab: BookTab;
  setBookTab: (tab: BookTab) => void;
  goRadioAndTune: () => void;
  // Settings modal
  settingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;
  // Prefs
  tuningStatic: boolean;
  globeTheme: string;
  curatedMode: boolean;
  mood: MoodPreset;
  filterSummary: string;
  selectMood: (mood: MoodPreset) => void;
  selectTheme: (key: string) => void;
  toggleTuningStatic: () => void;
  toggleCuratedMode: () => void;
  // Sleep timer
  sleepEndsAt: number | null;
  sleepPresetMinutes: number | null;
  setSleepTimer: (minutes: number | null) => void;
  // Player state
  current: Station | null;
  confirmedId: string;
  wantPlay: boolean;
  status: PlaybackStatus;
  errorCode: string;
  errorHint: string;
  statusLabel: string;
  lampColor: 'brand' | 'amber' | 'lampIdle';
  playing: boolean;
  buffering: boolean;
  scanning: boolean;
  connecting: boolean;
  tuning: boolean;
  showStation: boolean;
  failedPlayer: boolean;
  listStatus: string;
  shuffleLocked: boolean;
  favoriteDisabled: boolean;
  isFav: boolean;
  relaxedGenre: boolean;
  tuningHint: string;
  aimMode: boolean;
  countryEmpty: boolean;
  canSearchNearby: boolean;
  globeSearching: boolean;
  globeAiming: boolean;
  globeDragged: boolean;
  radioVisible: boolean;
  // Volume
  volume: number;
  muted: boolean;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  // Library
  favorites: Station[];
  favoritesLoaded: boolean;
  favoritesError: boolean;
  savingFavorite: boolean;
  footprint: Footprint;
  historyCountry: string;
  showCountries: boolean;
  toggleCountries: () => void;
  filterHistory: (cc: string) => void;
  reloadFavorites: () => void;
  // Toast
  toast: ToastState | null;
  showToast: (text: string, action?: ToastAction, undoStation?: Station) => void;
  tapToast: () => void;
  clearToast: () => void;
  // Actions
  tune: () => void;
  canGoBack: boolean;
  playPrevious: () => void;
  playStation: (s: Station) => void;
  togglePlay: () => void;
  transport: () => void;
  retry: () => void;
  toggleFav: () => void;
  removeFav: (s: Station) => void;
  searchNearby: () => void;
  cancelAim: () => void;
  beginGlobeAim: () => void;
  settleGlobeAim: (lat: number, lon: number) => void;
  aimCountry: (country: CountryChoice) => void;
  cancelGlobeAim: () => void;
}

const RadioContext = createContext<RadioContextValue | null>(null);
const SleepCountdownContext = createContext<number>(0);

export function useSleepCountdown(): number {
  return useContext(SleepCountdownContext);
}

function SleepCountdownProvider({
  sleepEndsAt,
  onExpire,
  onFadeFactor,
  children,
}: {
  sleepEndsAt: number | null;
  onExpire: () => void;
  onFadeFactor: (factor: number) => void;
  children: React.ReactNode;
}) {
  const [remainingMs, setRemainingMs] = useState(0);
  const lastFadeRef = useRef(1);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;
  const onFadeFactorRef = useRef(onFadeFactor);
  onFadeFactorRef.current = onFadeFactor;

  useEffect(() => {
    if (sleepEndsAt === null) {
      setRemainingMs(0);
      if (lastFadeRef.current !== 1) {
        lastFadeRef.current = 1;
        onFadeFactorRef.current(1);
      }
      return;
    }
    const tick = () => {
      const rem = sleepEndsAt - Date.now();
      if (rem <= 0) {
        setRemainingMs(0);
        if (lastFadeRef.current !== 1) {
          lastFadeRef.current = 1;
          onFadeFactorRef.current(1);
        }
        onExpireRef.current();
      } else {
        setRemainingMs(rem);
        const factor = rem <= 15_000 ? Math.max(0, rem / 15_000) : 1;
        if (factor !== lastFadeRef.current) {
          lastFadeRef.current = factor;
          onFadeFactorRef.current(factor);
        }
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [sleepEndsAt]);

  return <SleepCountdownContext.Provider value={remainingMs}>{children}</SleepCountdownContext.Provider>;
}

export function useRadio(): RadioContextValue {
  const ctx = useContext(RadioContext);
  if (!ctx) throw new Error('useRadio must be used inside RadioProvider');
  return ctx;
}

export function RadioProvider({ children }: { children: React.ReactNode }) {
  const { width, height } = useWindowDimensions();
  const wide = width >= 840 && height >= 500;
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const isZh = useMemo(() => detectLocale() === 'zh', []);
  const t = useMemo(() => createTranslator(isZh), [isZh]);
  const utcOffset = useMemo(() => -new Date().getTimezoneOffset(), []);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [appActive, setAppActive] = useState(true);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReducedMotion).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setAppActive(state === 'active');
    });
    return () => sub.remove();
  }, []);

  // Navigation & UI
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [bookTab, setBookTab] = useState<BookTab>('favorites');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showCountries, setShowCountries] = useState(false);
  const [historyCountry, setHistoryCountry] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);

  // Prefs (theme is currently locked to Soyuz IMP; multi-theme switching will be supported in the future)
  const [tuningStatic, setTuningStatic] = useState(true);
  const [globeTheme] = useState<string>('soyuz');
  const theme = useMemo(() => getTheme(globeTheme, scheme), [globeTheme, scheme]);
  const uiTheme = useMemo(() => getTheme('jewel', scheme), [scheme]);
  const [curatedMode, setCuratedMode] = useState(true);
  const [mood, setMood] = useState<MoodPreset>('');
  const [sleepEndsAt, setSleepEndsAt] = useState<number | null>(null);
  const [sleepPresetMinutes, setSleepPresetMinutes] = useState<number | null>(null);
  const [sleepFadeFactor, setSleepFadeFactor] = useState(1);

  // Library data
  const [favorites, setFavorites] = useState<Station[]>([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [favoritesError, setFavoritesError] = useState(false);
  const [savingFavorite, setSavingFavorite] = useState(false);
  const [footprint, setFootprint] = useState<Footprint>(EMPTY_FOOTPRINT);

  // Playback & tuning state
  const [current, setCurrent] = useState<Station | null>(null);
  const [backStack, setBackStack] = useState<Station[]>([]);
  const [searchRev, setSearchRev] = useState(0);
  const [confirmedId, setConfirmedId] = useState('');
  const [heard, setHeard] = useState(false);
  const [wantPlay, setWantPlay] = useState(false);
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [errorCode, setErrorCode] = useState('');
  const [mediaRev, setMediaRev] = useState(0);
  const [triedFallback, setTriedFallback] = useState(false);
  const [reconnectTry, setReconnectTry] = useState(0);
  const [tuning, setTuning] = useState(false);
  const [dialRev, setDialRev] = useState(0);
  const [autoPending, setAutoPending] = useState(false);
  const [autoLeft, setAutoLeft] = useState(2);
  const [namedPlayback, setNamedPlayback] = useState(false);
  const [relaxedGenre, setRelaxedGenre] = useState(false);
  const [staticTimedOut, setStaticTimedOut] = useState(false);
  const [staticRev, setStaticRev] = useState(0);
  const [volume, setVolumeState] = useState(85);
  const [muted, setMuted] = useState(false);

  // Globe aim state
  const [globeAiming, setGlobeAiming] = useState(false);
  const [globeDragged, setGlobeDragged] = useState(false);
  const [aimMode, setAimMode] = useState(false);
  const [aimLat, setAimLat] = useState(0);
  const [aimLon, setAimLon] = useState(0);
  const [aimOriginCc, setAimOriginCc] = useState('');
  const [aimOriginLabel, setAimOriginLabel] = useState('');
  const [aimEmpty, setAimEmpty] = useState(false);
  const [aimNearby, setAimNearby] = useState(false);
  const [aimAttempt, setAimAttempt] = useState(1);

  const attemptedRef = useRef<string[]>([]);
  const dialRevRef = useRef(0);
  const toastRevRef = useRef(0);
  const currentRef = useRef<Station | null>(null);
  currentRef.current = current;
  const confirmedIdRef = useRef('');
  confirmedIdRef.current = confirmedId;
  const heardRef = useRef(false);
  heardRef.current = heard;
  const statusRef = useRef<PlaybackStatus>('idle');
  statusRef.current = status;
  const wantPlayRef = useRef(false);
  wantPlayRef.current = wantPlay;
  const triedFallbackRef = useRef(false);
  triedFallbackRef.current = triedFallback;
  const tuningRef = useRef(false);
  tuningRef.current = tuning;
  const autoPendingRef = useRef(false);
  autoPendingRef.current = autoPending;
  const autoLeftRef = useRef(2);
  autoLeftRef.current = autoLeft;
  const aimModeRef = useRef(false);
  aimModeRef.current = aimMode;
  const aimNearbyRef = useRef(false);
  aimNearbyRef.current = aimNearby;
  const aimAttemptRef = useRef(1);
  aimAttemptRef.current = aimAttempt;
  const aimLatRef = useRef(0);
  aimLatRef.current = aimLat;
  const aimLonRef = useRef(0);
  aimLonRef.current = aimLon;
  const aimOriginCcRef = useRef('');
  aimOriginCcRef.current = aimOriginCc;
  const aimOriginLabelRef = useRef('');
  aimOriginLabelRef.current = aimOriginLabel;
  const tuningStaticRef = useRef(tuningStatic);
  tuningStaticRef.current = tuningStatic;
  const globeThemeRef = useRef(globeTheme);
  globeThemeRef.current = globeTheme;
  const curatedModeRef = useRef(curatedMode);
  curatedModeRef.current = curatedMode;
  const moodRef = useRef<MoodPreset>(mood);
  moodRef.current = mood;
  const namedPlaybackRef = useRef(namedPlayback);
  namedPlaybackRef.current = namedPlayback;
  const globeAimingRef = useRef(globeAiming);
  globeAimingRef.current = globeAiming;
  const reconnectTryRef = useRef(0);
  reconnectTryRef.current = reconnectTry;
  const mediaRevRef = useRef(0);
  mediaRevRef.current = mediaRev;
  const abortRef = useRef<AbortController | null>(null);

  const abortActiveRequest = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortActiveRequest();
    };
  }, [abortActiveRequest]);

  const showToast = useCallback((text: string, action: ToastAction = '', undoStation?: Station) => {
    toastRevRef.current += 1;
    setToast({ text, action, undoStation, rev: toastRevRef.current });
  }, []);

  const clearToast = useCallback(() => {
    setToast(null);
  }, []);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const ms = toast.action ? 8000 : 2600;
    const timer = setTimeout(() => {
      setToast((prev) => (prev && prev.rev === toast.rev ? null : prev));
    }, ms);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshFootprint = useCallback(
    async (filter = historyCountry) => {
      try {
        const fp = await loadFootprint(isZh, utcOffset, filter);
        setFootprint(fp);
      } catch {
        // ignore read error
      }
    },
    [isZh, utcOffset, historyCountry],
  );

  const reloadFavorites = useCallback(() => {
    setFavoritesError(false);
    loadFavorites(isZh)
      .then((list) => {
        setFavorites(list);
        setFavoritesLoaded(true);
      })
      .catch(() => {
        setFavoritesError(true);
        setFavoritesLoaded(true);
      });
  }, [isZh]);

  // Initial load: prefs, favorites, footprint, and restore last listened station.
  useEffect(() => {
    let alive = true;
    loadPrefs().then((p) => {
      if (!alive) return;
      setTuningStatic(p.tuningStatic);
      setCuratedMode(p.curatedMode);
      setMood(p.mood);
    });
    reloadFavorites();
    loadFootprint(isZh, utcOffset, '').then((fp) => {
      if (!alive) return;
      setFootprint(fp);
      const heardBefore = fp.recent.slice(0, BACK_STACK_LIMIT).map((row) => row.station).reverse();
      setBackStack((stack) => [...heardBefore.filter((h) => !stack.some((s) => s.id === h.id)), ...stack]);
    }).catch(() => undefined);

    lastStation(isZh).then((station) => {
      if (!alive || !station || currentRef.current || tuningRef.current) return;
      setCurrent(station);
      setConfirmedId(station.id);
      setWantPlay(false);
      setStatus('idle');
    }).catch(() => undefined);

    return () => {
      alive = false;
    };
  }, [isZh, utcOffset, reloadFavorites]);

  // Derived states
  const currentId = current?.id ?? '';
  const hasCurrent = currentId !== '';
  const playing = wantPlay && status === 'playing';
  const buffering = wantPlay && status === 'loading' && !tuning;
  const showStation = hasCurrent && confirmedId === currentId && !tuning && !autoPending;
  const scanning =
    tuning || autoPending || (!showStation && wantPlay && (status === 'loading' || status === 'reconnecting'));
  // A station was picked and its stream is starting; nothing has been heard yet.
  const connecting = scanning && !tuning && !autoPending;
  const failedPlayer = status === 'failed' && !autoPending && !tuning;
  const shuffleLocked = tuning || (autoPending && !aimMode);
  const favoriteDisabled = !showStation || savingFavorite;
  const isFav = showStation && favorites.some((f) => f.id === currentId);
  const radioVisible = appActive && !settingsOpen && !libraryOpen;
  const globeSearching = (tuning || autoPending) && !aimMode;
  // With a station still on, an empty country is reported by toast and the station stays in place.
  const countryEmpty = aimEmpty && !hasCurrent;
  const canSearchNearby = countryEmpty || (aimMode && scanning && !aimNearby && aimAttempt >= 2);
  const backTargets = useMemo(() => backStack.filter((s) => s.id !== currentId), [backStack, currentId]);
  const canGoBack = backTargets.length > 0;
  const curStream = current
    ? triedFallback && current.fallback
      ? current.fallback
      : current.stream
    : '';
  const playStatic = tuningStatic && (scanning || buffering) && !staticTimedOut && !muted && radioVisible;

  const reconnectingActive = wantPlay && (status === 'reconnecting' || (status === 'loading' && reconnectTry > 0));

  const lampColor: 'brand' | 'amber' | 'lampIdle' =
    playing && !tuning ? 'brand' : tuning || buffering || reconnectingActive ? 'amber' : 'lampIdle';

  const statusLabel =
    tuning || autoPending
      ? t('status-tuning')
      : !hasCurrent
      ? t('status-standby')
      : reconnectingActive
      ? t('status-reconnecting')
      : status === 'loading'
      ? t('status-buffering')
      : status === 'failed'
      ? t('status-off-air')
      : !wantPlay
      ? t('status-paused')
      : t('status-on-air');

  const listStatus =
    tuning || autoPending
      ? ''
      : playing
      ? t('row-playing')
      : !namedPlayback
      ? ''
      : failedPlayer
      ? t('row-failed')
      : buffering || reconnectingActive
      ? t('row-connecting')
      : '';

  const errorHint =
    errorCode === 'network'
      ? t('error-network')
      : errorCode === 'decode'
      ? t('error-decode')
      : errorCode === 'src-not-supported'
      ? t('error-src')
      : errorCode === 'not-allowed'
      ? t('error-blocked')
      : t('error-other');

  const filterSummary = useMemo(() => (mood ? moodName(t, mood) : ''), [mood, t]);

  const tuningHint =
    connecting
      ? t('connecting-stream')
      : countryEmpty
      ? t('country-empty', { country: aimOriginLabel })
      : !aimMode
      ? t('tuning-sub')
      : aimNearby
      ? t('tuning-nearby', { country: aimOriginLabel, count: String(aimAttempt) })
      : t('tuning-country', { country: aimOriginLabel, attempt: String(aimAttempt), count: String(AIM_ATTEMPT_LIMIT) });

  const handleSleepExpire = useCallback(() => {
    setSleepEndsAt(null);
    setSleepPresetMinutes(null);
    setSleepFadeFactor(1);
    setWantPlay(false);
    setStatus('paused');
    setReconnectTry(0);
    setTuning(false);
    setAutoPending(false);
  }, []);

  const setSleepTimer = useCallback((minutes: number | null) => {
    if (minutes === null || minutes <= 0) {
      setSleepEndsAt(null);
      setSleepPresetMinutes(null);
      setSleepFadeFactor(1);
    } else {
      setSleepEndsAt(Date.now() + minutes * 60_000);
      setSleepPresetMinutes(minutes);
      setSleepFadeFactor(1);
    }
  }, []);

  const effectiveVolume = sleepEndsAt !== null ? Math.round(volume * sleepFadeFactor) : volume;

  // Static sound timeout (2.8s)
  useEffect(() => {
    if (!playStatic) return;
    const timer = setTimeout(() => setStaticTimedOut(true), 2800);
    return () => clearTimeout(timer);
  }, [playStatic, staticRev]);

  // Unified stream startup timeout: 6s for auto-shuffled/aimed picks, 8s for manual picks.
  // Always goes through playbackFailed so cur.fallback is tried before consuming retry budget.
  useEffect(() => {
    if (!wantPlay || status !== 'loading' || tuning || autoPending) return;
    const rev = mediaRev;
    const timeoutMs = namedPlayback ? 8000 : 6000;
    const timer = setTimeout(() => {
      if (
        wantPlayRef.current &&
        statusRef.current === 'loading' &&
        mediaRevRef.current === rev &&
        !tuningRef.current &&
        !autoPendingRef.current
      ) {
        playbackFailedRef.current(rev, 'network');
      }
    }, timeoutMs);
    return () => clearTimeout(timer);
  }, [wantPlay, status, mediaRev, tuning, autoPending, namedPlayback]);

  // Reconnect backoff timer (1.5s -> 3s -> 5s), then transitions to 'loading' so the
  // startup timeout and fallback handling apply normally to each reconnect attempt.
  useEffect(() => {
    if (status !== 'reconnecting' || !wantPlay) return;
    const attemptIndex = reconnectTryRef.current;
    const delay = RECONNECT_DELAYS_MS[attemptIndex] ?? 5000;
    const timer = setTimeout(() => {
      if (statusRef.current !== 'reconnecting' || !wantPlayRef.current) return;
      if (reconnectTryRef.current >= RECONNECT_DELAYS_MS.length) {
        const cur = currentRef.current;
        if (cur && !triedFallbackRef.current && cur.fallback && cur.fallback !== cur.stream) {
          setTriedFallback(true);
          setReconnectTry(0);
          setStatus('loading');
          setMediaRev((n) => n + 1);
        } else {
          replacementOrStopRef.current('network');
        }
      } else {
        setReconnectTry((n) => n + 1);
        setStatus('loading');
        setMediaRev((n) => n + 1);
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [status, wantPlay, reconnectTry]);

  // Search deadline (30s)
  useEffect(() => {
    if (!scanning) return;
    const timer = setTimeout(() => {
      cancelAim();
      showToast(t('search-timeout'), 'retune');
    }, 30000);
    return () => clearTimeout(timer);
  }, [scanning, searchRev]);

  const clearAim = useCallback(() => {
    setAimEmpty(false);
    setAimNearby(false);
    setAimMode(false);
    setAimOriginCc('');
    setAimOriginLabel('');
    setAimAttempt(1);
    setToast((prev) => (prev?.action === 'nearby' ? null : prev));
  }, []);

  const beginPlayback = useCallback(() => {
    setTuning(false);
    setAutoPending(false);
    setWantPlay(true);
    setStatus('loading');
    setErrorCode('');
    setTriedFallback(false);
    setReconnectTry(0);
    setMediaRev((n) => n + 1);
  }, []);

  const startStation = useCallback(
    (s: Station, prior: string[]) => {
      attemptedRef.current = [...prior, s.id];
      const left = currentRef.current;
      if (left && left.id !== s.id && confirmedIdRef.current === left.id) {
        setBackStack((stack) => [...stack.filter((x) => x.id !== left.id), left].slice(-BACK_STACK_LIMIT));
      }
      setConfirmedId('');
      setCurrent(s);
      setHeard(false);
      beginPlayback();
    },
    [beginPlayback],
  );

  const abandonAimCandidate = useCallback(() => {
    setAutoPending(false);
    if (currentRef.current && !heardRef.current && confirmedIdRef.current !== currentRef.current.id) {
      setCurrent(null);
      setMediaRev((n) => n + 1);
      setWantPlay(false);
      setErrorCode('');
      setStatus('idle');
    } else if (statusRef.current === 'failed') {
      setWantPlay(false);
    }
  }, []);

  const pausePlayback = useCallback(() => {
    setWantPlay(false);
    setStatus('paused');
    setReconnectTry(0);
    setTuning(false);
    setAutoPending(false);
  }, []);

  const failedSweep = useCallback(
    (note: string, isAim: boolean, isNearby: boolean, attempt: number, originLabel: string) => {
      if (isAim && !isNearby && note === 'empty') {
        const cur = currentRef.current;
        const stationKept = !!cur && confirmedIdRef.current === cur.id;
        abandonAimCandidate();
        // Leave aim mode so the kept station owns the screen, globe and controls again.
        // The aim origin stays set for searchNearby.
        setAimMode(false);
        setAimEmpty(true);
        if (stationKept) showToast(t('country-empty', { country: originLabel }), 'nearby');
      } else if (isAim && !isNearby) {
        setAutoPending(true);
      } else {
        if (statusRef.current === 'failed') {
          setWantPlay(false);
          setAutoLeft(0);
        }
        if (isNearby) {
          showToast(
            note === 'offline'
              ? t('toast-aim-offline', { country: originLabel, count: String(attempt) })
              : t('toast-aim-empty', { country: originLabel, count: String(attempt) }),
            'retune',
          );
        } else if (note === 'offline') {
          showToast(t('toast-network'), 'retune');
        } else {
          showToast(t('toast-empty'), 'filters');
        }
      }
    },
    [abandonAimCandidate, showToast, t],
  );

  const runShuffleSweep = useCallback(
    async (exclude: string[]) => {
      abortActiveRequest();
      const controller = new AbortController();
      abortRef.current = controller;
      clearToast();
      clearAim();
      setGlobeAiming(false);
      setStaticTimedOut(false);
      setStaticRev((n) => n + 1);
      setTuning(true);
      const rev = ++dialRevRef.current;
      setDialRev(rev);
      const pick = await shuffleStation(rev, [], 'all', exclude, isZh, undefined, {
        curatedMode: curatedModeRef.current,
        mood: moodRef.current,
        signal: controller.signal,
      });
      if (abortRef.current === controller) abortRef.current = null;
      if (dialRevRef.current !== rev || controller.signal.aborted) return;
      setTuning(false);
      if (pick.station) {
        startStation(pick.station, attemptedRef.current);
        const relaxed = pick.note === 'relaxed';
        setRelaxedGenre(relaxed);
        if (relaxed) showToast(t('toast-relaxed'));
      } else {
        failedSweep(pick.note, false, false, 1, '');
      }
    },
    [abortActiveRequest, clearToast, clearAim, isZh, startStation, showToast, t, failedSweep],
  );

  const runAimSweep = useCallback(
    async (lat: number, lon: number, cc: string, label: string, nearby: boolean, attempt: number, exclude: string[]) => {
      abortActiveRequest();
      const controller = new AbortController();
      abortRef.current = controller;
      setStaticTimedOut(false);
      setStaticRev((n) => n + 1);
      setTuning(true);
      const rev = ++dialRevRef.current;
      setDialRev(rev);
      const pick = await tuneAtLocation(rev, lat, lon, cc, nearby, exclude, isZh, undefined, controller.signal);
      if (abortRef.current === controller) abortRef.current = null;
      if (dialRevRef.current !== rev || controller.signal.aborted) return;
      setTuning(false);
      if (pick.station) {
        startStation(pick.station, attemptedRef.current);
        setRelaxedGenre(false);
        if (nearby && pick.station.country && pick.station.country !== label) {
          showToast(t('toast-nearby', { from: label, count: String(attempt), to: pick.station.country }));
        }
      } else {
        failedSweep(pick.note, true, nearby, attempt, label);
      }
    },
    [abortActiveRequest, isZh, startStation, showToast, t, failedSweep],
  );

  const startShuffle = useCallback(() => {
    setSearchRev((n) => n + 1);
    setNamedPlayback(false);
    setAutoPending(false);
    setAutoLeft(2);
    attemptedRef.current = [];
    const curId = currentRef.current?.id;
    runShuffleSweep(curId ? [curId] : []);
  }, [runShuffleSweep]);

  const tune = useCallback(() => {
    if (!shuffleLocked) startShuffle();
  }, [shuffleLocked, startShuffle]);

  const replacementOrStop = useCallback(
    (code: string) => {
      setStatus('failed');
      setErrorCode(code);
      setReconnectTry(0);
      const cur = currentRef.current;
      if (cur && code !== 'not-allowed') {
        markBroken(cur.id, code).catch(() => undefined);
      }
      if ((autoLeftRef.current > 0 || (aimModeRef.current && !aimNearbyRef.current)) && !tuningRef.current && !globeAimingRef.current) {
        setAutoPending(true);
      } else {
        setWantPlay(false);
      }
    },
    [],
  );

  const replacementOrStopRef = useRef(replacementOrStop);
  replacementOrStopRef.current = replacementOrStop;

  const playbackFailed = useCallback(
    (attempt: number, code: string) => {
      if (attempt !== mediaRevRef.current || !wantPlayRef.current || statusRef.current === 'failed') return;
      if (code === 'not-allowed') {
        setStatus('failed');
        setErrorCode(code);
        setReconnectTry(0);
        setWantPlay(false);
        return;
      }
      const cur = currentRef.current;
      if (cur && !triedFallbackRef.current && cur.fallback && cur.fallback !== cur.stream) {
        setTriedFallback(true);
        setStatus('loading');
        setReconnectTry(0);
        setMediaRev((n) => n + 1);
      } else {
        replacementOrStop(code);
      }
    },
    [replacementOrStop],
  );

  const playbackFailedRef = useRef(playbackFailed);
  playbackFailedRef.current = playbackFailed;

  // Auto-skip after failure when allowed (900ms delay).
  useEffect(() => {
    if (!autoPending || !(aimMode || wantPlay)) return;
    const timer = setTimeout(() => {
      setAutoPending(false);
      if (aimModeRef.current && !aimNearbyRef.current) {
        const nextAttempt = aimAttemptRef.current >= AIM_ATTEMPT_LIMIT ? aimAttemptRef.current : aimAttemptRef.current + 1;
        const goNearby = aimAttemptRef.current >= AIM_ATTEMPT_LIMIT;
        setAimAttempt(nextAttempt);
        if (goNearby) setAimNearby(true);
        runAimSweep(
          aimLatRef.current,
          aimLonRef.current,
          aimOriginCcRef.current,
          aimOriginLabelRef.current,
          goNearby,
          nextAttempt,
          attemptedRef.current,
        );
      } else if (aimModeRef.current) {
        runAimSweep(
          aimLatRef.current,
          aimLonRef.current,
          aimOriginCcRef.current,
          aimOriginLabelRef.current,
          true,
          aimAttemptRef.current,
          attemptedRef.current,
        );
      } else {
        setAutoLeft((n) => Math.max(0, n - 1));
        runShuffleSweep(attemptedRef.current);
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [autoPending, aimMode, wantPlay, runAimSweep, runShuffleSweep]);

  const cancelAim = useCallback(() => {
    const candidate = currentRef.current;
    const pauseCandidate = !tuningRef.current && !!candidate && wantPlayRef.current && !autoPendingRef.current;
    const unheard = !!candidate && !heardRef.current && confirmedIdRef.current !== candidate.id;
    const lastHeard = backTargets[backTargets.length - 1];
    abortActiveRequest();
    abandonAimCandidate();
    dialRevRef.current += 1;
    setDialRev(dialRevRef.current);
    setTuning(false);
    if (pauseCandidate) pausePlayback();
    if (unheard && lastHeard) {
      // The candidate already replaced the last station; put that one back, paused.
      setCurrent(lastHeard);
      setConfirmedId(lastHeard.id);
      setTriedFallback(false);
    }
    clearAim();
    clearToast();
  }, [backTargets, abortActiveRequest, abandonAimCandidate, pausePlayback, clearAim, clearToast]);

  const searchNearby = useCallback(() => {
    abandonAimCandidate();
    setAimMode(true);
    setAimEmpty(false);
    setAimNearby(true);
    runAimSweep(
      aimLatRef.current,
      aimLonRef.current,
      aimOriginCcRef.current,
      aimOriginLabelRef.current,
      true,
      aimAttemptRef.current,
      attemptedRef.current,
    );
  }, [abandonAimCandidate, runAimSweep]);

  const beginGlobeAim = useCallback(() => {
    setGlobeAiming(true);
    setGlobeDragged(true);
    if (aimModeRef.current) {
      abortActiveRequest();
      dialRevRef.current += 1;
      setTuning(false);
    }
    setAutoPending(false);
  }, [abortActiveRequest]);

  const cancelGlobeAim = useCallback(() => {
    setGlobeAiming(false);
  }, []);

  const startAim = useCallback(
    (aim: Pick<CountryChoice, 'cc' | 'label' | 'lat' | 'lon'>) => {
      setSearchRev((n) => n + 1);
      abandonAimCandidate();
      clearToast();
      setNamedPlayback(false);
      setAutoPending(false);
      setAutoLeft(2);
      attemptedRef.current = [];
      setRelaxedGenre(false);
      setGlobeAiming(false);
      setAimEmpty(false);
      setAimNearby(false);
      setAimMode(true);
      setAimLat(aim.lat);
      setAimLon(aim.lon);
      setAimOriginCc(aim.cc);
      setAimOriginLabel(aim.label);
      setAimAttempt(1);
      runAimSweep(aim.lat, aim.lon, aim.cc, aim.label, false, 1, []);
    },
    [abandonAimCandidate, clearToast, runAimSweep],
  );

  const settleGlobeAim = useCallback(
    (lat: number, lon: number) => {
      const aim = resolveAim(lat, lon, isZh);
      startAim(aim);
      // Oceans resolve to the nearest country; say so, or the globe seems to ignore the drop point.
      if (!aim.exact) showToast(t('aim-snapped', { country: aim.label }));
    },
    [isZh, startAim, showToast, t],
  );

  const aimCountry = useCallback(
    (country: CountryChoice) => {
      setLibraryOpen(false);
      startAim(country);
    },
    [startAim],
  );

  const retry = useCallback(() => {
    const cur = currentRef.current;
    if (!cur) return;
    setAutoLeft(namedPlayback ? 0 : 2);
    attemptedRef.current = [cur.id];
    beginPlayback();
  }, [namedPlayback, beginPlayback]);

  const transport = useCallback(() => {
    if (wantPlayRef.current) {
      pausePlayback();
    } else if (statusRef.current === 'failed') {
      retry();
    } else if (!currentRef.current) {
      tune();
    } else {
      if (mediaRevRef.current === 0) setMediaRev(1);
      setWantPlay(true);
      setStatus('loading');
      setErrorCode('');
    }
  }, [pausePlayback, retry, tune]);

  const playStation = useCallback(
    (s: Station) => {
      const isSameCurrent =
        s.id === currentRef.current?.id && !tuningRef.current && !autoPendingRef.current;
      if (isSameCurrent) {
        setLibraryOpen(false);
        if (
          wantPlayRef.current &&
          (statusRef.current === 'playing' ||
            statusRef.current === 'loading' ||
            statusRef.current === 'reconnecting')
        ) {
          return;
        }
        if (statusRef.current === 'failed') {
          retry();
        } else {
          transport();
        }
        return;
      }
      abortActiveRequest();
      if (tuningRef.current) dialRevRef.current += 1;
      setSearchRev((n) => n + 1);
      setRelaxedGenre(false);
      clearAim();
      setNamedPlayback(true);
      setAutoLeft(0);
      setLibraryOpen(false);
      startStation(s, []);
    },
    [abortActiveRequest, clearAim, startStation, retry, transport],
  );

  const playPrevious = useCallback(() => {
    const previous = backTargets[backTargets.length - 1];
    if (!previous) return;
    playStation(previous);
    setBackStack(backTargets.slice(0, -1));
  }, [backTargets, playStation]);

  // Shared station links: ?station=<uuid>
  const openStationLink = async (url: string | null | undefined) => {
    const id = extractStationIdFromUrl(url);
    if (!id) return;
    const station = await fetchStationById(id, isZh);
    if (!station) {
      showToast(t('share-link-failed'));
    } else if (Platform.OS !== 'web') {
      playStation(station);
    } else if (!tuningRef.current && !wantPlayRef.current) {
      // Browsers block sound before a gesture, so wait on the station instead of failing.
      setCurrent(station);
      setConfirmedId(station.id);
      setStatus('idle');
      setNamedPlayback(true);
      setAutoLeft(0);
    }
  };
  const openStationLinkRef = useRef(openStationLink);
  openStationLinkRef.current = openStationLink;

  useEffect(() => {
    Linking.getInitialURL().then((url) => openStationLinkRef.current(url)).catch(() => undefined);
    const sub = Linking.addEventListener('url', ({ url }) => openStationLinkRef.current(url));
    return () => sub.remove();
  }, []);

  const togglePlay = useCallback(() => {
    if (tuningRef.current && statusRef.current !== 'failed') tune();
    else transport();
  }, [tune, transport]);

  const tapToast = useCallback(() => {
    if (!toast) return;
    if (toast.action === 'retune') {
      if (aimModeRef.current) {
        clearToast();
        runAimSweep(
          aimLatRef.current,
          aimLonRef.current,
          aimOriginCcRef.current,
          aimOriginLabelRef.current,
          aimNearbyRef.current,
          aimAttemptRef.current,
          attemptedRef.current,
        );
      } else {
        tune();
      }
    } else if (toast.action === 'nearby') {
      clearToast();
      searchNearby();
    } else if (toast.action === 'filters') {
      clearToast();
      setLibraryOpen(false);
      setSettingsOpen(true);
    } else if (toast.action === 'undo' && toast.undoStation) {
      const station = toast.undoStation;
      clearToast();
      setSavingFavorite(true);
      setFavorite(station, true, undefined, isZh)
        .then((list) => {
          setFavorites(list);
          showToast(t('fav-restored-toast', { name: station.name }));
        })
        .catch(() => showToast(t('favorites-write-error')))
        .finally(() => setSavingFavorite(false));
    }
  }, [toast, clearToast, runAimSweep, searchNearby, tune, isZh, showToast, t]);

  // Favorites
  const toggleFav = useCallback(() => {
    const cur = currentRef.current;
    if (!cur || !showStation || savingFavorite) return;
    const nextVal = !favorites.some((f) => f.id === cur.id);
    setSavingFavorite(true);
    setFavorite(cur, nextVal, undefined, isZh)
      .then((list) => setFavorites(list))
      .catch(() => showToast(t('favorites-write-error')))
      .finally(() => setSavingFavorite(false));
  }, [showStation, savingFavorite, favorites, isZh, showToast, t]);

  const removeFav = useCallback(
    (s: Station) => {
      if (savingFavorite) return;
      setSavingFavorite(true);
      setFavorite(s, false, undefined, isZh)
        .then((list) => {
          setFavorites(list);
          showToast(t('fav-removed-toast', { name: s.name }), 'undo', s);
        })
        .catch(() => showToast(t('favorites-write-error')))
        .finally(() => setSavingFavorite(false));
    },
    [savingFavorite, isZh, showToast, t],
  );

  // Prefs
  const persistPrefs = useCallback(
    (next: {
      tuningStatic: boolean;
      globeTheme: string;
      curatedMode: boolean;
      mood: MoodPreset;
    }) => {
      savePrefs({ regions: [], genre: 'all', ...next }).catch(() => undefined);
    },
    [],
  );

  const currentPrefsObj = () => ({
    tuningStatic: tuningStaticRef.current,
    globeTheme: globeThemeRef.current,
    curatedMode: curatedModeRef.current,
    mood: moodRef.current,
  });

  const selectMood = useCallback(
    (next: MoodPreset) => {
      const target: MoodPreset = moodRef.current === next ? '' : next;
      moodRef.current = target;
      setMood(target);
      persistPrefs({ ...currentPrefsObj(), mood: target });
      if (target) {
        setSettingsOpen(false);
        startShuffle();
      } else {
        showToast(t('mood-clear-toast'));
      }
    },
    [persistPrefs, startShuffle, showToast, t],
  );

  // Theme switching is temporarily disabled (locked to Soyuz IMP); will be supported in the future.
  const selectTheme = useCallback((_key: string) => {}, []);

  const toggleTuningStatic = useCallback(() => {
    const next = !tuningStaticRef.current;
    setTuningStatic(next);
    persistPrefs({ ...currentPrefsObj(), tuningStatic: next });
  }, [persistPrefs]);

  const toggleCuratedMode = useCallback(() => {
    const next = !curatedModeRef.current;
    setCuratedMode(next);
    persistPrefs({ ...currentPrefsObj(), curatedMode: next });
  }, [persistPrefs]);

  // Volume
  const setVolume = useCallback((v: number) => {
    const next = Math.max(0, Math.min(100, Math.round(v)));
    setVolumeState(next);
    if (next > 0) setMuted(false);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (!next && volume === 0) setVolumeState(70);
      return next;
    });
  }, [volume]);

  const openLibrary = useCallback(() => {
    setLibraryOpen(true);
    refreshFootprint(historyCountry);
  }, [refreshFootprint, historyCountry]);

  const openCountries = useCallback(() => {
    setBookTab('countries');
    setLibraryOpen(true);
  }, []);

  const closeLibrary = useCallback(() => {
    setLibraryOpen(false);
  }, []);

  const openSettings = useCallback(() => {
    setSettingsOpen(true);
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
  }, []);

  const goRadioAndTune = useCallback(() => {
    setLibraryOpen(false);
    tune();
  }, [tune]);

  const toggleCountries = useCallback(() => {
    setShowCountries((prev) => {
      const next = !prev;
      if (!next) {
        setHistoryCountry('');
        refreshFootprint('');
      }
      return next;
    });
  }, [refreshFootprint]);

  const filterHistory = useCallback(
    (cc: string) => {
      setHistoryCountry(cc);
      refreshFootprint(cc);
    },
    [refreshFootprint],
  );

  // Web keyboard shortcuts: Space play/pause, ArrowRight shuffle, ArrowLeft previous, Escape close sheets
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (settingsOpen || libraryOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (settingsOpen) setSettingsOpen(false);
          if (libraryOpen) setLibraryOpen(false);
        }
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'button' || target?.isContentEditable) return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        tune();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        playPrevious();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, libraryOpen, togglePlay, tune, playPrevious]);

  // Audio callbacks
  useAudio(
    {
      src: current && mediaRev > 0 ? curStream : '',
      attempt: mediaRev,
      wantPlay,
      volume: effectiveVolume,
      muted,
      playStatic,
      title: showStation && current ? current.name : t('app-name'),
      artist: showStation && current ? current.tagline : '',
      album: t('app-name'),
      artwork: showStation && current ? current.favicon : undefined,
    },
    {
      onPlaying: (attempt) => {
        if (attempt !== mediaRevRef.current || tuningRef.current) return;
        setStatus('playing');
        setErrorCode('');
        setReconnectTry(0);
        const cur = currentRef.current;
        if (cur && wantPlayRef.current) {
          setConfirmedId(cur.id);
          if (!heardRef.current) {
            setHeard(true);
            pushRecent(cur)
              .then(() => refreshFootprint())
              .catch(() => undefined);
          }
        }
      },
      onPaused: (attempt) => {
        if (attempt !== mediaRevRef.current || tuningRef.current || autoPendingRef.current) return;
        if (wantPlayRef.current && statusRef.current !== 'failed') {
          pausePlayback();
        }
      },
      onWaiting: (attempt) => {
        if (attempt !== mediaRevRef.current || !wantPlayRef.current) return;
        if (statusRef.current === 'loading' || statusRef.current === 'playing') {
          setStatus('loading');
        }
      },
      onEnded: (attempt) => {
        if (attempt !== mediaRevRef.current || !wantPlayRef.current) return;
        if (statusRef.current === 'loading' || statusRef.current === 'playing') {
          if (reconnectTryRef.current >= RECONNECT_DELAYS_MS.length) {
            const cur = currentRef.current;
            if (cur && !triedFallbackRef.current && cur.fallback && cur.fallback !== cur.stream) {
              setTriedFallback(true);
              setReconnectTry(0);
              setStatus('loading');
              setMediaRev((n) => n + 1);
            } else {
              replacementOrStop('network');
            }
          } else {
            setStatus('reconnecting');
          }
        }
      },
      onError: playbackFailed,
      onNextTrack: tune,
    },
  );

  const value = useMemo<RadioContextValue>(
    () => ({
      theme,
      uiTheme,
      isZh,
      t,
      wide,
      reducedMotion,
      utcOffset,
      libraryOpen,
      openLibrary,
      openCountries,
      closeLibrary,
      bookTab,
      setBookTab,
      goRadioAndTune,
      settingsOpen,
      openSettings,
      closeSettings,
      tuningStatic,
      globeTheme,
      curatedMode,
      mood,
      filterSummary,
      selectMood,
      selectTheme,
      toggleTuningStatic,
      toggleCuratedMode,
      sleepEndsAt,
      sleepPresetMinutes,
      setSleepTimer,
      current,
      confirmedId,
      wantPlay,
      status,
      errorCode,
      errorHint,
      statusLabel,
      lampColor,
      playing,
      buffering,
      scanning,
      connecting,
      tuning,
      showStation,
      failedPlayer,
      listStatus,
      shuffleLocked,
      favoriteDisabled,
      isFav,
      relaxedGenre,
      tuningHint,
      aimMode,
      countryEmpty,
      canSearchNearby,
      globeSearching,
      globeAiming,
      globeDragged,
      radioVisible,
      volume,
      muted,
      setVolume,
      toggleMute,
      favorites,
      favoritesLoaded,
      favoritesError,
      savingFavorite,
      footprint,
      historyCountry,
      showCountries,
      toggleCountries,
      filterHistory,
      reloadFavorites,
      toast,
      showToast,
      tapToast,
      clearToast,
      tune,
      canGoBack,
      playPrevious,
      playStation,
      togglePlay,
      transport,
      retry,
      toggleFav,
      removeFav,
      searchNearby,
      cancelAim,
      beginGlobeAim,
      settleGlobeAim,
      aimCountry,
      cancelGlobeAim,
    }),
    [
      theme,
      uiTheme,
      isZh,
      t,
      wide,
      reducedMotion,
      utcOffset,
      libraryOpen,
      openLibrary,
      openCountries,
      closeLibrary,
      bookTab,
      goRadioAndTune,
      settingsOpen,
      openSettings,
      closeSettings,
      tuningStatic,
      globeTheme,
      curatedMode,
      mood,
      filterSummary,
      selectMood,
      selectTheme,
      toggleTuningStatic,
      toggleCuratedMode,
      sleepEndsAt,
      sleepPresetMinutes,
      setSleepTimer,
      current,
      confirmedId,
      wantPlay,
      status,
      errorCode,
      errorHint,
      statusLabel,
      lampColor,
      playing,
      buffering,
      scanning,
      connecting,
      tuning,
      showStation,
      failedPlayer,
      listStatus,
      shuffleLocked,
      favoriteDisabled,
      isFav,
      relaxedGenre,
      tuningHint,
      aimMode,
      countryEmpty,
      canSearchNearby,
      globeSearching,
      globeAiming,
      globeDragged,
      radioVisible,
      volume,
      muted,
      setVolume,
      toggleMute,
      favorites,
      favoritesLoaded,
      favoritesError,
      savingFavorite,
      footprint,
      historyCountry,
      showCountries,
      toggleCountries,
      filterHistory,
      reloadFavorites,
      toast,
      showToast,
      tapToast,
      clearToast,
      tune,
      canGoBack,
      playPrevious,
      playStation,
      togglePlay,
      transport,
      retry,
      toggleFav,
      removeFav,
      searchNearby,
      cancelAim,
      beginGlobeAim,
      settleGlobeAim,
      aimCountry,
      cancelGlobeAim,
    ],
  );

  return (
    <RadioContext.Provider value={value}>
      <SleepCountdownProvider
        sleepEndsAt={sleepEndsAt}
        onExpire={handleSleepExpire}
        onFadeFactor={setSleepFadeFactor}
      >
        {children}
      </SleepCountdownProvider>
    </RadioContext.Provider>
  );
}

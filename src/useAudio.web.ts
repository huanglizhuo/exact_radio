import { useEffect, useRef } from 'react';
import { Asset } from 'expo-asset';
import type { AudioCallbacks, AudioInput } from './useAudio';

// Bundled via Metro so `expo export --platform web` serves it reliably from dist/.
const STATIC_MODULE = require('../assets/tuning-static.mp3');

function resolveStaticUrl(): string {
  try {
    const asset = Asset.fromModule(STATIC_MODULE);
    return asset.uri || '';
  } catch {
    return typeof STATIC_MODULE === 'string' ? STATIC_MODULE : '';
  }
}

function classifyMediaError(el: HTMLAudioElement): string {
  const code = el.error?.code;
  if (code === 2) return 'network';
  if (code === 3) return 'decode';
  if (code === 4) return 'src-not-supported';
  return 'other';
}

function setMediaSessionPlaybackState(state: MediaSessionPlaybackState) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = state;
  } catch {
    // ignore unsupported MediaSession state
  }
}

export function useAudio(input: AudioInput, cb: AudioCallbacks): void {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const staticRef = useRef<HTMLAudioElement | null>(null);
  const cbRef = useRef(cb);
  cbRef.current = cb;
  const loadedKeyRef = useRef('');
  const attemptRef = useRef(input.attempt);
  attemptRef.current = input.attempt;

  // Create singleton HTMLAudioElements on web.
  useEffect(() => {
    if (typeof Audio === 'undefined') return;
    const el = new Audio();
    el.preload = 'none';
    audioRef.current = el;

    const st = new Audio();
    st.loop = true;
    st.preload = 'auto';
    const staticUrl = resolveStaticUrl();
    if (staticUrl) st.src = staticUrl;
    staticRef.current = st;

    return () => {
      el.pause();
      el.removeAttribute('src');
      el.load();
      audioRef.current = null;
      st.pause();
      st.removeAttribute('src');
      staticRef.current = null;
      setMediaSessionPlaybackState('none');
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.setActionHandler('play', null);
          navigator.mediaSession.setActionHandler('pause', null);
          navigator.mediaSession.setActionHandler('nexttrack', null);
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // Register MediaSession play/pause/nexttrack handlers once.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      ms.setActionHandler('play', () => {
        const el = audioRef.current;
        const attempt = attemptRef.current;
        if (!el || attempt <= 0 || !el.getAttribute('src')) return;
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch((err: unknown) => {
            if (attemptRef.current !== attempt) return;
            const name = (err as { name?: string })?.name;
            if (name === 'AbortError') return;
            if (name === 'NotAllowedError') cbRef.current.onError(attempt, 'not-allowed');
            else if (name === 'NotSupportedError') cbRef.current.onError(attempt, 'src-not-supported');
            else cbRef.current.onError(attempt, 'network');
          });
        }
      });
      ms.setActionHandler('pause', () => {
        const el = audioRef.current;
        if (el) el.pause();
      });
      ms.setActionHandler('nexttrack', cbRef.current.onNextTrack ? () => cbRef.current.onNextTrack?.() : null);
    } catch {
      // ignore unsupported MediaSession actions
    }
  }, []);

  // Sync MediaSession metadata.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      if (input.src && input.title && typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: input.title,
          artist: input.artist,
          album: input.album,
          artwork: input.artwork ? [{ src: input.artwork }] : undefined,
        });
      }
    } catch {
      // ignore unsupported MediaSession metadata
    }
  }, [input.src, input.title, input.artist, input.album, input.artwork]);

  // Wire stream URL, events, and play/pause.
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const { src, attempt, wantPlay } = input;
    if (!src || attempt <= 0) {
      if (loadedKeyRef.current) {
        loadedKeyRef.current = '';
        el.pause();
        el.removeAttribute('src');
        el.load();
      }
      setMediaSessionPlaybackState('none');
      return;
    }

    const handlePlaying = () => {
      if (attemptRef.current === attempt) {
        setMediaSessionPlaybackState('playing');
        cbRef.current.onPlaying(attempt);
      }
    };
    const handlePause = () => {
      if (attemptRef.current === attempt) {
        setMediaSessionPlaybackState('paused');
        cbRef.current.onPaused(attempt);
      }
    };
    const handleWaiting = () => {
      if (attemptRef.current === attempt) cbRef.current.onWaiting(attempt);
    };
    const handleEnded = () => {
      if (attemptRef.current === attempt) {
        setMediaSessionPlaybackState('none');
        cbRef.current.onEnded(attempt);
      }
    };
    const handleError = () => {
      if (attemptRef.current === attempt) {
        setMediaSessionPlaybackState('none');
        cbRef.current.onError(attempt, classifyMediaError(el));
      }
    };

    el.addEventListener('playing', handlePlaying);
    el.addEventListener('pause', handlePause);
    el.addEventListener('waiting', handleWaiting);
    el.addEventListener('ended', handleEnded);
    el.addEventListener('error', handleError);

    const key = `${attempt}|${src}`;
    if (loadedKeyRef.current !== key) {
      loadedKeyRef.current = key;
      el.src = src;
      el.load();
    }

    if (wantPlay) {
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err: unknown) => {
          if (attemptRef.current !== attempt) return;
          const name = (err as { name?: string })?.name;
          if (name === 'AbortError') return;
          if (name === 'NotAllowedError') cbRef.current.onError(attempt, 'not-allowed');
          else if (name === 'NotSupportedError') cbRef.current.onError(attempt, 'src-not-supported');
          else cbRef.current.onError(attempt, 'network');
        });
      }
    } else {
      el.pause();
    }

    return () => {
      el.removeEventListener('playing', handlePlaying);
      el.removeEventListener('pause', handlePause);
      el.removeEventListener('waiting', handleWaiting);
      el.removeEventListener('ended', handleEnded);
      el.removeEventListener('error', handleError);
    };
  }, [input.src, input.attempt, input.wantPlay]);

  // Volume / mute.
  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.muted = input.muted;
      el.volume = input.muted ? 0 : Math.max(0, Math.min(1, input.volume / 100));
    }
  }, [input.volume, input.muted]);

  // Tuning static audio loop.
  useEffect(() => {
    const st = staticRef.current;
    if (!st) return;
    st.muted = input.muted;
    st.volume = input.muted ? 0 : Math.max(0, Math.min(1, (input.volume / 100) * 0.24));
    if (input.playStatic && !input.muted) {
      const p = st.play();
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    } else {
      st.pause();
    }
  }, [input.playStatic, input.volume, input.muted]);
}

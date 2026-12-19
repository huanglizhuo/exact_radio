import { useEffect, useRef } from 'react';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';

const STATIC_ASSET = require('../assets/tuning-static.mp3');

export interface AudioCallbacks {
  onPlaying: (attempt: number) => void;
  onPaused: (attempt: number) => void;
  onWaiting: (attempt: number) => void;
  onEnded: (attempt: number) => void;
  onError: (attempt: number, code: string) => void;
  onNextTrack?: () => void;
}

export interface AudioInput {
  src: string;
  attempt: number;
  wantPlay: boolean;
  volume: number; // 0..100
  muted: boolean;
  playStatic: boolean;
  title: string;
  artist: string;
  album: string;
  artwork?: string;
}

export function useAudio(input: AudioInput, cb: AudioCallbacks): void {
  const player = useAudioPlayer(null, { updateInterval: 300 });
  const staticPlayer = useAudioPlayer(STATIC_ASSET, { updateInterval: 500 });
  const cbRef = useRef(cb);
  cbRef.current = cb;
  const attemptRef = useRef(input.attempt);
  attemptRef.current = input.attempt;
  const loadedKeyRef = useRef('');
  const wasPlayingRef = useRef(false);

  // Configure background playback once.
  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch(() => undefined);
  }, []);

  // Configure looping static sound player.
  useEffect(() => {
    staticPlayer.loop = true;
  }, [staticPlayer]);

  // Listen to player status updates.
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (status) => {
      const attempt = attemptRef.current;
      if (status.error) {
        wasPlayingRef.current = false;
        cbRef.current.onError(attempt, 'network');
        return;
      }
      if (status.didJustFinish) {
        wasPlayingRef.current = false;
        cbRef.current.onEnded(attempt);
        return;
      }
      if (status.playing) {
        wasPlayingRef.current = true;
        cbRef.current.onPlaying(attempt);
      } else if (status.isBuffering) {
        cbRef.current.onWaiting(attempt);
      } else if (wasPlayingRef.current && !status.playing && status.isLoaded) {
        wasPlayingRef.current = false;
        cbRef.current.onPaused(attempt);
      }
    });
    return () => sub.remove();
  }, [player]);

  // Update main stream source & transport.
  useEffect(() => {
    const { src, attempt, wantPlay, title, artist, album, artwork } = input;
    if (!src || attempt <= 0) {
      if (loadedKeyRef.current) {
        loadedKeyRef.current = '';
        wasPlayingRef.current = false;
        try {
          player.pause();
          player.clearLockScreenControls();
        } catch {
          // ignore
        }
      }
      return;
    }
    const key = `${attempt}|${src}`;
    if (loadedKeyRef.current !== key) {
      loadedKeyRef.current = key;
      wasPlayingRef.current = false;
      try {
        player.replace({ uri: src });
      } catch {
        cbRef.current.onError(attempt, 'network');
        return;
      }
    }
    try {
      if (wantPlay) {
        player.play();
        player.setActiveForLockScreen(
          true,
          { title, artist, albumTitle: album, artworkUrl: artwork || undefined },
          { showSeekBackward: false, showSeekForward: false },
        );
      } else {
        player.pause();
      }
    } catch {
      cbRef.current.onError(attempt, 'other');
    }
  }, [player, input.src, input.attempt, input.wantPlay, input.title, input.artist, input.album, input.artwork]);

  // Volume / mute.
  useEffect(() => {
    const level = input.muted ? 0 : Math.max(0, Math.min(1, input.volume / 100));
    try {
      player.muted = input.muted;
      player.volume = level;
    } catch {
      // ignore
    }
  }, [player, input.volume, input.muted]);

  // Tuning static audio loop.
  useEffect(() => {
    const level = input.muted ? 0 : Math.max(0, Math.min(1, (input.volume / 100) * 0.24));
    try {
      staticPlayer.muted = input.muted;
      staticPlayer.volume = level;
      if (input.playStatic && !input.muted) {
        staticPlayer.play();
      } else {
        staticPlayer.pause();
      }
    } catch {
      // ignore
    }
  }, [staticPlayer, input.playStatic, input.volume, input.muted]);
}

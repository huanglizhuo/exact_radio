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
  const activeAttemptRef = useRef(0);
  const switchingRef = useRef(false);
  const loadedKeyRef = useRef('');
  const wasPlayingRef = useRef(false);
  const lockScreenActiveRef = useRef(false);
  const metadataRef = useRef({
    title: input.title,
    artist: input.artist,
    albumTitle: input.album,
    artworkUrl: input.artwork || undefined,
  });
  metadataRef.current = {
    title: input.title,
    artist: input.artist,
    albumTitle: input.album,
    artworkUrl: input.artwork || undefined,
  };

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

  // Clear lock screen controls on unmount.
  useEffect(() => {
    return () => {
      lockScreenActiveRef.current = false;
      try {
        player.clearLockScreenControls();
      } catch {
        // ignore
      }
    };
  }, [player]);

  // Listen to player status updates.
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (status) => {
      const attempt = activeAttemptRef.current;
      if (attempt <= 0) return;

      if (status.error) {
        switchingRef.current = false;
        wasPlayingRef.current = false;
        cbRef.current.onError(attempt, 'network');
        return;
      }

      // While replacing the source, ignore stale playing/finished events from the previous stream
      // until the player reports a non-playing state (paused, loading, or buffering).
      if (switchingRef.current) {
        if (status.didJustFinish || status.playing) return;
        switchingRef.current = false;
        if (status.isBuffering) {
          cbRef.current.onWaiting(attempt);
        }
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

  // Update main stream source & transport (decoupled from metadata updates).
  useEffect(() => {
    const { src, attempt, wantPlay } = input;
    if (!src || attempt <= 0) {
      switchingRef.current = false;
      activeAttemptRef.current = 0;
      if (loadedKeyRef.current) {
        loadedKeyRef.current = '';
        wasPlayingRef.current = false;
        lockScreenActiveRef.current = false;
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
      const hadPrevious = loadedKeyRef.current !== '';
      loadedKeyRef.current = key;
      wasPlayingRef.current = false;
      switchingRef.current = hadPrevious;
      activeAttemptRef.current = attempt;
      try {
        if (hadPrevious) {
          player.pause();
        }
        player.replace({ uri: src });
      } catch {
        switchingRef.current = false;
        cbRef.current.onError(attempt, 'network');
        return;
      }
    }
    try {
      if (wantPlay) {
        player.play();
        if (!lockScreenActiveRef.current) {
          // expo-audio AudioPlayer has no next-track event listener (trackChanged is AudioPlaylist-only),
          // so only live-stream seek controls are configured here.
          player.setActiveForLockScreen(true, metadataRef.current, {
            showSeekBackward: false,
            showSeekForward: false,
            isLiveStream: true,
          });
          lockScreenActiveRef.current = true;
        }
      } else {
        player.pause();
      }
    } catch {
      cbRef.current.onError(attempt, 'other');
    }
  }, [player, input.src, input.attempt, input.wantPlay]);

  // Update lock screen metadata without re-triggering transport play/pause.
  useEffect(() => {
    if (!input.src || !input.wantPlay || !lockScreenActiveRef.current) return;
    try {
      player.updateLockScreenMetadata({
        title: input.title,
        artist: input.artist,
        albumTitle: input.album,
        artworkUrl: input.artwork || undefined,
      });
    } catch {
      // ignore
    }
  }, [player, input.src, input.wantPlay, input.title, input.artist, input.album, input.artwork]);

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

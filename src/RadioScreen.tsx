import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { GlobeView } from './GlobeView';
import { AlertIcon, BookTabIcon, FavoriteHeart, SettingsIcon, ShareIcon, ShuffleIcon, TimerIcon, VolumeIcon } from './Icons';
import { MatrixRainBg } from './MatrixRainBg';
import { estimateLocalTime, stationLongitude } from './radio';
import { useRadio } from './store';

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function SignalBars({
  color,
  width = 14,
  height = 12,
  barWidth = 2.5,
  gap = 2,
  still,
}: {
  color: string;
  width?: number;
  height?: number;
  barWidth?: number;
  gap?: number;
  still: boolean;
}) {
  const a = useRef(new Animated.Value(0.34)).current;
  const b = useRef(new Animated.Value(0.52)).current;
  const c = useRef(new Animated.Value(0.26)).current;

  useEffect(() => {
    if (still) {
      a.setValue(0.55);
      b.setValue(0.85);
      c.setValue(0.45);
      return;
    }
    const loop = (val: Animated.Value, lo: number, hi: number, ms: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(val, { toValue: hi, duration: ms, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(val, { toValue: lo, duration: ms, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      );
    const anims = [loop(a, 0.28, 0.96, 335), loop(b, 0.28, 1.0, 445), loop(c, 0.26, 0.98, 565)];
    anims.forEach((an) => an.start());
    return () => anims.forEach((an) => an.stop());
  }, [a, b, c, still]);

  return (
    <View style={{ width, height, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap }}>
      {[a, b, c].map((v, i) => (
        <Animated.View
          key={i}
          style={{
            width: barWidth,
            height,
            borderRadius: barWidth / 2,
            backgroundColor: color,
            transform: [
              { translateY: height / 2 },
              { scaleY: v },
              { translateY: -height / 2 },
            ],
          }}
        />
      ))}
    </View>
  );
}

function formatDmsCoords(lat: number, lon: number): string {
  const fmt = (val: number, pos: string, neg: string) => {
    const abs = Math.abs(val);
    const deg = Math.floor(abs);
    const min = Math.round((abs - deg) * 60);
    const d = min === 60 ? deg + 1 : deg;
    const m = min === 60 ? 0 : min;
    return `${d}°${String(m).padStart(2, '0')}'${val < 0 ? neg : pos}`;
  };
  return `${fmt(lat, 'N', 'S')} ${fmt(lon, 'E', 'W')}`;
}

function SoyuzToggleSwitch({
  playing,
  disabled,
  dark,
  inkColor,
  onPress,
  accessibilityLabel,
}: {
  playing: boolean;
  disabled: boolean;
  dark: boolean;
  inkColor: string;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  // 3D brushed-metal cylindrical toggle lever inside a recessed dark metallic oval slot
  // matching panel 06 of ИМП-2 · SOYUZ GLOBUS spec.
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.soyuzSwitchWrap,
        { opacity: disabled ? 0.5 : pressed ? 0.88 : 1 },
      ]}
    >
      {/* Left || pause indicator */}
      <View style={styles.soyuzIndPause}>
        <View style={[styles.soyuzIndBar, { backgroundColor: inkColor, opacity: playing ? 0.42 : 0.95 }]} />
        <View style={[styles.soyuzIndBar, { backgroundColor: inkColor, opacity: playing ? 0.42 : 0.95 }]} />
      </View>

      {/* Recessed metallic slot + 3D brushed steel toggle stalk & circular cap */}
      <Svg width={66} height={36} viewBox="0 0 66 36">
        <Defs>
          <LinearGradient id="soyuzBezel" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={dark ? '#56625a' : '#859086'} />
            <Stop offset="0.5" stopColor={dark ? '#313a34' : '#bcc4bc'} />
            <Stop offset="1" stopColor={dark ? '#647068' : '#e4e9e4'} />
          </LinearGradient>
          <LinearGradient id="soyuzSlot" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#141816" />
            <Stop offset="0.45" stopColor="#262d29" />
            <Stop offset="1" stopColor="#3c4540" />
          </LinearGradient>
          <LinearGradient id="soyuzStalk" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#f5f8f5" />
            <Stop offset="0.32" stopColor="#b8c1ba" />
            <Stop offset="0.68" stopColor="#6c756e" />
            <Stop offset="1" stopColor="#a7b0a9" />
          </LinearGradient>
          <LinearGradient id="soyuzCap" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#f8faf8" />
            <Stop offset="0.45" stopColor="#c5cec7" />
            <Stop offset="1" stopColor="#6c766f" />
          </LinearGradient>
        </Defs>
        {/* Outer metallic oval housing */}
        <Rect x="2" y="4" width="62" height="28" rx="14" fill="url(#soyuzBezel)" stroke={dark ? '#111613' : '#6f7970'} strokeWidth="1" />
        {/* Deep recessed dark slot */}
        <Rect x="5.5" y="7.5" width="55" height="21" rx="10.5" fill="url(#soyuzSlot)" />
        {playing ? (
          <>
            {/* Lever tilted RIGHT (playing) */}
            <Path d="M22 13.5 L48 11 L48 25 L22 22.5 Z" fill="url(#soyuzStalk)" />
            <Circle cx="48.5" cy="18" r="9.2" fill="rgba(0,0,0,0.28)" />
            <Circle cx="48" cy="18" r="8.2" fill="url(#soyuzCap)" stroke="#5b645d" strokeWidth="0.9" />
            <Circle cx="46.2" cy="15.8" r="2.6" fill="rgba(255,255,255,0.55)" />
          </>
        ) : (
          <>
            {/* Lever tilted LEFT (paused) */}
            <Path d="M44 13.5 L18 11 L18 25 L44 22.5 Z" fill="url(#soyuzStalk)" />
            <Circle cx="18.5" cy="18" r="9.2" fill="rgba(0,0,0,0.28)" />
            <Circle cx="18" cy="18" r="8.2" fill="url(#soyuzCap)" stroke="#5b645d" strokeWidth="0.9" />
            <Circle cx="16.2" cy="15.8" r="2.6" fill="rgba(255,255,255,0.55)" />
          </>
        )}
      </Svg>

      {/* Right ▶ play indicator */}
      <View
        style={[
          styles.soyuzIndPlay,
          { borderLeftColor: inkColor, opacity: playing ? 0.95 : 0.42 },
        ]}
      />
    </Pressable>
  );
}

function titleTag(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  return s.length <= 14 ? s.charAt(0).toUpperCase() + s.slice(1) : s.slice(0, 14);
}

export function RadioScreen() {
  const r = useRadio();
  const { theme, t, wide, current } = r;
  const insets = useSafeAreaInsets();

  const localTime = (() => {
    if (!current) return '';
    const lon = stationLongitude(current);
    return lon === null ? '' : estimateLocalTime(lon);
  })();

  const isMatrix = theme.id === 'matrix';
  const isSoyuz = theme.id === 'soyuz';
  const sleepActive = r.sleepEndsAt !== null && r.sleepRemainingMs > 0;
  const shuffleFg = theme.brandInk;
  const playFg = theme.playBorderless
    ? theme.brandDeep
    : theme.playOutline
    ? theme.ink
    : theme.paper;
  const playBg =
    theme.playBorderless || theme.playOutline
      ? 'transparent'
      : r.scanning
      ? theme.chipBg
      : theme.ink;

  const handleShare = async () => {
    if (!current) return;
    const place = current.country || current.countryCode;
    const headline = localTime
      ? t('share-postcard-time', { flag: current.flag, name: current.name, place, time: localTime })
      : t('share-postcard', { flag: current.flag, name: current.name, place });
    const origin =
      Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://radio.clothpath.com/app';
    const url = `${origin}?station=${encodeURIComponent(current.id)}`;
    const message = `${headline}\n${url}`;

    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: current.name, text: headline, url });
          return;
        } catch {
          // User canceled or share unsupported; fall back to clipboard.
        }
      }
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(message);
          r.showToast(t('share-copied'));
          return;
        } catch {
          // fall through
        }
      }
    }
    try {
      await Share.share({ message });
    } catch {
      // ignore dismissed share sheet
    }
  };

  const lampBg = isSoyuz
    ? r.lampColor === 'amber'
      ? theme.amber
      : '#36B368'
    : r.lampColor === 'brand'
    ? theme.brand
    : r.lampColor === 'amber'
    ? theme.amber
    : theme.lampIdle;
  const barColor = r.scanning || r.buffering ? theme.amber : theme.brand;
  const showFaceInfo = r.showStation;
  const titleText = showFaceInfo && current ? current.name : r.scanning ? t('status-tuning') : t('status-empty-title');

  const metaLine = (() => {
    if (!showFaceInfo || !current) return '';
    const parts: string[] = [];
    if (current.country) parts.push(`${current.flag} ${current.country}`);
    if (localTime) parts.push(r.isZh ? `当地 ${localTime}` : `${localTime} local`);
    if (!isSoyuz) {
      const topTags = current.tags.map(titleTag).filter(Boolean).slice(0, 2);
      parts.push(...topTags);
    }
    return parts.join(' · ');
  })();

  const shareDisabled = !showFaceInfo || !current;

  return (
    <View style={[styles.root, { backgroundColor: theme.paper, paddingTop: insets.top }]}>
      {isMatrix ? <MatrixRainBg visible={r.radioVisible} still={r.reducedMotion} /> : null}

      {/* Ultra-minimal Top Bar (Station Book left, optional Soyuz title center, Timer + Settings right) */}
      <View style={[styles.header, wide ? styles.headerWide : styles.headerNarrow]}>
        <Pressable
          onPress={r.openLibrary}
          accessibilityLabel={t('tab-library')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.bookBtn, { opacity: pressed ? 0.6 : 1 }]}
        >
          <BookTabIcon color={theme.ink} size={22} />
        </Pressable>

        {isSoyuz ? (
          <View pointerEvents="none" style={styles.soyuzHeaderCenter}>
            <Text
              numberOfLines={1}
              style={[
                styles.soyuzHeaderTitle,
                { color: theme.ink, fontFamily: theme.fontMeta },
              ]}
            >
              ИМП-2 · SOYUZ GLOBUS
            </Text>
          </View>
        ) : null}

        <View style={styles.headerActions}>
          {sleepActive ? (
            <Pressable
              onPress={r.openSettings}
              accessibilityLabel={t('sleep-aria')}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.sleepPill,
                {
                  backgroundColor: theme.chipBg,
                  borderRadius: theme.radiusCard,
                  borderWidth: theme.borderWidth,
                  borderColor: theme.borderColor,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <TimerIcon color={theme.brandDeep} size={17} />
              <Text
                style={[
                  styles.sleepText,
                  { color: theme.brandDeep, fontFamily: theme.fontMeta, letterSpacing: theme.metaTracking },
                ]}
              >
                {formatCountdown(r.sleepRemainingMs)}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={r.openSettings}
            accessibilityLabel={t('settings-aria')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
          >
            <SettingsIcon theme={theme} size={21} />
          </Pressable>
        </View>
      </View>

      {/* Adaptive Body */}
      <View style={[styles.body, wide ? styles.bodyWide : styles.bodyNarrow]}>
        {/* Adaptive Hero Globe */}
        <View style={[styles.globeSlot, wide ? styles.globeSlotWide : styles.globeSlotNarrow]}>
          <View style={[styles.globeBox, wide ? styles.globeBoxWide : styles.globeBoxNarrow]}>
            <GlobeView
              searching={r.globeSearching}
              stationId={current && !r.tuning ? current.id : ''}
              lat={current?.lat ?? 0}
              lon={current?.lon ?? 0}
              hasCoordinates={current?.hasCoordinates ?? false}
              cc={current?.countryCode ?? ''}
              still={r.reducedMotion || !r.radioVisible}
              dark={theme.dark}
              bgColor={isMatrix ? 'transparent' : theme.paper}
              aiming={r.globeAiming || r.aimMode}
              theme={r.globeTheme}
              visible={r.radioVisible}
              locked={r.scanning && !r.aimMode}
              onDragStart={r.beginGlobeAim}
              onDragCancel={r.cancelGlobeAim}
              onSettle={r.settleGlobeAim}
              ariaLabel={t('globe-aria')}
            />
          </View>
        </View>

        {/* Bottom Deck (Tight 3-Line Info + Unified Control Row) */}
        <View
          style={[
            styles.deck,
            wide
              ? styles.deckWide
              : [styles.deckNarrow, { paddingBottom: Math.max(18, insets.bottom + 8) }],
          ]}
        >
          <View style={styles.infoStack}>
            {/* 1. Live Status Line */}
            <View style={styles.statusRow}>
              {r.scanning || r.buffering ? (
                <SignalBars color={barColor} still={r.reducedMotion} />
              ) : (
                <View style={[styles.lampDot, { backgroundColor: lampBg }]} />
              )}
              <Text
                style={[
                  styles.statusText,
                  { color: theme.muted, fontFamily: theme.fontMeta, letterSpacing: theme.metaTracking },
                ]}
              >
                {r.statusLabel}
              </Text>
            </View>

            {/* 2. Station Name */}
            <Text
              numberOfLines={2}
              style={[
                styles.stationTitle,
                { color: theme.ink, fontFamily: theme.fontTitle },
                isMatrix && styles.matrixTitleGlow,
              ]}
            >
              {titleText}
            </Text>

            {/* 3. Single Compact Metadata Line (+ DMS coords line on Soyuz) */}
            {showFaceInfo && metaLine ? (
              <>
                <Text
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  style={[
                    styles.metaLine,
                    { color: theme.muted, fontFamily: theme.fontMeta, letterSpacing: theme.metaTracking },
                  ]}
                >
                  {metaLine}
                </Text>
                {isSoyuz && current && current.hasCoordinates ? (
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.soyuzCoordsLine,
                      { color: theme.muted, fontFamily: theme.fontMeta },
                    ]}
                  >
                    {formatDmsCoords(current.lat, current.lon)}
                  </Text>
                ) : null}
              </>
            ) : r.scanning ? (
              <Text
                numberOfLines={1}
                style={[
                  styles.metaLine,
                  { color: theme.muted, fontFamily: theme.fontMeta, letterSpacing: theme.metaTracking },
                ]}
              >
                {r.tuningHint}
              </Text>
            ) : (
              <Text
                numberOfLines={1}
                style={[
                  styles.metaLine,
                  { color: theme.muted, fontFamily: theme.fontMeta, letterSpacing: theme.metaTracking },
                ]}
              >
                {!r.globeDragged && !current ? t('globe-cue') : t('standby-sub')}
              </Text>
            )}

            {/* Inline error or aim controls only when needed */}
            {r.failedPlayer ? (
              <View style={styles.inlineRow}>
                <AlertIcon color={theme.brandDeep} size={15} />
                <Text
                  style={[styles.errorText, { color: theme.brandDeep, fontFamily: theme.fontMeta }]}
                  numberOfLines={1}
                >
                  {r.errorHint}
                </Text>
                <Pressable onPress={r.retry} style={styles.inlineBtn}>
                  <Text style={[styles.inlineBtnText, { color: theme.ink, fontFamily: theme.fontMeta }]}>
                    {t('retry')}
                  </Text>
                </Pressable>
                <Pressable onPress={r.tune} style={styles.inlineBtn}>
                  <Text style={[styles.inlineBtnText, { color: theme.ink, fontFamily: theme.fontMeta }]}>
                    {t('next')}
                  </Text>
                </Pressable>
              </View>
            ) : r.aimControls ? (
              <View style={styles.inlineRow}>
                {!r.aimNearby ? (
                  <Pressable
                    onPress={r.searchNearby}
                    style={[
                      styles.aimBtn,
                      {
                        backgroundColor: theme.chipBg,
                        borderRadius: theme.radiusCard,
                        borderWidth: theme.borderWidth,
                        borderColor: theme.borderColor,
                      },
                    ]}
                  >
                    <Text style={[styles.aimBtnText, { color: theme.ink, fontFamily: theme.fontMeta }]}>
                      {t('search-nearby')}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={r.cancelAim}
                  style={[
                    styles.aimBtn,
                    {
                      backgroundColor: theme.panel,
                      borderRadius: theme.radiusCard,
                      borderWidth: theme.borderWidth,
                      borderColor: theme.borderColor,
                    },
                  ]}
                >
                  <Text style={[styles.aimBtnText, { color: theme.muted, fontFamily: theme.fontMeta }]}>
                    {t('cancel')}
                  </Text>
                </Pressable>
              </View>
            ) : r.scanning ? (
              <View style={styles.inlineRow}>
                <Pressable
                  onPress={r.cancelAim}
                  style={[
                    styles.aimBtn,
                    {
                      backgroundColor: theme.panel,
                      borderRadius: theme.radiusCard,
                      borderWidth: theme.borderWidth,
                      borderColor: theme.borderColor,
                    },
                  ]}
                >
                  <Text style={[styles.aimBtnText, { color: theme.muted, fontFamily: theme.fontMeta }]}>
                    {t('cancel')}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Unified Horizontal Control Deck */}
          <View style={styles.controlsRow}>
            <Pressable
              onPress={r.toggleFav}
              disabled={r.favoriteDisabled}
              accessibilityLabel={t('fav-aria')}
              accessibilityState={{ selected: r.isFav, disabled: r.favoriteDisabled }}
              style={({ pressed }) => [
                styles.outerBtn,
                { opacity: r.favoriteDisabled ? 0.35 : pressed ? 0.65 : 1 },
              ]}
            >
              <FavoriteHeart filled={r.isFav} size={23} theme={theme} />
            </Pressable>

            <View style={styles.primaryCluster}>
              {isSoyuz ? (
                <SoyuzToggleSwitch
                  playing={r.wantPlay && !r.scanning}
                  disabled={r.scanning}
                  dark={theme.dark}
                  inkColor={theme.ink}
                  onPress={r.togglePlay}
                  accessibilityLabel={r.wantPlay ? t('pause-aria') : t('play-aria')}
                />
              ) : (
                <Pressable
                  onPress={r.togglePlay}
                  disabled={r.scanning}
                  accessibilityLabel={r.wantPlay ? t('pause-aria') : t('play-aria')}
                  style={({ pressed }) => [
                    styles.playBtn,
                    {
                      backgroundColor: playBg,
                      borderRadius: theme.radiusPlay,
                      borderWidth: theme.playBorderless
                        ? 0
                        : theme.playOutline
                        ? 1.5
                        : theme.borderWidth,
                      borderColor: theme.playBorderless
                        ? 'transparent'
                        : theme.playOutline
                        ? theme.ink
                        : theme.borderColor,
                      opacity: r.scanning ? 0.5 : 1,
                      transform: [{ scale: pressed ? 0.92 : 1 }],
                    },
                  ]}
                >
                  {r.wantPlay && !r.scanning ? (
                    <View style={styles.pauseBars}>
                      <View
                        style={[
                          styles.pauseBar,
                          { backgroundColor: playFg },
                          theme.playBorderless && styles.matrixPauseBar,
                        ]}
                      />
                      <View
                        style={[
                          styles.pauseBar,
                          { backgroundColor: playFg },
                          theme.playBorderless && styles.matrixPauseBar,
                        ]}
                      />
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.playTriangle,
                        theme.playBorderless && styles.matrixPlayTriangle,
                        {
                          borderLeftColor:
                            r.scanning && !theme.playOutline && !theme.playBorderless
                              ? theme.ink
                              : playFg,
                          opacity: r.scanning ? 0.45 : 1,
                        },
                      ]}
                    />
                  )}
                </Pressable>
              )}

              <Pressable
                onPress={r.tune}
                disabled={r.shuffleLocked}
                accessibilityLabel={t('shuffle-aria')}
                style={({ pressed }) => [
                  isSoyuz ? styles.soyuzShuffleBtn : styles.shufflePill,
                  {
                    backgroundColor: theme.brand,
                    borderRadius: theme.radiusButton,
                    borderWidth: isMatrix ? 0 : isSoyuz ? 1 : theme.borderWidth,
                    borderColor: isMatrix
                      ? 'transparent'
                      : isSoyuz
                      ? '#B8742E'
                      : theme.borderWidth > 0
                      ? theme.brandDeep
                      : 'transparent',
                    opacity: r.shuffleLocked ? 0.65 : 1,
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  },
                  isMatrix && styles.matrixShuffleGlow,
                ]}
              >
                <ShuffleIcon color={shuffleFg} size={isSoyuz ? 16 : 19} />
                <Text
                  style={[
                    isSoyuz ? styles.soyuzShuffleText : styles.shufflePillText,
                    { color: shuffleFg, fontFamily: isSoyuz ? theme.fontMeta : theme.fontTitle },
                  ]}
                >
                  {r.shuffleLocked
                    ? t('shuffle-busy')
                    : isSoyuz && !r.isZh
                    ? t('shuffle').toUpperCase()
                    : t('shuffle')}
                </Text>
                {isSoyuz ? <View pointerEvents="none" style={styles.soyuzShuffleHighlight} /> : null}
              </Pressable>
            </View>

            <Pressable
              onPress={handleShare}
              disabled={shareDisabled}
              accessibilityLabel={t('share-aria')}
              style={({ pressed }) => [
                styles.outerBtn,
                { opacity: shareDisabled ? 0.35 : pressed ? 0.65 : 1 },
              ]}
            >
              <ShareIcon color={theme.ink} size={21} />
            </Pressable>
          </View>

          {/* Volume Control (Wide Web only) */}
          {wide && Platform.OS === 'web' ? (
            <View style={styles.volumeRow}>
              <Pressable
                onPress={r.toggleMute}
                accessibilityLabel={r.muted || r.volume === 0 ? t('unmute-aria') : t('mute-aria')}
                style={[styles.muteBtn, { backgroundColor: theme.chipBg }]}
              >
                <VolumeIcon muted={r.muted || r.volume === 0} theme={theme} />
              </Pressable>
              <input
                type="range"
                min={0}
                max={100}
                value={r.muted ? 0 : r.volume}
                onChange={(e) => r.setVolume(Number(e.target.value))}
                aria-label={t('volume-aria')}
                style={{ flex: 1, accentColor: theme.brand, cursor: 'pointer' }}
              />
              <Text style={[styles.volumePct, { color: theme.muted }]}>
                {r.muted ? 0 : r.volume}%
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    height: 48,
    width: '100%',
    alignSelf: 'center',
  },
  bookBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -10,
  },
  headerWide: {
    maxWidth: 1160,
    paddingHorizontal: 32,
  },
  headerNarrow: {
    paddingHorizontal: 20,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sleepPill: {
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sleepText: {
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  body: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    alignSelf: 'center',
  },
  bodyWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 1120,
    paddingHorizontal: 40,
    gap: 56,
  },
  bodyNarrow: {
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'space-between',
  },
  globeSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    minHeight: 220,
  },
  globeSlotWide: {
    height: '100%',
    paddingVertical: 16,
  },
  globeSlotNarrow: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  globeBox: {
    width: '100%',
    height: '100%',
  },
  globeBoxWide: {
    maxWidth: 520,
    maxHeight: 520,
  },
  globeBoxNarrow: {
    maxWidth: 400,
    maxHeight: 400,
  },
  deck: {
    flexShrink: 0,
    alignItems: 'center',
  },
  deckWide: {
    width: 380,
    maxWidth: '42%',
    paddingVertical: 20,
  },
  deckNarrow: {
    width: '100%',
    paddingTop: 4,
    paddingBottom: 16,
  },
  infoStack: {
    width: '100%',
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 4,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  lampDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  stationTitle: {
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 28,
  },
  metaLine: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
  },
  inlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  errorText: {
    fontSize: 12.5,
    flexShrink: 1,
    textAlign: 'center',
  },
  inlineBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  inlineBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  aimBtn: {
    minHeight: 32,
    paddingHorizontal: 14,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aimBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  controlsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 6,
    gap: 16,
  },
  primaryCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  outerBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseBars: {
    flexDirection: 'row',
    gap: 5,
  },
  pauseBar: {
    width: 4.5,
    height: 17,
    borderRadius: 1.5,
  },
  playTriangle: {
    width: 0,
    height: 0,
    marginLeft: 3.5,
    borderTopWidth: 9,
    borderBottomWidth: 9,
    borderLeftWidth: 15,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  shufflePill: {
    height: 54,
    paddingHorizontal: 22,
    borderRadius: 27,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shufflePillText: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  volumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    paddingHorizontal: 24,
    paddingTop: 16,
  },
  muteBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  volumePct: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    minWidth: 36,
    textAlign: 'right',
  },
  matrixTitleGlow: {
    textShadowColor: 'rgba(53, 245, 116, 0.35)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  matrixShuffleGlow: {
    shadowColor: '#1DF266',
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  matrixPlayTriangle: {
    borderTopWidth: 11,
    borderBottomWidth: 11,
    borderLeftWidth: 18,
  },
  matrixPauseBar: {
    width: 5.5,
    height: 20,
    borderRadius: 1.5,
  },
  soyuzHeaderCenter: {
    position: 'absolute',
    left: 56,
    right: 56,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soyuzHeaderTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  soyuzCoordsLine: {
    fontSize: 11.5,
    letterSpacing: 0.6,
    fontVariant: ['tabular-nums'],
    opacity: 0.85,
  },
  soyuzSwitchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
  },
  soyuzIndPause: {
    flexDirection: 'row',
    gap: 2.5,
    alignItems: 'center',
  },
  soyuzIndBar: {
    width: 2.5,
    height: 11,
    borderRadius: 1,
  },
  soyuzIndPlay: {
    width: 0,
    height: 0,
    borderTopWidth: 5.5,
    borderBottomWidth: 5.5,
    borderLeftWidth: 9,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  soyuzTrack: {
    width: 58,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    padding: 3,
    justifyContent: 'center',
  },
  soyuzThumb: {
    width: 26,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  soyuzThumbHighlight: {
    width: 10,
    height: 10,
    borderRadius: 5,
    opacity: 0.65,
    marginTop: -4,
  },
  soyuzShuffleBtn: {
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1.5 },
    elevation: 2,
  },
  soyuzShuffleHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1.5,
    backgroundColor: 'rgba(255, 250, 240, 0.42)',
  },
  soyuzShuffleText: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
});

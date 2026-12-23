import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FavoriteHeart } from './Icons';
import { loadAvailableCountryCodes, searchCountries } from './radio';
import { SignalBars } from './RadioScreen';
import { SheetFrame } from './SheetFrame';
import { countrySummary, dayHeading } from './i18n';
import { useRadio } from './store';
import type { FootRow, Station } from './types';

function StationRowContent({
  station,
  subtitle,
  status,
  live,
  still,
}: {
  station: Station;
  subtitle: string;
  status: string;
  live: boolean;
  still: boolean;
}) {
  const { uiTheme: theme } = useRadio();
  return (
    <View style={styles.stationDetails}>
      <View
        style={[
          styles.flagTile,
          {
            backgroundColor: theme.chipBg,
            borderRadius: Math.min(14, theme.radiusCard),
            borderWidth: theme.borderWidth,
            borderColor: theme.borderColor,
          },
        ]}
      >
        <Text style={styles.flagText}>{station.flag}</Text>
      </View>
      <View style={styles.stationTextCol}>
        <Text
          numberOfLines={1}
          style={[styles.stationName, { color: theme.ink, fontFamily: theme.fontTitle }]}
        >
          {station.name}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={[styles.stationSub, { color: theme.muted, fontFamily: theme.fontMeta }]}
          >
            {subtitle}
          </Text>
        ) : null}
        {status ? (
          <View style={styles.rowStatus}>
            {live ? (
              <SignalBars color={theme.brandDeep} width={12} height={11} barWidth={2.5} gap={1.5} still={still} />
            ) : null}
            <Text style={[styles.rowStatusText, { color: theme.brandDeep, fontFamily: theme.fontMeta }]}>
              {status}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function CountryList({ bottomPad }: { bottomPad: number }) {
  const { uiTheme: theme, t, isZh, wide, aimCountry } = useRadio();
  const [query, setQuery] = useState('');
  const [available, setAvailable] = useState<Set<string> | null>(null);

  useEffect(() => {
    const request = new AbortController();
    // Offline the full list still shows; an empty country is reported when it is tuned.
    loadAvailableCountryCodes(request.signal).then(setAvailable).catch(() => undefined);
    return () => request.abort();
  }, []);

  const countries = useMemo(() => searchCountries(query, isZh, available), [query, isZh, available]);
  const sidePad = wide ? 28 : 20;

  return (
    <>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('countries-search')}
        placeholderTextColor={theme.muted}
        accessibilityLabel={t('countries-search')}
        autoCorrect={false}
        clearButtonMode="while-editing"
        returnKeyType="search"
        style={[
          styles.countryInput,
          {
            marginHorizontal: sidePad,
            color: theme.ink,
            backgroundColor: theme.panel,
            borderColor: theme.dash,
            borderRadius: theme.radiusCard,
            fontFamily: theme.fontMeta,
          },
        ]}
      />
      <FlatList
        data={countries}
        keyExtractor={(c) => c.cc}
        initialNumToRender={16}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: sidePad, paddingBottom: bottomPad }}
        ListEmptyComponent={
          <Text style={[styles.emptyBody, { color: theme.muted, textAlign: 'center', paddingVertical: 36 }]}>
            {t('countries-none')}
          </Text>
        }
        renderItem={({ item: c }) => (
          <Pressable
            onPress={() => aimCountry(c)}
            accessibilityRole="button"
            accessibilityLabel={c.label}
            style={({ pressed }) => [styles.countryRow, { borderBottomColor: theme.dash, opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={styles.flagText}>{c.flag}</Text>
            <Text numberOfLines={1} style={[styles.countryName, { color: theme.ink, fontFamily: theme.fontTitle }]}>
              {c.label}
            </Text>
          </Pressable>
        )}
      />
    </>
  );
}

export function LibraryScreen() {
  const r = useRadio();
  const { uiTheme: theme, t, wide, current } = r;
  const insets = useSafeAreaInsets();
  const showingHistory = r.bookTab === 'history';
  const currentId = current?.id ?? '';
  const now = useMemo(() => Date.now(), [r.footprint.recent]);

  const listBottomPad = wide ? 16 : Math.max(24, insets.bottom + 12);

  return (
    <SheetFrame
      visible={r.libraryOpen}
      onClose={r.closeLibrary}
      closeLabel={t('settings-done')}
      showToast={!r.settingsOpen}
      sheetStyle={wide ? styles.sheetWide : { height: '86%' }}
    >
      {(dragHandlers) => (
        <>
          <View {...dragHandlers}>
            {/* Grabber */}
            {!wide ? (
              <View style={styles.grabberWrap}>
                <View style={[styles.grabber, { backgroundColor: theme.dash }]} />
              </View>
            ) : null}

            {/* Header */}
            <View style={[styles.header, wide ? styles.headerWide : styles.headerNarrow]}>
              <View style={styles.headerTitleCol}>
                <Text
                  accessibilityRole="header"
                  style={[styles.headerTitle, { color: theme.ink, fontFamily: theme.fontTitle }]}
                >
                  {t('tab-library')}
                </Text>
                {showingHistory && r.footprint.countryCount > 0 ? (
                  <Pressable onPress={r.toggleCountries} accessibilityRole="button" hitSlop={6}>
                    <Text style={[styles.headerMeta, { color: theme.muted, fontFamily: theme.fontMeta }]}>
                      {t('recent-countries')} {r.showCountries ? '▴' : '▾'}
                    </Text>
                  </Pressable>
                ) : r.bookTab === 'favorites' && (r.favoritesLoaded || r.favorites.length > 0) ? (
                  <Text style={[styles.headerMeta, { color: theme.muted, fontFamily: theme.fontMeta }]}>
                    {r.favorites.length === 1
                      ? t('book-station-one')
                      : t('favs-count', { n: String(r.favorites.length) })}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={r.closeLibrary}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.doneBtn,
                  {
                    backgroundColor: theme.chipBg,
                    borderRadius: theme.radiusCard,
                    borderWidth: theme.borderWidth,
                    borderColor: theme.borderColor,
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  },
                ]}
              >
                <Text style={[styles.doneText, { color: theme.ink, fontFamily: theme.fontTitle }]}>
                  {t('settings-done')}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Segmented Control */}
          <View
            style={[
              styles.segmented,
              {
                backgroundColor: theme.chipBg,
                borderRadius: theme.radiusCard,
                borderWidth: theme.borderWidth,
                borderColor: theme.borderColor,
              },
              wide ? { marginHorizontal: 28, marginBottom: 14, maxWidth: 360 } : { marginHorizontal: 20, marginBottom: 10 },
            ]}
          >
            {(['favorites', 'history', 'countries'] as const).map((section) => {
              const active = r.bookTab === section;
              return (
                <Pressable
                  key={section}
                  onPress={() => r.setBookTab(section)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.segmentBtn,
                    { borderRadius: Math.max(2, theme.radiusCard - 3) },
                    active && { backgroundColor: theme.segment },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? theme.ink : theme.muted, fontFamily: theme.fontTitle },
                    ]}
                  >
                    {t(section === 'history' ? 'tab-footprint' : section === 'countries' ? 'tab-countries' : 'tab-favorites')}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Favorites Tab */}
          {r.bookTab === 'countries' ? (
            <CountryList bottomPad={listBottomPad} />
          ) : !showingHistory ? (
            <FlatList<Station>
              data={r.favorites}
              keyExtractor={(s) => s.id}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: wide ? 28 : 20,
                paddingBottom: listBottomPad,
              }}
              ListEmptyComponent={
                r.favoritesError ? (
                  <Pressable onPress={r.reloadFavorites} style={styles.retryFavsBtn}>
                    <Text style={{ color: theme.brandDeep, fontWeight: '600' }}>{t('favorites-read-error')}</Text>
                  </Pressable>
                ) : r.favoritesLoaded ? (
                  <View style={[styles.emptyCard, { borderColor: theme.dash, borderRadius: theme.radiusCard }]}>
                    <FavoriteHeart filled={false} size={32} theme={theme} />
                    <Text style={[styles.emptyTitle, { color: theme.ink, fontFamily: theme.fontTitle }]}>
                      {t('favs-empty-title')}
                    </Text>
                    <Text style={[styles.emptyBody, { color: theme.muted, fontFamily: theme.fontMeta }]}>
                      {t('favs-empty-body')}
                    </Text>
                    <Pressable
                      onPress={r.goRadioAndTune}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.emptyCta,
                        {
                          backgroundColor: theme.ink,
                          borderRadius: theme.radiusButton,
                          transform: [{ scale: pressed ? 0.96 : 1 }],
                        },
                      ]}
                    >
                      <Text style={[styles.emptyCtaText, { color: theme.paper, fontFamily: theme.fontTitle }]}>
                        {t('favs-go')}
                      </Text>
                    </Pressable>
                  </View>
                ) : undefined
              }
              renderItem={({ item: s }) => {
                const isCurrent = s.id === currentId;
                const status = isCurrent ? r.listStatus : '';
                return (
                  <View
                    style={[
                      styles.cardRow,
                      {
                        backgroundColor: theme.panel,
                        borderRadius: theme.radiusCard,
                        borderColor: isCurrent && status ? theme.brand : theme.borderColor,
                        borderWidth: isCurrent && status ? 1.5 : theme.borderWidth,
                      },
                    ]}
                  >
                    <Pressable
                      onPress={() => r.playStation(s)}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.cardMain, { opacity: pressed ? 0.8 : 1 }]}
                    >
                      <StationRowContent
                        station={s}
                        subtitle={s.tagline}
                        status={status}
                        live={isCurrent && r.playing}
                        still={r.reducedMotion}
                      />
                    </Pressable>
                    {isCurrent && r.confirmedId === currentId && !r.scanning && !r.failedPlayer ? (
                      <Pressable
                        onPress={r.transport}
                        accessibilityRole="button"
                        hitSlop={4}
                        style={({ pressed }) => [
                          styles.transportBtn,
                          {
                            backgroundColor: theme.chipBg,
                            borderRadius: theme.radiusCard,
                            borderWidth: theme.borderWidth,
                            borderColor: theme.borderColor,
                            opacity: pressed ? 0.72 : 1,
                          },
                        ]}
                      >
                        <Text style={[styles.transportText, { color: theme.ink, fontFamily: theme.fontMeta }]}>
                          {r.wantPlay ? t('pause-aria') : t('play-aria')}
                        </Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => r.removeFav(s)}
                      disabled={r.savingFavorite}
                      accessibilityRole="button"
                      accessibilityLabel={t('unfav-aria', { n: s.name })}
                      style={({ pressed }) => [
                        styles.unfavBtn,
                        {
                          borderRadius: theme.radiusCard,
                          opacity: r.savingFavorite ? 0.45 : pressed ? 0.6 : 1,
                        },
                      ]}
                    >
                      <FavoriteHeart filled size={21} theme={theme} />
                    </Pressable>
                  </View>
                );
              }}
            />
          ) : (
            /* Footprint Tab */
            <FlatList<FootRow>
              data={r.footprint.recent}
              keyExtractor={(row) => row.station.id}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: wide ? 28 : 20,
                paddingBottom: listBottomPad,
              }}
              ListHeaderComponent={
                <View style={styles.footHeader}>
                  {r.footprint.stationCount > 0 ? (
                    <Pressable
                      onPress={r.toggleCountries}
                      style={[
                        styles.summaryCard,
                        {
                          backgroundColor: theme.panel,
                          borderRadius: theme.radiusCard,
                          borderWidth: theme.borderWidth,
                          borderColor: theme.borderColor,
                        },
                      ]}
                    >
                      <View style={styles.summaryTextCol}>
                        <Text style={[styles.summaryKicker, { color: theme.brandDeep, fontFamily: theme.fontMeta }]}>
                          {t('foot-summary-title')}
                        </Text>
                        <Text style={[styles.summaryBody, { color: theme.ink, fontFamily: theme.fontTitle }]}>
                          {r.footprint.countryCount === 1
                            ? t('foot-summary-one', { stations: String(r.footprint.stationCount) })
                            : t('foot-summary-body', {
                                countries: String(r.footprint.countryCount),
                                stations: String(r.footprint.stationCount),
                              })}
                        </Text>
                      </View>
                      <Text style={{ color: theme.muted, fontSize: 14 }}>
                        {r.showCountries ? '▴' : '▾'}
                      </Text>
                    </Pressable>
                  ) : null}

                  {r.showCountries && r.footprint.countries.length > 0 ? (
                    <View style={styles.countryChips}>
                      <Pressable
                        onPress={() => r.filterHistory('')}
                        style={[
                          styles.countryChip,
                          {
                            backgroundColor: r.historyCountry === '' ? theme.chipBg : theme.panel,
                            borderRadius: theme.radiusCard,
                            borderWidth: theme.borderWidth,
                            borderColor: theme.borderColor,
                          },
                        ]}
                      >
                        <Text style={[styles.countryChipText, { color: theme.ink, fontFamily: theme.fontMeta }]}>
                          {t('show-all')}
                        </Text>
                      </Pressable>
                      {r.footprint.countries.map((c) => {
                        const active = r.historyCountry === c.cc;
                        return (
                          <Pressable
                            key={c.cc}
                            onPress={() => r.filterHistory(c.cc)}
                            style={[
                              styles.countryChip,
                              {
                                backgroundColor: active ? theme.chipBg : theme.panel,
                                borderRadius: theme.radiusCard,
                                borderWidth: theme.borderWidth,
                                borderColor: active ? theme.brand : theme.borderColor,
                              },
                            ]}
                          >
                            <Text style={[styles.countryChipText, { color: theme.ink, fontFamily: theme.fontMeta }]}>
                              {c.flag} {countrySummary(t, c)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  {r.historyCountry !== '' && r.footprint.recent.length === 0 ? (
                    <Text style={[styles.emptyBody, { color: theme.muted, marginVertical: 12 }]}>
                      {t('no-recent-country')}
                    </Text>
                  ) : null}

                  {r.footprint.recent.length > 0 ? (
                    <Text style={[styles.recentHeading, { color: theme.ink }]}>{t('recent-heading')}</Text>
                  ) : null}
                </View>
              }
              ListEmptyComponent={
                r.footprint.stationCount === 0 ? (
                  <Text style={[styles.emptyBody, { color: theme.muted, textAlign: 'center', paddingVertical: 36 }]}>
                    {t('foot-empty')}
                  </Text>
                ) : undefined
              }
              renderItem={({ item: row }) => {
                const s = row.station;
                const isCurrent = s.id === currentId;
                const status = isCurrent ? r.listStatus : '';
                return (
                  <View>
                    {row.startsDay ? (
                      <Text style={[styles.dayHeading, { color: theme.muted }]}>
                        {dayHeading(t, row.at, now, r.utcOffset, r.isZh)}
                      </Text>
                    ) : null}
                    <View
                      style={[
                        styles.cardRow,
                        {
                          backgroundColor: theme.panel,
                          borderRadius: theme.radiusCard,
                          borderColor: isCurrent && status ? theme.brand : theme.borderColor,
                          borderWidth: isCurrent && status ? 1.5 : theme.borderWidth,
                        },
                      ]}
                    >
                      <Pressable
                        onPress={() => r.playStation(s)}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.cardMain, { opacity: pressed ? 0.8 : 1 }]}
                      >
                        <StationRowContent
                          station={s}
                          subtitle={s.tagline}
                          status={status}
                          live={isCurrent && r.playing}
                          still={r.reducedMotion}
                        />
                      </Pressable>
                      {isCurrent && r.confirmedId === currentId && !r.scanning && !r.failedPlayer ? (
                        <Pressable
                          onPress={r.transport}
                          accessibilityRole="button"
                          hitSlop={4}
                          style={({ pressed }) => [
                            styles.transportBtn,
                            {
                              backgroundColor: theme.chipBg,
                              borderRadius: theme.radiusCard,
                              borderWidth: theme.borderWidth,
                              borderColor: theme.borderColor,
                              opacity: pressed ? 0.72 : 1,
                            },
                          ]}
                        >
                          <Text style={[styles.transportText, { color: theme.ink, fontFamily: theme.fontMeta }]}>
                            {r.wantPlay ? t('pause-aria') : t('play-aria')}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              }}
            />
          )}
        </>
      )}
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  countryInput: {
    flexShrink: 0,
    height: 44,
    marginBottom: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    // Below 16px, iOS Safari zooms the page on focus.
    fontSize: 16,
  },
  countryRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  countryName: {
    flex: 1,
    fontSize: 16,
  },
  sheetWide: {
    width: 560,
    maxWidth: '100%',
    height: '82%',
    maxHeight: 720,
    paddingTop: 18,
  },
  grabberWrap: {
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grabber: {
    width: 40,
    height: 5,
    borderRadius: 3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  headerWide: {
    paddingHorizontal: 28,
  },
  headerNarrow: {
    paddingHorizontal: 20,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  headerMeta: {
    fontSize: 13,
    fontWeight: '500',
  },
  doneBtn: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: {
    fontSize: 14,
    fontWeight: '600',
  },
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 16,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  segmentText: {
    fontSize: 15,
    fontWeight: '600',
  },
  retryFavsBtn: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  emptyCard: {
    marginTop: 28,
    paddingVertical: 28,
    paddingHorizontal: 24,
    borderRadius: 22,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  emptyCta: {
    minHeight: 44,
    paddingHorizontal: 22,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  emptyCtaText: {
    fontSize: 14,
    fontWeight: '600',
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
    marginBottom: 8,
    borderRadius: 16,
    gap: 10,
  },
  cardMain: {
    flex: 1,
    minWidth: 0,
  },
  stationDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flagTile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flagText: {
    fontSize: 24,
  },
  stationTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  stationName: {
    fontSize: 16,
    fontWeight: '600',
  },
  stationSub: {
    fontSize: 12.5,
  },
  rowStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  rowStatusText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  transportBtn: {
    minWidth: 52,
    minHeight: 36,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transportText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  unfavBtn: {
    width: 44,
    height: 44,
    marginLeft: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footHeader: {
    gap: 12,
    marginBottom: 8,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    gap: 12,
  },
  summaryTextCol: {
    flex: 1,
    gap: 2,
  },
  summaryKicker: {
    fontSize: 13,
    fontWeight: '600',
  },
  summaryBody: {
    fontSize: 15,
    fontWeight: '600',
  },
  countryChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  countryChip: {
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 17,
    justifyContent: 'center',
  },
  countryChipText: {
    fontSize: 13,
    fontWeight: '500',
  },
  recentHeading: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 4,
  },
  dayHeading: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 6,
    marginLeft: 4,
  },
});

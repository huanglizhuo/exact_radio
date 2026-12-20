import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { MOBILE_GLOBE_HTML } from './mobile-globe-html';

export interface GlobeViewProps {
  searching: boolean;
  stationId: string;
  lat: number;
  lon: number;
  hasCoordinates: boolean;
  cc: string;
  still: boolean;
  dark: boolean;
  bgColor?: string;
  aiming: boolean;
  theme: string;
  visible: boolean;
  locked: boolean;
  onDragStart: () => void;
  onDragCancel: () => void;
  onSettle: (lat: number, lon: number) => void;
  ariaLabel?: string;
}

// Bridge `window.parent.postMessage` inside mobile-globe.html to React Native WebView.
const BRIDGE_JS = `
(function() {
  window.parent = {
    postMessage: function(msg) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(String(msg));
      }
    }
  };
})();
true;
`;

export function GlobeView({
  searching,
  stationId,
  lat,
  lon,
  hasCoordinates,
  cc,
  still,
  dark,
  bgColor,
  aiming,
  theme,
  visible,
  locked,
  onDragStart,
  onDragCancel,
  onSettle,
  ariaLabel,
}: GlobeViewProps) {
  const webViewRef = useRef<WebView<{}>>(null);
  const readyRef = useRef(false);
  const releaseRef = useRef('');

  const frame = useMemo(
    () =>
      `globe|${searching}|${encodeURIComponent(stationId)}|${lat}|${lon}|${hasCoordinates}|${cc}|${still}|${dark}|${aiming}|${theme}|${visible}|${locked}`,
    [searching, stationId, lat, lon, hasCoordinates, cc, still, dark, aiming, theme, visible, locked],
  );
  const frameRef = useRef(frame);
  frameRef.current = frame;

  const source = useMemo(() => ({ html: MOBILE_GLOBE_HTML }), []);

  const pushFrame = useCallback(
    (msg: string) => {
      const bgOverride =
        bgColor === 'transparent'
          ? `document.documentElement.style.backgroundColor='transparent';document.body.style.backgroundColor='transparent';`
          : `document.documentElement.style.backgroundColor=${JSON.stringify(bgColor || '')};document.body.style.backgroundColor=${JSON.stringify(bgColor || '')};`;
      const js = `window.dispatchEvent(new MessageEvent('message', { data: ${JSON.stringify(msg)} }));${bgOverride}true;`;
      webViewRef.current?.injectJavaScript(js);
    },
    [bgColor],
  );

  useEffect(() => {
    if (readyRef.current) pushFrame(frame);
  }, [frame, pushFrame]);

  const handleShouldStartLoad = useCallback((request: { url: string }) => {
    const url = request.url || '';
    return url === '' || url === 'about:blank' || url.startsWith('data:');
  }, []);

  const handleMessage = (event: WebViewMessageEvent) => {
    const message = event.nativeEvent.data;
    if (message === 'ready') {
      readyRef.current = true;
      pushFrame(frameRef.current);
      return;
    }
    if (message === 'drag') {
      releaseRef.current = '';
      onDragStart();
      return;
    }
    if (message === 'cancel') {
      releaseRef.current = '';
      onDragCancel();
      return;
    }
    if (message.startsWith('release:')) {
      releaseRef.current = message.slice('release:'.length);
      return;
    }
    if (releaseRef.current && message.startsWith('[')) {
      try {
        const [ticket, nextLat, nextLon] = JSON.parse(message) as [string, number, number];
        if (
          ticket === releaseRef.current &&
          Number.isFinite(nextLat) &&
          Math.abs(nextLat) <= 90 &&
          Number.isFinite(nextLon) &&
          Math.abs(nextLon) <= 180
        ) {
          releaseRef.current = '';
          onSettle(nextLat, nextLon);
        }
      } catch {
        // Ignore malformed frame messages.
      }
    }
  };

  return (
    <View style={styles.container} accessibilityLabel={ariaLabel}>
      <WebView<{}>
        ref={webViewRef}
        originWhitelist={['about:blank', 'data:*']}
        onShouldStartLoadWithRequest={handleShouldStartLoad}
        source={source}
        injectedJavaScriptBeforeContentLoaded={BRIDGE_JS}
        onMessage={handleMessage}
        scrollEnabled={false}
        bounces={false}
        scalesPageToFit={false}
        setBuiltInZoomControls={false}
        setDisplayZoomControls={false}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        javaScriptEnabled
        style={styles.webview}
        containerStyle={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});

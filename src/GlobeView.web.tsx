import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Asset } from 'expo-asset';
import { bindGlobeCanvas } from './globe-canvas';
import type { GlobeViewProps } from './GlobeView';

export function GlobeView(props: GlobeViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controller = useRef<ReturnType<typeof bindGlobeCanvas>>(undefined);

  useEffect(() => {
    if (!canvasRef.current) return;
    controller.current = bindGlobeCanvas(canvasRef.current, Asset.fromModule(require('../assets/soyuz-earth.jpg')).uri);
    return () => controller.current?.dispose();
  }, []);

  useEffect(() => {
    controller.current?.update(props);
  }, [
    props.searching,
    props.stationId,
    props.lat,
    props.lon,
    props.hasCoordinates,
    props.cc,
    props.still,
    props.dark,
    props.aiming,
    props.theme,
    props.visible,
    props.locked,
    props.onDragStart,
    props.onDragCancel,
    props.onSettle,
  ]);

  return (
    <View style={styles.container} accessibilityLabel={props.ariaLabel}>
      <canvas
        ref={canvasRef}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          touchAction: 'none',
          userSelect: 'none',
          cursor: props.locked ? 'default' : 'grab',
        }}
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
});

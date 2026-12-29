import React from 'react';
import { StyleSheet, ViewProps } from 'react-native';
import { requireNativeView } from 'expo';

const NativeEdgePress = requireNativeView<ViewProps>('EdgePress');

/**
 * Fills its parent, unseen, and keeps Android's back swipe out of it. Without it a press near the edge of the screen
 * that slides even a little is taken as the start of that swipe, and the button does not react. Android allows this for
 * at most 200dp of each edge. The native part is in modules/edge-press.
 */
export default function EdgePress() {
  return <NativeEdgePress pointerEvents="none" style={StyleSheet.absoluteFill} />;
}

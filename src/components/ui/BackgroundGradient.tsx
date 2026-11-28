import React from 'react';
import { View, StyleSheet } from 'react-native';

/** Nền pastel ấm đồng bộ bảng màu minh họa (xanh bạc hà, nắng vàng dịu, san hô nhạt). */
export function BackgroundGradient() {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#F5FBF8', overflow: 'hidden' }]}>
      <View
        className="absolute -top-20 -left-16 w-80 h-80 rounded-full pointer-events-none"
        style={{ backgroundColor: '#CCF4E5', opacity: 0.55 }}
      />
      <View
        className="absolute top-1/4 -right-24 w-72 h-72 rounded-full pointer-events-none"
        style={{ backgroundColor: '#FDE8B2', opacity: 0.48 }}
      />
      <View
        className="absolute bottom-24 -left-12 w-72 h-72 rounded-full pointer-events-none"
        style={{ backgroundColor: '#FFDAD5', opacity: 0.36 }}
      />
      <View
        className="absolute bottom-10 right-6 w-56 h-56 rounded-full pointer-events-none"
        style={{ backgroundColor: '#D6EFFC', opacity: 0.42 }}
      />
    </View>
  );
}

// components/Lamp.js
// An interactive desk lamp. Tapping the hanging cord calls onPull (the parent
// cycles the accent color); the bulb, light cone and floor pool all glow in the
// current theme color. Pure React Native Views + the built-in Animated API, so
// it works on web and native with no extra runtime dependencies.
import React, { useRef } from 'react';
import { View, StyleSheet, Animated, TouchableWithoutFeedback } from 'react-native';

// One upward-apex triangle = a slice of the light beam. Several stacked slices
// of decreasing width + increasing opacity read as a soft, bright-cored cone.
function ConeLayer({ halfWidth, height, color, opacity }) {
  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        width: 0,
        height: 0,
        borderLeftWidth: halfWidth,
        borderRightWidth: halfWidth,
        borderBottomWidth: height,
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
        borderBottomColor: color,
        opacity,
      }}
    />
  );
}

export default function Lamp({ glow = '#34d399', onPull }) {
  const pull = useRef(new Animated.Value(0)).current;

  const handlePull = () => {
    pull.stopAnimation();
    Animated.sequence([
      Animated.timing(pull, { toValue: 1, duration: 110, useNativeDriver: true }),
      Animated.spring(pull, { toValue: 0, friction: 4, tension: 90, useNativeDriver: true }),
    ]).start();
    onPull && onPull();
  };

  const knobY = pull.interpolate({ inputRange: [0, 1], outputRange: [0, 16] });
  const beamScale = pull.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const beamOpacity = pull.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] });

  return (
    <View style={styles.stage}>
      {/* soft radial-ish backdrop glow behind the lamp */}
      <View style={[styles.backGlow, { backgroundColor: glow, shadowColor: glow }]} />

      {/* light beam */}
      <Animated.View
        style={[styles.beamWrap, { opacity: beamOpacity, transform: [{ scaleX: beamScale }] }]}
      >
        <ConeLayer halfWidth={120} height={300} color={glow} opacity={0.08} />
        <ConeLayer halfWidth={78} height={300} color={glow} opacity={0.12} />
        <ConeLayer halfWidth={42} height={300} color={glow} opacity={0.18} />
      </Animated.View>

      {/* floor pool where the beam lands */}
      <View style={[styles.floorPool, { backgroundColor: glow, shadowColor: glow }]} />
      <View style={styles.base} />
      <View style={styles.baseStem} />

      {/* arm from base up to the head */}
      <View style={styles.arm} />
      <View style={styles.armJoint} />

      {/* lamp head (shade), tilted */}
      <View style={styles.head}>
        <View style={styles.shade} />
        <View style={[styles.shadeRim, { backgroundColor: glow, shadowColor: glow }]} />
        <View style={[styles.bulb, { backgroundColor: glow, shadowColor: glow }]} />
      </View>

      {/* pull cord + knob (tap to change color) */}
      <TouchableWithoutFeedback onPress={handlePull} accessibilitylabel="Pull the cord to change color">
        <Animated.View style={[styles.cordHit, { transform: [{ translateY: knobY }] }]}>
          <View style={styles.cord} />
          <View style={[styles.knob, { borderColor: glow, shadowColor: glow }]} />
        </Animated.View>
      </TouchableWithoutFeedback>
    </View>
  );
}

const HEAD_LEFT = 70;

const styles = StyleSheet.create({
  stage: {
    width: 260,
    height: 440,
    alignItems: 'center',
  },
  backGlow: {
    position: 'absolute',
    top: 40,
    width: 220,
    height: 220,
    borderRadius: 110,
    opacity: 0.18,
    shadowOpacity: 0.9,
    shadowRadius: 60,
    shadowOffset: { width: 0, height: 0 },
  },
  beamWrap: {
    position: 'absolute',
    top: 96,
    alignItems: 'center',
    width: 260,
  },
  floorPool: {
    position: 'absolute',
    bottom: 34,
    width: 170,
    height: 34,
    borderRadius: 85,
    opacity: 0.22,
    shadowOpacity: 0.8,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 0 },
  },
  base: {
    position: 'absolute',
    bottom: 40,
    width: 120,
    height: 16,
    borderRadius: 60,
    backgroundColor: '#1b1b1f',
    borderWidth: 1,
    borderColor: '#2a2a30',
  },
  baseStem: {
    position: 'absolute',
    bottom: 50,
    width: 26,
    height: 18,
    borderRadius: 6,
    backgroundColor: '#17171a',
  },
  arm: {
    position: 'absolute',
    bottom: 60,
    left: 118,
    width: 8,
    height: 250,
    borderRadius: 4,
    backgroundColor: '#1d1d22',
    transform: [{ rotate: '14deg' }],
  },
  armJoint: {
    position: 'absolute',
    top: 150,
    left: 150,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#26262c',
  },
  head: {
    position: 'absolute',
    top: 54,
    left: HEAD_LEFT,
    width: 130,
    alignItems: 'center',
    transform: [{ rotate: '-20deg' }],
  },
  shade: {
    width: 128,
    height: 64,
    borderTopLeftRadius: 70,
    borderTopRightRadius: 70,
    backgroundColor: '#202026',
    borderWidth: 1,
    borderColor: '#2f2f36',
  },
  shadeRim: {
    width: 120,
    height: 7,
    borderRadius: 6,
    marginTop: -3,
    opacity: 0.85,
    shadowOpacity: 0.9,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
  },
  bulb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    marginTop: 2,
    opacity: 0.95,
    shadowOpacity: 1,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 0 },
  },
  cordHit: {
    position: 'absolute',
    top: 92,
    left: 176,
    alignItems: 'center',
    padding: 8,
  },
  cord: {
    width: 2,
    height: 46,
    backgroundColor: '#3a3a42',
  },
  knob: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    backgroundColor: '#1b1b1f',
    shadowOpacity: 0.9,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
});

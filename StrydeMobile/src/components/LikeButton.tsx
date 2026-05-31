import React, { useEffect, useRef } from 'react';
import { Pressable, Text, StyleSheet, Animated } from 'react-native';
import { useTheme } from '../hooks/useTheme';

interface Props {
  liked: boolean;
  count: number;
  onPress: () => void;
  size?: 'sm' | 'md';
}

export function LikeButton({ liked, count, onPress, size = 'md' }: Props) {
  const { colors } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (liked) {
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.35, duration: 120, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 0.9,  duration: 80,  useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1,    duration: 100, useNativeDriver: true }),
      ]).start();
    }
  }, [liked]);

  const iconSize = size === 'sm' ? 16 : 20;
  const textSize = size === 'sm' ? 12 : 14;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
      hitSlop={8}
      accessibilityLabel={liked ? 'Unlike post' : 'Like post'}
      accessibilityRole="button"
    >
      <Animated.Text style={[styles.icon, { fontSize: iconSize, transform: [{ scale }] }]}>
        {liked ? '❤️' : '🤍'}
      </Animated.Text>
      <Text style={[styles.count, { fontSize: textSize, color: liked ? colors.danger : colors.textSecondary }]}>
        {count > 0 ? count : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn:     { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 8 },
  pressed: { opacity: 0.7 },
  icon:    { lineHeight: 24 },
  count:   { fontWeight: '500' },
});

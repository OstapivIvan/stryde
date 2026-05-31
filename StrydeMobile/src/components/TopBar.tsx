import React, { useMemo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { User, Sun, Moon } from 'lucide-react-native';
import { useTheme } from '../hooks/useTheme';
import { RADIUS } from '../constants';
import { Logo } from './Logo';

export function TopBar() {
  const insets          = useSafeAreaInsets();
  const router          = useRouter();
  const { colors, isDark, toggle } = useTheme();
  const styles          = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={[styles.bar, { paddingTop: insets.top + 4 }]}>
      <Logo variant="wordmark" height={22} color={colors.textPrimary} />

      <View style={styles.actions}>
        {/* Theme toggle */}
        <Pressable style={styles.iconBtn} onPress={toggle} accessibilityLabel="Toggle theme">
          {isDark
            ? <Sun  size={18} strokeWidth={1.8} color={colors.textSecondary} />
            : <Moon size={18} strokeWidth={1.8} color={colors.textSecondary} />
          }
        </Pressable>

        <Pressable
          style={styles.avatar}
          onPress={() => router.push('/profile')}
          accessibilityLabel="Profile"
        >
          <User size={16} strokeWidth={1.8} color={colors.primary} />
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof import('../hooks/useTheme').useTheme>['colors']) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      paddingHorizontal: 16,
      paddingBottom: 10,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    iconBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatar: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.primary + '22',
      borderWidth: 1.5,
      borderColor: colors.primary + '55',
      alignItems: 'center',
      justifyContent: 'center',
    },
  });

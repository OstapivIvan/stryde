import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import {
  LayoutDashboard, BarChart2, Zap,
  User, Sun, Moon, Sparkles,
} from 'lucide-react-native';
import { useTheme } from '../hooks/useTheme';
import { RADIUS } from '../constants';
import { Logo } from './Logo';

const NAV_LINKS = [
  { href: '/',                icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/stats',           icon: BarChart2,       label: 'Stats'     },
  { href: '/sessions',        icon: Zap,             label: 'Sessions'  },
  { href: '/recommendations', icon: Sparkles,        label: 'Plan'      },
] as const;

export function WebNav() {
  const router              = useRouter();
  const pathname            = usePathname();
  const { colors, isDark, toggle } = useTheme();
  const styles              = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={styles.nav as any}>
      <View style={styles.inner}>
        <Pressable onPress={() => router.push('/')} style={styles.brand}>
          <Logo variant="wordmark" height={24} />
        </Pressable>

        <View style={styles.links}>
          {NAV_LINKS.map((link) => {
            const isActive =
              link.href === '/'
                ? pathname === '/' || pathname === '/index'
                : pathname.startsWith(link.href);
            return (
              <Pressable
                key={link.href}
                onPress={() => router.push(link.href)}
                style={[styles.link, isActive && styles.linkActive]}
              >
                <link.icon
                  size={15}
                  strokeWidth={isActive ? 2.2 : 1.7}
                  color={isActive ? colors.primary : colors.textSecondary}
                />
                <Text style={[styles.linkText, isActive && styles.linkTextActive]}>
                  {link.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.actions}>
          <Pressable style={styles.iconBtn} onPress={() => router.push('/sessions/create')}>
            <Text style={styles.recordBtnText}>+ Record</Text>
          </Pressable>

          {/* Theme toggle */}
          <Pressable style={styles.iconCircle} onPress={toggle} accessibilityLabel="Toggle theme">
            {isDark
              ? <Sun  size={17} strokeWidth={1.8} color={colors.textSecondary} />
              : <Moon size={17} strokeWidth={1.8} color={colors.textSecondary} />
            }
          </Pressable>

          <Pressable style={styles.avatar} onPress={() => router.push('/profile')}>
            <User size={15} strokeWidth={1.8} color={colors.primary} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof import('../hooks/useTheme').useTheme>['colors']) =>
  StyleSheet.create({
    nav: {
      // @ts-ignore
      position: 'sticky', top: 0, zIndex: 100,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    } as any,
    inner: {
      flexDirection: 'row',
      alignItems: 'center',
      maxWidth: 1200,
      alignSelf: 'center',
      width: '100%',
      paddingHorizontal: 24,
      paddingVertical: 12,
      gap: 8,
    },
    brand: { marginRight: 16 },

    links:         { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2 },
    link:          { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.md },
    linkActive:    { backgroundColor: colors.primary + '18' },
    linkText:      { fontSize: 14, fontWeight: '500', color: colors.textSecondary },
    linkTextActive:{ color: colors.primary, fontWeight: '700' },

    actions:       { flexDirection: 'row', alignItems: 'center', gap: 8 },
    iconBtn:       { backgroundColor: colors.primary, borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingVertical: 7 },
    recordBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
    iconCircle: {
      width: 36, height: 36, borderRadius: 18,
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1, borderColor: colors.border,
      alignItems: 'center', justifyContent: 'center',
    },
    avatar: {
      width: 36, height: 36, borderRadius: 18,
      backgroundColor: colors.primary + '22',
      borderWidth: 1.5, borderColor: colors.primary + '55',
      alignItems: 'center', justifyContent: 'center',
    },
  });

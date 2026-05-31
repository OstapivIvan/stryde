import React from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react-native';
import { client } from '../src/services/api';
import { useTheme } from '../src/hooks/useTheme';

interface NotificationDto {
  id: number;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  relatedEntityId?: number;
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function notifIcon(type: string) {
  switch (type) {
    case 'Like':    return '❤️';
    case 'Comment': return '💬';
    case 'Follow':  return '👤';
    default:        return '🔔';
  }
}

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const { data, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      client.get<NotificationDto[]>('/social/notifications').then(r => r.data),
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ marginRight: 12 }}>
          <ArrowLeft size={22} strokeWidth={1.8} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.title}>Notifications</Text>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : !data?.length ? (
        <View style={styles.center}>
          <Text style={styles.emptyEmoji}>🔔</Text>
          <Text style={styles.emptyTitle}>No notifications yet</Text>
          <Text style={styles.emptySub}>Likes, comments, and follows will appear here.</Text>
        </View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={n => String(n.id)}
          renderItem={({ item: n }) => (
            <View style={[styles.row, !n.isRead && styles.rowUnread]}>
              <Text style={styles.icon}>{notifIcon(n.type)}</Text>
              <View style={styles.body}>
                <Text style={styles.message}>{n.message}</Text>
                <Text style={styles.time}>{timeAgo(n.createdAt)}</Text>
              </View>
              {!n.isRead && <View style={styles.dot} />}
            </View>
          )}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
        />
      )}
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof useTheme>['colors']) => StyleSheet.create({
  header:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.border },
  title:      { color: colors.textPrimary, fontSize: 19, fontWeight: '700', flex: 1 },
  center:     { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyTitle: { color: colors.textPrimary, fontSize: 18, fontWeight: '700' },
  emptySub:   { color: colors.textSecondary, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  row:        { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  rowUnread:  { backgroundColor: colors.primary + '0D' },
  icon:       { fontSize: 24, marginTop: 1 },
  body:       { flex: 1, gap: 2 },
  message:    { color: colors.textPrimary, fontSize: 14, lineHeight: 20 },
  time:       { color: colors.textMuted, fontSize: 12 },
  dot:        { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 6 },
  sep:        { height: 1, backgroundColor: colors.border },
});

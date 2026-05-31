import React from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { programsApi, enrollmentsApi } from '../../src/services/api';
import { Card } from '../../src/components/Card';
import { RADIUS } from '../../src/constants';
import { useTheme } from '../../src/hooks/useTheme';
import type { ProgramSummaryDto, EnrollmentDto } from '../../src/types/programs';
import { EnrollmentStatus } from '../../src/types/programs';

export default function ProgramsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const STATUS_COLOR: Record<number, string> = {
    [EnrollmentStatus.Active]:    colors.success,
    [EnrollmentStatus.Paused]:    colors.warning,
    [EnrollmentStatus.Completed]: colors.textMuted,
    [EnrollmentStatus.Abandoned]: colors.textMuted,
  };

  const { data: programs, isLoading: loadingPrograms, refetch } = useQuery({
    queryKey: ['programs'],
    queryFn: () => programsApi.list(),
  });
  const { data: enrollments } = useQuery({
    queryKey: ['enrollments'],
    queryFn: () => enrollmentsApi.list(),
  });

  const activeEnrollment = enrollments?.find(e => e.status === EnrollmentStatus.Active);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.heading}>Programs</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => router.push('/programs/create')}>
          <Text style={styles.addBtnText}>+ New</Text>
        </TouchableOpacity>
      </View>

      {activeEnrollment && (
        <TouchableOpacity onPress={() => router.push(`/programs/enrollment/${activeEnrollment.id}`)}>
          <Card style={styles.activeCard}>
            <View style={styles.activeHeader}>
              <View style={[styles.dot, { backgroundColor: colors.success }]} />
              <Text style={styles.activeLabel}>Active Program</Text>
              {activeEnrollment.hasPendingSuggestions && (
                <View style={styles.suggBadge}>
                  <Text style={styles.suggText}>⚡ Suggestions</Text>
                </View>
              )}
            </View>
            <Text style={styles.activeName}>{activeEnrollment.programName}</Text>
            <Text style={styles.activeMeta}>
              Week {activeEnrollment.currentWeek} / {activeEnrollment.programDurationWeeks} · Day {activeEnrollment.currentDay}
            </Text>
          </Card>
        </TouchableOpacity>
      )}

      {loadingPrograms ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={programs}
          keyExtractor={item => String(item.id)}
          renderItem={({ item }) => (
            <ProgramCard
              item={item}
              enrollments={enrollments ?? []}
              statusColor={STATUS_COLOR}
              onPress={() => router.push(`/programs/${item.id}`)}
            />
          )}
          contentContainerStyle={styles.list}
          onRefresh={refetch}
          refreshing={loadingPrograms}
          ListEmptyComponent={<Text style={styles.empty}>No programs yet. Create one!</Text>}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        />
      )}
    </View>
  );
}

function ProgramCard({
  item,
  enrollments,
  statusColor,
  onPress,
}: {
  item: ProgramSummaryDto;
  enrollments: EnrollmentDto[];
  statusColor: Record<number, string>;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const enrolled = enrollments.find(e => e.programId === item.id);
  return (
    <TouchableOpacity onPress={onPress}>
      <Card>
        <View style={styles.cardHeader}>
          <Text style={styles.cardName}>{item.name}</Text>
          {enrolled && (
            <View style={[styles.statusPill, { backgroundColor: statusColor[enrolled.status] + '33' }]}>
              <Text style={[styles.statusText, { color: statusColor[enrolled.status] }]}>
                {enrolled.statusName}
              </Text>
            </View>
          )}
        </View>
        {item.goal && <Text style={styles.cardGoal}>{item.goal}</Text>}
        <Text style={styles.cardMeta}>{item.durationWeeks} weeks · {item.weekCount} weeks configured</Text>
      </Card>
    </TouchableOpacity>
  );
}

const makeStyles = (colors: ReturnType<typeof useTheme>['colors']) => StyleSheet.create({
  root:       { flex: 1, backgroundColor: colors.background },
  header:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, paddingBottom: 8 },
  heading:    { fontSize: 26, fontWeight: '700', color: colors.textPrimary },
  addBtn:     { backgroundColor: colors.primary, borderRadius: RADIUS.sm, paddingHorizontal: 14, paddingVertical: 8 },
  addBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  activeCard: { marginHorizontal: 16, marginBottom: 8, borderColor: colors.success },
  activeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  dot:          { width: 8, height: 8, borderRadius: 4 },
  activeLabel:  { color: colors.success, fontWeight: '600', fontSize: 12, flex: 1 },
  suggBadge:    { backgroundColor: colors.warning + '33', borderRadius: RADIUS.sm, paddingHorizontal: 8, paddingVertical: 2 },
  suggText:     { color: colors.warning, fontSize: 11, fontWeight: '600' },
  activeName:   { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  activeMeta:   { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  list:         { padding: 16, paddingTop: 8 },
  cardHeader:   { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  cardName:     { fontSize: 16, fontWeight: '600', color: colors.textPrimary, flex: 1 },
  statusPill:   { borderRadius: RADIUS.sm, paddingHorizontal: 8, paddingVertical: 2 },
  statusText:   { fontSize: 11, fontWeight: '600' },
  cardGoal:     { fontSize: 13, color: colors.textSecondary, marginBottom: 4 },
  cardMeta:     { fontSize: 12, color: colors.textMuted },
  empty:        { color: colors.textMuted, textAlign: 'center', marginTop: 60 },
});

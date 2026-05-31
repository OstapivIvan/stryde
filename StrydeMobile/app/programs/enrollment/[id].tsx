import React, { useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  ActivityIndicator, Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { enrollmentsApi, autoScaleApi } from '../../../src/services/api';
import { Card } from '../../../src/components/Card';
import { Button } from '../../../src/components/Button';
import { COLORS } from '../../../src/constants';
import { EnrollmentStatus, SuggestionStatus, ScaleParameter } from '../../../src/types/programs';
import type { SuggestionDto, SuggestionItemDto } from '../../../src/types/programs';

const STATUS_LABELS: Record<number, string> = {
  [EnrollmentStatus.Active]: 'Active',
  [EnrollmentStatus.Paused]: 'Paused',
  [EnrollmentStatus.Completed]: 'Completed',
  [EnrollmentStatus.Abandoned]: 'Abandoned',
};

const PARAM_UNIT: Record<number, string> = {
  [ScaleParameter.Duration]: 'min',
  [ScaleParameter.Rpe]: '',
  [ScaleParameter.WeightKg]: 'kg',
  [ScaleParameter.Sets]: '',
  [ScaleParameter.Reps]: '',
};

function SuggestionPanel({ enrollmentId }: { enrollmentId: number }) {
  const qc = useQueryClient();
  const [accepted, setAccepted] = useState<Set<number>>(new Set());

  const { data: suggestions, isLoading } = useQuery({
    queryKey: ['suggestions', enrollmentId],
    queryFn: () => enrollmentsApi.getSuggestions(enrollmentId),
  });

  const respondMutation = useMutation({
    mutationFn: ({ suggestionId, acceptedIds }: { suggestionId: number; acceptedIds: number[] }) =>
      autoScaleApi.respond(suggestionId, acceptedIds),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['suggestions', enrollmentId] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      setAccepted(new Set());
    },
    onError: () => Alert.alert('Error', 'Failed to submit response.'),
  });

  const generateMutation = useMutation({
    mutationFn: () => enrollmentsApi.generateSuggestions(enrollmentId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['suggestions', enrollmentId] }),
  });

  if (isLoading) return <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 16 }} />;

  const pending = suggestions?.filter(s => s.status === SuggestionStatus.Pending) ?? [];
  const past = suggestions?.filter(s => s.status !== SuggestionStatus.Pending) ?? [];

  const toggleItem = (itemId: number) => {
    setAccepted(prev => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  return (
    <View style={styles.suggSection}>
      <View style={styles.suggHeader}>
        <Text style={styles.suggTitle}>Auto-scale Suggestions</Text>
        <TouchableOpacity
          onPress={() => generateMutation.mutate()}
          disabled={generateMutation.isPending}
          style={styles.genBtn}
        >
          <Text style={styles.genBtnText}>{generateMutation.isPending ? '…' : '⚡ Generate'}</Text>
        </TouchableOpacity>
      </View>

      {pending.length === 0 && (
        <Text style={styles.noSugg}>No pending suggestions. Tap Generate to check for adjustments.</Text>
      )}

      {pending.map(sugg => (
        <Card key={sugg.id} style={styles.suggCard}>
          <Text style={styles.suggTrigger}>{sugg.triggerName}</Text>
          <Text style={styles.suggCreated}>{new Date(sugg.created).toLocaleDateString()}</Text>

          {sugg.items.map(item => (
            <TouchableOpacity
              key={item.id}
              style={[styles.suggItem, accepted.has(item.id) && styles.suggItemSelected]}
              onPress={() => toggleItem(item.id)}
            >
              <View style={[styles.suggCheck, accepted.has(item.id) && styles.suggCheckOn]} />
              <View style={styles.suggItemBody}>
                <Text style={styles.suggItemTitle}>
                  {item.exerciseName ?? item.parameterName}: {item.currentValue} → {item.suggestedValue} {PARAM_UNIT[item.parameter]}
                </Text>
                <Text style={styles.suggItemReason}>{item.reason}</Text>
              </View>
            </TouchableOpacity>
          ))}

          <View style={styles.suggActions}>
            <Button
              title={`Accept selected (${accepted.size})`}
              onPress={() => respondMutation.mutate({ suggestionId: sugg.id, acceptedIds: [...accepted] })}
              loading={respondMutation.isPending}
              disabled={accepted.size === 0}
              style={{ flex: 1 }}
            />
            <Button
              title="Reject all"
              variant="ghost"
              onPress={() => respondMutation.mutate({ suggestionId: sugg.id, acceptedIds: [] })}
              loading={respondMutation.isPending}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      ))}

      {past.length > 0 && (
        <View style={styles.pastSection}>
          <Text style={styles.pastTitle}>Past suggestions</Text>
          {past.map(sugg => (
            <View key={sugg.id} style={styles.pastRow}>
              <Text style={styles.pastTrigger}>{sugg.triggerName}</Text>
              <Text style={styles.pastStatus}>{sugg.status === SuggestionStatus.Accepted ? '✓ Accepted' : '✗ Rejected'}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export default function EnrollmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();

  const { data: enrollments, isLoading } = useQuery({
    queryKey: ['enrollments'],
    queryFn: () => enrollmentsApi.list(),
  });

  const enrollment = enrollments?.find(e => e.id === Number(id));

  const statusMutation = useMutation({
    mutationFn: (status: number) => enrollmentsApi.updateStatus(Number(id), status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['enrollments'] }),
  });

  if (isLoading) return <ActivityIndicator color={COLORS.primary} style={{ marginTop: 60 }} />;
  if (!enrollment) return <Text style={styles.empty}>Enrollment not found.</Text>;

  const isPaused = enrollment.status === EnrollmentStatus.Paused;
  const isActive = enrollment.status === EnrollmentStatus.Active;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.title}>{enrollment.programName}</Text>
      <Text style={styles.status}>{STATUS_LABELS[enrollment.status]}</Text>

      <Card style={styles.progressCard}>
        <View style={styles.progressRow}>
          <View style={styles.progressItem}>
            <Text style={styles.progressValue}>Week {enrollment.currentWeek}</Text>
            <Text style={styles.progressLabel}>of {enrollment.programDurationWeeks}</Text>
          </View>
          <View style={styles.progressDivider} />
          <View style={styles.progressItem}>
            <Text style={styles.progressValue}>Day {enrollment.currentDay}</Text>
            <Text style={styles.progressLabel}>of week</Text>
          </View>
          <View style={styles.progressDivider} />
          <View style={styles.progressItem}>
            <Text style={styles.progressValue}>
              {Math.round((enrollment.currentWeek / enrollment.programDurationWeeks) * 100)}%
            </Text>
            <Text style={styles.progressLabel}>complete</Text>
          </View>
        </View>

        <View style={styles.progressBarBg}>
          <View
            style={[
              styles.progressBarFill,
              { width: `${Math.round((enrollment.currentWeek / enrollment.programDurationWeeks) * 100)}%` as any },
            ]}
          />
        </View>
      </Card>

      <View style={styles.actions}>
        {isActive && (
          <Button
            title="Pause"
            variant="ghost"
            onPress={() => statusMutation.mutate(EnrollmentStatus.Paused)}
            loading={statusMutation.isPending}
            style={{ flex: 1 }}
          />
        )}
        {isPaused && (
          <Button
            title="Resume"
            onPress={() => statusMutation.mutate(EnrollmentStatus.Active)}
            loading={statusMutation.isPending}
            style={{ flex: 1 }}
          />
        )}
        {(isActive || isPaused) && (
          <Button
            title="Abandon"
            variant="ghost"
            onPress={() =>
              Alert.alert('Abandon program?', 'This cannot be undone.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Abandon', style: 'destructive', onPress: () => statusMutation.mutate(EnrollmentStatus.Abandoned) },
              ])
            }
            style={{ flex: 1 }}
          />
        )}
      </View>

      {enrollment.autoScaleEnabled && (
        <SuggestionPanel enrollmentId={enrollment.id} />
      )}

      {!enrollment.autoScaleEnabled && (
        <Text style={styles.autoScaleOff}>Auto-scale is disabled for this enrollment.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 60 },
  header: { marginBottom: 12 },
  backText: { color: COLORS.primary, fontSize: 16 },
  title: { fontSize: 24, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 4 },
  status: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 16 },
  progressCard: { marginBottom: 16 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 12 },
  progressItem: { alignItems: 'center' },
  progressValue: { fontSize: 20, fontWeight: '700', color: COLORS.textPrimary },
  progressLabel: { fontSize: 12, color: COLORS.textMuted },
  progressDivider: { width: 1, backgroundColor: COLORS.border },
  progressBarBg: { height: 6, backgroundColor: COLORS.border, borderRadius: 3 },
  progressBarFill: { height: 6, backgroundColor: COLORS.primary, borderRadius: 3 },
  actions: { flexDirection: 'row', gap: 10, marginBottom: 24 },
  autoScaleOff: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', marginTop: 16 },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 80 },
  // Suggestions
  suggSection: { marginTop: 8 },
  suggHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  suggTitle: { fontSize: 17, fontWeight: '700', color: COLORS.textPrimary },
  genBtn: { backgroundColor: COLORS.warning + '22', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  genBtnText: { color: COLORS.warning, fontSize: 13, fontWeight: '600' },
  noSugg: { color: COLORS.textMuted, fontSize: 13, marginBottom: 12 },
  suggCard: { marginBottom: 12 },
  suggTrigger: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 2 },
  suggCreated: { fontSize: 12, color: COLORS.textMuted, marginBottom: 10 },
  suggItem: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: COLORS.background, borderRadius: 8, padding: 10, marginBottom: 6,
    borderWidth: 1, borderColor: COLORS.border,
  },
  suggItemSelected: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '11' },
  suggCheck: { width: 18, height: 18, borderRadius: 4, borderWidth: 2, borderColor: COLORS.border, marginTop: 2 },
  suggCheckOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  suggItemBody: { flex: 1 },
  suggItemTitle: { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary, marginBottom: 2 },
  suggItemReason: { fontSize: 12, color: COLORS.textSecondary },
  suggActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  pastSection: { marginTop: 12 },
  pastTitle: { fontSize: 14, fontWeight: '600', color: COLORS.textMuted, marginBottom: 6 },
  pastRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  pastTrigger: { fontSize: 13, color: COLORS.textSecondary },
  pastStatus: { fontSize: 13, color: COLORS.textMuted },
});

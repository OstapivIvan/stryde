import React, { useState } from "react";
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Pressable,
  RefreshControl,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { athleteApi } from "../../src/services/api";
import { RADIUS } from "../../src/constants";
import { useTheme } from "../../src/hooks/useTheme";
import type {
  AthleteGoal,
  IntensityLevel,
  RecommendedWorkoutDto,
} from "../../src/types";

const GOALS: { value: AthleteGoal; label: string }[] = [
  { value: "base_fitness", label: "Base Fitness" },
  { value: "endurance",    label: "Endurance" },
  { value: "strength",     label: "Strength" },
  { value: "performance",  label: "Performance" },
  { value: "recovery",     label: "Recovery" },
];

const INTENSITY_COLORS: Record<IntensityLevel, string> = {
  recovery:  "#10B981",
  easy:      "#22C55E",
  moderate:  "#84CC16",
  tempo:     "#F59E0B",
  interval:  "#F97316",
  threshold: "#EF4444",
};

const INTENSITY_EMOJI: Record<IntensityLevel, string> = {
  recovery:  "🧘",
  easy:      "🚶",
  moderate:  "🏃",
  tempo:     "⚡",
  interval:  "🔥",
  threshold: "💥",
};

const WORKOUT_EMOJI: Record<number, string> = {
  0: "🏃", 1: "🚴", 2: "🏊", 3: "🏋️",
  4: "⚡", 5: "🧘", 6: "🚶", 7: "🚣",
  8: "🏅", 9: "💪",
};

export default function RecommendationsScreen() {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [goal, setGoal] = useState<AthleteGoal>("base_fitness");

  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ["athlete-recommendations", goal],
    queryFn: () => athleteApi.getRecommendations(goal),
    staleTime: 1000 * 60 * 10,
    retry: false,
  });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={refetch}
          tintColor={colors.primary}
        />
      }
    >
      <Text style={styles.title}>Training Plan</Text>
      <Text style={styles.subtitle}>Personalised for your current readiness</Text>

      {/* Goal selector — hidden on rest days since goal doesn't affect recovery advice */}
      {!data?.shouldRest && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.goalScroll}
        >
          <View style={styles.goalRow}>
            {GOALS.map((g) => (
              <Pressable
                key={g.value}
                style={[styles.goalChip, goal === g.value && styles.goalChipActive]}
                onPress={() => setGoal(g.value)}
              >
                <Text
                  style={[
                    styles.goalChipText,
                    goal === g.value && styles.goalChipTextActive,
                  ]}
                >
                  {g.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}

      {isLoading && (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Generating recommendations…</Text>
        </View>
      )}

      {isError && (
        <View style={styles.centered}>
          <Text style={styles.errorText}>Failed to load recommendations.</Text>
          <Pressable style={styles.retryBtn} onPress={() => refetch()}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      )}

      {data && (
        <>
          {data.shouldRest ? (
            <View style={styles.restCard}>
              <Text style={styles.restIcon}>🛌</Text>
              <View style={styles.restContent}>
                <Text style={styles.restTitle}>Rest Day Recommended</Text>
                <Text style={styles.restText}>{data.overallAdvice}</Text>
              </View>
            </View>
          ) : (
            <View style={styles.adviceCard}>
              <Text style={styles.adviceText}>{data.overallAdvice}</Text>
            </View>
          )}

          <Text style={styles.sectionLabel}>
            {data.shouldRest ? "Alternative Options" : "Top Picks"}
          </Text>
          {data.recommendations.map((rec) => (
            <RecommendationCard key={rec.rank} rec={rec} />
          ))}

          <Text style={styles.footer}>
            Model v{data.modelVersion}
          </Text>
        </>
      )}
    </ScrollView>
  );
}

function RecommendationCard({ rec }: { rec: RecommendedWorkoutDto }) {
  const { colors } = useTheme();
  const cardStyles = React.useMemo(() => makeStyles(colors), [colors]);
  const color  = INTENSITY_COLORS[rec.intensity] ?? colors.primary;
  const iEmoji = INTENSITY_EMOJI[rec.intensity] ?? "🏋️";
  const wEmoji = WORKOUT_EMOJI[rec.workoutType] ?? "💪";

  return (
    <View style={[cardStyles.recCard, { borderLeftColor: color, borderLeftWidth: 3 }]}>
      <View style={cardStyles.recHeader}>
        <Text style={cardStyles.recRank}>#{rec.rank}</Text>
        <Text style={cardStyles.recTitle}>
          {wEmoji} {rec.workoutTypeName}
        </Text>
        <View style={[cardStyles.intensityBadge, { backgroundColor: color + "22", borderColor: color }]}>
          <Text style={[cardStyles.intensityText, { color }]}>
            {iEmoji} {rec.intensity}
          </Text>
        </View>
      </View>

      <View style={cardStyles.recMeta}>
        <MetaStat label="Duration" value={`${rec.suggestedDurationMinutes} min`} colors={colors} />
        <MetaStat label="RPE" value={`${rec.suggestedRpeMin}–${rec.suggestedRpeMax}`} colors={colors} />
        <MetaStat label="Score" value={`${Math.round(rec.score * 100)}%`} color={color} colors={colors} />
      </View>

      <Text style={cardStyles.recReason}>{rec.reason}</Text>
    </View>
  );
}

function MetaStat({
  label,
  value,
  color,
  colors,
}: {
  label: string;
  value: string;
  color?: string;
  colors: ReturnType<typeof useTheme>["colors"];
}) {
  return (
    <View style={{ alignItems: "center" }}>
      <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: "600", textTransform: "uppercase" }}>
        {label}
      </Text>
      <Text style={[{ color: colors.textPrimary, fontSize: 16, fontWeight: "700", marginTop: 2 }, color ? { color } : {}]}>
        {value}
      </Text>
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof useTheme>["colors"]) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content:   { padding: 20, paddingBottom: 48 },
    centered:  {
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 40,
      gap: 12,
    },
    loadingText: { color: colors.textSecondary, fontSize: 14 },
    errorText:   { color: colors.danger, fontSize: 15 },
    retryBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 24,
      paddingVertical: 10,
      borderRadius: RADIUS.md,
    },
    retryText: { color: "#fff", fontWeight: "600" },

    title: {
      fontSize: 24,
      fontWeight: "700",
      color: colors.textPrimary,
      textAlign: "center",
    },
    subtitle: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: "center",
      marginTop: 4,
      marginBottom: 20,
    },
    sectionLabel: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 1,
      marginBottom: 10,
      marginTop: 4,
    },

    goalScroll: { marginBottom: 20 },
    goalRow:    { flexDirection: "row", gap: 8 },
    goalChip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: RADIUS.full,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surfaceAlt,
    },
    goalChipActive:     { borderColor: colors.primary, backgroundColor: colors.primary + "22" },
    goalChipText:       { color: colors.textMuted, fontSize: 13, fontWeight: "600" },
    goalChipTextActive: { color: colors.primaryLight },

    restCard: {
      flexDirection: "row",
      alignItems: "flex-start",
      backgroundColor: colors.danger + "18",
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: colors.danger + "44",
      padding: 16,
      marginBottom: 20,
      gap: 12,
    },
    restIcon:    { fontSize: 28 },
    restContent: { flex: 1 },
    restTitle: {
      color: colors.danger,
      fontWeight: "700",
      fontSize: 16,
      marginBottom: 4,
    },
    restText: { color: colors.textSecondary, fontSize: 13, lineHeight: 20 },

    adviceCard: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 20,
    },
    adviceText: { color: colors.textSecondary, fontSize: 14, lineHeight: 21 },

    recCard: {
      backgroundColor: colors.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      marginBottom: 14,
      overflow: "hidden",
    },
    recHeader: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 10,
      gap: 8,
    },
    recRank:  { color: colors.textMuted, fontSize: 13, fontWeight: "700", minWidth: 24 },
    recTitle: { flex: 1, color: colors.textPrimary, fontSize: 16, fontWeight: "700" },
    intensityBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: RADIUS.sm,
      borderWidth: 1,
    },
    intensityText: { fontSize: 12, fontWeight: "600", textTransform: "capitalize" },

    recMeta:   { flexDirection: "row", gap: 16, marginBottom: 10 },
    recReason: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
    footer:    { color: colors.textMuted, fontSize: 11, textAlign: "center", marginTop: 12 },
  });

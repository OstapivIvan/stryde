import React, { useMemo } from "react";
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Pressable,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { athleteApi } from "../../src/services/api";
import { ReadinessGauge } from "../../src/components/ReadinessGauge";
import { RADIUS } from "../../src/constants";
import { useTheme } from "../../src/hooks/useTheme";
import type { FatigueLabel } from "../../src/types";

const FATIGUE_TEXT: Record<FatigueLabel, string> = {
  fresh:    "Fresh",
  mild:     "Mildly Fatigued",
  moderate: "Moderately Fatigued",
  high:     "Highly Fatigued",
  severe:   "Severely Fatigued",
};

export default function ReadinessScreen() {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const FATIGUE_COLORS: Record<FatigueLabel, string> = {
    fresh:    colors.success,
    mild:     "#22C55E",
    moderate: colors.warning,
    high:     colors.warning,
    severe:   colors.danger,
  };

  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ["athlete-readiness"],
    queryFn: athleteApi.getReadiness,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Analysing your training load…</Text>
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>Unable to load readiness data.</Text>
        <Pressable style={styles.retryBtn} onPress={() => refetch()}>
          <Text style={styles.retryText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const fatigueColor = FATIGUE_COLORS[data.fatigueLabel] ?? colors.warning;
  const fatigueText  = FATIGUE_TEXT[data.fatigueLabel]  ?? "Unknown";

  const acwr = data.ctl28d > 0 ? data.atl7d / data.ctl28d : 0;
  const acwrLabel =
    acwr < 0.8 ? "Low load" :
    acwr < 1.3 ? "Safe zone" :
    acwr < 1.5 ? "Caution" :
                 "Danger";
  const acwrColor =
    acwr < 0.8 ? colors.textMuted :
    acwr < 1.3 ? colors.success :
    acwr < 1.5 ? colors.warning :
                 colors.danger;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={refetch}
          tintColor={colors.primary}
        />
      }
    >
      <Text style={styles.title}>Today's Readiness</Text>
      <Text style={styles.subtitle}>Based on your training load · updates daily</Text>

      {/* ── Readiness Gauge ────────────────────────────────────────────── */}
      <View style={styles.gaugeRow}>
        <View style={styles.gaugeBlock}>
          <ReadinessGauge
            score={data.readinessScore}
            label={data.readinessLabel}
            size={140}
          />
          <Text style={styles.gaugeCaption}>Readiness</Text>
        </View>

        <View style={styles.metricColumn}>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>Fatigue</Text>
            <Text style={[styles.metricValue, { color: fatigueColor }]}>
              {Math.round(data.fatigueLevel)}
            </Text>
            <Text style={[styles.metricSub, { color: fatigueColor }]}>
              {fatigueText}
            </Text>
          </View>

          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>Injury Risk</Text>
            <Text
              style={[
                styles.metricValue,
                {
                  color:
                    data.injuryRiskProxy > 60
                      ? colors.danger
                      : data.injuryRiskProxy > 35
                        ? colors.warning
                        : colors.success,
                },
              ]}
            >
              {Math.round(data.injuryRiskProxy)}
            </Text>
            <Text style={styles.metricSub}>/ 100</Text>
          </View>

          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>ACWR</Text>
            <Text style={[styles.metricValue, { color: acwrColor }]}>
              {acwr.toFixed(2)}
            </Text>
            <Text style={[styles.metricSub, { color: acwrColor }]} numberOfLines={2}>
              {acwrLabel}
            </Text>
          </View>
        </View>
      </View>

      {/* ── Recovery Advice ────────────────────────────────────────────── */}
      {data.recoveryRecommendation && (
        <View style={styles.adviceCard}>
          <Text style={styles.adviceIcon}>💡</Text>
          <Text style={styles.adviceText}>{data.recoveryRecommendation}</Text>
        </View>
      )}

      {/* ── Load Metrics ───────────────────────────────────────────────── */}
      <Text style={styles.sectionTitle}>Training Load</Text>
      <View style={styles.loadRow}>
        <LoadPill label="ATL" value={data.atl7d}  color={colors.warning}   description="Acute (7d)" />
        <LoadPill label="CTL" value={data.ctl28d} color={colors.primary}  description="Chronic (28d)" />
        <LoadPill
          label="TSB"
          value={data.tsb}
          color={data.tsb >= 0 ? colors.success : colors.warning}
          description="Balance"
          signed
        />
      </View>

      {/* ── Confidence ─────────────────────────────────────────────────── */}
      <View style={styles.confidenceRow}>
        <Text style={styles.confidenceLabel}>
          Model confidence: {Math.round(data.confidence * 100)}%
        </Text>
        <Text style={styles.modelVersion}>v{data.modelVersion}</Text>
      </View>
    </ScrollView>
  );
}

function LoadPill({
  label,
  value,
  color,
  description,
  signed = false,
}: {
  label: string;
  value: number;
  color: string;
  description: string;
  signed?: boolean;
}) {
  const { colors } = useTheme();
  const s = React.useMemo(() => makeStyles(colors), [colors]);
  const display = signed
    ? `${value >= 0 ? "+" : ""}${Math.round(value)}`
    : Math.round(value).toString();

  return (
    <View style={[s.pill, { borderColor: color }]}>
      <Text style={[s.pillValue, { color }]}>{display}</Text>
      <Text style={s.pillLabel}>{label}</Text>
      <Text style={s.pillDesc}>{description}</Text>
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof useTheme>['colors']) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 40 },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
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
    fontSize: 26,
    fontWeight: "700",
    color: colors.textPrimary,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 28,
  },

  gaugeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 24,
  },
  gaugeBlock: { alignItems: "center", gap: 8 },
  gaugeCaption: { color: colors.textSecondary, fontSize: 13, fontWeight: "600" },

  metricColumn: { flex: 1, marginLeft: 16, gap: 8 },
  metricCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
  },
  metricLabel: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
    marginBottom: 2,
  },
  metricValue: { fontSize: 22, fontWeight: "700" },
  metricSub: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
    flexShrink: 1,
    flexWrap: 'wrap',
  },

  adviceCard: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 28,
    gap: 10,
    alignItems: "flex-start",
  },
  adviceIcon: { fontSize: 20 },
  adviceText: { flex: 1, color: colors.textSecondary, fontSize: 14, lineHeight: 21 },

  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 12,
  },

  loadRow: { flexDirection: "row", gap: 10, marginBottom: 20 },
  pill: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    padding: 12,
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  pillValue: { fontSize: 22, fontWeight: "700" },
  pillLabel: { color: colors.textPrimary, fontSize: 13, fontWeight: "600", marginTop: 2 },
  pillDesc:  { color: colors.textMuted, fontSize: 11, marginTop: 1 },

  confidenceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 4,
  },
  confidenceLabel: { color: colors.textMuted, fontSize: 12 },
  modelVersion:    { color: colors.textMuted, fontSize: 12 },
});

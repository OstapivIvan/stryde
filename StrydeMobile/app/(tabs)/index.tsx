import React from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Pressable,
  TouchableOpacity,
  Modal,
  SafeAreaView,
  RefreshControl,
  useWindowDimensions,
} from "react-native";
import {useQuery} from "@tanstack/react-query";
import {useRouter} from "expo-router";
import {
  analyticsApi,
  athleteApi,
  sessionsApi,
} from "../../src/services/api";
import {Card} from "../../src/components/Card";
import {ReadinessGauge} from "../../src/components/ReadinessGauge";
import {RADIUS} from "../../src/constants";
import {useTheme} from "../../src/hooks/useTheme";
import type {AthleteGoal, WorkoutTypeSummaryDto} from "../../src/types";
import {SessionStatus} from "../../src/types";

function getDayLabel() {
  const days = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  const d = new Date();
  const h = d.getHours();
  const period =
    h < 5 ? "night" : h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
  return `${days[d.getDay()]} ${period}`;
}

function isoMonth(offset = 0) {
  const d = new Date();
  d.setMonth(d.getMonth() + offset, 1);
  return d.toISOString().slice(0, 10);
}

function isoMonthEnd(offset = 0) {
  const d = new Date();
  d.setMonth(d.getMonth() + offset + 1, 0);
  return d.toISOString().slice(0, 10);
}

/** Derive a sensible athlete goal from their most-trained workout type. */
function goalFromSummary(
  summary: WorkoutTypeSummaryDto[] | undefined,
): AthleteGoal {
  if (!summary?.length) return "base_fitness";
  const top = summary.reduce((a, b) =>
    a.sessionCount >= b.sessionCount ? a : b,
  );
  // WorkoutType: 0=Running,1=Cycling,2=Swimming,7=Rowing → endurance
  //              3=Weights,8=CrossFit               → strength
  //              4=HIIT,0=Running (perf)            → performance (if high RPE)
  if ([0, 1, 2, 7].includes(top.workoutType)) {
    return top.averageRpe >= 7 ? "performance" : "endurance";
  }
  if ([3, 8].includes(top.workoutType)) return "strength";
  return "base_fitness";
}

function deltaPct(current: number, prev: number): number | null {
  if (!prev) return null;
  return Math.round(((current - prev) / prev) * 100);
}

function formatDate(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.floor((today.getTime() - d.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString(undefined, {month: "short", day: "numeric"});
}

const WORKOUT_EMOJI: Record<number, string> = {
  0: "🏃",
  1: "🚴",
  2: "🏊",
  3: "🏋️",
  4: "⚡",
  5: "🧘",
  6: "🚶",
  7: "🚣",
  8: "🔥",
  9: "🏅",
};

export default function DashboardScreen() {
  const router = useRouter();
  const {colors} = useTheme();
  const {width} = useWindowDimensions();
  const isDesktop = width >= 768;
  const styles = React.useMemo(
    () => makeStyles(colors, isDesktop),
    [colors, isDesktop],
  );

  // Current month date range
  const fromThis = isoMonth(0);
  const toThis = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const fromPrev = isoMonth(-1);
  const toPrev = isoMonthEnd(-1);

  const [showReadinessInfo, setShowReadinessInfo] = React.useState(false);

  const {
    data: trend,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["training-load", fromThis, toThis],
    queryFn: () => analyticsApi.trainingLoad({from: fromThis, to: toThis}),
  });

  const {data: trendPrev} = useQuery({
    queryKey: ["training-load", fromPrev, toPrev],
    queryFn: () => analyticsApi.trainingLoad({from: fromPrev, to: toPrev}),
    staleTime: 1000 * 60 * 60,
  });

  const {data: summary} = useQuery({
    queryKey: ["workout-summary", fromThis, toThis],
    queryFn: () => analyticsApi.workoutSummary({from: fromThis, to: toThis}),
  });

  const {data: readiness, isLoading: loadingReadiness} = useQuery({
    queryKey: ["athlete-readiness"],
    queryFn: athleteApi.getReadiness,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });

  const {data: recentSessions} = useQuery({
    queryKey: ["sessions-recent"],
    queryFn: () =>
      sessionsApi.list({
        from: new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10),
      }),
    staleTime: 1000 * 60 * 5,
  });

  const {data: plannedSessions} = useQuery({
    queryKey: ["sessions-planned"],
    queryFn: () => sessionsApi.list({status: SessionStatus.Planned}),
    staleTime: 1000 * 60 * 5,
  });

  // Derive goal from athlete's activity pattern
  const goal = goalFromSummary(summary);

  const topRec = undefined;
  const lastSess = recentSessions?.[0];
  const nextPlanned = plannedSessions?.[0];

  // Month-over-month deltas
  const srpeDelta = deltaPct(trend?.totalSRpe ?? 0, trendPrev?.totalSRpe ?? 0);
  const sessDelta = deltaPct(
    trend?.totalSessions ?? 0,
    trendPrev?.totalSessions ?? 0,
  );
  const avgRpeDelta = deltaPct(
    trend?.averageRpe ?? 0,
    trendPrev?.averageRpe ?? 0,
  );

  // Readiness-derived metric colors
  const FATIGUE_COLORS: Record<string, string> = {
    fresh: colors.success,
    mild: "#22C55E",
    moderate: colors.warning,
    high: colors.warning,
    severe: colors.danger,
  };
  const fatigueColor = readiness
    ? (FATIGUE_COLORS[readiness.fatigueLabel] ?? colors.warning)
    : colors.warning;
  const acwr =
    readiness && readiness.ctl28d > 0 ? readiness.atl7d / readiness.ctl28d : 0;
  const acwrColor =
    acwr < 0.8
      ? colors.textMuted
      : acwr < 1.3
        ? colors.success
        : acwr < 1.5
          ? colors.warning
          : colors.danger;
  const injuryColor = !readiness
    ? colors.textMuted
    : readiness.injuryRiskProxy > 60
      ? colors.danger
      : readiness.injuryRiskProxy > 35
        ? colors.warning
        : colors.success;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={refetch}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.topBar}>
        <Text style={styles.topBarSub}>{getDayLabel()}</Text>
        <Text style={styles.heading}>Training overview</Text>
      </View>

      <Card style={styles.readinessBanner}>
        <View style={styles.readinessHeader}>
          <Text style={styles.readinessTitle}>Today's Readiness</Text>
          <TouchableOpacity
            onPress={() => setShowReadinessInfo(true)}
            hitSlop={10}
          >
            <Text style={styles.infoBtnText}>ℹ</Text>
          </TouchableOpacity>
        </View>
        {/* Gauge + metrics row */}
        <View style={styles.readinessContent}>
          <View style={styles.readinessLeft}>
            {loadingReadiness ? (
              <ActivityIndicator color={colors.primary} />
            ) : readiness ? (
              <ReadinessGauge
                score={readiness.readinessScore}
                label={readiness.readinessLabel}
                size={90}
              />
            ) : (
              <Text style={styles.naText}>—</Text>
            )}
          </View>
          <View style={styles.readinessRight}>
            {readiness ? (
              <View style={styles.readinessMetrics}>
                <ReadMetric
                  label="Fatigue"
                  value={Math.round(readiness.fatigueLevel)}
                  color={fatigueColor}
                />
                <ReadMetric
                  label="ATL 7d"
                  value={Math.round(readiness.atl7d)}
                  color={colors.warning}
                />
                <ReadMetric
                  label="CTL 28d"
                  value={Math.round(readiness.ctl28d)}
                  color={colors.primary}
                />
                <ReadMetric
                  label="ACWR"
                  value={acwr.toFixed(2)}
                  color={acwrColor}
                />
                <ReadMetric
                  label="Injury"
                  value={`${Math.round(readiness.injuryRiskProxy)}%`}
                  color={injuryColor}
                />
              </View>
            ) : !loadingReadiness ? (
              <Text style={{color: colors.textMuted, fontSize: 12}}>
                No data yet
              </Text>
            ) : null}
          </View>
        </View>
      </Card>

      <Modal
        visible={showReadinessInfo}
        transparent
        animationType="fade"
        onRequestClose={() => setShowReadinessInfo(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowReadinessInfo(false)}
        >
          <SafeAreaView>
            <Pressable
              style={styles.modalSheet}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.modalHandle} />
              <Text style={styles.modalTitle}>Readiness Metrics</Text>

              <InfoRow
                emoji="🔵"
                label="Readiness Score"
                desc="Overall estimate (0–100) of training readiness, derived from your recent load history."
              />
              <InfoRow
                emoji="🔥"
                label="Fatigue"
                desc="Accumulated stress from the last 7 days. Higher values mean more load has been absorbed."
              />
              <InfoRow
                emoji="⚡"
                label="ATL 7d — Acute Load"
                desc="Exponentially weighted average of training stress over the past 7 days. Reflects how hard you've been training recently."
              />
              <InfoRow
                emoji="📈"
                label="CTL 28d — Chronic Load"
                desc="Exponentially weighted average over 28 days. Represents your aerobic fitness base."
              />
              <InfoRow
                emoji="⚖️"
                label="ACWR"
                desc="Acute:Chronic Workload Ratio. Safe zone is 0.8–1.3. Below 0.8 = under-loaded; above 1.5 = elevated injury risk."
              />
              <InfoRow
                emoji="🩺"
                label="Injury Risk"
                desc="Composite proxy (0–100) based on ACWR, fatigue, and training monotony."
              />

              <View style={styles.modalDisclaimer}>
                <Text style={styles.modalDisclaimerText}>
                  ⚠️ These numbers are estimates from your logged sessions. They
                  do not account for sleep, stress, illness, or nutrition.
                  Always listen to your body — if you feel worse than these
                  metrics suggest, prioritise rest over training.
                </Text>
              </View>

              <Pressable
                style={styles.modalClose}
                onPress={() => setShowReadinessInfo(false)}
              >
                <Text style={styles.modalCloseText}>Got it</Text>
              </Pressable>
            </Pressable>
          </SafeAreaView>
        </Pressable>
      </Modal>

      {/* ── Last Session ─────────────────────────────────────────────────── */}
      {lastSess && (
        <Pressable
          onPress={() => router.push(`/sessions/${lastSess.id}`)}
          style={({pressed}) => pressed && {opacity: 0.85}}
        >
          <Card style={styles.lastSessCard}>
            <View style={styles.lastSessHeader}>
              <Text style={styles.eyebrow}>LAST SESSION</Text>
              <Text style={styles.lastSessDate}>
                {formatDate(lastSess.startTime)}
              </Text>
            </View>
            <View style={styles.lastSessRow}>
              <Text style={styles.lastSessEmoji}>
                {WORKOUT_EMOJI[lastSess.workoutType] ?? "🏅"}
              </Text>
              <View style={{flex: 1}}>
                <Text style={styles.lastSessName}>
                  {lastSess.workoutTypeName}
                </Text>
                <Text style={styles.lastSessMeta}>
                  {lastSess.durationMinutes} min
                  {lastSess.distanceMeters
                    ? `  ·  ${(lastSess.distanceMeters / 1000).toFixed(1)} km`
                    : ""}
                </Text>
              </View>
              <View style={styles.lastSessStats}>
                <View style={styles.lastSessStat}>
                  <Text
                    style={[styles.lastSessStatVal, {color: colors.primary}]}
                  >
                    {lastSess.rpeEstimate != null && lastSess.rpe === 0
                      ? lastSess.rpeEstimate.toFixed(1)
                      : lastSess.rpe}
                  </Text>
                  <Text style={styles.lastSessStatLabel}>
                    {lastSess.rpeEstimate != null && lastSess.rpe === 0
                      ? "RPE~"
                      : "RPE"}
                  </Text>
                </View>
                {(() => {
                  const srpe =
                    lastSess.primarySrpe ??
                    lastSess.sRpeTracker ??
                    lastSess.sRpe;
                  if (srpe == null) return null;
                  return (
                    <View style={styles.lastSessStat}>
                      <Text
                        style={[
                          styles.lastSessStatVal,
                          {color: colors.warning},
                        ]}
                      >
                        {Math.round(srpe)}
                      </Text>
                      <Text style={styles.lastSessStatLabel}>sRPE</Text>
                    </View>
                  );
                })()}
              </View>
            </View>
          </Card>
        </Pressable>
      )}

      {/* ── Planned session ──────────────────────────────────────────────── */}
      {nextPlanned && (
        <Pressable
          onPress={() => router.push(`/sessions/${nextPlanned.id}`)}
          style={({pressed}) => pressed && {opacity: 0.85}}
        >
          <Card style={styles.plannedCard}>
            <View style={styles.lastSessHeader}>
              <Text style={[styles.eyebrow, {color: colors.warning}]}>
                📅 PLANNED SESSION
              </Text>
              <Text style={styles.lastSessDate}>
                {formatDate(nextPlanned.startTime)}
              </Text>
            </View>
            <View style={styles.lastSessRow}>
              <Text style={styles.lastSessEmoji}>
                {WORKOUT_EMOJI[nextPlanned.workoutType] ?? "🏅"}
              </Text>
              <View style={{flex: 1}}>
                <Text style={styles.lastSessName}>
                  {nextPlanned.sessionName ?? nextPlanned.workoutTypeName}
                </Text>
                <Text style={styles.lastSessMeta}>
                  {nextPlanned.durationMinutes} min planned
                </Text>
              </View>
              <View
                style={[
                  styles.plannedBadge,
                  {borderColor: colors.warning + "60"},
                ]}
              >
                <Text
                  style={[styles.plannedBadgeText, {color: colors.warning}]}
                >
                  RPE {nextPlanned.rpe}
                </Text>
              </View>
            </View>
          </Card>
        </Pressable>
      )}

      {/* ── This Month ───────────────────────────────────────────────────── */}
      {trend && (
        <Card style={styles.monthCard}>
          <View style={styles.monthHeader}>
            <Text style={styles.eyebrow}>
              {new Date()
                .toLocaleString(undefined, {month: "long", year: "numeric"})
                .toUpperCase()}
            </Text>
            <Pressable onPress={() => router.push("/(tabs)/sessions")}>
              <Text
                style={{fontSize: 11, color: colors.primary, fontWeight: "600"}}
              >
                All sessions ›
              </Text>
            </Pressable>
          </View>
          <View style={styles.monthMetrics}>
            {/* Sessions */}
            <MonthMetric
              label="Sessions"
              value={String(trend.totalSessions ?? "—")}
              delta={sessDelta}
              colors={colors}
            />
            {/* Avg RPE */}
            <MonthMetric
              label="Avg RPE"
              value={trend.averageRpe?.toFixed(1) ?? "—"}
              delta={avgRpeDelta}
              colors={colors}
            />
            {/* Total sRPE */}
            <MonthMetric
              label="Total sRPE"
              value={trend.totalSRpe?.toFixed(0) ?? "—"}
              delta={srpeDelta}
              colors={colors}
            />
          </View>
        </Card>
      )}
    </ScrollView>
  );
}

function MonthMetric({
  label,
  value,
  delta,
  colors,
}: {
  label: string;
  value: string;
  delta?: number | null;
  colors: ReturnType<typeof useTheme>["colors"];
}) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.surfaceAlt,
        borderRadius: 10,
        padding: 10,
        alignItems: "center",
      }}
    >
      <Text
        style={{
          fontSize: 10,
          fontWeight: "600",
          color: colors.textMuted,
          letterSpacing: 1,
          textTransform: "uppercase",
          marginBottom: 5,
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          fontSize: 20,
          fontWeight: "700",
          color: colors.textPrimary,
          fontVariant: ["tabular-nums"],
          letterSpacing: -0.5,
        }}
      >
        {value}
      </Text>
      {delta != null && (
        <Text
          style={{
            fontSize: 10,
            fontWeight: "600",
            color: delta >= 0 ? colors.success : colors.warning,
            marginTop: 2,
          }}
        >
          {delta >= 0 ? "↑" : "↓"}
          {Math.abs(delta)}%
        </Text>
      )}
    </View>
  );
}

function ReadMetric({
  label,
  value,
  color,
}: {
  label: string;
  value: string | number;
  color: string;
}) {
  const {colors} = useTheme();
  return (
    <View
      style={{
        width: "30%",
        alignItems: "center",
        backgroundColor: color + "18",
        borderRadius: 8,
        paddingVertical: 5,
        paddingHorizontal: 2,
      }}
    >
      <Text
        style={{
          fontSize: 15,
          fontWeight: "700",
          color,
          fontVariant: ["tabular-nums"],
        }}
      >
        {value}
      </Text>
      <Text
        style={{
          fontSize: 9,
          color: colors.textMuted,
          fontWeight: "600",
          marginTop: 1,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function InfoRow({
  emoji,
  label,
  desc,
}: {
  emoji: string;
  label: string;
  desc: string;
}) {
  const {colors} = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        marginBottom: 12,
        alignItems: "flex-start",
      }}
    >
      <Text style={{fontSize: 18, width: 24, textAlign: "center"}}>
        {emoji}
      </Text>
      <View style={{flex: 1}}>
        <Text
          style={{
            fontSize: 13,
            fontWeight: "700",
            color: colors.textPrimary,
            marginBottom: 2,
          }}
        >
          {label}
        </Text>
        <Text
          style={{fontSize: 12, color: colors.textSecondary, lineHeight: 18}}
        >
          {desc}
        </Text>
      </View>
    </View>
  );
}

const makeStyles = (
  colors: ReturnType<typeof useTheme>["colors"],
  isDesktop = false,
) =>
  StyleSheet.create({
    root: {flex: 1, backgroundColor: colors.background},
    container: {padding: isDesktop ? 24 : 16, paddingBottom: 48},

    topBar: {paddingTop: 8, marginBottom: 16},
    topBarSub: {
      fontSize: 11,
      fontWeight: "500",
      color: colors.textMuted,
      letterSpacing: 1.4,
      textTransform: "uppercase",
      marginBottom: 4,
    },
    heading: {
      fontSize: 24,
      fontWeight: "700",
      color: colors.textPrimary,
      letterSpacing: -0.4,
    },

    // Readiness card
    readinessBanner: {marginBottom: 14},
    readinessHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 10,
    },
    readinessTitle: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    infoBtnText: {fontSize: 16, color: colors.primary, fontWeight: "600"},
    readinessContent: {flexDirection: "row", alignItems: "center"},
    readinessLeft: {marginRight: 14},
    readinessRight: {flex: 1},
    readinessMetrics: {flexDirection: "row", flexWrap: "wrap", gap: 5},
    naText: {color: colors.textMuted, fontSize: 28, fontWeight: "700"},

    // Planned session
    plannedCard: {
      marginBottom: 14,
      borderWidth: 1,
      borderColor: colors.warning + "40",
    },
    plannedBadge: {
      borderWidth: 1,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    plannedBadgeText: {fontSize: 13, fontWeight: "700"},

    // Info modal
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.55)",
      justifyContent: "flex-end",
    },
    modalSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 20,
      paddingBottom: 32,
    },
    modalHandle: {
      width: 40,
      height: 4,
      backgroundColor: colors.border,
      borderRadius: 2,
      alignSelf: "center",
      marginBottom: 16,
    },
    modalTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: colors.textPrimary,
      marginBottom: 16,
    },
    modalDisclaimer: {
      backgroundColor: colors.warning + "14",
      borderRadius: RADIUS.md,
      padding: 12,
      marginTop: 8,
      marginBottom: 16,
    },
    modalDisclaimerText: {color: colors.warning, fontSize: 13, lineHeight: 20},
    modalClose: {
      backgroundColor: colors.primary,
      borderRadius: RADIUS.md,
      paddingVertical: 12,
      alignItems: "center",
    },
    modalCloseText: {color: "#fff", fontWeight: "700", fontSize: 15},

    // Recommendation
    recBanner: {marginBottom: 14},
    recBannerLabel: {
      fontSize: 10,
      fontWeight: "700",
      color: colors.warning,
      letterSpacing: 1.4,
      textTransform: "uppercase",
      marginBottom: 4,
    },
    recBannerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 4,
    },
    recBannerTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.textPrimary,
      flex: 1,
    },
    recBannerDuration: {fontSize: 14, fontWeight: "600", color: colors.warning},
    recBannerSuggestion: {
      fontSize: 10,
      fontWeight: "600",
      color: colors.primary,
      letterSpacing: 0.5,
      marginBottom: 6,
    },
    recBannerReason: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 19,
      marginBottom: 4,
    },
    tapHint: {
      fontSize: 12,
      color: colors.primary,
      fontWeight: "600",
      marginTop: 4,
    },

    // Last session
    lastSessCard: {marginBottom: 14},
    lastSessHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 10,
    },
    lastSessDate: {fontSize: 12, color: colors.textMuted, fontWeight: "500"},
    lastSessRow: {flexDirection: "row", alignItems: "center", gap: 12},
    lastSessEmoji: {fontSize: 28},
    lastSessName: {fontSize: 15, fontWeight: "700", color: colors.textPrimary},
    lastSessMeta: {fontSize: 12, color: colors.textSecondary, marginTop: 2},
    lastSessStats: {flexDirection: "row", gap: 12},
    lastSessStat: {alignItems: "center"},
    lastSessStatVal: {
      fontSize: 20,
      fontWeight: "800",
      fontVariant: ["tabular-nums"],
    },
    lastSessStatLabel: {
      fontSize: 10,
      color: colors.textMuted,
      fontWeight: "600",
      marginTop: 1,
    },

    // This month
    monthCard: {marginBottom: 14},
    monthHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },
    monthMetrics: {flexDirection: "row", gap: 8},

    eyebrow: {
      fontSize: 10,
      fontWeight: "600",
      color: colors.textMuted,
      letterSpacing: 1.4,
      textTransform: "uppercase",
    },
  });

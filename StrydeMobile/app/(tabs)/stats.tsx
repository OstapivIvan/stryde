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
import {TrendingUp, Dumbbell} from "lucide-react-native";
import {analyticsApi, athleteApi} from "../../src/services/api";
import {Card} from "../../src/components/Card";
import {TrainingLoadChart} from "../../src/components/TrainingLoadChart";
import {RADIUS} from "../../src/constants";
import {useTheme} from "../../src/hooks/useTheme";

export default function StatsScreen() {
  const router = useRouter();
  const {colors} = useTheme();
  const {width} = useWindowDimensions();
  const isWide = width >= 768;
  const styles = React.useMemo(
    () => makeStyles(colors, isWide),
    [colors, isWide],
  );
  const [showLoadInfo, setShowLoadInfo] = React.useState(false);

  const {
    data: athleteLoad,
    isLoading: loadingLoad,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ["athlete-load"],
    queryFn: athleteApi.getLoad,
    staleTime: 1000 * 60 * 5,
  });

  const {data: summary, isLoading: loadingSummary} = useQuery({
    queryKey: ["workout-summary"],
    queryFn: () => analyticsApi.workoutSummary(),
  });

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={refetch}
          tintColor={colors.primary}
        />
      }
    >
      <Text style={styles.heading}>Statistics</Text>

      {/* ── Training Load ──────────────────────────────────────────────── */}
      <SectionHeader
        icon={<TrendingUp size={16} strokeWidth={2} color={colors.primary} />}
        title="Training Load · 28 days"
        color={colors.primary}
        onInfoPress={() => setShowLoadInfo(true)}
      />
      <Card accent={colors.primary} style={styles.cardGap}>
        {loadingLoad ? (
          <ActivityIndicator
            color={colors.primary}
            style={{marginVertical: 16}}
          />
        ) : (
          <>
            {/* ATL / CTL / TSB pills */}
            {athleteLoad?.dailySummary?.length
              ? (() => {
                  const latest =
                    athleteLoad.dailySummary[
                      athleteLoad.dailySummary.length - 1
                    ];
                  return (
                    <View style={styles.pillRow}>
                      <LoadPill
                        label="ATL"
                        value={latest.atl}
                        color={colors.warning}
                      />
                      <LoadPill
                        label="CTL"
                        value={latest.ctl}
                        color={colors.primary}
                      />
                      <LoadPill
                        label="TSB"
                        value={latest.tsb}
                        color={
                          latest.tsb >= 0 ? colors.success : colors.warning
                        }
                        signed
                      />
                    </View>
                  );
                })()
              : null}
            <TrainingLoadChart
              data={athleteLoad?.dailySummary ?? []}
              height={isWide ? 220 : 160}
            />
          </>
        )}
      </Card>

      {/* ── Session Summary ────────────────────────────────────────────── */}
      <SectionHeader
        icon={<Dumbbell size={16} strokeWidth={2} color={colors.accent} />}
        title="Session Summary · 30 days"
        color={colors.accent}
        onPress={() => router.push("/(tabs)/sessions")}
      />
      {loadingSummary ? (
        <ActivityIndicator color={colors.primary} style={{marginVertical: 8}} />
      ) : summary?.length ? (
        <>
          <View style={[styles.summaryGrid, isWide && styles.summaryGridWide]}>
            {summary.slice(0, isWide ? 6 : 4).map((s) => {
              const totalSessions = summary.reduce(
                (a, b) => a + b.sessionCount,
                0,
              );
              const barPct =
                totalSessions > 0 ? (s.sessionCount / totalSessions) * 100 : 0;
              const avgDur =
                s.sessionCount > 0
                  ? Math.round(s.totalDurationMinutes / s.sessionCount)
                  : 0;
              const typeColor = WORKOUT_COLOR[s.workoutType] ?? colors.primary;
              const icon = WORKOUT_ICON[s.workoutType] ?? "🏅";
              return (
                <Card
                  key={s.workoutType}
                  style={isWide ? styles.summaryCardWide : styles.summaryCard}
                >
                  {/* ── Header row: icon + name + count badge ── */}
                  <View style={styles.sumHeaderRow}>
                    <Text style={styles.sumIcon}>{icon}</Text>
                    <Text style={styles.sumType} numberOfLines={1}>
                      {s.workoutTypeName}
                    </Text>
                    <View
                      style={[
                        styles.sumCountBadge,
                        {backgroundColor: typeColor + "22"},
                      ]}
                    >
                      <Text style={[styles.sumCountText, {color: typeColor}]}>
                        ×{s.sessionCount}
                      </Text>
                    </View>
                  </View>
                  {/* ── Coloured volume bar ── */}
                  <View style={styles.sumBar}>
                    <View
                      style={[
                        styles.sumBarFill,
                        {
                          width: `${barPct}%` as any,
                          backgroundColor: typeColor,
                        },
                      ]}
                    />
                  </View>
                  {/* ── Metric chips row ── */}
                  <View style={styles.sumChipsRow}>
                    <SumChip value={`${avgDur} min`} label="avg" />
                    <SumChip
                      value={s.averageRpe.toFixed(1)}
                      label="RPE"
                      accent={typeColor}
                      bold
                    />
                    <SumChip
                      value={Math.round(s.totalSRpe).toLocaleString()}
                      label="sRPE"
                    />
                  </View>
                </Card>
              );
            })}
          </View>
          {summary.length > (isWide ? 6 : 4) && (
            <Pressable
              onPress={() => router.push("/(tabs)/sessions")}
              style={styles.seeMoreBtn}
            >
              <Text style={[styles.seeAll, {color: colors.primary}]}>
                +{summary.length - (isWide ? 6 : 4)} more types — See all
                sessions ›
              </Text>
            </Pressable>
          )}
        </>
      ) : (
        <Text style={styles.empty}>No workout data yet</Text>
      )}

      {/* ── Training Load info modal ───────────────────────────────────── */}
      <Modal
        visible={showLoadInfo}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLoadInfo(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowLoadInfo(false)}
        >
          <SafeAreaView style={styles.modalSafeArea}>
            <Pressable
              style={styles.modalSheet}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.modalHandle} />
              <Text style={styles.modalTitle}>Training Load Metrics</Text>

              <ScrollView
                showsVerticalScrollIndicator={false}
                style={styles.modalScroll}
                contentContainerStyle={{paddingBottom: 4}}
              >
                <StatsInfoRow
                  emoji="⚡"
                  label="ATL — Acute Training Load (7-day)"
                  desc="Exponentially weighted average of recent session stress. Rises quickly with training, falls with rest — reflects how fatigued you are right now."
                  range="Varies by athlete; track trends, not absolute value"
                  danger="Sudden spike (>50% week-over-week) without a CTL base = high injury risk"
                />
                <StatsInfoRow
                  emoji="📈"
                  label="CTL — Chronic Training Load (28-day)"
                  desc="Your long-term fitness base. Built over weeks, lost gradually. The higher your CTL, the more training load your body can safely absorb."
                  range="Beginner: 20–40 · Intermediate: 40–70 · Advanced: 70+"
                  danger="Rapid drop (>10% per week) indicates detraining or forced rest"
                />
                <StatsInfoRow
                  emoji="⚖️"
                  label="TSB — Training Stress Balance"
                  desc="CTL − ATL. Positive means you're fresh and recovered; negative means accumulated fatigue. Used to time peak performance."
                  range="Peak form: +5 to +25"
                  danger="< −30 = excessive fatigue · > +30 = possible detraining"
                />
                <StatsInfoRow
                  emoji="📊"
                  label="ACWR — Acute:Chronic Workload Ratio"
                  desc="ATL ÷ CTL. Measures how much you've trained recently relative to your fitness base (Gabbett 2016). The most reliable injury-risk predictor."
                  range="Safe zone: 0.8 – 1.3"
                  danger="< 0.8 = under-load · > 1.3 = rising risk · > 1.5 = high risk"
                />

                <View style={styles.modalDisclaimer}>
                  <Text style={styles.modalDisclaimerText}>
                    All values are calculated from your logged sessions using
                    sRPE (RPE × duration). The recommendation engine uses ACWR
                    to cap intensity on high-load days.
                  </Text>
                </View>
              </ScrollView>

              <Pressable
                style={styles.modalClose}
                onPress={() => setShowLoadInfo(false)}
              >
                <Text style={styles.modalCloseText}>Got it</Text>
              </Pressable>
            </Pressable>
          </SafeAreaView>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const WORKOUT_ICON: Record<number, string> = {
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
const WORKOUT_COLOR: Record<number, string> = {
  0: "#F97316", // Running
  1: "#3B82F6", // Cycling
  2: "#06B6D4", // Swimming
  3: "#8B5CF6", // Weights
  4: "#EF4444", // HIIT
  5: "#22C55E", // Yoga
  6: "#84CC16", // Walking
  7: "#0EA5E9", // Rowing
  8: "#F59E0B", // CrossFit
  9: "#6B7280", // Other
};

function SectionHeader({
  icon,
  title,
  onPress,
  color,
  onInfoPress,
}: {
  icon: React.ReactNode;
  title: string;
  onPress?: () => void;
  color?: string;
  onInfoPress?: () => void;
}) {
  const {colors} = useTheme();
  const s = React.useMemo(() => makeStyles(colors), [colors]);

  const inner = (
    <>
      {icon}
      <Text style={s.sectionTitle}>{title}</Text>
      {onInfoPress && (
        <TouchableOpacity
          onPress={onInfoPress}
          hitSlop={10}
          style={s.infoCircle}
        >
          <Text style={[s.infoCircleText, {color: color ?? colors.primary}]}>
            i
          </Text>
        </TouchableOpacity>
      )}
      {onPress && (
        <Text style={[s.seeAll, {color: color ?? colors.primary}]}>
          See all ›
        </Text>
      )}
    </>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={s.sectionHeader}>
        {inner}
      </Pressable>
    );
  }
  return <View style={s.sectionHeader}>{inner}</View>;
}

function LoadPill({
  label,
  value,
  color,
  signed,
}: {
  label: string;
  value: number;
  color: string;
  signed?: boolean;
}) {
  const {colors} = useTheme();
  const s = React.useMemo(() => makeStyles(colors), [colors]);
  const display = signed
    ? `${value >= 0 ? "+" : ""}${Math.round(value)}`
    : Math.round(value).toString();
  return (
    <View style={[s.lPill, {borderColor: color}]}>
      <Text style={[s.lPillValue, {color}]}>{display}</Text>
      <Text style={s.lPillLabel}>{label}</Text>
    </View>
  );
}

function SumChip({
  value,
  label,
  accent,
  bold,
}: {
  value: string;
  label: string;
  accent?: string;
  bold?: boolean;
}) {
  const {colors} = useTheme();
  return (
    <View
      style={[
        sumChipStyle.chip,
        {backgroundColor: (accent ?? colors.border) + "18"},
      ]}
    >
      <Text
        style={[
          sumChipStyle.val,
          {
            color: accent ?? colors.textSecondary,
            fontWeight: bold ? "700" : "600",
          },
        ]}
      >
        {value}
      </Text>
      <Text style={[sumChipStyle.lbl, {color: colors.textMuted}]}>{label}</Text>
    </View>
  );
}
const sumChipStyle = StyleSheet.create({
  chip: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: "center",
    flex: 1,
  },
  val: {fontSize: 13},
  lbl: {fontSize: 9, fontWeight: "600", marginTop: 1},
});

function StatsInfoRow({
  emoji,
  label,
  desc,
  range,
  danger,
}: {
  emoji: string;
  label: string;
  desc: string;
  range?: string;
  danger?: string;
}) {
  const {colors} = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        marginBottom: 14,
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
            marginBottom: 3,
          }}
        >
          {label}
        </Text>
        <Text
          style={{
            fontSize: 12,
            color: colors.textSecondary,
            lineHeight: 18,
            marginBottom: range || danger ? 5 : 0,
          }}
        >
          {desc}
        </Text>
        {range && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-start",
              gap: 5,
              marginBottom: danger ? 3 : 0,
            }}
          >
            <Text
              style={{
                fontSize: 10,
                fontWeight: "700",
                color: colors.success,
                textTransform: "uppercase",
                paddingTop: 1,
              }}
            >
              ✓
            </Text>
            <Text style={{fontSize: 11, color: colors.success, flex: 1}}>
              {range}
            </Text>
          </View>
        )}
        {danger && (
          <View
            style={{flexDirection: "row", alignItems: "flex-start", gap: 5}}
          >
            <Text
              style={{
                fontSize: 10,
                fontWeight: "700",
                color: colors.warning,
                textTransform: "uppercase",
                paddingTop: 1,
              }}
            >
              ⚠
            </Text>
            <Text style={{fontSize: 11, color: colors.warning, flex: 1}}>
              {danger}
            </Text>
          </View>
        )}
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
    heading: {
      fontSize: isDesktop ? 32 : 28,
      fontWeight: "800",
      color: colors.textPrimary,
      marginBottom: isDesktop ? 24 : 20,
      letterSpacing: -0.5,
    },
    cardGap: {marginBottom: 16},

    // Section header
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      marginBottom: 10,
      marginTop: 4,
    },
    sectionTitle: {
      flex: 1,
      fontSize: 13,
      fontWeight: "700",
      color: colors.textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.8,
    },
    seeAll: {
      fontSize: 12,
      fontWeight: "600",
    },

    // Training load pills
    pillRow: {flexDirection: "row", gap: 10, marginBottom: 14},
    lPill: {
      flex: 1,
      borderWidth: 1.5,
      borderRadius: RADIUS.md,
      padding: 10,
      alignItems: "center",
      backgroundColor: colors.surfaceAlt,
    },
    lPillValue: {fontSize: 20, fontWeight: "700"},
    lPillLabel: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 2,
      fontWeight: "600",
    },

    // Link card
    linkRow: {flexDirection: "row", alignItems: "center"},
    linkTitle: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.textPrimary,
      marginBottom: 3,
    },
    linkSub: {fontSize: 12, color: colors.textSecondary, lineHeight: 18},

    // Summary grid
    summaryGrid: {marginBottom: 4},
    summaryGridWide: {flexDirection: "row", flexWrap: "wrap", gap: 12},
    summaryCard: {marginBottom: 8},
    summaryCardWide: {width: isDesktop ? "48.5%" : "48%", marginBottom: 0},

    // Card internals
    sumHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 8,
    },
    sumIcon: {fontSize: 20},
    sumType: {
      flex: 1,
      fontSize: 14,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    sumCountBadge: {borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2},
    sumCountText: {fontSize: 12, fontWeight: "700"},
    sumBar: {
      height: 5,
      backgroundColor: colors.border,
      borderRadius: 3,
      overflow: "hidden",
      marginBottom: 10,
    },
    sumBarFill: {height: 5, borderRadius: 3, opacity: 0.75},
    sumChipsRow: {flexDirection: "row", gap: 6},

    seeMoreBtn: {paddingVertical: 10, alignItems: "center"},

    // Info circle (used inside SectionHeader via onInfoPress)
    infoCircle: {
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: colors.primary + "22",
      borderWidth: 1,
      borderColor: colors.primary + "55",
      alignItems: "center",
      justifyContent: "center",
      marginLeft: 4,
    },
    infoCircleText: {fontSize: 12, fontWeight: "700", lineHeight: 14},

    // Modal
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.55)",
      justifyContent: "flex-end",
    },
    modalSafeArea: {maxHeight: "88%"},
    modalSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 20,
      paddingBottom: 20,
    },
    modalScroll: {flexGrow: 0},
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
      backgroundColor: colors.primary + "14",
      borderRadius: RADIUS.md,
      padding: 12,
      marginTop: 8,
      marginBottom: 16,
    },
    modalDisclaimerText: {color: colors.primary, fontSize: 13, lineHeight: 20},
    modalClose: {
      backgroundColor: colors.primary,
      borderRadius: RADIUS.md,
      paddingVertical: 12,
      alignItems: "center",
    },
    modalCloseText: {color: "#fff", fontWeight: "700", fontSize: 15},

    empty: {color: colors.textMuted, textAlign: "center", marginVertical: 16},
  });

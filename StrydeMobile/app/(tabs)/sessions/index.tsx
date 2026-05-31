import React from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import {useQuery, useMutation, useQueryClient} from "@tanstack/react-query";
import {useRouter, useLocalSearchParams} from "expo-router";
import {socialApi, sessionsApi} from "../../../src/services/api";
import {Card} from "../../../src/components/Card";
import {RADIUS} from "../../../src/constants";
import {useTheme} from "../../../src/hooks/useTheme";
import type {WorkoutSessionDto} from "../../../src/types";
import {SessionStatus} from "../../../src/types";

export default function SessionsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const {colors} = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  // Optional filter from navigation params (e.g. from workout type card)
  const params = useLocalSearchParams<{workoutType?: string}>();
  const filterType =
    params.workoutType != null ? Number(params.workoutType) : undefined;

  const STATUS_COLOR: Record<number, string> = {
    [SessionStatus.Planned]: colors.warning,
    [SessionStatus.Completed]: colors.success,
    [SessionStatus.Cancelled]: colors.textMuted,
  };

  const {data, isLoading, refetch} = useQuery({
    queryKey: ["sessions", filterType],
    queryFn: () =>
      sessionsApi.list(
        filterType != null ? {workoutType: filterType} : undefined,
      ),
  });

  const shareMutation = useMutation({
    mutationFn: (sessionId: number) =>
      socialApi.createPost({workoutSessionId: sessionId, visibility: "Public"}),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: ["feed"]});
      Alert.alert("Shared! 🎉", "Your workout has been shared to your feed.");
    },
    onError: () => Alert.alert("Error", "Could not share workout. Try again."),
  });

  const renderItem = ({item}: {item: WorkoutSessionDto}) => {
    const rpeColor =
      item.rpe >= 9
        ? colors.danger
        : item.rpe >= 7
          ? colors.warning
          : item.rpe >= 5
            ? colors.primary
            : colors.success;

    const dist =
      item.distanceMeters != null
        ? item.distanceMeters >= 1000
          ? `${(item.distanceMeters / 1000).toFixed(2)} km`
          : `${Math.round(item.distanceMeters)} m`
        : null;

    const dateStr = new Date(item.startTime).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });

    return (
      <TouchableOpacity onPress={() => router.push(`/sessions/${item.id}`)}>
        <Card style={styles.item}>
          <View style={styles.itemHeader}>
            <View
              style={[
                styles.statusBar,
                {backgroundColor: STATUS_COLOR[item.status]},
              ]}
            />
            <View style={{flex: 1}}>
              <View style={styles.itemTitleRow}>
                <Text style={styles.itemName} numberOfLines={1}>
                  {item.sessionName ?? item.workoutTypeName}
                </Text>
                <View style={styles.itemActions}>
                  {item.status === SessionStatus.Completed && (
                    <TouchableOpacity
                      onPress={(e) => {
                        e.stopPropagation();
                        shareMutation.mutate(item.id);
                      }}
                      hitSlop={8}
                      style={styles.shareIconBtn}
                    >
                      <Text style={styles.shareIcon}>🔗</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <View style={styles.badgeRow}>
                <Text style={styles.dateStr}>{dateStr}</Text>
                <View
                  style={[
                    styles.typeBadge,
                    {backgroundColor: colors.primary + "20"},
                  ]}
                >
                  <Text style={[styles.typeBadgeText, {color: colors.primary}]}>
                    {item.workoutTypeName}
                  </Text>
                </View>
                {item.hasRoute && (
                  <View
                    style={[
                      styles.typeBadge,
                      {backgroundColor: colors.success + "18"},
                    ]}
                  >
                    <Text
                      style={[styles.typeBadgeText, {color: colors.success}]}
                    >
                      📍 GPS
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.metricRow}>
                <MetricChip
                  label="Duration"
                  value={`${item.durationMinutes} min`}
                  color={colors.textSecondary}
                />
                {dist && (
                  <MetricChip
                    label="Dist"
                    value={dist}
                    color={colors.textSecondary}
                  />
                )}
                {item.rpe > 0 ? (
                  <MetricChip
                    label="RPE"
                    value={String(item.rpe)}
                    color={rpeColor}
                    bold
                  />
                ) : item.rpeEstimate != null ? (
                  <MetricChip
                    label="RPE~"
                    value={item.rpeEstimate.toFixed(1)}
                    color={rpeColor}
                    bold
                  />
                ) : null}
                {(() => {
                  // Priority: Foster (if RPE logged) → Personal → Tracker
                  if (item.rpe > 0 && item.sRpe != null && item.sRpe > 0)
                    return (
                      <MetricChip
                        label="sRPE"
                        value={item.sRpe.toFixed(0)}
                        color={colors.primary}
                        bold
                      />
                    );
                  if (item.personalSrpe != null)
                    return (
                      <MetricChip
                        label="Personal"
                        value={item.personalSrpe.toFixed(0)}
                        color={colors.primary}
                        bold
                      />
                    );
                  if (item.sRpeTracker != null)
                    return (
                      <MetricChip
                        label="sRPE~"
                        value={item.sRpeTracker.toFixed(0)}
                        color={colors.primary}
                        bold
                      />
                    );
                  return null;
                })()}
              </View>
            </View>
          </View>
        </Card>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.root}>
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View>
          <Text style={styles.heading}>Sessions</Text>
          {filterType != null && (
            <TouchableOpacity
              onPress={() => router.setParams({workoutType: undefined})}
            >
              <Text style={{fontSize: 12, color: colors.primary, marginTop: 2}}>
                Filtered by type ·{" "}
                <Text style={{fontWeight: "700"}}>Clear ✕</Text>
              </Text>
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.headerBtns}>
          {/* Import → opens create form with file picker pre-triggered */}
          <TouchableOpacity
            style={styles.importBtn}
            onPress={() => router.push("/sessions/create?import=1")}
          >
            <Text style={styles.importBtnText}>⇪ Import</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Session list ────────────────────────────────────────────────── */}
      {isLoading ? (
        <ActivityIndicator color={colors.primary} style={{marginTop: 40}} />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
          onRefresh={refetch}
          refreshing={isLoading}
          ListEmptyComponent={
            <Text style={styles.empty}>No sessions logged yet.</Text>
          }
          ItemSeparatorComponent={() => <View style={{height: 8}} />}
        />
      )}
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof useTheme>["colors"]) =>
  StyleSheet.create({
    root: {flex: 1, backgroundColor: colors.background},
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 16,
      paddingBottom: 8,
    },
    heading: {fontSize: 26, fontWeight: "700", color: colors.textPrimary},
    headerBtns: {flexDirection: "row", gap: 8},
    importBtn: {
      backgroundColor: "#0EA5E9",
      borderRadius: RADIUS.sm,
      paddingHorizontal: 12,
      paddingVertical: 8,
      alignItems: "center",
    },
    importBtnText: {color: "#fff", fontWeight: "600", fontSize: 14},
    list: {padding: 16, paddingTop: 8},

    item: {paddingVertical: 12, paddingHorizontal: 14, paddingLeft: 0},
    itemHeader: {flexDirection: "row", alignItems: "stretch"},
    statusBar: {width: 3, borderRadius: 2, marginRight: 12, minHeight: 44},
    itemTitleRow: {flexDirection: "row", alignItems: "center", marginBottom: 5},
    itemName: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.textPrimary,
      flex: 1,
    },
    itemActions: {flexDirection: "row", gap: 6},
    shareIconBtn: {padding: 2},
    shareIcon: {fontSize: 15},

    badgeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginBottom: 8,
      flexWrap: "wrap",
    },
    dateStr: {fontSize: 12, color: colors.textSecondary, fontWeight: "600"},
    typeBadge: {borderRadius: 5, paddingHorizontal: 7, paddingVertical: 2},
    typeBadgeText: {fontSize: 11, fontWeight: "700", letterSpacing: 0.3},

    metricRow: {flexDirection: "row", gap: 6, flexWrap: "wrap"},
    empty: {color: colors.textMuted, textAlign: "center", marginTop: 60},
  });

function MetricChip({
  label,
  value,
  color,
  bold,
}: {
  label: string;
  value: string;
  color: string;
  bold?: boolean;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        backgroundColor: color + "14",
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
      }}
    >
      <Text style={{fontSize: 10, color, fontWeight: "600", opacity: 0.7}}>
        {label}
      </Text>
      <Text style={{fontSize: 12, color, fontWeight: bold ? "700" : "500"}}>
        {value}
      </Text>
    </View>
  );
}

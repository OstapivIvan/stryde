import React, {useMemo} from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  TouchableOpacity,
} from "react-native";
import {useLocalSearchParams, useRouter} from "expo-router";
import {useQuery, useMutation, useQueryClient} from "@tanstack/react-query";
import {workoutsApi} from "../../src/services/api";
import {Card} from "../../src/components/Card";
import {Button} from "../../src/components/Button";
import {useTheme} from "../../src/hooks/useTheme";
import type {ColorScheme} from "../../src/constants";
import {SessionStatus} from "../../src/types";

const STATUS_LABEL: Record<number, string> = {
  [SessionStatus.Planned]: "Planned",
  [SessionStatus.Completed]: "Completed",
  [SessionStatus.Cancelled]: "Cancelled",
};

export default function WorkoutDetailScreen() {
  const {id} = useLocalSearchParams<{id: string}>();
  const router = useRouter();
  const qc = useQueryClient();
  const {colors} = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const {data, isLoading} = useQuery({
    queryKey: ["workout", id],
    queryFn: () => workoutsApi.get(Number(id)),
    enabled: !!id,
  });

  const deleteMutation = useMutation({
    mutationFn: () => workoutsApi.delete(Number(id)),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: ["workouts"]});
      router.back();
    },
    onError: () => Alert.alert("Error", "Failed to delete workout"),
  });

  const confirmDelete = () => {
    Alert.alert("Delete Workout", "Are you sure?", [
      {text: "Cancel", style: "cancel"},
      {
        text: "Delete",
        style: "destructive",
        onPress: () => deleteMutation.mutate(),
      },
    ]);
  };

  if (isLoading || !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.container}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>{data.name}</Text>
        {data.isTemplate && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Template</Text>
          </View>
        )}
      </View>

      <Card style={styles.infoCard}>
        <Row label="Type" value={data.workoutTypeName} />
        {data.plannedDate && (
          <Row label="Planned Date" value={data.plannedDate} />
        )}
        {data.plannedDurationMinutes && (
          <Row label="Duration" value={`${data.plannedDurationMinutes} min`} />
        )}
        {data.description && (
          <Row label="Description" value={data.description} />
        )}
      </Card>

      <Text style={styles.sectionTitle}>
        Sessions ({data.sessions.length})
      </Text>
      {data.sessions.length === 0 ? (
        <Text style={styles.empty}>No sessions for this workout</Text>
      ) : (
        data.sessions.map((s) => (
          <TouchableOpacity
            key={s.id}
            onPress={() => router.push(`/sessions/${s.id}`)}
          >
            <Card style={styles.sessionCard}>
              <View style={styles.sessionRow}>
                <Text style={styles.sessionDate}>
                  {new Date(s.startTime).toLocaleDateString()}
                </Text>
                <Text style={styles.sessionStatus}>
                  {STATUS_LABEL[s.status]}
                </Text>
              </View>
              <Text style={styles.sessionMeta}>
                {s.durationMinutes} min · RPE {s.rpe}
                {s.sRpe != null ? ` · sRPE ${s.sRpe.toFixed(0)}` : ""}
              </Text>
            </Card>
          </TouchableOpacity>
        ))
      )}

      <Button
        title="Delete Workout"
        onPress={confirmDelete}
        variant="danger"
        loading={deleteMutation.isPending}
        style={{marginTop: 24}}
      />
    </ScrollView>
  );
}

function Row({label, value}: {label: string; value: string}) {
  const {colors} = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const makeStyles = (colors: ColorScheme) =>
  StyleSheet.create({
    root: {flex: 1, backgroundColor: colors.background},
    container: {padding: 16, paddingBottom: 40},
    center: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colors.background,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 16,
    },
    title: {fontSize: 22, fontWeight: "700", color: colors.textPrimary, flex: 1},
    badge: {
      backgroundColor: colors.primaryDark,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    badgeText: {color: "#fff", fontSize: 12, fontWeight: "600"},
    infoCard: {marginBottom: 20},
    row: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    rowLabel: {color: colors.textSecondary, fontSize: 14},
    rowValue: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: "500",
      flex: 1,
      textAlign: "right",
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.textPrimary,
      marginBottom: 10,
    },
    sessionCard: {marginBottom: 8},
    sessionRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 4,
    },
    sessionDate: {color: colors.textPrimary, fontWeight: "500"},
    sessionStatus: {color: colors.textSecondary, fontSize: 13},
    sessionMeta: {color: colors.textSecondary, fontSize: 13},
    empty: {color: colors.textMuted, marginBottom: 12},
  });

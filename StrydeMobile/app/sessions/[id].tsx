import React, {useState, useMemo} from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Platform,
  TouchableOpacity,
  Modal,
  SafeAreaView,
} from "react-native";
import {useLocalSearchParams, useRouter} from "expo-router";
import {useQuery, useMutation, useQueryClient} from "@tanstack/react-query";
import {sessionsApi, heartRateApi, profileApi} from "../../src/services/api";
import type {SessionInsightsDto} from "../../src/types";
import {HrFields} from "../../src/components/HrFields";
import {Card} from "../../src/components/Card";
import {Button} from "../../src/components/Button";
import {Input} from "../../src/components/Input";
import {HrZoneBar} from "../../src/components/HrZoneBar";
import {RpePill} from "../../src/components/RpePill";
import {WORKOUT_TYPE_LABELS} from "../../src/constants";
import {useTheme} from "../../src/hooks/useTheme";
import type {ColorScheme} from "../../src/constants";
import {SessionStatus, WorkoutType} from "../../src/types";
import {RouteMap} from "../../src/components/RouteMap";
import type {LatLng} from "../../src/components/RouteMap";

export default function SessionDetailScreen() {
  const {id} = useLocalSearchParams<{id: string}>();
  const sessionId = Number(Array.isArray(id) ? id[0] : id);
  const router = useRouter();
  const qc = useQueryClient();
  const {colors} = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const STATUS_COLOR: Record<number, string> = {
    [SessionStatus.Planned]: colors.warning,
    [SessionStatus.InProgress]: colors.primary,
    [SessionStatus.Completed]: colors.success,
    [SessionStatus.Cancelled]: colors.textMuted,
    [SessionStatus.Skipped]: colors.textMuted,
  };

  const [showHrForm, setShowHrForm] = useState(false);
  const [showFullMap, setShowFullMap] = useState(false);
  const [hrAvg, setHrAvg] = useState("");
  const [hrPeak, setHrPeak] = useState("");
  const [hrMin, setHrMin] = useState("");
  const [hrAbove85, setHrAbove85] = useState("");
  const [hrSubmitted, setHrSubmitted] = useState(false);
  const [showLoadInfo, setShowLoadInfo] = useState(false);
  const [showEstimateInfo, setShowEstimateInfo] = useState(false);
  const [showAllMethods, setShowAllMethods] = useState(false);

  const [showEdit, setShowEdit] = useState(false);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState<WorkoutType>(WorkoutType.Running);
  const [editDuration, setEditDuration] = useState("");
  const [editRpe, setEditRpe] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editStatus, setEditStatus] = useState<SessionStatus>(
    SessionStatus.Completed,
  );
  const [editHrAvg, setEditHrAvg] = useState("");
  const [editHrPeak, setEditHrPeak] = useState("");
  const [editHrMin, setEditHrMin] = useState("");
  const [editHrAbove85, setEditHrAbove85] = useState("");

  const {data, isLoading} = useQuery({
    queryKey: ["session", id],
    queryFn: () => sessionsApi.get(sessionId),
    enabled: !!id && Number.isFinite(sessionId),
  });

  const {data: profile} = useQuery({
    queryKey: ["profile"],
    queryFn: () => profileApi.get(),
  });

  const {data: insights} = useQuery({
    queryKey: ["session-insights", id],
    queryFn: () => sessionsApi.getInsights(sessionId),
    enabled: !!id && !!data && Number.isFinite(sessionId),
  });

  const ENDURANCE_TYPES = new Set([
    WorkoutType.Running,
    WorkoutType.Cycling,
    WorkoutType.Swimming,
    WorkoutType.Rowing,
  ]);
  const isEndurance = data
    ? ENDURANCE_TYPES.has(data.workoutType as WorkoutType)
    : false;

  const hrZones = React.useMemo<
    [number, number, number, number, number] | null
  >(() => {
    const hr = data?.heartRateData;
    if (!hr || !isEndurance || !profile) return null;
    const maxHR = profile.maxHeartRate ?? 190;
    const restHR = profile.restingHeartRate ?? 60;
    if (maxHR <= restHR) return null;
    const duration = data?.durationMinutes ?? 0;
    if (duration <= 0) return null;

    const highFrac = Math.min(
      (hr.timeAbove85PercentHRmaxMinutes ?? 0) / duration,
      1.0,
    );
    const z45 = highFrac * 100;
    const z5 = z45 > 5 ? z45 * 0.3 : 0;
    const z4 = z45 - z5;
    const hrr = Math.max(
      0,
      Math.min(1, (hr.averageHeartRate - restHR) / (maxHR - restHR)),
    );
    const remaining = 100 - z45;
    const z3Frac = Math.max(0, Math.min(0.7, (hrr - 0.55) * 2.5));
    const z3 = remaining * z3Frac;
    const z12 = remaining - z3;
    const z1 = z12 * 0.38;
    const z2 = z12 - z1;
    const arr: [number, number, number, number, number] = [
      Math.round(z1),
      Math.round(z2),
      Math.round(z3),
      Math.round(z4),
      Math.round(z5),
    ];
    const drift = 100 - arr.reduce((a, b) => a + b, 0);
    arr[1] = Math.max(0, arr[1] + drift);
    return arr;
  }, [data, profile, isEndurance]);

  const openEdit = () => {
    if (!data) return;
    setEditName(data.sessionName ?? "");
    setEditType(data.workoutType as WorkoutType);
    setEditDuration(String(data.durationMinutes));
    setEditRpe(String(data.rpe));
    setEditNotes(data.notes ?? "");
    setEditStatus(data.status as SessionStatus);
    const hr = data.heartRateData;
    setEditHrAvg(
      hr?.averageHeartRate != null ? String(hr.averageHeartRate) : "",
    );
    setEditHrPeak(hr?.peakHeartRate != null ? String(hr.peakHeartRate) : "");
    setEditHrMin(hr?.minHeartRate != null ? String(hr.minHeartRate) : "");
    setEditHrAbove85(
      hr?.timeAbove85PercentHRmaxMinutes != null
        ? String(hr.timeAbove85PercentHRmaxMinutes)
        : "",
    );
    setShowEdit(true);
  };

  const editMutation = useMutation({
    mutationFn: async () => {
      await sessionsApi.update(sessionId, {
        sessionName: editName.trim() || undefined,
        workoutType: editType,
        startTime: data!.startTime,
        durationMinutes: parseInt(editDuration) || 0,
        rpe: parseInt(editRpe) || 1,
        notes: editNotes.trim() || undefined,
        status: editStatus,
      });
      if (editHrAvg && editHrPeak && editHrMin) {
        await heartRateApi.record({
          workoutSessionId: sessionId,
          averageHeartRate: parseFloat(editHrAvg),
          peakHeartRate: parseFloat(editHrPeak),
          minHeartRate: parseFloat(editHrMin),
          timeAbove85PercentHRmaxMinutes: parseFloat(editHrAbove85) || 0,
        });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({queryKey: ["session", id]});
      qc.invalidateQueries({queryKey: ["sessions"]});
      qc.invalidateQueries({queryKey: ["sessions-recent"]});
      qc.invalidateQueries({queryKey: ["sessions-planned"]});
      qc.invalidateQueries({queryKey: ["training-load"]});
      qc.invalidateQueries({queryKey: ["workout-summary"]});
      qc.invalidateQueries({queryKey: ["athlete-load"]});
      qc.invalidateQueries({queryKey: ["athlete-readiness"]});
      setShowEdit(false);
    },
    onError: (e: any) => {
      const msg =
        e?.response?.data?.detail ?? e?.message ?? "Failed to update session";
      Alert.alert("Error", msg);
    },
  });

  const handleSaveEdit = () => {
    if (!editDuration || !editRpe) {
      Alert.alert("Validation", "Duration and RPE are required");
      return;
    }
    const rpeNum = parseInt(editRpe);
    if (rpeNum < 1 || rpeNum > 10) {
      Alert.alert("Validation", "RPE must be between 1 and 10");
      return;
    }
    editMutation.mutate();
  };

  const deleteMutation = useMutation({
    mutationFn: () => sessionsApi.delete(sessionId),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: ["sessions"]});
      qc.invalidateQueries({queryKey: ["sessions-recent"]});
      qc.invalidateQueries({queryKey: ["sessions-planned"]});
      qc.invalidateQueries({queryKey: ["training-load"]});
      qc.invalidateQueries({queryKey: ["workout-summary"]});
      qc.invalidateQueries({queryKey: ["athlete-readiness"]});
      router.back();
    },
    onError: (e: any) => {
      const msg =
        e?.response?.data?.detail ??
        e?.response?.data?.title ??
        e?.message ??
        "Failed to delete session";
      Alert.alert("Error", msg);
    },
  });

  const hrMutation = useMutation({
    mutationFn: () =>
      heartRateApi.record({
        workoutSessionId: sessionId,
        averageHeartRate: parseFloat(hrAvg),
        peakHeartRate: parseFloat(hrPeak),
        minHeartRate: parseFloat(hrMin),
        timeAbove85PercentHRmaxMinutes: parseFloat(hrAbove85),
      }),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: ["session", id]});
      setShowHrForm(false);
      Alert.alert("Saved", "Heart rate data recorded and sRPE recalculated");
    },
    onError: (e: any) => {
      const msg = e?.response?.data?.detail ?? "Failed to record HR data";
      Alert.alert("Error", msg);
    },
  });

  const handleSaveHr = () => {
    if (!hrAvg || !hrPeak || !hrMin) {
      setHrSubmitted(true);
      return;
    }
    if (
      hasHrErrors(hrAvg, hrPeak, hrMin, hrAbove85, data?.durationMinutes ?? 0)
    ) {
      setHrSubmitted(true);
      return;
    }
    hrMutation.mutate();
  };

  const confirmDelete = () => {
    if (!Number.isFinite(sessionId)) {
      Alert.alert("Error", "Invalid session id");
      return;
    }
    if (deleteMutation.isPending) return;

    if (Platform.OS === "web") {
      const confirmed = globalThis.confirm?.("Delete this session?") ?? false;
      if (confirmed) deleteMutation.mutate();
      return;
    }

    Alert.alert("Delete Session", "Are you sure?", [
      {text: "Cancel", style: "cancel"},
      {
        text: "Delete",
        style: "destructive",
        onPress: () => deleteMutation.mutate(),
      },
    ]);
  };

  const routeCoords = useMemo<LatLng[]>(() => {
    if (!data?.routeJson) return [];
    try {
      const parsed = JSON.parse(data.routeJson) as {
        latitude: number;
        longitude: number;
      }[];
      return parsed.filter(
        (p) =>
          typeof p.latitude === "number" && typeof p.longitude === "number",
      );
    } catch {
      return [];
    }
  }, [data?.routeJson]);

  const elevationGain = useMemo<number | null>(() => {
    const raw = data?.heartRateData?.rawDataJson;
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as {elevationGainMeters?: number};
      return typeof parsed.elevationGainMeters === "number"
        ? parsed.elevationGainMeters
        : null;
    } catch {
      return null;
    }
  }, [data?.heartRateData?.rawDataJson]);

  if (isLoading || !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  const tl = data.trainingLoadMetric;
  const hr = data.heartRateData;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {/* Full-screen route modal */}
      <Modal
        visible={showFullMap}
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setShowFullMap(false)}
      >
        <SafeAreaView style={styles.fullMapSafe}>
          <View style={styles.fullMapHeader}>
            <Text style={styles.fullMapTitle}>
              {data.sessionName ?? data.workoutTypeName}
            </Text>
            <TouchableOpacity
              onPress={() => setShowFullMap(false)}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>✕ Close</Text>
            </TouchableOpacity>
          </View>
          <RouteMap
            coordinates={routeCoords}
            interactive
            style={styles.fullMap}
          />
          <View style={styles.fullMapStats}>
            {data.distanceMeters != null && (
              <View style={styles.fullMapStat}>
                <Text style={styles.fullMapStatValue}>
                  {data.distanceMeters >= 1000
                    ? `${(data.distanceMeters / 1000).toFixed(2)} km`
                    : `${Math.round(data.distanceMeters)} m`}
                </Text>
                <Text style={styles.fullMapStatLabel}>Distance</Text>
              </View>
            )}
            {elevationGain != null && (
              <View style={styles.fullMapStat}>
                <Text style={styles.fullMapStatValue}>
                  +{Math.round(elevationGain)} m
                </Text>
                <Text style={styles.fullMapStatLabel}>Elevation</Text>
              </View>
            )}
            <View style={styles.fullMapStat}>
              <Text style={styles.fullMapStatValue}>
                {data.durationMinutes} min
              </Text>
              <Text style={styles.fullMapStatLabel}>Duration</Text>
            </View>
            <View style={styles.fullMapStat}>
              <Text style={styles.fullMapStatValue}>{routeCoords.length}</Text>
              <Text style={styles.fullMapStatLabel}>Track pts</Text>
            </View>
          </View>
        </SafeAreaView>
      </Modal>

      {routeCoords.length >= 2 && (
        <TouchableOpacity
          onPress={() => setShowFullMap(true)}
          activeOpacity={0.9}
          style={styles.routeMapWrapper}
        >
          <RouteMap
            coordinates={routeCoords}
            height={220}
            interactive={false}
            style={styles.routeMap}
          />
          <View style={styles.expandHint}>
            <Text style={styles.expandHintText}>⛶ View route</Text>
          </View>
        </TouchableOpacity>
      )}

      <View style={styles.titleRow}>
        <Text style={styles.title} numberOfLines={2}>
          {data.sessionName ?? data.workoutTypeName}
        </Text>
        <View style={{flexDirection: "row", alignItems: "center", gap: 8}}>
          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor:
                  (STATUS_COLOR[data.status] ?? colors.textMuted) + "33",
              },
            ]}
          >
            <Text
              style={[
                styles.statusText,
                {color: STATUS_COLOR[data.status] ?? colors.textMuted},
              ]}
            >
              {data.statusName}
            </Text>
          </View>
          <TouchableOpacity onPress={openEdit} style={styles.editBtn}>
            <Text style={styles.editBtnText}>✎ Edit</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Edit session modal */}
      <Modal
        visible={showEdit}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowEdit(false)}
      >
        <SafeAreaView style={styles.editSafe}>
          <View style={styles.editHeader}>
            <TouchableOpacity
              onPress={() => setShowEdit(false)}
              style={styles.editHeaderBtn}
            >
              <Text
                style={[styles.editHeaderBtnText, {color: colors.textMuted}]}
              >
                Cancel
              </Text>
            </TouchableOpacity>
            <Text style={styles.editHeaderTitle}>Edit Session</Text>
            <TouchableOpacity
              onPress={handleSaveEdit}
              disabled={editMutation.isPending}
              style={styles.editHeaderBtn}
            >
              {editMutation.isPending ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Text
                  style={[styles.editHeaderBtnText, {color: colors.primary}]}
                >
                  Save
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <ScrollView
            style={{flex: 1, backgroundColor: colors.background}}
            contentContainerStyle={{padding: 16, paddingBottom: 40}}
            keyboardShouldPersistTaps="handled"
          >
            <Input
              label="Session Name"
              value={editName}
              onChangeText={setEditName}
              placeholder="e.g. Evening Run (optional)"
            />

            <Text style={styles.editLabel}>Workout Type</Text>
            <View style={styles.typeGrid}>
              {Object.entries(WORKOUT_TYPE_LABELS).map(([key, label]) => (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.typeChip,
                    editType === Number(key) && styles.typeChipActive,
                  ]}
                  onPress={() => setEditType(Number(key) as WorkoutType)}
                >
                  <Text
                    style={[
                      styles.typeChipText,
                      editType === Number(key) && styles.typeChipTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Input
              label="Duration (minutes) *"
              value={editDuration}
              onChangeText={setEditDuration}
              keyboardType="numeric"
              placeholder="e.g. 45"
            />

            <Text style={styles.editLabel}>RPE (1–10) *</Text>
            <View style={styles.rpeRow}>
              {Array.from({length: 10}, (_, i) => i + 1).map((n) => {
                const active = editRpe === String(n);
                const rpeColor =
                  n >= 9
                    ? colors.danger
                    : n >= 7
                      ? colors.warning
                      : n >= 5
                        ? colors.primary
                        : colors.success;
                return (
                  <TouchableOpacity
                    key={n}
                    style={[
                      styles.rpeChip,
                      active && {
                        backgroundColor: rpeColor,
                        borderColor: rpeColor,
                      },
                    ]}
                    onPress={() => setEditRpe(String(n))}
                  >
                    <Text
                      style={[styles.rpeText, active && styles.rpeTextActive]}
                    >
                      {n}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.editLabel}>Status</Text>
            <View style={styles.statusGrid}>
              {(
                [
                  [SessionStatus.Planned, "Planned", colors.warning],
                  [SessionStatus.Cancelled, "Cancelled", colors.textMuted],
                  [SessionStatus.Skipped, "Skipped", colors.danger],
                ] as [SessionStatus, string, string][]
              ).map(([s, label, color]) => (
                <TouchableOpacity
                  key={s}
                  style={[
                    styles.statusChip,
                    editStatus === s && {
                      backgroundColor: color + "22",
                      borderColor: color,
                    },
                  ]}
                  onPress={() => setEditStatus(s)}
                >
                  <Text
                    style={[
                      styles.statusChipText,
                      editStatus === s && {color, fontWeight: "700"},
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Input
              label="Notes"
              value={editNotes}
              onChangeText={setEditNotes}
              placeholder="How did it feel?"
              multiline
              numberOfLines={4}
              style={{height: 90, textAlignVertical: "top"}}
            />

            {routeCoords.length >= 2 && (
              <>
                <Text style={[styles.editLabel, {marginTop: 8}]}>Route</Text>
                <RouteMap
                  coordinates={routeCoords}
                  style={{height: 180, borderRadius: 10, marginBottom: 12}}
                />
              </>
            )}

            <Text style={[styles.editLabel, {marginTop: 8}]}>
              Heart Rate Data (optional)
            </Text>
            <HrFields
              hrAvg={editHrAvg}
              setHrAvg={setEditHrAvg}
              hrPeak={editHrPeak}
              setHrPeak={setEditHrPeak}
              hrMin={editHrMin}
              setHrMin={setEditHrMin}
              hrAbove85={editHrAbove85}
              setHrAbove85={setEditHrAbove85}
              sessionDuration={parseInt(editDuration) || 0}
              submitted={false}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Metric grid */}
      <View style={styles.metricGrid}>
        {data.distanceMeters != null && (
          <MetricTile
            label="Distance"
            value={
              data.distanceMeters >= 1000
                ? `${(data.distanceMeters / 1000).toFixed(2)}`
                : `${Math.round(data.distanceMeters)}`
            }
            unit={data.distanceMeters >= 1000 ? "km" : "m"}
          />
        )}
        {elevationGain != null && (
          <MetricTile
            label="Elev gain"
            value={`+${Math.round(elevationGain)}`}
            unit="m"
          />
        )}
        <MetricTile
          label="Duration"
          value={`${data.durationMinutes}`}
          unit="min"
        />
        {data.rpe > 0 ? (
          <MetricTile label="RPE" value={String(data.rpe)} highlight />
        ) : tl?.rpeEstimate != null ? (
          <MetricTile label="Est RPE" value={tl.rpeEstimate.toFixed(1)} />
        ) : null}
      </View>

      <Card style={styles.infoCard}>
        <View style={styles.infoHeaderRow}>
          <View>
            <Text style={styles.dateText}>
              {new Date(data.startTime).toLocaleDateString("en-GB", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}
            </Text>
            {data.notes ? (
              <Text style={styles.notesText} numberOfLines={2}>
                {data.notes}
              </Text>
            ) : null}
          </View>
          {data.rpe > 0 ? (
            <RpePill value={data.rpe} size="md" />
          ) : tl?.rpeEstimate != null ? (
            <EstRpePill value={tl.rpeEstimate} />
          ) : null}
        </View>
      </Card>

      {/* Training Load */}
      {tl &&
        (tl.acuteTrainingLoad != null ||
          tl.chronicTrainingLoad != null ||
          tl.sRpe != null ||
          data.sRpeTracker != null) && (
          <>
            <View style={styles.sectionRow}>
              <Text
                style={[styles.sectionTitle, {marginBottom: 0, marginTop: 0}]}
              >
                Training load
              </Text>
              <TouchableOpacity
                onPress={() => setShowLoadInfo(true)}
                style={styles.infoBtn}
                hitSlop={8}
              >
                <Text style={styles.infoBtnText}>ℹ</Text>
              </TouchableOpacity>
            </View>

            <Modal
              visible={showLoadInfo}
              transparent
              animationType="fade"
              onRequestClose={() => setShowLoadInfo(false)}
            >
              <TouchableOpacity
                style={styles.infoOverlay}
                activeOpacity={1}
                onPress={() => setShowLoadInfo(false)}
              >
                <TouchableOpacity activeOpacity={1} style={styles.infoSheet}>
                  <Text style={styles.infoSheetTitle}>
                    Training Metrics Explained
                  </Text>
                  {[
                    {
                      key: "ATL",
                      color: colors.danger,
                      title: "ATL — Acute Training Load (7-day)",
                      body: "Rolling 7-day average of daily sRPE. Rises quickly with training, falls with rest.",
                      normal:
                        "Beginner: 20–40 · Intermediate: 40–70 · Advanced: 70+ AU",
                      limit:
                        "Spike >50% week-over-week without CTL base = injury risk",
                    },
                    {
                      key: "CTL",
                      color: colors.primary,
                      title: "CTL — Chronic Training Load (28-day)",
                      body: "Rolling 28-day average. Your fitness base — built slowly, lost gradually.",
                      normal:
                        "Beginner: 20–40 · Intermediate: 40–70 · Advanced: 70+ AU",
                      limit: "Drop >10%/week = detraining signal",
                    },
                    {
                      key: "TSB",
                      color: colors.success,
                      title: "TSB — Training Stress Balance",
                      body: "CTL − ATL. Positive = fresh. Negative = accumulated fatigue.",
                      normal: "Peak performance: +5 to +25",
                      limit:
                        "< −30 = excessive fatigue · > +30 = detraining risk",
                    },
                    {
                      key: "ACWR",
                      color: colors.warning,
                      title: "ACWR — Acute:Chronic Workload Ratio",
                      body: "ATL ÷ CTL. Most reliable injury-risk predictor (Gabbett 2016).",
                      normal: "Safe zone: 0.8 – 1.3",
                      limit:
                        "< 0.8 = under-load · > 1.3 = rising risk · > 1.5 = high injury risk",
                    },
                  ].map((item) => (
                    <View key={item.key} style={styles.infoItem}>
                      <View
                        style={[
                          styles.infoItemDot,
                          {backgroundColor: item.color},
                        ]}
                      />
                      <View style={{flex: 1}}>
                        <Text style={styles.infoItemTitle}>{item.title}</Text>
                        <Text style={styles.infoItemBody}>{item.body}</Text>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 4,
                            marginTop: 4,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9,
                              fontWeight: "700",
                              color: colors.success,
                            }}
                          >
                            ✓
                          </Text>
                          <Text style={{fontSize: 11, color: colors.success}}>
                            {item.normal}
                          </Text>
                        </View>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 4,
                            marginTop: 2,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9,
                              fontWeight: "700",
                              color: colors.warning,
                            }}
                          >
                            ⚠
                          </Text>
                          <Text
                            style={{
                              fontSize: 11,
                              color: colors.warning,
                              flex: 1,
                            }}
                          >
                            {item.limit}
                          </Text>
                        </View>
                      </View>
                    </View>
                  ))}
                  <TouchableOpacity
                    onPress={() => setShowLoadInfo(false)}
                    style={styles.infoClose}
                  >
                    <Text
                      style={{
                        color: colors.primary,
                        fontWeight: "700",
                        fontSize: 14,
                      }}
                    >
                      Close
                    </Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              </TouchableOpacity>
            </Modal>

            {/* Load estimate info modal */}
            <Modal
              visible={showEstimateInfo}
              transparent
              animationType="fade"
              onRequestClose={() => setShowEstimateInfo(false)}
            >
              <TouchableOpacity
                style={styles.infoOverlay}
                activeOpacity={1}
                onPress={() => setShowEstimateInfo(false)}
              >
                <TouchableOpacity activeOpacity={1} style={styles.infoSheet}>
                  <Text style={styles.infoSheetTitle}>
                    Load Estimate Methods
                  </Text>
                  {[
                    {
                      color: colors.gold,
                      title: "Foster sRPE",
                      badge: "Primary (if RPE logged)",
                      body: "RPE × Duration. Simple, widely validated. Requires perceived exertion input.",
                      normal:
                        "Easy 60–120 · Moderate 150–250 · Hard 300–500 AU",
                      limit: "> 600 AU in one session = very high acute load",
                    },
                    {
                      color: colors.primary,
                      title: "Tracker sRPE",
                      badge: "Primary (if no RPE)",
                      body: "HR-derived RPE estimate × Duration × Intensity Factor. Objective — no user input needed.",
                      normal: "Similar range to Foster when calibrated",
                      limit: "Less accurate for strength/anaerobic work",
                    },
                    {
                      color: colors.success,
                      title: "Edwards TRIMP",
                      badge: "Informational",
                      body: "Time in HR zones × zone multipliers (Z1×1 … Z5×5). Best for endurance.",
                      normal: "Easy 30–60 · Moderate 60–120 · Hard 120–200 AU",
                      limit: "> 200 AU = high session stress",
                    },
                    {
                      color: colors.warning,
                      title: "Lucy TRIMP",
                      badge: "Informational",
                      body: "HRR × 0.64 × e^(1.92×HRR) × Duration. Exponential penalty for high intensity.",
                      normal: "Easy 20–50 · Moderate 50–100 · Hard 100–180 AU",
                      limit: "> 180 AU = very high intensity session",
                    },
                    {
                      color: colors.textMuted,
                      title: "Personal Model",
                      badge: "Primary (no RPE, trained)",
                      body: "Ridge regression trained on your own sessions. Predicts RPE from HR, pace and workout type. Needs ≥10 sessions with logged RPE to activate.",
                      normal:
                        "Easy 60–120 · Moderate 150–250 · Hard 300–500 AU",
                      limit: "Inactive until you log RPE in enough sessions",
                    },
                  ].map((item, i, arr) => (
                    <View
                      key={item.title}
                      style={[
                        styles.infoItem,
                        i === arr.length - 1 && {marginBottom: 0},
                      ]}
                    >
                      <View
                        style={[
                          styles.infoItemDot,
                          {backgroundColor: item.color},
                        ]}
                      />
                      <View style={{flex: 1}}>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                            marginBottom: 2,
                          }}
                        >
                          <Text style={styles.infoItemTitle}>{item.title}</Text>
                          <View
                            style={{
                              backgroundColor: item.color + "25",
                              borderRadius: 999,
                              paddingHorizontal: 7,
                              paddingVertical: 2,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 9,
                                fontWeight: "700",
                                color: item.color,
                              }}
                            >
                              {item.badge}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.infoItemBody}>{item.body}</Text>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 4,
                            marginTop: 4,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9,
                              fontWeight: "700",
                              color: colors.success,
                            }}
                          >
                            ✓
                          </Text>
                          <Text style={{fontSize: 11, color: colors.success}}>
                            {item.normal}
                          </Text>
                        </View>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "flex-start",
                            gap: 4,
                            marginTop: 2,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9,
                              fontWeight: "700",
                              color: colors.warning,
                            }}
                          >
                            ⚠
                          </Text>
                          <Text
                            style={{
                              fontSize: 11,
                              color: colors.warning,
                              flex: 1,
                            }}
                          >
                            {item.limit}
                          </Text>
                        </View>
                      </View>
                    </View>
                  ))}
                  <TouchableOpacity
                    onPress={() => setShowEstimateInfo(false)}
                    style={styles.infoClose}
                  >
                    <Text
                      style={{
                        color: colors.primary,
                        fontWeight: "700",
                        fontSize: 14,
                      }}
                    >
                      Close
                    </Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              </TouchableOpacity>
            </Modal>

            <Card style={styles.metricsGrid}>
              <View style={styles.metricRow}>
                {tl.acuteTrainingLoad != null && (
                  <Metric
                    label="ATL"
                    sublabel="7-day"
                    value={tl.acuteTrainingLoad.toFixed(0)}
                    color={colors.danger}
                  />
                )}
                {tl.chronicTrainingLoad != null && (
                  <Metric
                    label="CTL"
                    sublabel="28-day"
                    value={tl.chronicTrainingLoad.toFixed(0)}
                    color={colors.primary}
                  />
                )}
                {tl.trainingStressBalance != null && (
                  <Metric
                    label="TSB"
                    sublabel={tsbLabel(tl.trainingStressBalance, colors).text}
                    value={
                      (tl.trainingStressBalance >= 0 ? "+" : "") +
                      tl.trainingStressBalance.toFixed(0)
                    }
                    color={tsbLabel(tl.trainingStressBalance, colors).color}
                  />
                )}
              </View>
              {hrZones && (
                <View style={{marginTop: 14}}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 6,
                    }}
                  >
                    <Text style={styles.zoneBarLabel}>HR Zones</Text>
                    <Text style={{fontSize: 10, color: colors.textMuted}}>
                      estimated
                    </Text>
                  </View>
                  <HrZoneBar zones={hrZones} height={14} showLabels />
                  <Text style={styles.zoneHint}>
                    Z1 Recovery · Z2 Aerobic · Z3 Tempo · Z4 Threshold · Z5 Peak
                  </Text>
                </View>
              )}
            </Card>

            {/* Methods comparison */}
            {(tl.sRpe != null || data.sRpeTracker != null) && (
              <>
                <View style={styles.sectionRow}>
                  <Text
                    style={[
                      styles.sectionTitle,
                      {marginBottom: 0, marginTop: 0},
                    ]}
                  >
                    Load estimate
                  </Text>
                  <TouchableOpacity
                    onPress={() => setShowEstimateInfo(true)}
                    style={styles.infoBtn}
                    hitSlop={8}
                  >
                    <Text style={styles.infoBtnText}>ℹ</Text>
                  </TouchableOpacity>
                </View>
                <Card>
                  {(() => {
                    const rpeNotProvided = !data.rpe || data.rpe === 0;
                    // Foster is always primary when athlete logged RPE — subjective gold standard
                    if (!rpeNotProvided) {
                      const fosterValue =
                        tl.sRpe != null && tl.sRpe > 0
                          ? tl.sRpe.toFixed(0)
                          : null;
                      return (
                        <View style={[styles.methodRow, styles.methodRowBest]}>
                          <View style={{flex: 1}}>
                            <View
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 8,
                              }}
                            >
                              <Text style={styles.methodName}>Foster sRPE</Text>
                              {fosterValue != null && (
                                <View style={styles.bestBadge}>
                                  <Text style={styles.bestBadgeText}>
                                    ★ Primary
                                  </Text>
                                </View>
                              )}
                            </View>
                          </View>
                          <Text
                            style={[
                              styles.methodValue,
                              {
                                color: colors.gold,
                                fontSize: 18,
                                fontWeight: "800",
                              },
                            ]}
                          >
                            {fosterValue ?? "—"}
                          </Text>
                        </View>
                      );
                    }
                    // No RPE logged — personal Ridge model is primary if trained
                    if (data.personalSrpe != null) {
                      return (
                        <View
                          style={[styles.methodRow, styles.methodRowPersonal]}
                        >
                          <View style={{flex: 1}}>
                            <View
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 8,
                              }}
                            >
                              <Text style={styles.methodName}>
                                Personal sRPE
                              </Text>
                              <View style={styles.personalBadge}>
                                <Text style={styles.personalBadgeText}>
                                  Personal Model ★
                                </Text>
                              </View>
                            </View>
                          </View>
                          <Text
                            style={[
                              styles.methodValue,
                              {
                                color: colors.primary,
                                fontSize: 18,
                                fontWeight: "800",
                              },
                            ]}
                          >
                            {data.personalSrpe.toFixed(0)}
                          </Text>
                        </View>
                      );
                    }
                    // Fallback to Tracker when no RPE and no personal model
                    if (data.sRpeTracker != null) {
                      return (
                        <View style={[styles.methodRow, styles.methodRowBest]}>
                          <View style={{flex: 1}}>
                            <View
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 8,
                              }}
                            >
                              <Text style={styles.methodName}>
                                Tracker sRPE
                              </Text>
                              <View style={styles.bestBadge}>
                                <Text style={styles.bestBadgeText}>
                                  ★ Primary
                                </Text>
                              </View>
                            </View>
                          </View>
                          <Text
                            style={[
                              styles.methodValue,
                              {
                                color: colors.gold,
                                fontSize: 18,
                                fontWeight: "800",
                              },
                            ]}
                          >
                            {data.sRpeTracker.toFixed(0)}
                          </Text>
                        </View>
                      );
                    }
                    // No HR data either — Foster placeholder
                    return (
                      <View style={[styles.methodRow, styles.methodRowBest]}>
                        <View style={{flex: 1}}>
                          <Text style={styles.methodName}>Foster sRPE</Text>
                        </View>
                        <Text
                          style={[
                            styles.methodValue,
                            {
                              color: colors.textMuted,
                              fontSize: 18,
                              fontWeight: "800",
                            },
                          ]}
                        >
                          —
                        </Text>
                      </View>
                    );
                  })()}

                  {showAllMethods && (
                    <>
                      {/* Personal sRPE — show as secondary when Foster is primary (rpe > 0) */}
                      {data.personalSrpe != null && data.rpe > 0 && (
                        <MethodRow
                          name="Personal sRPE"
                          value={data.personalSrpe.toFixed(0)}
                        />
                      )}
                      {/* Foster — show as secondary when RPE not logged (personal or tracker is primary) */}
                      {(!data.rpe || data.rpe === 0) && (
                        <MethodRow name="Foster sRPE" value="—" />
                      )}
                      {/* Tracker — show when not already primary */}
                      {data.sRpeTracker != null &&
                        (data.rpe > 0 || data.personalSrpe != null) && (
                          <MethodRow
                            name="Tracker sRPE"
                            value={data.sRpeTracker.toFixed(1)}
                          />
                        )}
                      {tl.edwardsTrImp != null && (
                        <MethodRow
                          name="Edwards TRIMP"
                          value={tl.edwardsTrImp.toFixed(0)}
                        />
                      )}
                      {tl.lucyTrImp != null && (
                        <MethodRow
                          name="Lucy TRIMP"
                          value={tl.lucyTrImp.toFixed(0)}
                        />
                      )}
                      {/* sRPE agreement insight — only when expanded */}
                      <LoadInsightRow
                        foster={
                          tl.sRpe != null && tl.sRpe > 0 && data.rpe > 0
                            ? tl.sRpe
                            : null
                        }
                        tracker={data.sRpeTracker ?? null}
                        personal={data.personalSrpe ?? null}
                      />

                      {/* TRIMP vs sRPE insight */}
                      <TrimpInsightRow
                        edwards={tl.edwardsTrImp}
                        lucy={tl.lucyTrImp}
                        foster={
                          tl.sRpe != null && tl.sRpe > 0 && data.rpe > 0
                            ? tl.sRpe
                            : null
                        }
                        personal={data.personalSrpe ?? null}
                      />
                    </>
                  )}

                  {(data.personalSrpe != null ||
                    data.sRpeTracker != null ||
                    tl.edwardsTrImp != null ||
                    tl.lucyTrImp != null) && (
                    <TouchableOpacity
                      onPress={() => setShowAllMethods((v) => !v)}
                      style={styles.showMoreBtn}
                    >
                      <Text style={styles.showMoreText}>
                        {showAllMethods
                          ? "Hide details ↑"
                          : "Compare all methods ↓"}
                      </Text>
                    </TouchableOpacity>
                  )}
                </Card>
              </>
            )}
          </>
        )}

      {/* Heart Rate Data */}
      {hr ? (
        <>
          <Text style={styles.sectionTitle}>Heart Rate Data</Text>
          <Card>
            <Row label="Average HR" value={`${hr.averageHeartRate} bpm`} />
            <Row label="Peak HR" value={`${hr.peakHeartRate} bpm`} />
            <Row label="Min HR" value={`${hr.minHeartRate} bpm`} />
            <Row
              label="Time >85% HRmax"
              value={`${hr.timeAbove85PercentHRmaxMinutes} min`}
            />
          </Card>
        </>
      ) : (
        <>
          {!profile && (
            <Card style={{marginTop: 8, borderColor: colors.warning}}>
              <Text style={{color: colors.warning, fontSize: 13}}>
                ⚠ Set up your biometric profile (HR rest/max) before recording
                heart rate data.
              </Text>
              <Button
                title="Go to Profile"
                onPress={() => router.push("/(tabs)/profile")}
                variant="ghost"
                style={{marginTop: 8}}
              />
            </Card>
          )}
          {profile && (
            <Button
              title={showHrForm ? "Cancel" : "+ Add Heart Rate Data"}
              onPress={() => setShowHrForm(!showHrForm)}
              variant="ghost"
              style={{marginTop: 8}}
            />
          )}
          {showHrForm && (
            <Card style={{marginTop: 12}}>
              <Text style={styles.sectionTitle}>Heart Rate Data</Text>
              <HrFields
                hrAvg={hrAvg}
                setHrAvg={setHrAvg}
                hrPeak={hrPeak}
                setHrPeak={setHrPeak}
                hrMin={hrMin}
                setHrMin={setHrMin}
                hrAbove85={hrAbove85}
                setHrAbove85={setHrAbove85}
                sessionDuration={data?.durationMinutes ?? 0}
                submitted={hrSubmitted}
              />
              <Button
                title="Save HR Data"
                onPress={handleSaveHr}
                loading={hrMutation.isPending}
              />
            </Card>
          )}
        </>
      )}

      {insights && <InsightsCard insights={insights} />}

      <Button
        title="Delete Session"
        onPress={confirmDelete}
        variant="danger"
        loading={deleteMutation.isPending}
        style={{marginTop: 24}}
      />
    </ScrollView>
  );
}

function loadAnalysisInsight(
  foster: number | null,
  tracker: number | null,
  personal: number | null,
): {text: string; color: string} | null {
  const values: {name: string; val: number}[] = [];
  if (foster != null) values.push({name: "Foster", val: foster});
  if (personal != null) values.push({name: "Personal", val: personal});
  if (tracker != null) values.push({name: "Tracker", val: tracker});
  if (values.length < 2) return null;

  const max = Math.max(...values.map((v) => v.val));
  const min = Math.min(...values.map((v) => v.val));
  const avg = values.reduce((s, v) => s + v.val, 0) / values.length;
  const diffPct = avg > 0 ? ((max - min) / avg) * 100 : 0;
  const highest = values.reduce((a, b) => (a.val > b.val ? a : b));
  const lowest = values.reduce((a, b) => (a.val < b.val ? a : b));
  const names = values.map((v) => v.name).join(", ");

  if (diffPct < 15) {
    return {
      text: `${names} agree — load estimate is consistent.`,
      color: "#2FB371",
    };
  } else if (diffPct < 35) {
    return {
      text: `Moderate spread (${Math.round(diffPct)}%). ${highest.name} rates this session higher than ${lowest.name}.`,
      color: "#F4A93B",
    };
  } else {
    return {
      text: `Large spread (${Math.round(diffPct)}%). ${highest.name} significantly higher than ${lowest.name} — subjective effort may differ from physiological response.`,
      color: "#E5523E",
    };
  }
}

function LoadInsightRow({
  foster,
  tracker,
  personal,
}: {
  foster: number | null;
  tracker: number | null;
  personal: number | null;
}) {
  const insight = loadAnalysisInsight(foster, tracker, personal);
  if (!insight) return null;
  return (
    <View
      style={{
        marginTop: 8,
        marginHorizontal: 4,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: insight.color + "15",
        borderRadius: 8,
        borderLeftWidth: 3,
        borderLeftColor: insight.color,
      }}
    >
      <Text style={{fontSize: 12, color: insight.color, lineHeight: 17}}>
        {insight.text}
      </Text>
    </View>
  );
}

function TrimpInsightRow({
  edwards,
  lucy,
  foster,
  personal,
}: {
  edwards: number | null | undefined;
  lucy: number | null | undefined;
  foster?: number | null;
  personal?: number | null;
}) {
  if (edwards == null || lucy == null) return null;
  const insight = trimpAnalysisInsight(
    edwards,
    lucy,
    foster ?? null,
    personal ?? null,
  );
  if (!insight) return null;
  return (
    <View
      style={{
        marginTop: 6,
        marginHorizontal: 4,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: insight.color + "15",
        borderRadius: 8,
        borderLeftWidth: 3,
        borderLeftColor: insight.color,
      }}
    >
      <Text style={{fontSize: 12, color: insight.color, lineHeight: 17}}>
        {insight.text}
      </Text>
    </View>
  );
}

function srpeCategory(srpe: number): string {
  return srpe < 150 ? "Easy" : srpe < 300 ? "Moderate" : "Hard";
}

function trimpAnalysisInsight(
  edwards: number,
  lucy: number,
  foster: number | null,
  personal: number | null,
): {text: string; color: string} | null {
  const edCat = edwards < 60 ? "Easy" : edwards < 120 ? "Moderate" : "Hard";
  const lucyCat = lucy < 50 ? "Easy" : lucy < 100 ? "Moderate" : "Hard";

  const srpeRef = foster ?? personal ?? null;
  const srpeCat = srpeRef != null ? srpeCategory(srpeRef) : null;

  const allCats = [edCat, lucyCat, ...(srpeCat ? [srpeCat] : [])];
  const allAgree = allCats.every((c) => c === allCats[0]);

  if (allAgree) {
    const srpeNote = srpeCat ? ` sRPE category also: ${srpeCat}.` : "";
    return {
      text: `TRIMP methods agree on intensity category — ${edCat}.${srpeNote}`,
      color: "#2FB371",
    };
  }

  if (edCat === lucyCat) {
    const srpeNote =
      srpeCat && srpeCat !== edCat
        ? ` sRPE indicates ${srpeCat} — subjective effort differs from HR response.`
        : "";
    return {
      text: `TRIMP methods agree (${edCat}), but differ from sRPE (${srpeCat ?? "—"}).${srpeNote}`,
      color: "#F4A93B",
    };
  }

  return {
    text: `TRIMP methods differ — Edwards: ${edCat}, Lucy: ${lucyCat}. Lucy penalises high-intensity work more heavily.`,
    color: "#F4A93B",
  };
}

function tsbLabel(
  tsb: number,
  colors: ColorScheme,
): {text: string; color: string} {
  if (tsb > 10) return {text: "Fresh", color: colors.success};
  if (tsb >= 0) return {text: "Ready", color: colors.primary};
  if (tsb >= -15) return {text: "Some fatigue", color: colors.warning};
  if (tsb >= -30) return {text: "Fatigued", color: "#F57C23"};
  return {text: "High fatigue", color: colors.danger};
}

function MethodRow({
  name,
  desc,
  value,
}: {
  name: string;
  desc?: string;
  value: string;
}) {
  const {colors} = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.methodRow}>
      <View style={{flex: 1}}>
        <Text style={styles.methodName}>{name}</Text>
        {desc ? <Text style={styles.methodDesc}>{desc}</Text> : null}
      </View>
      <Text style={styles.methodValue}>{value}</Text>
    </View>
  );
}

function InsightsCard({insights}: {insights: SessionInsightsDto}) {
  const {colors} = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const recoveryColorMap: Record<string, string> = {
    green: colors.success,
    yellow: colors.warning,
    orange: "#f57c23",
    red: colors.danger,
  };

  const dotColor =
    recoveryColorMap[insights.recoveryColor] ?? colors.textSecondary;
  return (
    <>
      <Text style={styles.sectionTitle}>Post-Workout Insights</Text>

      <Card style={{marginBottom: 12, borderColor: dotColor + "66"}}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            marginBottom: 6,
          }}
        >
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: dotColor,
            }}
          />
          <Text
            style={[
              styles.rowValue,
              {color: dotColor, textAlign: "left", flex: 0},
            ]}
          >
            {insights.recoveryStatus}
          </Text>
        </View>
        <Text style={{color: colors.textSecondary, fontSize: 13}}>
          {insights.recoveryMessage}
        </Text>
      </Card>

      {insights.nextWorkout && (
        <Card style={{marginBottom: 12}}>
          <Text style={styles.sectionTitle}>Recommended Next Session</Text>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Type</Text>
            <Text style={[styles.rowValue, {color: colors.primary}]}>
              {insights.nextWorkout.workoutType}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Intensity</Text>
            <Text style={styles.rowValue}>
              {insights.nextWorkout.intensity}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Duration</Text>
            <Text style={styles.rowValue}>{insights.nextWorkout.duration}</Text>
          </View>
          <Text style={{color: colors.textMuted, fontSize: 12, marginTop: 8}}>
            {insights.nextWorkout.reason}
          </Text>
        </Card>
      )}

      {insights.tips.length > 0 && (
        <Card style={{marginBottom: 12}}>
          <Text style={styles.sectionTitle}>Tips</Text>
          {insights.tips.map((tip, i) => (
            <View
              key={i}
              style={{flexDirection: "row", gap: 8, marginBottom: 8}}
            >
              <Text style={{color: colors.primary, fontSize: 13}}>•</Text>
              <Text
                style={{color: colors.textSecondary, fontSize: 13, flex: 1}}
              >
                {tip}
              </Text>
            </View>
          ))}
        </Card>
      )}

      <Card style={{marginBottom: 8}}>
        <Text style={styles.sectionTitle}>Recent Activity (7 days)</Text>
        <Row
          label="Sessions"
          value={String(insights.recentActivity.sessionsLast7Days)}
        />
        <Row
          label="Avg RPE"
          value={String(insights.recentActivity.averageRpeLast7Days)}
        />
        <Row
          label="Consecutive days"
          value={String(insights.recentActivity.consecutiveActiveDays)}
        />
        <Row
          label="Rest day yesterday"
          value={insights.recentActivity.hadRestDayYesterday ? "Yes" : "No"}
        />
      </Card>
    </>
  );
}

function Row({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  const {colors} = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, highlight && {color: colors.primary}]}>
        {value}
      </Text>
    </View>
  );
}

function Metric({
  label,
  sublabel,
  value,
  color,
}: {
  label: string;
  sublabel?: string;
  value: string;
  color: string;
}) {
  const {colors} = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.metric}>
      <Text style={[styles.metricValue, {color}]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
      {sublabel && (
        <Text style={[styles.metricSublabel, {color}]}>{sublabel}</Text>
      )}
    </View>
  );
}

function MetricTile({
  label,
  value,
  unit,
  highlight,
}: {
  label: string;
  value: string;
  unit?: string;
  highlight?: boolean;
}) {
  const {colors} = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "rgba(43,158,200,0.06)",
        borderRadius: 10,
        padding: 10,
        alignItems: "center",
        minWidth: 0,
      }}
    >
      <Text
        style={{
          fontSize: 9,
          fontWeight: "600",
          color: "#7BBDD0",
          letterSpacing: 1,
          textTransform: "uppercase",
          marginBottom: 4,
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          fontSize: 18,
          fontWeight: "700",
          color: highlight ? colors.primary : colors.textPrimary,
          fontVariant: ["tabular-nums"],
          letterSpacing: -0.3,
        }}
      >
        {value}
        {unit && (
          <Text style={{fontSize: 11, color: "#7BBDD0", fontWeight: "600"}}>
            {" "}
            {unit}
          </Text>
        )}
      </Text>
    </View>
  );
}

function EstRpePill({value}: {value: number}) {
  const {colors} = useTheme();
  const rounded = Math.round(value * 10) / 10;
  const color =
    value >= 8
      ? colors.danger
      : value >= 6
        ? colors.warning
        : value >= 4
          ? colors.primary
          : colors.success;
  return (
    <View
      style={{
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
        backgroundColor: color + "22",
        borderWidth: 1,
        borderColor: color + "55",
        alignSelf: "flex-start",
      }}
    >
      <Text style={{fontSize: 13, fontWeight: "700", color}}>
        ~{rounded} est
      </Text>
    </View>
  );
}

const makeStyles = (colors: ColorScheme) =>
  StyleSheet.create({
    root: {flex: 1, backgroundColor: colors.background},
    container: {
      padding: 16,
      paddingBottom: 40,
      ...(Platform.OS === "web"
        ? ({maxWidth: 680, alignSelf: "center", width: "100%"} as const)
        : {}),
    },
    center: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colors.background,
    },
    routeMapWrapper: {
      marginBottom: 16,
      borderRadius: 16,
      overflow: "hidden",
      position: "relative",
    },
    routeMap: {borderRadius: 16},
    expandHint: {
      position: "absolute",
      bottom: 10,
      right: 12,
      backgroundColor: "rgba(10,26,36,0.75)",
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 5,
    },
    expandHintText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "600",
    },
    fullMapSafe: {flex: 1, backgroundColor: colors.background},
    fullMapHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    fullMapTitle: {
      color: colors.textPrimary,
      fontSize: 16,
      fontWeight: "700",
      flex: 1,
    },
    closeBtn: {
      backgroundColor: colors.surface,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 6,
      marginLeft: 10,
    },
    closeBtnText: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: "600",
    },
    fullMap: {flex: 1, borderRadius: 0},
    fullMapStats: {
      flexDirection: "row",
      justifyContent: "space-around",
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    fullMapStat: {alignItems: "center", gap: 2},
    fullMapStatValue: {
      color: colors.textPrimary,
      fontSize: 15,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    fullMapStatLabel: {
      color: colors.textMuted,
      fontSize: 10,
      fontWeight: "600",
      textTransform: "uppercase",
      letterSpacing: 0.8,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 12,
    },
    title: {
      fontSize: 20,
      fontWeight: "700",
      color: colors.textPrimary,
      flex: 1,
    },
    statusBadge: {borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4},
    statusText: {fontWeight: "600", fontSize: 12, color: colors.textPrimary},
    metricGrid: {flexDirection: "row", gap: 6, marginBottom: 12},
    infoCard: {marginBottom: 14},
    infoHeaderRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 12,
    },
    dateText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.textSecondary,
      marginBottom: 4,
    },
    notesText: {fontSize: 13, color: colors.textSecondary, lineHeight: 18},
    sectionTitle: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.textPrimary,
      marginTop: 6,
      marginBottom: 10,
    },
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
    metricsGrid: {marginBottom: 14},
    metricRow: {
      flexDirection: "row",
      justifyContent: "space-around",
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      marginBottom: 4,
    },
    metric: {alignItems: "center"},
    metricValue: {fontSize: 24, fontWeight: "800"},
    metricLabel: {fontSize: 11, color: colors.textSecondary, marginTop: 2},
    zoneBarLabel: {
      fontSize: 10,
      fontWeight: "600",
      color: colors.textMuted,
      letterSpacing: 1,
      textTransform: "uppercase",
    },
    zoneHint: {
      fontSize: 10,
      color: colors.textMuted,
      marginTop: 5,
      textAlign: "center",
    },
    sectionRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
      marginTop: 6,
    },
    infoBtn: {
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: colors.surfaceAlt,
      alignItems: "center",
      justifyContent: "center",
    },
    infoBtnText: {fontSize: 12, color: colors.textMuted, fontWeight: "700"},
    infoOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.6)",
      justifyContent: "flex-end",
    },
    infoSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 24,
      paddingBottom: 36,
    },
    infoSheetTitle: {
      fontSize: 16,
      fontWeight: "800",
      color: colors.textPrimary,
      marginBottom: 18,
    },
    infoItem: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
      marginBottom: 16,
    },
    infoItemDot: {width: 10, height: 10, borderRadius: 5, marginTop: 4},
    infoItemTitle: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.textPrimary,
      marginBottom: 3,
    },
    infoItemBody: {fontSize: 12, color: colors.textSecondary, lineHeight: 18},
    infoClose: {
      marginTop: 8,
      alignItems: "center",
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    methodRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 10,
      paddingHorizontal: 4,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    methodRowBest: {
      backgroundColor: "rgba(232,184,76,0.08)",
      borderTopWidth: 0,
      borderRadius: 10,
      paddingHorizontal: 10,
      marginBottom: 2,
    },
    methodRowPersonal: {
      backgroundColor: "rgba(43,158,200,0.08)",
      borderTopWidth: 0,
      borderRadius: 10,
      paddingHorizontal: 10,
      marginBottom: 2,
    },
    methodName: {fontSize: 13, fontWeight: "600", color: colors.textPrimary},
    methodDesc: {fontSize: 11, color: colors.textMuted, marginTop: 2},
    methodValue: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.textSecondary,
      fontVariant: ["tabular-nums"],
    },
    bestBadge: {
      backgroundColor: "#E8B84C",
      borderRadius: 999,
      paddingHorizontal: 7,
      paddingVertical: 3,
    },
    bestBadgeText: {
      fontSize: 9,
      fontWeight: "700",
      color: "#5C3A05",
      letterSpacing: 0.5,
    },
    personalBadge: {
      backgroundColor: colors.primary,
      borderRadius: 999,
      paddingHorizontal: 7,
      paddingVertical: 3,
    },
    personalBadgeText: {
      fontSize: 9,
      fontWeight: "700",
      color: "#fff",
      letterSpacing: 0.5,
    },
    showMoreBtn: {
      alignItems: "center",
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      marginTop: 4,
    },
    showMoreText: {fontSize: 12, color: colors.primary, fontWeight: "600"},
    metricSublabel: {fontSize: 10, marginTop: 2},
    editBtn: {
      backgroundColor: colors.primary + "18",
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderWidth: 1,
      borderColor: colors.primary + "44",
    },
    editBtnText: {color: colors.primary, fontSize: 13, fontWeight: "600"},
    editSafe: {flex: 1, backgroundColor: colors.background},
    editHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    editHeaderTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    editHeaderBtn: {minWidth: 56, alignItems: "center"},
    editHeaderBtnText: {fontSize: 15, fontWeight: "600"},
    editLabel: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: "600",
      marginBottom: 8,
      marginTop: 4,
    },
    typeGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 16,
    },
    typeChip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    typeChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    typeChipText: {color: colors.textSecondary, fontSize: 13},
    typeChipTextActive: {color: "#fff", fontWeight: "600"},
    rpeRow: {flexDirection: "row", gap: 5, marginBottom: 16},
    rpeChip: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingVertical: 10,
      alignItems: "center",
    },
    rpeText: {color: colors.textSecondary, fontWeight: "600", fontSize: 13},
    rpeTextActive: {color: "#fff"},
    statusGrid: {
      flexDirection: "row",
      gap: 8,
      marginBottom: 16,
      flexWrap: "wrap",
    },
    statusChip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    statusChipText: {color: colors.textSecondary, fontSize: 13},
  });

import React, {useState} from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  Switch,
} from "react-native";
import {useRouter} from "expo-router";
import {useMutation, useQueryClient} from "@tanstack/react-query";
import {programsApi} from "../../src/services/api";
import {Button} from "../../src/components/Button";
import {Input} from "../../src/components/Input";
import {COLORS} from "../../src/constants";
import {TaskType} from "../../src/types/programs";

interface TaskForm {
  key: string;
  taskType: TaskType;
  notes: string;
  // Cardio
  targetDurationMinutes: string;
  targetDistanceKm: string;
  targetRpe: string;
  // Strength
  exerciseName: string;
  sets: string;
  reps: string;
  targetWeightKg: string;
  restSeconds: string;
  targetStrengthRpe: string;
}

interface DayForm {
  key: string;
  isRestDay: boolean;
  notes: string;
  tasks: TaskForm[];
}

interface WeekForm {
  key: string;
  notes: string;
  days: DayForm[];
}

const TASK_TYPE_OPTIONS = [
  {label: "🏃 Cardio", value: TaskType.Cardio},
  {label: "🏋️ Strength", value: TaskType.Strength},
  {label: "🧘 Flexibility", value: TaskType.Flexibility},
];

let _key = 0;
const uid = () => String(++_key);

const emptyTask = (): TaskForm => ({
  key: uid(),
  taskType: TaskType.Cardio,
  notes: "",
  targetDurationMinutes: "",
  targetDistanceKm: "",
  targetRpe: "",
  exerciseName: "",
  sets: "",
  reps: "",
  targetWeightKg: "",
  restSeconds: "",
  targetStrengthRpe: "",
});

const emptyDay = (num: number): DayForm => ({
  key: uid(),
  isRestDay: false,
  notes: "",
  tasks: [],
});

const emptyWeek = (): WeekForm => ({
  key: uid(),
  notes: "",
  days: Array.from({length: 7}, (_, i) => emptyDay(i + 1)),
});

function TaskEditor({
  task,
  onChange,
  onRemove,
}: {
  task: TaskForm;
  onChange: (t: TaskForm) => void;
  onRemove: () => void;
}) {
  const set = (patch: Partial<TaskForm>) => onChange({...task, ...patch});

  return (
    <View style={styles.taskEditor}>
      <View style={styles.taskTypeRow}>
        {TASK_TYPE_OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.value}
            style={[
              styles.typeBtn,
              task.taskType === opt.value && styles.typeBtnActive,
            ]}
            onPress={() => set({taskType: opt.value})}
          >
            <Text
              style={[
                styles.typeBtnText,
                task.taskType === opt.value && styles.typeBtnTextActive,
              ]}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity onPress={onRemove} style={styles.removeTaskBtn}>
          <Text style={styles.removeTaskText}>✕</Text>
        </TouchableOpacity>
      </View>

      {(task.taskType === TaskType.Cardio ||
        task.taskType === TaskType.Flexibility) && (
        <View style={styles.row2}>
          <Input
            label="Duration (min)"
            value={task.targetDurationMinutes}
            onChangeText={(v) => set({targetDurationMinutes: v})}
            keyboardType="numeric"
            style={styles.half}
          />
          <Input
            label="Distance (km)"
            value={task.targetDistanceKm}
            onChangeText={(v) => set({targetDistanceKm: v})}
            keyboardType="numeric"
            style={styles.half}
          />
        </View>
      )}
      {task.taskType === TaskType.Cardio && (
        <Input
          label="Target RPE"
          value={task.targetRpe}
          onChangeText={(v) => set({targetRpe: v})}
          keyboardType="numeric"
        />
      )}

      {task.taskType === TaskType.Strength && (
        <>
          <Input
            label="Exercise name"
            value={task.exerciseName}
            onChangeText={(v) => set({exerciseName: v})}
          />
          <View style={styles.row3}>
            <Input
              label="Sets"
              value={task.sets}
              onChangeText={(v) => set({sets: v})}
              keyboardType="numeric"
              style={styles.third}
            />
            <Input
              label="Reps"
              value={task.reps}
              onChangeText={(v) => set({reps: v})}
              keyboardType="numeric"
              style={styles.third}
            />
            <Input
              label="Weight (kg)"
              value={task.targetWeightKg}
              onChangeText={(v) => set({targetWeightKg: v})}
              keyboardType="numeric"
              style={styles.third}
            />
          </View>
          <View style={styles.row2}>
            <Input
              label="Rest (s)"
              value={task.restSeconds}
              onChangeText={(v) => set({restSeconds: v})}
              keyboardType="numeric"
              style={styles.half}
            />
            <Input
              label="Target RPE"
              value={task.targetStrengthRpe}
              onChangeText={(v) => set({targetStrengthRpe: v})}
              keyboardType="numeric"
              style={styles.half}
            />
          </View>
        </>
      )}

      <Input
        label="Notes (optional)"
        value={task.notes}
        onChangeText={(v) => set({notes: v})}
      />
    </View>
  );
}

function DayEditor({
  day,
  dayNum,
  onChange,
}: {
  day: DayForm;
  dayNum: number;
  onChange: (d: DayForm) => void;
}) {
  const set = (patch: Partial<DayForm>) => onChange({...day, ...patch});
  const addTask = () => set({tasks: [...day.tasks, emptyTask()]});
  const updateTask = (idx: number, t: TaskForm) => {
    const tasks = [...day.tasks];
    tasks[idx] = t;
    set({tasks});
  };
  const removeTask = (idx: number) =>
    set({tasks: day.tasks.filter((_, i) => i !== idx)});

  return (
    <View style={styles.dayEditor}>
      <View style={styles.dayHeader}>
        <Text style={styles.dayLabel}>Day {dayNum}</Text>
        <View style={styles.restRow}>
          <Text style={styles.restLabel}>Rest day</Text>
          <Switch
            value={day.isRestDay}
            onValueChange={(v) =>
              set({isRestDay: v, tasks: v ? [] : day.tasks})
            }
            trackColor={{true: COLORS.success}}
            thumbColor="#fff"
          />
        </View>
      </View>

      {!day.isRestDay && (
        <>
          {day.tasks.map((t, i) => (
            <TaskEditor
              key={t.key}
              task={t}
              onChange={(u) => updateTask(i, u)}
              onRemove={() => removeTask(i)}
            />
          ))}
          <TouchableOpacity style={styles.addTaskBtn} onPress={addTask}>
            <Text style={styles.addTaskText}>+ Add task</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

export default function CreateProgramScreen() {
  const router = useRouter();
  const qc = useQueryClient();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [goal, setGoal] = useState("");
  const [durationWeeks, setDurationWeeks] = useState("");
  const [weeks, setWeeks] = useState<WeekForm[]>([emptyWeek()]);
  const [expandedWeek, setExpandedWeek] = useState<string | null>(
    weeks[0]?.key ?? null,
  );

  const updateWeek = (idx: number, w: WeekForm) => {
    const next = [...weeks];
    next[idx] = w;
    setWeeks(next);
  };

  const addWeek = () => {
    const w = emptyWeek();
    setWeeks((prev) => [...prev, w]);
    setExpandedWeek(w.key);
  };

  const removeWeek = (idx: number) => {
    setWeeks((prev) => prev.filter((_, i) => i !== idx));
  };

  const buildPayload = () => {
    if (!name.trim()) {
      Alert.alert("Validation", "Program name is required.");
      return null;
    }
    return {
      name: name.trim(),
      description: description.trim() || undefined,
      goal: goal.trim() || undefined,
      durationWeeks: parseInt(durationWeeks) || weeks.length,
      weeks: weeks.map((w, wi) => ({
        weekNumber: wi + 1,
        notes: w.notes.trim() || undefined,
        days: w.days.map((d, di) => ({
          dayNumber: di + 1,
          isRestDay: d.isRestDay,
          notes: d.notes.trim() || undefined,
          tasks: d.tasks.map((t, ti) => {
            const base = {
              orderIndex: ti,
              taskType: t.taskType,
              notes: t.notes.trim() || undefined,
            };
            if (t.taskType === TaskType.Strength) {
              return {
                ...base,
                exerciseName: t.exerciseName.trim() || undefined,
                sets: parseInt(t.sets) || undefined,
                reps: parseInt(t.reps) || undefined,
                targetWeightKg: parseFloat(t.targetWeightKg) || undefined,
                restSeconds: parseInt(t.restSeconds) || undefined,
                targetStrengthRpe: parseFloat(t.targetStrengthRpe) || undefined,
              };
            }
            return {
              ...base,
              targetDurationMinutes:
                parseInt(t.targetDurationMinutes) || undefined,
              targetDistanceKm: parseFloat(t.targetDistanceKm) || undefined,
              targetRpe: parseFloat(t.targetRpe) || undefined,
            };
          }),
        })),
      })),
    };
  };

  const mutation = useMutation({
    mutationFn: (data: object) => programsApi.create(data),
    onSuccess: ({id}) => {
      qc.invalidateQueries({queryKey: ["programs"]});
      router.replace(`/programs/${id}`);
    },
    onError: () => Alert.alert("Error", "Failed to create program."),
  });

  const handleSave = () => {
    const payload = buildPayload();
    if (payload) mutation.mutate(payload);
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.heading}>New Program</Text>
        <View style={{width: 60}} />
      </View>

      <Input
        label="Program name *"
        value={name}
        onChangeText={setName}
        placeholder="e.g. 10-Week Running Base"
      />
      <Input
        label="Goal"
        value={goal}
        onChangeText={setGoal}
        placeholder="e.g. Build aerobic base"
      />
      <Input
        label="Description"
        value={description}
        onChangeText={setDescription}
        multiline
      />
      <Input
        label="Duration (weeks)"
        value={durationWeeks}
        onChangeText={setDurationWeeks}
        keyboardType="numeric"
        placeholder={String(weeks.length)}
      />

      <Text style={styles.sectionTitle}>Weeks</Text>

      {weeks.map((week, wi) => (
        <View key={week.key} style={styles.weekCard}>
          <TouchableOpacity
            style={styles.weekHeader}
            onPress={() =>
              setExpandedWeek(expandedWeek === week.key ? null : week.key)
            }
          >
            <Text style={styles.weekLabel}>Week {wi + 1}</Text>
            <View style={styles.weekActions}>
              {weeks.length > 1 && (
                <TouchableOpacity
                  onPress={() => removeWeek(wi)}
                  style={styles.weekRemoveBtn}
                >
                  <Text style={styles.weekRemoveText}>Remove</Text>
                </TouchableOpacity>
              )}
              <Text style={styles.chevron}>
                {expandedWeek === week.key ? "▲" : "▼"}
              </Text>
            </View>
          </TouchableOpacity>

          {expandedWeek === week.key && (
            <View style={styles.weekBody}>
              <Input
                label="Week notes"
                value={week.notes}
                onChangeText={(v) => updateWeek(wi, {...week, notes: v})}
              />
              {week.days.map((day, di) => (
                <DayEditor
                  key={day.key}
                  day={day}
                  dayNum={di + 1}
                  onChange={(d) => {
                    const days = [...week.days];
                    days[di] = d;
                    updateWeek(wi, {...week, days});
                  }}
                />
              ))}
            </View>
          )}
        </View>
      ))}

      <TouchableOpacity style={styles.addWeekBtn} onPress={addWeek}>
        <Text style={styles.addWeekText}>+ Add week</Text>
      </TouchableOpacity>

      <Button
        title="Save Program"
        onPress={handleSave}
        loading={mutation.isPending}
        style={styles.saveBtn}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: COLORS.background},
  content: {padding: 16, paddingBottom: 60},
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  backText: {color: COLORS.primary, fontSize: 16, width: 60},
  heading: {fontSize: 20, fontWeight: "700", color: COLORS.textPrimary},
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginTop: 8,
    marginBottom: 10,
  },
  weekCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    marginBottom: 10,
    overflow: "hidden",
  },
  weekHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14,
  },
  weekLabel: {fontSize: 15, fontWeight: "700", color: COLORS.textPrimary},
  weekActions: {flexDirection: "row", alignItems: "center", gap: 12},
  weekRemoveBtn: {},
  weekRemoveText: {color: COLORS.danger, fontSize: 13},
  chevron: {color: COLORS.textMuted, fontSize: 13},
  weekBody: {paddingHorizontal: 14, paddingBottom: 14},
  dayEditor: {
    backgroundColor: COLORS.background,
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
  },
  dayHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  dayLabel: {fontSize: 13, fontWeight: "700", color: COLORS.textSecondary},
  restRow: {flexDirection: "row", alignItems: "center", gap: 6},
  restLabel: {fontSize: 12, color: COLORS.textMuted},
  taskEditor: {
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
  },
  taskTypeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 10,
  },
  typeBtn: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  typeBtnActive: {backgroundColor: COLORS.primary, borderColor: COLORS.primary},
  typeBtnText: {fontSize: 12, color: COLORS.textSecondary},
  typeBtnTextActive: {color: "#fff", fontWeight: "600"},
  removeTaskBtn: {marginLeft: "auto", padding: 4},
  removeTaskText: {color: COLORS.danger, fontSize: 14},
  addTaskBtn: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.primary,
    paddingVertical: 8,
    alignItems: "center",
    marginTop: 4,
  },
  addTaskText: {color: COLORS.primary, fontSize: 13, fontWeight: "600"},
  addWeekBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.primary,
    paddingVertical: 12,
    alignItems: "center",
    marginBottom: 16,
  },
  addWeekText: {color: COLORS.primary, fontSize: 14, fontWeight: "600"},
  saveBtn: {marginTop: 4},
  row2: {flexDirection: "row", gap: 8},
  row3: {flexDirection: "row", gap: 8},
  half: {flex: 1},
  third: {flex: 1},
});

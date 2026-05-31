export enum TaskType { Cardio = 0, Strength = 1, Flexibility = 2, Rest = 3 }
export enum EnrollmentStatus { Active = 0, Paused = 1, Completed = 2, Abandoned = 3 }
export enum ScaleTrigger { HighTSB = 0, LowTSB = 1, ConsistentOverRpe = 2, UnderPerformance = 3 }
export enum SuggestionStatus { Pending = 0, Accepted = 1, Rejected = 2 }
export enum ScaleParameter { Duration = 0, Rpe = 1, WeightKg = 2, Sets = 3, Reps = 4 }

export interface TaskDto {
  id: number;
  orderIndex: number;
  taskType: TaskType;
  taskTypeName: string;
  notes?: string;
  targetDurationMinutes?: number;
  targetDistanceKm?: number;
  targetRpe?: number;
  exerciseName?: string;
  sets?: number;
  reps?: number;
  targetWeightKg?: number;
  restSeconds?: number;
  targetStrengthRpe?: number;
}

export interface DayDto {
  id: number;
  dayNumber: number;
  isRestDay: boolean;
  notes?: string;
  tasks: TaskDto[];
}

export interface WeekDto {
  id: number;
  weekNumber: number;
  notes?: string;
  days: DayDto[];
}

export interface ProgramSummaryDto {
  id: number;
  name: string;
  description?: string;
  goal?: string;
  durationWeeks: number;
  weekCount: number;
  enrollmentCount: number;
  created: string;
}

export interface ProgramDetailDto extends ProgramSummaryDto {
  weeks: WeekDto[];
}

export interface EnrollmentDto {
  id: number;
  programId: number;
  programName: string;
  programDurationWeeks: number;
  startDate: string;
  currentWeek: number;
  currentDay: number;
  status: EnrollmentStatus;
  statusName: string;
  autoScaleEnabled: boolean;
  hasPendingSuggestions: boolean;
}

export interface SuggestionItemDto {
  id: number;
  taskId: number;
  exerciseName?: string;
  parameter: ScaleParameter;
  parameterName: string;
  currentValue: number;
  suggestedValue: number;
  reason: string;
}

export interface SuggestionDto {
  id: number;
  enrollmentId: number;
  trigger: ScaleTrigger;
  triggerName: string;
  status: SuggestionStatus;
  created: string;
  items: SuggestionItemDto[];
}

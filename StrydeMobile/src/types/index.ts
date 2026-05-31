export enum WorkoutType {
  Running = 0,
  Cycling = 1,
  Swimming = 2,
  WeightTraining = 3,
  HIIT = 4,
  Yoga = 5,
  Walking = 6,
  Rowing = 7,
  CrossFit = 8,
  Other = 9,
}

export enum SessionStatus {
  Planned = 0,
  InProgress = 1,
  Completed = 2,
  Cancelled = 3,
  Skipped = 4,
}

export enum DataSource {
  Manual = 0,
  Garmin = 1,
  Fitbit = 2,
  Polar = 3,
  Suunto = 4,
  Whoop = 5,
  AppleHealth = 6,
  GoogleFit = 7,
  Other = 8,
}

export interface WorkoutDto {
  id: number;
  name: string;
  description?: string;
  workoutType: WorkoutType;
  workoutTypeName: string;
  plannedDate?: string;
  plannedDurationMinutes?: number;
  isTemplate: boolean;
  sessionCount: number;
  created: string;
  lastModified: string;
}

export interface WorkoutSessionSummaryDto {
  id: number;
  status: SessionStatus;
  startTime: string;
  durationMinutes: number;
  rpe: number;
  sRpe?: number;
}

export interface WorkoutDetailDto extends WorkoutDto {
  sessions: WorkoutSessionSummaryDto[];
}

export interface HeartRateDataDto {
  id: number;
  averageHeartRate: number;
  peakHeartRate: number;
  minHeartRate: number;
  timeAbove85PercentHRmaxMinutes: number;
  source: DataSource;
  heartRateZonesJson?: string;
  rawDataJson?: string;
  recordedAt?: string;
}

export interface HrZoneDistribution {
  zone1Minutes: number;
  zone2Minutes: number;
  zone3Minutes: number;
  zone4Minutes: number;
  zone5Minutes: number;
}

export interface TrainingLoadMetricDto {
  id: number;
  sRpe?: number;
  sRpeTracker?: number;
  rpeEstimate?: number;
  intensityFactor?: number;
  acuteTrainingLoad?: number;
  chronicTrainingLoad?: number;
  trainingStressBalance?: number;
  relativeEffort?: number;
  hrZonesJson?: string;
  edwardsTrImp?: number;
  lucyTrImp?: number;
}

/** Returned by POST /workout-sessions/parse-file — no session is created yet. */
export interface ParsedActivityDto {
  workoutType: number;
  durationMinutes: number;
  startTime: string;
  distanceMeters?: number;
  avgHeartRate?: number;
  peakHeartRate?: number;
  minHeartRate?: number;
  timeAbove85Pct?: number;
  hasRoute: boolean;
  routeJson?: string;
  format: "gpx" | "tcx" | "fit";
}

export interface WorkoutSessionDto {
  id: number;
  workoutId?: number;
  sessionName?: string;
  workoutType: WorkoutType;
  workoutTypeName: string;
  status: SessionStatus;
  statusName: string;
  startTime: string;
  endTime?: string;
  durationMinutes: number;
  rpe: number;
  sRpe?: number;
  sRpeTracker?: number;
  notes?: string;
  distanceMeters?: number;
  hasRoute: boolean;
  created: string;
  personalSrpe?: number;
  primarySrpe?: number;
  rpeEstimate?: number;
}

export interface WorkoutSessionDetailDto extends WorkoutSessionDto {
  heartRateData?: HeartRateDataDto;
  trainingLoadMetric?: TrainingLoadMetricDto;
  routeJson?: string;
  /** Personalised sRPE from athlete's OLS model; null until 35+ sessions trained. */
  personalSrpe?: number;
  /** Highest-confidence sRPE: personalSrpe → sRpeTracker → sRpe. */
  primarySrpe?: number;
}

export interface UserProfileDto {
  id: number;
  displayName?: string;
  restingHeartRate: number;
  maxHeartRate: number;
  weightKg?: number;
  heightCm?: number;
  dateOfBirth?: string;
  hasGarminConnected: boolean;
}

export interface DailyLoadDto {
  date: string;
  totalSRpe: number;
  totalSRpeTracker: number;
  sessionCount: number;
  totalDurationMinutes: number;
  averageRpe: number;
  acuteTrainingLoad: number;
  chronicTrainingLoad: number;
  trainingStressBalance: number;
}

export interface TrainingLoadTrendVm {
  from: string;
  to: string;
  totalSessions: number;
  totalSRpe: number;
  averageRpe: number;
  dailyLoads: DailyLoadDto[];
}

export interface WorkoutTypeSummaryDto {
  workoutType: WorkoutType;
  workoutTypeName: string;
  sessionCount: number;
  totalDurationMinutes: number;
  averageDurationMinutes: number;
  averageRpe: number;
  totalSRpe: number;
}

export interface NextWorkoutDto {
  workoutType: string;
  intensity: string;
  duration: string;
  reason: string;
}

export interface MlConfidenceInterval {
  lower: number;
  upper: number;
}

export interface MlLoadPrediction {
  userId: string;
  sessionId: number | null;
  refinedTrainingLoad: number;
  confidenceInterval: MlConfidenceInterval;
  fosterSrpe: number;
  trackerSrpe: number | null;
  mlAdjustmentFactor: number;
  loadCategory: "very_low" | "low" | "moderate" | "high" | "very_high";
  modelVersion: string;
}

export interface DailyLoadSummaryDto {
  date: string;
  totalSRpe: number;
  sessionCount: number;
  avgRpe: number;
  atl: number;
  ctl: number;
  tsb: number;
}

export interface AthleteLoadVm {
  userId: string;
  currentAtl: number;
  currentCtl: number;
  currentTsb: number;
  sessionsLast7d: number;
  mlLoadPrediction: MlLoadPrediction | null;
  dailySummary: DailyLoadSummaryDto[];
}

export type ReadinessLabel =
  | "very_low"
  | "low"
  | "moderate"
  | "high"
  | "optimal";
export type FatigueLabel = "fresh" | "mild" | "moderate" | "high" | "severe";

export interface AthleteReadinessVm {
  userId: string;
  readinessScore: number;
  fatigueLevel: number;
  injuryRiskProxy: number;
  readinessLabel: ReadinessLabel;
  fatigueLabel: FatigueLabel;
  recoveryRecommendation: string | null;
  confidence: number;
  atl7d: number;
  ctl28d: number;
  tsb: number;
  modelVersion: string;
}

export type IntensityLevel =
  | "recovery"
  | "easy"
  | "moderate"
  | "tempo"
  | "interval"
  | "threshold";

export interface RecommendedWorkoutDto {
  rank: number;
  workoutType: number;
  workoutTypeName: string;
  intensity: IntensityLevel;
  suggestedDurationMinutes: number;
  suggestedRpeMin: number;
  suggestedRpeMax: number;
  reason: string;
  score: number;
}

export interface AthleteRecommendationsVm {
  userId: string;
  readinessScore: number;
  recommendations: RecommendedWorkoutDto[];
  overallAdvice: string;
  shouldRest: boolean;
  modelVersion: string;
}

export type AthleteGoal =
  | "base_fitness"
  | "endurance"
  | "strength"
  | "performance"
  | "recovery";

export interface RecentActivityDto {
  sessionsLast7Days: number;
  averageRpeLast7Days: number;
  consecutiveActiveDays: number;
  daysSinceLastSession: number;
  hadRestDayYesterday: boolean;
}

export interface SessionInsightsDto {
  recoveryStatus: string;
  recoveryColor: string;
  recoveryMessage: string;
  tips: string[];
  nextWorkout?: NextWorkoutDto;
  recentActivity: RecentActivityDto;
}

export type PostVisibility = "Public" | "FollowersOnly" | "Private";

export interface WorkoutSessionSocialDto {
  id: number;
  workoutType: string;
  durationMinutes: number;
  distanceMeters?: number;
  rpe?: number;
  sRpe?: number;
  startTime: string;
}

export interface ActivityPostDto {
  id: number;
  userId: string;
  userDisplayName: string;
  caption?: string;
  imageUrls?: string;
  workoutSessionId?: number;
  workoutSummary?: WorkoutSessionSocialDto;
  likeCount: number;
  commentCount: number;
  isLikedByMe: boolean;
  isFollowingAuthor: boolean;
  visibility: PostVisibility;
  createdAt: string;
}

export interface FeedVm {
  posts: ActivityPostDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  hasNextPage: boolean;
}

export interface CommentDto {
  id: number;
  userId: string;
  userDisplayName: string;
  content: string;
  parentCommentId?: number;
  createdAt: string;
}

export interface CommentsVm {
  comments: CommentDto[];
  totalCount: number;
  hasNextPage: boolean;
}

export interface UserSummaryDto {
  userId: string;
  displayName: string;
  followerCount: number;
  followingCount: number;
  isFollowedByMe: boolean;
}

export interface SocialProfileVm {
  profile: UserSummaryDto;
  isMe: boolean;
  postCount: number;
}

export interface CreatePostRequest {
  workoutSessionId?: number;
  caption?: string;
  imageUrls?: string;
  visibility?: PostVisibility;
}

import axios, {AxiosInstance} from "axios";
import {storage} from "./storage";
import {API_BASE_URL} from "../constants";
import type {
  AthleteGoal,
  AthleteLoadVm,
  AthleteReadinessVm,
  AthleteRecommendationsVm,
  CommentsVm,
  CreatePostRequest,
  FeedVm,
  ParsedActivityDto,
  SocialProfileVm,
  WorkoutDto,
  WorkoutDetailDto,
  WorkoutSessionDto,
  WorkoutSessionDetailDto,
  UserProfileDto,
  TrainingLoadTrendVm,
  WorkoutTypeSummaryDto,
} from "../types";

const TOKEN_KEY = "auth_token";

export const client: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
    "bypass-tunnel-reminder": "true",
  },
});

// Set token in axios defaults (synchronous, reliable on web)
export const applyToken = (token: string) => {
  client.defaults.headers.common["Authorization"] = `Bearer ${token}`;
};

export const clearToken = () => {
  delete client.defaults.headers.common["Authorization"];
};

export const getToken = () => storage.getItemAsync(TOKEN_KEY);

export const setToken = async (token: string) => {
  await storage.setItemAsync(TOKEN_KEY, token);
  applyToken(token);
};

export const removeToken = async () => {
  await storage.deleteItemAsync(TOKEN_KEY);
  clearToken();
};

// Restore token from storage on startup
export const restoreToken = async () => {
  const token = await getToken();
  if (token) applyToken(token);
  return token;
};

type AuthListener = () => void;
let _onUnauthorized: AuthListener | null = null;
export const setUnauthorizedHandler = (fn: AuthListener) => {
  _onUnauthorized = fn;
};

// On 401, clear token and notify auth state.
// Skip auth/login and auth/me — those 401s are expected (wrong credentials)
// and should reach the caller's catch block, not trigger a logout.
client.interceptors.response.use(
  (res) => res,
  async (err) => {
    const url: string = err?.config?.url ?? '';
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/me');
    if (err?.response?.status === 401 && !isAuthEndpoint) {
      await removeToken();
      _onUnauthorized?.();
    }
    return Promise.reject(err);
  },
);

// Auth
export const authApi = {
  register: (email: string, password: string) =>
    client.post("/auth/register", {email, password}),

  login: async (email: string, password: string) => {
    const res = await client.post<{accessToken: string}>(
      "/auth/login?useCookies=false&useSessionCookies=false",
      {email, password},
    );
    if (res.data.accessToken) {
      await setToken(res.data.accessToken);
    }
    return res.data;
  },

  logout: async () => {
    try {
      await client.post("/auth/logout");
    } catch {}
    await removeToken();
  },

  setupProfile: (displayName: string) =>
    client.post("/auth/profile", {displayName}),

  me: () =>
    client
      .get<{userId: string; email: string; displayName: string}>("/auth/me")
      .then((r) => r.data),
};

// Workouts
export const workoutsApi = {
  list: (params?: {
    workoutType?: number;
    isTemplate?: boolean;
    from?: string;
    to?: string;
  }) => client.get<WorkoutDto[]>("/workouts", {params}).then((r) => r.data),

  get: (id: number) =>
    client.get<WorkoutDetailDto>(`/workouts/${id}`).then((r) => r.data),

  create: (data: {
    name: string;
    description?: string;
    workoutType: number;
    plannedDate?: string;
    plannedDurationMinutes?: number;
    isTemplate: boolean;
  }) => client.post<{id: number}>("/workouts", data).then((r) => r.data),

  update: (
    id: number,
    data: {
      name: string;
      description?: string;
      workoutType: number;
      plannedDate?: string;
      plannedDurationMinutes?: number;
      isTemplate: boolean;
    },
  ) => client.put(`/workouts/${id}`, {id, ...data}),

  delete: (id: number) => client.delete(`/workouts/${id}`),
};

// Workout Sessions
export const sessionsApi = {
  list: (params?: {
    workoutType?: number;
    status?: number;
    from?: string;
    to?: string;
    workoutId?: number;
  }) =>
    client
      .get<WorkoutSessionDto[]>("/workout-sessions", {params})
      .then((r) => r.data),

  get: (id: number) =>
    client
      .get<WorkoutSessionDetailDto>(`/workout-sessions/${id}`)
      .then((r) => r.data),

  getInsights: (id: number) =>
    client
      .get<
        import("../types").SessionInsightsDto
      >(`/workout-sessions/${id}/insights`)
      .then((r) => r.data),

  create: (data: {
    workoutId?: number;
    sessionName?: string;
    workoutType: number;
    startTime: string;
    durationMinutes: number;
    rpe: number;
    notes?: string;
    distanceMeters?: number;
    routeJson?: string;
  }) =>
    client.post<{id: number}>("/workout-sessions", data).then((r) => r.data),

  update: (
    id: number,
    data: {
      sessionName?: string;
      workoutType: number;
      startTime: string;
      durationMinutes: number;
      rpe: number;
      notes?: string;
      status: number;
    },
  ) => client.put(`/workout-sessions/${id}`, {id, ...data}),

  delete: (id: number) => client.delete(`/workout-sessions/${id}`),

  /** Parse a GPX / TCX / FIT file and return pre-filled form fields.
   *  Does NOT create a session — just returns parsed data for the user to review.
   *
   *  Web:    pass `blob` (File object from <input type="file">).
   *  Native: pass `uri` + `name` from expo-document-picker; `blob` is not needed.
   */
  parseFile: async (file: {
    uri?: string;
    name: string;
    mimeType?: string;
    blob?: Blob;
  }) => {
    const form = new FormData();

    if (file.blob) {
      // Web path — Blob/File is directly available from <input type="file">
      form.append("file", file.blob, file.name);
    } else if (file.uri) {
      // Native path — React Native FormData accepts { uri, name, type }
      form.append("file", {
        uri: file.uri,
        name: file.name,
        type: file.mimeType ?? "application/octet-stream",
      } as any);
    } else {
      throw new Error(
        "parseFile: either blob (web) or uri (native) must be provided",
      );
    }

    // Content-Type must NOT be set manually — the browser/RN must generate it
    // automatically so the multipart boundary is included in the header value.
    // We clone the instance headers and delete Content-Type for this one request.
    const cfg = {
      headers: {
        ...client.defaults.headers.common,
        "Content-Type": undefined,
      } as any,
    };
    return client
      .post<ParsedActivityDto>("/workout-sessions/parse-file", form, cfg)
      .then((r) => r.data);
  },
};

// Heart Rate
export const heartRateApi = {
  record: (data: {
    workoutSessionId: number;
    averageHeartRate: number;
    peakHeartRate: number;
    minHeartRate: number;
    timeAbove85PercentHRmaxMinutes: number;
    source?: number;
  }) => client.post("/heart-rate-data", data),
};

// User Profile
export const profileApi = {
  get: () =>
    client
      .get<UserProfileDto | null>("/user-profiles")
      .then((r) => r.data)
      // 404 = no profile yet (new user) → return null instead of throwing
      .catch((e) => {
        if (e?.response?.status === 404) return null;
        throw e;
      }),

  upsert: (data: {
    restingHeartRate: number;
    maxHeartRate: number;
    weightKg?: number;
    heightCm?: number;
    dateOfBirth?: string;
  }) => client.put("/user-profiles", data),
};

// Training Programs
export const programsApi = {
  list: () =>
    client
      .get<import("../types/programs").ProgramSummaryDto[]>("/trainingprograms")
      .then((r) => r.data),
  get: (id: number) =>
    client
      .get<
        import("../types/programs").ProgramDetailDto
      >(`/trainingprograms/${id}`)
      .then((r) => r.data),
  create: (data: object) =>
    client.post<{id: number}>("/trainingprograms", data).then((r) => r.data),
  delete: (id: number) => client.delete(`/trainingprograms/${id}`),
};

export const enrollmentsApi = {
  list: () =>
    client
      .get<import("../types/programs").EnrollmentDto[]>("/programenrollments")
      .then((r) => r.data),
  enroll: (data: {
    programId: number;
    startDate: string;
    autoScaleEnabled: boolean;
  }) =>
    client.post<{id: number}>("/programenrollments", data).then((r) => r.data),
  updateStatus: (id: number, status: number) =>
    client.patch(`/programenrollments/${id}/status`, {
      enrollmentId: id,
      status,
    }),
  getSuggestions: (id: number) =>
    client
      .get<
        import("../types/programs").SuggestionDto[]
      >(`/programenrollments/${id}/suggestions`)
      .then((r) => r.data),
  generateSuggestions: (id: number) =>
    client.post(`/programenrollments/${id}/generate-suggestions`),
};

export const autoScaleApi = {
  respond: (suggestionId: number, acceptedItemIds: number[]) =>
    client.post(`/autoscale/${suggestionId}/respond`, {
      suggestionId,
      acceptedItemIds,
    }),
};

// Athlete Intelligence
export const athleteApi = {
  getLoad: () =>
    client.get<AthleteLoadVm>("/athletes/load").then((r) => r.data),

  getReadiness: () =>
    client.get<AthleteReadinessVm>("/athletes/readiness").then((r) => r.data),

  getRecommendations: (goal: AthleteGoal = "base_fitness") =>
    client
      .get<AthleteRecommendationsVm>("/athletes/recommendations", {
        params: {goal},
      })
      .then((r) => r.data),

  importGpxTcx: async (
    fileAsset: {uri: string; name?: string; mimeType?: string; file?: File},
    workoutType = 9,
  ) => {
    const formData = new FormData();
    const fileName = fileAsset.name ?? "activity.gpx";
    const contentType =
      fileAsset.mimeType ??
      (fileName.toLowerCase().endsWith(".tcx")
        ? "application/xml"
        : "application/gpx+xml");

    // On web expo-document-picker can provide a native File object.
    if (fileAsset.file instanceof File) {
      formData.append("file", fileAsset.file);
    } else {
      formData.append("file", {
        uri: fileAsset.uri,
        name: fileName,
        type: contentType,
      } as any);
    }

    const cfg = {
      params: {workoutType},
      headers: {
        ...client.defaults.headers.common,
        "Content-Type": undefined,
      } as any,
    };
    return client
      .post("/athletes/import/gpx", formData, cfg)
      .then((r) => r.data);
  },
};

// Social
export const socialApi = {
  getFeed: (page = 1, pageSize = 20) =>
    client
      .get<FeedVm>("/social/feed", {params: {page, pageSize}})
      .then((r) => r.data),

  getPost: (id: number) =>
    client.get(`/social/posts/${id}`).then((r) => r.data),

  createPost: (data: CreatePostRequest) =>
    client.post<{id: number}>("/social/posts", data).then((r) => r.data),

  deletePost: (id: number) => client.delete(`/social/posts/${id}`),

  toggleLike: (id: number) =>
    client
      .post<{liked: boolean}>(`/social/posts/${id}/like`)
      .then((r) => r.data),

  getComments: (
    postId: number,
    params?: {page?: number; pageSize?: number; parentCommentId?: number},
  ) =>
    client
      .get<CommentsVm>(`/social/posts/${postId}/comments`, {params})
      .then((r) => r.data),

  addComment: (postId: number, content: string, parentCommentId?: number) =>
    client
      .post<{id: number}>(`/social/posts/${postId}/comments`, {
        content,
        parentCommentId,
      })
      .then((r) => r.data),

  deleteComment: (postId: number, commentId: number) =>
    client.delete(`/social/posts/${postId}/comments/${commentId}`),

  getProfile: (userId: string) =>
    client
      .get<SocialProfileVm>(`/social/users/${userId}/profile`)
      .then((r) => r.data),

  getUserPosts: (userId: string, page = 1, pageSize = 20) =>
    client
      .get<FeedVm>(`/social/users/${userId}/posts`, {params: {page, pageSize}})
      .then((r) => r.data),

  toggleFollow: (userId: string) =>
    client
      .post<{following: boolean}>(`/social/users/${userId}/follow`)
      .then((r) => r.data),
};

// Analytics
export const analyticsApi = {
  trainingLoad: (params?: {from?: string; to?: string}) =>
    client
      .get<TrainingLoadTrendVm>("/analytics/training-load", {params})
      .then((r) => r.data),

  workoutSummary: (params?: {from?: string; to?: string}) =>
    client
      .get<WorkoutTypeSummaryDto[]>("/analytics/workout-summary", {params})
      .then((r) => r.data),
};

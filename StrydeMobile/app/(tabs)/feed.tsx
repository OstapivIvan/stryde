import React, {useState, useCallback} from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Pressable,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from "react-native";
import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {socialApi, sessionsApi} from "../../src/services/api";
import {PostCard} from "../../src/components/PostCard";
import {RADIUS} from "../../src/constants";
import {useTheme} from "../../src/hooks/useTheme";
import {useAuth} from "../../src/hooks/useAuth";
import type {
  ActivityPostDto,
  PostVisibility,
  WorkoutSessionDto,
} from "../../src/types";

function CreatePostModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const {colors} = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const qc = useQueryClient();
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState<PostVisibility>("Public");
  const [linkSession, setLinkSession] = useState<WorkoutSessionDto | null>(
    null,
  );
  const [showSessions, setShowSessions] = useState(false);

  const {data: sessions} = useQuery({
    queryKey: ["sessions-for-post"],
    queryFn: () => sessionsApi.list({status: 2}),
    enabled: visible && showSessions,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      socialApi.createPost({
        caption: caption.trim() || undefined,
        workoutSessionId: linkSession?.id,
        visibility,
      }),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: ["feed"]});
      setCaption("");
      setLinkSession(null);
      setVisibility("Public");
      onClose();
    },
    onError: () =>
      Alert.alert("Error", "Could not create post. Please try again."),
  });

  const VISIBILITY_OPTIONS: PostVisibility[] = [
    "Public",
    "FollowersOnly",
    "Private",
  ];
  const VISIBILITY_LABELS: Record<PostVisibility, string> = {
    Public: "🌍 Everyone",
    FollowersOnly: "👥 Followers",
    Private: "🔒 Only me",
  };

  const canSubmit = caption.trim().length > 0 || linkSession != null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.createSheet}
      >
        {/* Header */}
        <View style={styles.sheetHeader}>
          <Pressable onPress={onClose}>
            <Text style={styles.cancelBtn}>Cancel</Text>
          </Pressable>
          <Text style={styles.sheetTitle}>New Post</Text>
          <Pressable
            onPress={() => createMutation.mutate()}
            disabled={!canSubmit || createMutation.isPending}
          >
            {createMutation.isPending ? (
              <ActivityIndicator color={colors.primary} size="small" />
            ) : (
              <Text
                style={[styles.shareBtn, !canSubmit && styles.shareBtnDisabled]}
              >
                Share
              </Text>
            )}
          </Pressable>
        </View>

        {/* Caption input */}
        <TextInput
          value={caption}
          onChangeText={setCaption}
          placeholder="What did you do today? Share your workout…"
          placeholderTextColor={colors.textMuted}
          style={styles.captionInput}
          multiline
          maxLength={1000}
          autoFocus
        />

        {/* Linked session */}
        {linkSession ? (
          <View style={styles.linkedSession}>
            <Text style={styles.linkedSessionText} numberOfLines={1}>
              🏅 {linkSession.workoutTypeName} · {linkSession.durationMinutes}{" "}
              min
            </Text>
            <Pressable onPress={() => setLinkSession(null)} hitSlop={8}>
              <Text style={styles.unlinkBtn}>✕</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            style={styles.addSessionBtn}
            onPress={() => setShowSessions((v) => !v)}
          >
            <Text style={styles.addSessionBtnText}>
              {showSessions ? "▲ Hide sessions" : "＋ Attach a workout"}
            </Text>
          </Pressable>
        )}

        {/* Session picker */}
        {showSessions && !linkSession && (
          <View style={styles.sessionList}>
            {(sessions ?? []).slice(0, 6).map((s) => (
              <Pressable
                key={s.id}
                style={styles.sessionItem}
                onPress={() => {
                  setLinkSession(s);
                  setShowSessions(false);
                }}
              >
                <Text style={styles.sessionItemText}>
                  {s.workoutTypeName} · {s.durationMinutes} min ·{" "}
                  {new Date(s.startTime).toLocaleDateString()}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* Visibility picker */}
        <View style={styles.visibilityRow}>
          <Text style={styles.visibilityLabel}>Visible to:</Text>
          {VISIBILITY_OPTIONS.map((v) => (
            <Pressable
              key={v}
              onPress={() => setVisibility(v)}
              style={[
                styles.visibilityChip,
                visibility === v && styles.visibilityChipActive,
              ]}
            >
              <Text
                style={[
                  styles.visibilityChipText,
                  visibility === v && styles.visibilityChipTextActive,
                ]}
              >
                {VISIBILITY_LABELS[v]}
              </Text>
            </Pressable>
          ))}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default function FeedScreen() {
  const {colors} = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const {userId} = useAuth();
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    refetch,
    isRefetching,
  } = useInfiniteQuery({
    queryKey: ["feed"],
    queryFn: ({pageParam = 1}) => socialApi.getFeed(pageParam as number, 20),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasNextPage ? last.page + 1 : undefined),
  });

  const posts = data?.pages.flatMap((p) => p.posts) ?? [];

  const renderItem = useCallback(
    ({item}: {item: ActivityPostDto}) => (
      <PostCard post={item} currentUserId={userId ?? undefined} />
    ),
    [userId],
  );

  const renderFooter = () => {
    if (!isFetchingNextPage) return null;
    return (
      <ActivityIndicator color={colors.primary} style={{marginVertical: 16}} />
    );
  };

  const renderEmpty = () => {
    if (isLoading)
      return (
        <ActivityIndicator color={colors.primary} style={{marginTop: 60}} />
      );
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyEmoji}>🏃</Text>
        <Text style={styles.emptyTitle}>Your feed is empty</Text>
        <Text style={styles.emptyHint}>
          Follow other athletes or share your first workout to get started.
        </Text>
        <Pressable style={styles.emptyBtn} onPress={() => setShowCreate(true)}>
          <Text style={styles.emptyBtnText}>Share a Workout</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <Text style={styles.screenTitle}>Feed</Text>
        <Pressable
          style={styles.composeBtn}
          onPress={() => setShowCreate(true)}
        >
          <Text style={styles.composeBtnText}>＋ Post</Text>
        </Pressable>
      </View>

      <FlatList
        data={posts}
        keyExtractor={(p) => String(p.id)}
        renderItem={renderItem}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={renderFooter}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching && !isFetchingNextPage}
            onRefresh={refetch}
            tintColor={colors.primary}
          />
        }
        contentContainerStyle={
          posts.length === 0 ? {flex: 1} : {paddingVertical: 8}
        }
        showsVerticalScrollIndicator={false}
      />

      <CreatePostModal
        visible={showCreate}
        onClose={() => setShowCreate(false)}
      />
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof useTheme>["colors"]) =>
  StyleSheet.create({
    root: {flex: 1, backgroundColor: colors.background},

    topBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingTop: Platform.OS === "ios" ? 56 : 16,
      paddingBottom: 10,
      backgroundColor: colors.background,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    screenTitle: {color: colors.textPrimary, fontSize: 22, fontWeight: "700"},
    composeBtn: {
      backgroundColor: colors.primary,
      borderRadius: RADIUS.full,
      paddingHorizontal: 14,
      paddingVertical: 7,
    },
    composeBtnText: {color: "#fff", fontWeight: "600", fontSize: 13},

    // Empty state
    empty: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 32,
      gap: 10,
    },
    emptyEmoji: {fontSize: 48, marginBottom: 8},
    emptyTitle: {color: colors.textPrimary, fontSize: 18, fontWeight: "700"},
    emptyHint: {
      color: colors.textSecondary,
      fontSize: 14,
      textAlign: "center",
      lineHeight: 20,
    },
    emptyBtn: {
      marginTop: 12,
      backgroundColor: colors.primary,
      borderRadius: RADIUS.full,
      paddingHorizontal: 24,
      paddingVertical: 10,
    },
    emptyBtnText: {color: "#fff", fontWeight: "600", fontSize: 14},

    // Modal backdrop & sheet
    backdrop: {flex: 1, backgroundColor: "rgba(0,0,0,0.5)"},
    createSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: RADIUS.xl,
      borderTopRightRadius: RADIUS.xl,
      borderTopWidth: 1,
      borderColor: colors.border,
      paddingBottom: Platform.OS === "ios" ? 34 : 16,
      maxHeight: "85%" as any,
    },
    sheetHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: 16,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    sheetTitle: {color: colors.textPrimary, fontSize: 16, fontWeight: "600"},
    cancelBtn: {color: colors.textSecondary, fontSize: 15},
    shareBtn: {color: colors.primary, fontSize: 15, fontWeight: "700"},
    shareBtnDisabled: {opacity: 0.3},

    captionInput: {
      color: colors.textPrimary,
      fontSize: 16,
      lineHeight: 22,
      padding: 16,
      minHeight: 100,
      textAlignVertical: "top",
    },

    linkedSession: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.primary + "22",
      marginHorizontal: 16,
      marginBottom: 8,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 8,
    },
    linkedSessionText: {
      flex: 1,
      color: colors.primary,
      fontSize: 13,
      fontWeight: "500",
    },
    unlinkBtn: {color: colors.textSecondary, fontSize: 16},

    addSessionBtn: {marginHorizontal: 16, marginBottom: 4, paddingVertical: 6},
    addSessionBtnText: {color: colors.primary, fontSize: 14, fontWeight: "500"},

    sessionList: {
      marginHorizontal: 16,
      marginBottom: 8,
      backgroundColor: colors.surfaceAlt,
      borderRadius: RADIUS.sm,
      overflow: "hidden",
    },
    sessionItem: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    sessionItemText: {color: colors.textPrimary, fontSize: 13},

    visibilityRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 8,
      paddingHorizontal: 16,
      paddingTop: 8,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    visibilityLabel: {color: colors.textSecondary, fontSize: 13},
    visibilityChip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: RADIUS.full,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    visibilityChipActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primary + "22",
    },
    visibilityChipText: {color: colors.textSecondary, fontSize: 12},
    visibilityChipTextActive: {color: colors.primary, fontWeight: "600"},
  });

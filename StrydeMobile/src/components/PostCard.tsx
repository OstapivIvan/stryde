import React, { useState, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet, Alert } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { socialApi } from '../services/api';
import { RADIUS } from '../constants';
import { useTheme } from '../hooks/useTheme';
import { LikeButton } from './LikeButton';
import { CommentSheet } from './CommentSheet';
import type { ActivityPostDto } from '../types';

const WORKOUT_EMOJIS: Record<string, string> = {
  Running: '🏃', Cycling: '🚴', Swimming: '🏊', WeightTraining: '🏋️',
  HIIT: '⚡', Yoga: '🧘', Walking: '🚶', Rowing: '🚣',
  CrossFit: '💪', Other: '🏅',
};

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatDistance(meters?: number) {
  if (!meters) return null;
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}

interface Props {
  post: ActivityPostDto;
  onDeletePost?: (id: number) => void;
  currentUserId?: string;
}

export function PostCard({ post, onDeletePost, currentUserId }: Props) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const qc = useQueryClient();
  const [showComments, setShowComments] = useState(false);

  const likeMutation = useMutation({
    mutationFn: () => socialApi.toggleLike(post.id),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ['feed'] });
      const prev = qc.getQueryData(['feed']);
      qc.setQueryData(['feed'], (old: any) => {
        if (!old?.pages) return old;
        return {
          ...old,
          pages: old.pages.map((page: any) => ({
            ...page,
            posts: page.posts.map((p: ActivityPostDto) =>
              p.id === post.id
                ? { ...p, isLikedByMe: !p.isLikedByMe, likeCount: p.isLikedByMe ? p.likeCount - 1 : p.likeCount + 1 }
                : p
            ),
          })),
        };
      });
      return { prev };
    },
    onError: (_err, _vars, ctx) => { if (ctx?.prev) qc.setQueryData(['feed'], ctx.prev); },
  });

  const followMutation = useMutation({
    mutationFn: () => socialApi.toggleFollow(post.userId),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ['feed'] });
      const prev = qc.getQueryData(['feed']);
      qc.setQueryData(['feed'], (old: any) => {
        if (!old?.pages) return old;
        return {
          ...old,
          pages: old.pages.map((page: any) => ({
            ...page,
            posts: page.posts.map((p: ActivityPostDto) =>
              p.userId === post.userId
                ? { ...p, isFollowingAuthor: !p.isFollowingAuthor }
                : p
            ),
          })),
        };
      });
      return { prev };
    },
    onError: (_err, _vars, ctx) => { if (ctx?.prev) qc.setQueryData(['feed'], ctx.prev); },
    onSettled: () => qc.invalidateQueries({ queryKey: ['feed'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: () => socialApi.deletePost(post.id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['feed'] }); onDeletePost?.(post.id); },
  });

  const handleDeletePost = useCallback(() => {
    Alert.alert('Delete Post', 'Remove this post from your profile?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteMutation.mutate() },
    ]);
  }, []);

  const isOwn = currentUserId === post.userId;
  const ws = post.workoutSummary;

  return (
    <View style={styles.card}>
      {/* Author header */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(post.userDisplayName[0] ?? '?').toUpperCase()}</Text>
        </View>
        <View style={styles.authorInfo}>
          <Text style={styles.authorName}>{post.userDisplayName}</Text>
          <Text style={styles.timestamp}>{timeAgo(post.createdAt)}</Text>
        </View>
        <View style={styles.headerActions}>
          {!isOwn && (
            <Pressable
              onPress={() => followMutation.mutate()}
              disabled={followMutation.isPending}
              style={[styles.followBtn, post.isFollowingAuthor && styles.followingBtn]}
            >
              <Text style={[styles.followBtnText, post.isFollowingAuthor && styles.followingBtnText]}>
                {post.isFollowingAuthor ? 'Following' : 'Follow'}
              </Text>
            </Pressable>
          )}
          {isOwn && (
            <Pressable onPress={handleDeletePost} hitSlop={8}>
              <Text style={styles.moreBtn}>⋯</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Workout stats */}
      {ws && (
        <View style={styles.workoutBlock}>
          <View style={styles.workoutLeft}>
            <Text style={styles.workoutEmoji}>{WORKOUT_EMOJIS[ws.workoutType] ?? '🏅'}</Text>
            <View>
              <Text style={styles.workoutType}>{ws.workoutType}</Text>
              <Text style={styles.workoutSub}>
                {ws.durationMinutes} min{formatDistance(ws.distanceMeters) ? `  ·  ${formatDistance(ws.distanceMeters)}` : ''}
              </Text>
            </View>
          </View>
          {ws.rpe != null && (
            <View style={styles.rpePill}>
              <Text style={styles.rpePillLabel}>RPE</Text>
              <Text style={styles.rpePillValue}>{ws.rpe}</Text>
            </View>
          )}
        </View>
      )}

      {/* Caption */}
      {!!post.caption && <Text style={styles.caption}>{post.caption}</Text>}

      <View style={styles.divider} />

      {/* Action bar */}
      <View style={styles.actionBar}>
        <LikeButton liked={post.isLikedByMe} count={post.likeCount} onPress={() => likeMutation.mutate()} />
        <Pressable onPress={() => setShowComments(true)} style={styles.commentBtn} hitSlop={8}>
          <Text style={styles.commentBtnIcon}>💬</Text>
          {post.commentCount > 0 && <Text style={styles.commentBtnCount}>{post.commentCount}</Text>}
        </Pressable>
      </View>

      <CommentSheet postId={post.id} visible={showComments} onClose={() => setShowComments(false)} />
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof useTheme>['colors']) => StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginHorizontal: 16,
    marginVertical: 6,
    overflow: 'hidden',
  },
  header:        { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10 },
  avatar:        { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary + '33', alignItems: 'center', justifyContent: 'center' },
  avatarText:    { color: colors.primary, fontSize: 17, fontWeight: '700' },
  authorInfo:    { flex: 1 },
  authorName:    { color: colors.textPrimary, fontWeight: '600', fontSize: 14 },
  timestamp:     { color: colors.textMuted, fontSize: 11, marginTop: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  followBtn:       { borderWidth: 1, borderColor: colors.primary, borderRadius: RADIUS.full, paddingHorizontal: 12, paddingVertical: 4 },
  followingBtn:    { backgroundColor: colors.primary + '22', borderColor: colors.primary + '44' },
  followBtnText:   { color: colors.primary, fontSize: 12, fontWeight: '600' },
  followingBtnText:{ color: colors.textSecondary },
  moreBtn:         { color: colors.textSecondary, fontSize: 20, paddingHorizontal: 4 },
  workoutBlock: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.surfaceAlt, marginHorizontal: 12, marginBottom: 10,
    borderRadius: RADIUS.sm, padding: 12,
  },
  workoutLeft:   { flexDirection: 'row', alignItems: 'center', gap: 10 },
  workoutEmoji:  { fontSize: 28 },
  workoutType:   { color: colors.textPrimary, fontWeight: '600', fontSize: 14 },
  workoutSub:    { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  rpePill:       { backgroundColor: colors.primary + '22', borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center' },
  rpePillLabel:  { color: colors.primary, fontSize: 10, fontWeight: '600', letterSpacing: 0.5 },
  rpePillValue:  { color: colors.primary, fontSize: 18, fontWeight: '700', lineHeight: 22 },
  caption:       { color: colors.textPrimary, fontSize: 14, lineHeight: 20, paddingHorizontal: 14, paddingBottom: 12 },
  divider:       { height: 1, backgroundColor: colors.border, marginHorizontal: 12 },
  actionBar:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, gap: 4 },
  commentBtn:    { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 6, borderRadius: RADIUS.sm },
  commentBtnIcon:  { fontSize: 20, lineHeight: 24 },
  commentBtnCount: { color: colors.textSecondary, fontSize: 14, fontWeight: '500' },
});

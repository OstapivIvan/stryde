import React, { useState, useRef, useCallback } from 'react';
import {
  View, Text, TextInput, FlatList, Pressable, StyleSheet,
  Modal, KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { socialApi } from '../services/api';
import { RADIUS } from '../constants';
import { useTheme } from '../hooks/useTheme';
import type { CommentDto } from '../types';

interface Props {
  postId: number;
  visible: boolean;
  onClose: () => void;
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function CommentRow({
  comment,
  onReply,
  onDelete,
  currentUserId,
}: {
  comment: CommentDto;
  onReply: (c: CommentDto) => void;
  onDelete: (id: number) => void;
  currentUserId?: string;
}) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const isOwn = currentUserId === comment.userId;

  return (
    <View style={styles.commentRow}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{(comment.userDisplayName[0] ?? '?').toUpperCase()}</Text>
      </View>
      <View style={styles.commentBody}>
        <View style={styles.commentHeader}>
          <Text style={styles.commentAuthor}>{comment.userDisplayName}</Text>
          <Text style={styles.commentTime}>{timeAgo(comment.createdAt)}</Text>
        </View>
        <Text style={styles.commentText}>{comment.content}</Text>
        <View style={styles.commentActions}>
          <Pressable onPress={() => onReply(comment)} hitSlop={6}>
            <Text style={styles.replyBtn}>Reply</Text>
          </Pressable>
          {isOwn && (
            <Pressable onPress={() => onDelete(comment.id)} hitSlop={6}>
              <Text style={styles.deleteBtn}>Delete</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

export function CommentSheet({ postId, visible, onClose }: Props) {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<CommentDto | null>(null);
  const inputRef = useRef<TextInput>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['comments', postId],
    queryFn: () => socialApi.getComments(postId),
    enabled: visible,
  });

  const addMutation = useMutation({
    mutationFn: () => socialApi.addComment(postId, text.trim(), replyTo?.id),
    onSuccess: () => {
      setText('');
      setReplyTo(null);
      qc.invalidateQueries({ queryKey: ['comments', postId] });
      qc.invalidateQueries({ queryKey: ['feed'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (commentId: number) => socialApi.deleteComment(postId, commentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['comments', postId] });
      qc.invalidateQueries({ queryKey: ['feed'] });
    },
  });

  const handleReply = useCallback((c: CommentDto) => {
    setReplyTo(c);
    inputRef.current?.focus();
  }, []);

  const handleDelete = useCallback((id: number) => {
    Alert.alert('Delete Comment', 'Remove this comment?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteMutation.mutate(id) },
    ]);
  }, []);

  const handleSubmit = () => {
    if (!text.trim()) return;
    addMutation.mutate();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
        {/* Header */}
        <View style={styles.sheetHeader}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>Comments</Text>
          <Pressable onPress={onClose} hitSlop={10}>
            <Text style={styles.closeBtn}>✕</Text>
          </Pressable>
        </View>

        {/* Comment list */}
        {isLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: 32 }} />
        ) : (
          <FlatList
            data={data?.comments ?? []}
            keyExtractor={(c) => String(c.id)}
            renderItem={({ item }) => (
              <CommentRow comment={item} onReply={handleReply} onDelete={handleDelete} />
            )}
            ListEmptyComponent={<Text style={styles.empty}>No comments yet. Be the first!</Text>}
            contentContainerStyle={{ paddingBottom: 12 }}
          />
        )}

        {/* Reply indicator */}
        {replyTo && (
          <View style={styles.replyBanner}>
            <Text style={styles.replyBannerText} numberOfLines={1}>
              Replying to <Text style={{ color: colors.primary }}>{replyTo.userDisplayName}</Text>
            </Text>
            <Pressable onPress={() => setReplyTo(null)} hitSlop={8}>
              <Text style={styles.closeBtn}>✕</Text>
            </Pressable>
          </View>
        )}

        {/* Input row */}
        <View style={styles.inputRow}>
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={setText}
            placeholder="Add a comment…"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            multiline
            maxLength={500}
            returnKeyType="send"
            blurOnSubmit
            onSubmitEditing={handleSubmit}
          />
          <Pressable
            onPress={handleSubmit}
            disabled={!text.trim() || addMutation.isPending}
            style={({ pressed }) => [
              styles.sendBtn,
              (!text.trim() || addMutation.isPending) && styles.sendBtnDisabled,
              pressed && { opacity: 0.7 },
            ]}
          >
            {addMutation.isPending
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={styles.sendBtnText}>Send</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (colors: ReturnType<typeof useTheme>['colors']) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    maxHeight: '75%' as any,
    minHeight: '40%' as any,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  sheetHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 16, borderBottomWidth: 1, borderColor: colors.border,
  },
  handle: {
    width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border,
    alignSelf: 'center', position: 'absolute', top: 8, left: '50%' as any, marginLeft: -18,
  },
  sheetTitle:  { color: colors.textPrimary, fontSize: 16, fontWeight: '600', flex: 1, textAlign: 'center' },
  closeBtn:    { color: colors.textSecondary, fontSize: 16, padding: 4 },
  commentRow:  { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 10, gap: 10 },
  avatar:      { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primary + '33', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  avatarText:  { color: colors.primary, fontSize: 14, fontWeight: '700' },
  commentBody: { flex: 1 },
  commentHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  commentAuthor: { color: colors.textPrimary, fontSize: 13, fontWeight: '600' },
  commentTime:   { color: colors.textMuted, fontSize: 11 },
  commentText:   { color: colors.textPrimary, fontSize: 14, lineHeight: 20 },
  commentActions:{ flexDirection: 'row', gap: 12, marginTop: 4 },
  replyBtn:      { color: colors.textSecondary, fontSize: 12, fontWeight: '500' },
  deleteBtn:     { color: colors.danger, fontSize: 12, fontWeight: '500' },
  empty:         { color: colors.textMuted, textAlign: 'center', paddingVertical: 32, fontSize: 14 },
  replyBanner:   { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceAlt, paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: 1, borderColor: colors.border, gap: 8 },
  replyBannerText:{ flex: 1, color: colors.textSecondary, fontSize: 13 },
  inputRow: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    padding: 12, borderTopWidth: 1, borderColor: colors.border,
  },
  input: {
    flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: RADIUS.full,
    paddingHorizontal: 14, paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    color: colors.textPrimary, fontSize: 14, maxHeight: 100,
    borderWidth: 1, borderColor: colors.border,
  },
  sendBtn:        { backgroundColor: colors.primary, borderRadius: RADIUS.full, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', minWidth: 58 },
  sendBtnDisabled:{ opacity: 0.4 },
  sendBtnText:    { color: '#fff', fontWeight: '600', fontSize: 14 },
});

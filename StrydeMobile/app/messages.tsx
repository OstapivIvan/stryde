import React, {useState, useRef, useEffect} from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import {useRouter} from "expo-router";
import {
  useQuery,
  useMutation,
  useQueryClient,
  useInfiniteQuery,
} from "@tanstack/react-query";
import {ArrowLeft, Send} from "lucide-react-native";
import {client} from "../src/services/api";
import {useTheme} from "../src/hooks/useTheme";
import {useAuth} from "../src/hooks/useAuth";
import {RADIUS} from "../src/constants";

interface ConversationDto {
  conversationId: number;
  otherUserId: string;
  otherUserDisplayName: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

interface MessageDto {
  id: number;
  senderId: string;
  content: string;
  sentAt: string;
  isRead: boolean;
}

const messagesApi = {
  getConversations: () =>
    client
      .get<ConversationDto[]>("/messages/conversations")
      .then((r) => r.data),

  getMessages: (conversationId: number, page = 1) =>
    client
      .get<{
        messages: MessageDto[];
        hasNextPage: boolean;
        page: number;
      }>(`/messages/conversations/${conversationId}`, {
        params: {page, pageSize: 30},
      })
      .then((r) => r.data),

  sendMessage: (conversationId: number, content: string) =>
    client
      .post<MessageDto>(`/messages/conversations/${conversationId}`, {content})
      .then((r) => r.data),

  startConversation: (userId: string, content: string) =>
    client
      .post<{
        conversationId: number;
        message: MessageDto;
      }>("/messages/conversations", {recipientId: userId, content})
      .then((r) => r.data),

  markRead: (conversationId: number) =>
    client.post(`/messages/conversations/${conversationId}/read`),
};

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function ConversationList({
  onSelect,
}: {
  onSelect: (c: ConversationDto) => void;
}) {
  const {colors} = useTheme();
  const styles = React.useMemo(() => makeListStyles(colors), [colors]);

  const {data, isLoading, refetch, isRefetching} = useQuery({
    queryKey: ["conversations"],
    queryFn: messagesApi.getConversations,
    refetchInterval: 15_000,
  });

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!data?.length) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyEmoji}>💬</Text>
        <Text style={styles.emptyTitle}>No messages yet</Text>
        <Text style={styles.emptySub}>
          Follow athletes and start a conversation from their profile.
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      data={data}
      keyExtractor={(c) => String(c.conversationId)}
      onRefresh={refetch}
      refreshing={isRefetching}
      renderItem={({item: c}) => (
        <Pressable style={styles.row} onPress={() => onSelect(c)}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(c.otherUserDisplayName[0] ?? "?").toUpperCase()}
            </Text>
          </View>
          <View style={styles.rowBody}>
            <View style={styles.rowTop}>
              <Text style={styles.name}>{c.otherUserDisplayName}</Text>
              <Text style={styles.time}>{timeAgo(c.lastMessageAt)}</Text>
            </View>
            <View style={styles.rowBottom}>
              <Text style={styles.preview} numberOfLines={1}>
                {c.lastMessage}
              </Text>
              {c.unreadCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{c.unreadCount}</Text>
                </View>
              )}
            </View>
          </View>
        </Pressable>
      )}
      ItemSeparatorComponent={() => <View style={styles.sep} />}
    />
  );
}

function ChatView({
  conversation,
  onBack,
}: {
  conversation: ConversationDto;
  onBack: () => void;
}) {
  const {colors} = useTheme();
  const styles = React.useMemo(() => makeChatStyles(colors), [colors]);
  const {userId} = useAuth();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const listRef = useRef<FlatList>(null);

  const {data, isLoading, fetchNextPage, hasNextPage} = useInfiniteQuery({
    queryKey: ["messages", conversation.conversationId],
    queryFn: ({pageParam = 1}) =>
      messagesApi.getMessages(conversation.conversationId, pageParam as number),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasNextPage ? last.page + 1 : undefined),
    refetchInterval: 5_000,
  });

  useEffect(() => {
    messagesApi.markRead(conversation.conversationId).catch(() => {});
    qc.invalidateQueries({queryKey: ["conversations"]});
  }, []);

  const messages = data?.pages.flatMap((p) => p.messages) ?? [];

  const sendMutation = useMutation({
    mutationFn: (content: string) =>
      messagesApi.sendMessage(conversation.conversationId, content),
    onSuccess: (msg) => {
      qc.setQueryData(["messages", conversation.conversationId], (old: any) => {
        if (!old?.pages) return old;
        return {
          ...old,
          pages: [
            {...old.pages[0], messages: [msg, ...old.pages[0].messages]},
            ...old.pages.slice(1),
          ],
        };
      });
      qc.invalidateQueries({queryKey: ["conversations"]});
    },
  });

  const handleSend = () => {
    const content = text.trim();
    if (!content || sendMutation.isPending) return;
    setText("");
    sendMutation.mutate(content);
  };

  return (
    <KeyboardAvoidingView
      style={{flex: 1}}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
    >
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={22} strokeWidth={1.8} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.headerAvatar}>
          <Text style={styles.headerAvatarText}>
            {(conversation.otherUserDisplayName[0] ?? "?").toUpperCase()}
          </Text>
        </View>
        <Text style={styles.headerName}>
          {conversation.otherUserDisplayName}
        </Text>
      </View>

      {/* Messages */}
      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => String(m.id)}
          inverted
          contentContainerStyle={styles.messageList}
          onEndReached={() => {
            if (hasNextPage) fetchNextPage();
          }}
          onEndReachedThreshold={0.3}
          renderItem={({item: m}) => {
            const mine = m.senderId === userId;
            return (
              <View
                style={[
                  styles.bubble,
                  mine ? styles.bubbleMine : styles.bubbleTheirs,
                ]}
              >
                <Text
                  style={[
                    styles.bubbleText,
                    mine ? styles.bubbleTextMine : styles.bubbleTextTheirs,
                  ]}
                >
                  {m.content}
                </Text>
                <Text
                  style={[
                    styles.bubbleTime,
                    mine ? styles.bubbleTimeMine : styles.bubbleTimeTheirs,
                  ]}
                >
                  {timeAgo(m.sentAt)}
                </Text>
              </View>
            );
          }}
        />
      )}

      {/* Input */}
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder="Message…"
          placeholderTextColor={colors.textMuted}
          multiline
          maxLength={2000}
          returnKeyType="send"
          blurOnSubmit={false}
          onSubmitEditing={handleSend}
        />
        <Pressable
          style={[
            styles.sendBtn,
            (!text.trim() || sendMutation.isPending) && styles.sendBtnDisabled,
          ]}
          onPress={handleSend}
          disabled={!text.trim() || sendMutation.isPending}
        >
          {sendMutation.isPending ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Send size={18} strokeWidth={2} color="#fff" />
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

export default function MessagesScreen() {
  const {colors} = useTheme();
  const router = useRouter();
  const [active, setActive] = useState<ConversationDto | null>(null);

  return (
    <View style={{flex: 1, backgroundColor: colors.background}}>
      {/* Header */}
      {!active && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 16,
            paddingVertical: 14,
            borderBottomWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            style={{marginRight: 12}}
          >
            <ArrowLeft size={22} strokeWidth={1.8} color={colors.textPrimary} />
          </Pressable>
          <Text
            style={{color: colors.textPrimary, fontSize: 19, fontWeight: "700"}}
          >
            Messages
          </Text>
        </View>
      )}

      {active ? (
        <ChatView conversation={active} onBack={() => setActive(null)} />
      ) : (
        <ConversationList onSelect={setActive} />
      )}
    </View>
  );
}

const makeListStyles = (colors: ReturnType<typeof useTheme>["colors"]) =>
  StyleSheet.create({
    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 32,
      gap: 10,
    },
    emptyEmoji: {fontSize: 48, marginBottom: 8},
    emptyTitle: {color: colors.textPrimary, fontSize: 18, fontWeight: "700"},
    emptySub: {
      color: colors.textSecondary,
      fontSize: 14,
      textAlign: "center",
      lineHeight: 20,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 12,
    },
    avatar: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: colors.primary + "33",
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: {color: colors.primary, fontSize: 18, fontWeight: "700"},
    rowBody: {flex: 1},
    rowTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 2,
    },
    name: {color: colors.textPrimary, fontWeight: "600", fontSize: 15},
    time: {color: colors.textMuted, fontSize: 12},
    rowBottom: {flexDirection: "row", alignItems: "center", gap: 6},
    preview: {flex: 1, color: colors.textSecondary, fontSize: 13},
    badge: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      minWidth: 20,
      height: 20,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 5,
    },
    badgeText: {color: "#fff", fontSize: 11, fontWeight: "700"},
    sep: {height: 1, backgroundColor: colors.border, marginLeft: 74},
  });

const makeChatStyles = (colors: ReturnType<typeof useTheme>["colors"]) =>
  StyleSheet.create({
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      gap: 10,
    },
    backBtn: {marginRight: 2},
    headerAvatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.primary + "33",
      alignItems: "center",
      justifyContent: "center",
    },
    headerAvatarText: {color: colors.primary, fontSize: 14, fontWeight: "700"},
    headerName: {
      color: colors.textPrimary,
      fontSize: 16,
      fontWeight: "600",
      flex: 1,
    },
    center: {flex: 1, alignItems: "center", justifyContent: "center"},
    messageList: {paddingHorizontal: 12, paddingVertical: 10, gap: 6},
    bubble: {
      maxWidth: "78%",
      borderRadius: RADIUS.lg,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginVertical: 2,
    },
    bubbleMine: {alignSelf: "flex-end", backgroundColor: colors.primary},
    bubbleTheirs: {
      alignSelf: "flex-start",
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: colors.border,
    },
    bubbleText: {fontSize: 15, lineHeight: 21},
    bubbleTextMine: {color: "#fff"},
    bubbleTextTheirs: {color: colors.textPrimary},
    bubbleTime: {fontSize: 10, marginTop: 3},
    bubbleTimeMine: {color: "rgba(255,255,255,0.65)", textAlign: "right"},
    bubbleTimeTheirs: {color: colors.textMuted},
    inputRow: {
      flexDirection: "row",
      alignItems: "flex-end",
      padding: 10,
      gap: 8,
      borderTopWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    input: {
      flex: 1,
      color: colors.textPrimary,
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: RADIUS.lg,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 15,
      maxHeight: 120,
    },
    sendBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    sendBtnDisabled: {opacity: 0.45},
  });

import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Text } from '../../../components/Text';
import { EmptyState, Icon, PressableScale, ScreenHeader, Skeleton } from '../../../components/ui';
import { memberCountLabel, unreadBadgeLabel } from '../../../components/chat/channel-labels';
import { useIsLargeText } from '../../../hooks/large-text';
import { useTheme } from '../../../context/ThemeContext';
import { useAnnouncements } from '../../../hooks/announcements';
import { useChannels } from '../../../hooks/channels';
import { JoinRequestStatus } from '../../../constants/enums';
import { FONT, RADIUS, SPACING, type ColorPalette } from '../../../constants/theme';
import type { ChannelView } from '../../../types';

const SKELETON_ROWS = 3;

/**
 * The Chat tab: Announcements pinned first, the member's channels (General first), requests waiting for staff, and
 * Browse channels.
 */
export default function ChatScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C), [C]);
  const channelsQ = useChannels();
  // Only a pull shows the spinner: the refetch when Chat comes into focus used to drive it too, which left the
  // list offset by the spinner's height.
  const [pulling, setPulling] = useState(false);
  const pullToRefresh = useCallback(async () => {
    setPulling(true);
    await channelsQ.refetch();
    setPulling(false);
  }, [channelsQ]);
  const announcementsQ = useAnnouncements();

  // Unread counts change while the member is away, staff may have decided a request or posted an announcement.
  const { refetch } = channelsQ;
  const { refetch: refetchAnnouncements } = announcementsQ;
  useFocusEffect(
    useCallback(() => {
      void refetch();
      void refetchAnnouncements();
    }, [refetch, refetchAnnouncements]),
  );

  const channels = channelsQ.data ?? [];
  const joined = channels.filter((c) => c.joined);
  const requested = channels.filter((c) => !c.joined && c.joinRequest?.status === JoinRequestStatus.PENDING);
  const browsable = channels.length - joined.length - requested.length;

  const openChannel = (channel: ChannelView) =>
    router.push({ pathname: '/(member)/channels/[id]', params: { id: channel.id, name: channel.name } });
  const openBrowse = () => router.push('/(member)/channels/browse');
  const newAnnouncements = (announcementsQ.data ?? []).filter((a) => !a.readAt).length;
  const announcementsRow = (
    <AnnouncementsRow newCount={newAnnouncements} onPress={() => router.push('/(member)/announcements')} />
  );

  const renderBody = () => {
    if (channelsQ.isLoading) {
      return (
        <View style={styles.content}>
          {announcementsRow}
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <Skeleton key={i} height={64} radius={RADIUS.xl} />
          ))}
        </View>
      );
    }
    if (channelsQ.isError) {
      return (
        <>
          <View style={styles.content}>{announcementsRow}</View>
          <EmptyState
            icon="cloud-offline-outline"
            tone="error"
            title="Couldn't load chat"
            message="Check your connection and try again."
            action={{ label: 'Try again', onPress: () => channelsQ.refetch() }}
          />
        </>
      );
    }
    return (
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={pulling} onRefresh={pullToRefresh} tintColor={theme.accentText} />
        }
        showsVerticalScrollIndicator={false}
      >
        {announcementsRow}
        {joined.map((channel) => (
          <ChannelRow key={channel.id} channel={channel} onPress={() => openChannel(channel)} />
        ))}

        {requested.length > 0 ? (
          <>
            <Text style={styles.sectionLabel}>Waiting for approval</Text>
            {requested.map((channel) => (
              <ChannelRow key={channel.id} channel={channel} onPress={openBrowse} />
            ))}
          </>
        ) : null}

        <PressableScale
          onPress={openBrowse}
          style={[styles.row, styles.browseRow]}
          accessibilityRole="button"
          accessibilityLabel="Browse channels"
          testID="chat-browse-channels"
        >
          <View style={[styles.rowIcon, { backgroundColor: theme.primaryMuted }]}>
            <Icon name="compass-outline" size={20} color={theme.accentText} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Browse channels</Text>
            <Text style={styles.rowMeta}>
              {browsable > 0 ? `${browsable} more to join` : 'Find channels at your gym'}
            </Text>
          </View>
          <Icon name="chevron-forward" size={20} color={C.textMuted} />
        </PressableScale>
      </ScrollView>
    );
  };

  return (
    <View style={styles.root}>
      <ScreenHeader title="Chat" />
      {renderBody()}
    </View>
  );
}

/** Gym news, styled like a channel. The label stays "Announcements"; the new count is read as its value. */
/** The unread count fits its 22 pt badge (a 17 pt line) up to this scale. */
const UNREAD_MAX_FONT_SCALE = 1.2;

function AnnouncementsRow({ newCount, onPress }: { newCount: number; onPress: () => void }) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C), [C]);
  // At the accessibility sizes the icon and chevron go (the whole row is tappable), so a long word like
  // "Announcements" has the width it needs.
  const largeText = useIsLargeText();
  const newLabel = `${newCount} new`;

  return (
    <PressableScale
      onPress={onPress}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel="Announcements"
      accessibilityValue={newCount > 0 ? { text: newLabel } : undefined}
      testID="chat-announcements-row"
    >
      {largeText ? null : (
        <View style={[styles.rowIcon, { backgroundColor: theme.primaryMuted }]}>
          <Icon name="megaphone-outline" size={20} color={theme.accentText} />
        </View>
      )}
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, newCount > 0 && styles.rowTitleUnread]}>Announcements</Text>
        <Text style={styles.rowMeta} numberOfLines={1} expandAtLargeText>
          {newCount > 0 ? newLabel : 'News from your gym'}
        </Text>
      </View>
      {newCount > 0 ? (
        <View style={[styles.unreadBadge, { backgroundColor: theme.primary }]}>
          <Text style={[styles.unreadText, { color: theme.onPrimary }]} maxFontSizeMultiplier={UNREAD_MAX_FONT_SCALE}>
            {unreadBadgeLabel(newCount)}
          </Text>
        </View>
      ) : null}
      {largeText ? null : <Icon name="chevron-forward" size={20} color={C.textMuted} />}
    </PressableScale>
  );
}

function ChannelRow({ channel, onPress }: { channel: ChannelView; onPress: () => void }) {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C), [C]);
  const largeText = useIsLargeText();
  const pending = !channel.joined;
  const unread = channel.unreadCount;

  const a11yParts = [channel.name, memberCountLabel(channel.memberCount)];
  if (pending) a11yParts.push('requested');
  else if (unread > 0) a11yParts.push(`${unread} unread`);

  return (
    <PressableScale
      onPress={onPress}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={a11yParts.join(', ')}
      testID={`chat-channel-row-${channel.id}`}
    >
      {largeText ? null : (
        <View style={[styles.rowIcon, { backgroundColor: C.background }]}>
          <Icon
            name={channel.isDefault ? 'chatbubbles-outline' : 'chatbubble-outline'}
            size={20}
            color={pending ? C.textMuted : C.text}
          />
        </View>
      )}
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, unread > 0 && styles.rowTitleUnread]} numberOfLines={1} expandAtLargeText>
          {channel.name}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1} expandAtLargeText>
          {memberCountLabel(channel.memberCount)}
        </Text>
      </View>
      {pending ? (
        <View style={styles.pill}>
          <Text style={styles.pillText}>Requested</Text>
        </View>
      ) : unread > 0 ? (
        <View style={[styles.unreadBadge, { backgroundColor: theme.primary }]}>
          <Text style={[styles.unreadText, { color: theme.onPrimary }]} maxFontSizeMultiplier={UNREAD_MAX_FONT_SCALE}>
            {unreadBadgeLabel(unread)}
          </Text>
        </View>
      ) : null}
      {largeText ? null : <Icon name="chevron-forward" size={20} color={C.textMuted} />}
    </PressableScale>
  );
}

function makeStyles(C: ColorPalette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.background },
    content: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.xxl, gap: SPACING.sm },
    sectionLabel: { fontSize: 12, color: C.textMuted, ...FONT.semibold, marginTop: SPACING.sm },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 4,
      minHeight: 64,
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    browseRow: { marginTop: SPACING.sm },
    rowIcon: { width: 40, height: 40, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
    rowText: { flex: 1, minWidth: 0 },
    rowTitle: { color: C.text, fontSize: 15, ...FONT.medium },
    rowTitleUnread: { ...FONT.semibold },
    rowMeta: { color: C.textMuted, fontSize: 12, marginTop: 2 },
    pill: {
      borderRadius: RADIUS.pill,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 2,
    },
    pillText: { color: C.textSecondary, fontSize: 12, ...FONT.medium },
    unreadBadge: {
      minWidth: 22,
      height: 22,
      borderRadius: 11,
      paddingHorizontal: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    unreadText: { fontSize: 12, ...FONT.semibold },
  });
}

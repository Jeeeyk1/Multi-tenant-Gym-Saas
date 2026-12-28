import React, { useCallback, useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Text } from '../../../components/Text';
import { Button, EmptyState, Icon, ScreenHeader, Skeleton, useToast } from '../../../components/ui';
import { memberCountLabel } from '../../../components/chat/channel-labels';
import { MembershipReadOnlyNote } from '../../../components/membership/MembershipReadOnlyNote';
import { useTheme } from '../../../context/ThemeContext';
import { useCancelJoinRequest, useChannels, useJoinChannel } from '../../../hooks/channels';
import { ChannelErrorCode, JoinRequestStatus } from '../../../constants/enums';
import { formatApiError } from '../../../lib/format-error';
import { FONT, RADIUS, SPACING, type ColorPalette } from '../../../constants/theme';
import type { ChannelView } from '../../../types';

const SKELETON_ROWS = 3;

/** Channels the member isn't in: join open ones, ask to join the rest, and see or cancel their requests. */
export default function BrowseChannelsScreen() {
  const router = useRouter();
  const toast = useToast();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C), [C]);
  const channelsQ = useChannels();
  const join = useJoinChannel();
  const cancelRequest = useCancelJoinRequest();

  // Staff may have added a channel since the list was loaded.
  const { refetch } = channelsQ;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const notJoined = (channelsQ.data ?? []).filter((c) => !c.joined);
  const requested = notJoined.filter((c) => c.joinRequest?.status === JoinRequestStatus.PENDING);
  const others = notJoined.filter((c) => c.joinRequest?.status !== JoinRequestStatus.PENDING);

  const handleJoin = (channel: ChannelView) => {
    join.mutate(channel.id, {
      onSuccess: (result) => {
        if (result.joined) {
          router.replace({ pathname: '/(member)/channels/[id]', params: { id: channel.id, name: channel.name } });
          return;
        }
        toast.show('Request sent. Staff will review it.');
      },
      onError: (err) => toast.show(formatApiError(err, 'Could not join. Try again.'), { tone: 'error' }),
    });
  };

  const handleCancel = (channel: ChannelView) => {
    cancelRequest.mutate(channel.id, {
      onSuccess: () => toast.show('Request cancelled'),
      onError: (err) => {
        const e = err as { code?: string };
        // Staff decided it in the meantime; the refreshed list shows the outcome.
        if (e.code === ChannelErrorCode.JOIN_REQUEST_NOT_FOUND) toast.show('That request was already answered.', { tone: 'info' });
        else toast.show(formatApiError(err, 'Could not cancel. Try again.'), { tone: 'error' });
      },
    });
  };

  const renderRow = (channel: ChannelView) => {
    const status = channel.joinRequest?.status;
    const isPending = status === JoinRequestStatus.PENDING;
    const isDeclined = status === JoinRequestStatus.DECLINED;
    const joining = join.isPending && join.variables === channel.id;
    const cancelling = cancelRequest.isPending && cancelRequest.variables === channel.id;

    return (
      <View key={channel.id} style={styles.card} testID={`browse-channel-row-${channel.id}`}>
        <View style={styles.cardHeader}>
          <Text style={styles.name} numberOfLines={1} expandAtLargeText>
            {channel.name}
          </Text>
          <Text style={styles.meta}>{memberCountLabel(channel.memberCount)}</Text>
        </View>
        {channel.description ? <Text style={styles.description}>{channel.description}</Text> : null}
        {channel.requiresApproval ? (
          <View style={styles.noteRow}>
            <Icon name="lock-closed-outline" size={16} color={C.textMuted} />
            <Text style={styles.meta}>Staff approve new members</Text>
          </View>
        ) : null}
        {isPending ? (
          <View style={styles.noteRow}>
            <Icon name="time-outline" size={16} color={C.textSecondary} />
            <Text style={styles.statusText}>Requested. Staff will review it.</Text>
          </View>
        ) : null}
        {isDeclined ? (
          <View style={styles.noteRow}>
            <Icon name="close-circle-outline" size={16} color={C.error} />
            <Text style={[styles.statusText, { color: C.error }]}>Request declined</Text>
          </View>
        ) : null}

        {isPending ? (
          <Button
            label="Cancel request"
            variant="secondary"
            size="compact"
            onPress={() => handleCancel(channel)}
            status={cancelling ? 'loading' : 'idle'}
            testID={`browse-cancel-request-${channel.id}`}
          />
        ) : (
          <Button
            label={channel.requiresApproval ? (isDeclined ? 'Request again' : 'Request to join') : 'Join'}
            variant={channel.requiresApproval ? 'secondary' : 'primary'}
            size="compact"
            onPress={() => handleJoin(channel)}
            status={joining ? 'loading' : 'idle'}
            testID={`browse-join-${channel.id}`}
          />
        )}
      </View>
    );
  };

  const renderBody = () => {
    if (channelsQ.isLoading) {
      return (
        <View style={styles.content}>
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <Skeleton key={i} height={120} radius={RADIUS.xl} />
          ))}
        </View>
      );
    }
    if (channelsQ.isError) {
      return (
        <EmptyState
          icon="cloud-offline-outline"
          tone="error"
          title="Couldn't load channels"
          message="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => channelsQ.refetch() }}
        />
      );
    }
    // Pull to refresh works on the empty state too, so a channel added a moment ago can be found.
    return (
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={channelsQ.isRefetching} onRefresh={() => channelsQ.refetch()} tintColor={theme.accentText} />
        }
        showsVerticalScrollIndicator={false}
      >
        <MembershipReadOnlyNote
          what="Joining channels is"
          still="You can still read the chat."
          testID="membership-read-only-note-browse-channels"
        />
        {notJoined.length === 0 ? (
          <EmptyState
            icon="chatbubbles-outline"
            title="You're in every channel"
            message="New channels your gym adds show up here."
          />
        ) : null}
        {requested.length > 0 ? (
          <>
            <Text style={styles.sectionLabel}>Requested</Text>
            {requested.map(renderRow)}
          </>
        ) : null}
        {others.length > 0 ? (
          <>
            {requested.length > 0 ? <Text style={styles.sectionLabel}>More channels</Text> : null}
            {others.map(renderRow)}
          </>
        ) : null}
      </ScrollView>
    );
  };

  return (
    <View style={styles.root}>
      <ScreenHeader title="Browse channels" onBack={() => router.back()} />
      {renderBody()}
    </View>
  );
}

function makeStyles(C: ColorPalette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.background },
    content: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.xxl, gap: SPACING.sm },
    sectionLabel: { fontSize: 12, color: C.textMuted, ...FONT.semibold, marginTop: SPACING.sm },
    card: {
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    // Wraps, so at the large text sizes the second item drops under the first instead of breaking words.
    cardHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
    name: { flexGrow: 1, flexShrink: 1, color: C.text, fontSize: 15, ...FONT.semibold },
    description: { color: C.textSecondary, fontSize: 13, lineHeight: 19 },
    meta: { color: C.textMuted, fontSize: 12 },
    noteRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
    statusText: { color: C.textSecondary, fontSize: 13, ...FONT.medium },
  });
}

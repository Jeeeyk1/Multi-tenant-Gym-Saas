import { useMemo } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Text } from '../../components/Text';
import { Button, EmptyState, ScreenHeader, Skeleton, useToast } from '../../components/ui';
import { useTheme } from '../../context/ThemeContext';
import { useBlockedUsers, useUnblockUser } from '../../hooks/chat-safety';
import { formatApiError } from '../../lib/format-error';
import { FONT, RADIUS, SPACING, type ColorPalette } from '../../constants/theme';
import type { BlockedUser } from '../../types';

/** People the member blocked in chat, with Unblock. Blocking happens from a message in chat. */
export default function BlockedUsersScreen() {
  const router = useRouter();
  const toast = useToast();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C), [C]);
  const blocksQ = useBlockedUsers();
  const unblock = useUnblockUser();

  const handleUnblock = (person: BlockedUser) => {
    unblock.mutate(person.userId, {
      onSuccess: () => toast.show(`Unblocked ${person.fullName}`),
      onError: (err) => toast.show(formatApiError(err, 'Could not unblock. Try again.'), { tone: 'error' }),
    });
  };

  const renderBody = () => {
    if (blocksQ.isLoading) {
      return (
        <View style={styles.content}>
          <Skeleton height={64} radius={RADIUS.xl} />
          <Skeleton height={64} radius={RADIUS.xl} />
        </View>
      );
    }
    if (blocksQ.isError) {
      return (
        <EmptyState
          icon="cloud-offline-outline"
          tone="error"
          title="Couldn't load blocked people"
          action={{ label: 'Try again', onPress: () => blocksQ.refetch() }}
        />
      );
    }
    return (
      <FlatList
        data={blocksQ.data ?? []}
        keyExtractor={(b) => b.userId}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <Text style={styles.hint}>
            You don&apos;t see messages from people you block. They aren&apos;t told.
          </Text>
        }
        ListEmptyComponent={
          <EmptyState
            icon="people-outline"
            title="No one blocked"
            message="To block someone, press and hold one of their messages in chat."
          />
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Text style={styles.name} numberOfLines={1} expandAtLargeText>
              {item.fullName}
            </Text>
            <Button
              label="Unblock"
              variant="secondary"
              size="compact"
              onPress={() => handleUnblock(item)}
              status={unblock.isPending && unblock.variables === item.userId ? 'loading' : 'idle'}
            />
          </View>
        )}
      />
    );
  };

  return (
    <View style={styles.root}>
      <ScreenHeader title="Blocked people" onBack={() => router.back()} />
      {renderBody()}
    </View>
  );
}

function makeStyles(C: ColorPalette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.background },
    content: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.xxl, gap: SPACING.sm },
    hint: { color: C.textMuted, fontSize: 13, marginBottom: SPACING.xs },
    // Wraps, so at the large text sizes the second item drops under the first instead of breaking words.
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      backgroundColor: C.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    name: { color: C.text, fontSize: 15, ...FONT.medium, flexGrow: 1, flexShrink: 1 },
  });
}

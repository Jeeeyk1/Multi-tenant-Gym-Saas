import React, { useMemo, useState } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, RefreshControl, Modal } from 'react-native';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { AppLoader } from '../../components/AppLoader';
import { ScreenHeader } from '../../components/ui';
import { useAnnouncements, useMarkAnnouncementRead } from '../../hooks/announcements';
import { SPACING, RADIUS, FONT } from '../../constants/theme';
import type { Announcement } from '../../types';

/** When it went live. Announcements published before the API stored publishAt fall back to createdAt. */
function postedAt(item: Announcement): string {
  return item.publishAt ?? item.createdAt;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.max(0, Math.floor(diff / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function AnnouncementsScreen() {
  const { theme } = useTheme();
  const C = theme.colors;
  const router = useRouter();
  const announcementsQ = useAnnouncements();
  const markRead = useMarkAnnouncementRead();
  const [selected, setSelected] = useState<Announcement | null>(null);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: C.background },
        centered: { flex: 1, backgroundColor: C.background, alignItems: 'center', justifyContent: 'center' },
        content: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.xxl },
        sectionLabel: { fontSize: 12, ...FONT.semibold, color: C.textMuted, marginBottom: SPACING.sm, marginTop: SPACING.sm },
        sectionLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: SPACING.sm, marginTop: SPACING.sm },
        chatBanner: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACING.sm,
          backgroundColor: C.card,
          borderRadius: RADIUS.xl,
          padding: SPACING.md,
          marginBottom: SPACING.lg,
          borderWidth: 1,
        },
        chatBannerTitle: { fontSize: 14, ...FONT.semibold, color: C.text },
        chatBannerSub: { fontSize: 12, color: C.textMuted, marginTop: 1 },
        emptyCard: { backgroundColor: C.card, borderRadius: RADIUS.xl, padding: SPACING.lg, alignItems: 'center', borderWidth: 1, borderColor: C.border },
        emptyText: { color: C.textSecondary, fontSize: 14 },
        modal: { flex: 1, backgroundColor: C.background, padding: SPACING.lg },
        modalHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: SPACING.lg, marginBottom: SPACING.sm, gap: SPACING.md },
        modalTitle: { flex: 1, fontSize: 22, ...FONT.bold, color: C.text },
        closeBtn: { padding: SPACING.xs },
        closeText: { fontSize: 18, color: C.textSecondary },
        modalMeta: { fontSize: 12, color: C.textMuted, marginBottom: SPACING.lg },
        modalBody: { flex: 1 },
        modalContent: { fontSize: 15, color: C.text, lineHeight: 24, ...FONT.regular },
      }),
    [C],
  );

  const announcements: Announcement[] = announcementsQ.data ?? [];
  const isLoading = announcementsQ.isLoading;
  const refreshing = announcementsQ.isRefetching;

  const openAnnouncement = (item: Announcement) => {
    setSelected(item);
    if (!item.readAt) {
      markRead.mutate(item.id);
    }
  };

  const header = <ScreenHeader title="Announcements" onBack={() => router.back()} />;

  if (isLoading) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.centered}>
          <AppLoader />
        </View>
      </View>
    );
  }

  const pinned = announcements.filter((a) => a.isPinned);
  const regular = announcements.filter((a) => !a.isPinned);

  return (
    <View style={styles.container}>
      {header}
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => announcementsQ.refetch()} tintColor={theme.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          style={[styles.chatBanner, { borderColor: theme.primary + '40' }]}
          onPress={() => router.push('/(member)/(tabs)/chat')}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Community chat. Talk with your gym community"
        >
          <Ionicons name="chatbubbles" size={20} color={theme.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.chatBannerTitle}>Community chat</Text>
            <Text style={styles.chatBannerSub}>Talk with your gym community</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.textMuted} />
        </TouchableOpacity>

        {announcements.length === 0 && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No announcements yet.</Text>
          </View>
        )}

        {pinned.length > 0 && (
          <>
            <View style={styles.sectionLabelRow}>
              <Ionicons name="pin" size={12} color={C.textMuted} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
              <Text style={[styles.sectionLabel, { marginTop: 0, marginBottom: 0 }]}>Pinned</Text>
            </View>
            {pinned.map((a) => <AnnouncementRow key={a.id} item={a} onPress={openAnnouncement} />)}
          </>
        )}

        {regular.length > 0 && (
          <>
            {pinned.length > 0 && <Text style={styles.sectionLabel}>Latest</Text>}
            {regular.map((a) => <AnnouncementRow key={a.id} item={a} onPress={openAnnouncement} />)}
          </>
        )}
      </ScrollView>

      {/* Detail Modal */}
      <Modal
        visible={selected !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelected(null)}
      >
        {selected && (
          <View style={styles.modal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={2}>{selected.title}</Text>
              <TouchableOpacity
                onPress={() => setSelected(null)}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel="Close"
                testID="announcement-close"
              >
                <Text style={styles.closeText} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.modalMeta}>
              By {selected.createdByUser.fullName} · {timeAgo(postedAt(selected))}
            </Text>
            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.modalContent}>{selected.content}</Text>
            </ScrollView>
          </View>
        )}
      </Modal>
    </View>
  );
}

function AnnouncementRow({ item, onPress }: { item: Announcement; onPress: (a: Announcement) => void }) {
  const { theme } = useTheme();
  const C = theme.colors;
  const isUnread = !item.readAt;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        row: {
          backgroundColor: C.card,
          borderRadius: RADIUS.xl,
          padding: SPACING.md,
          marginBottom: SPACING.sm,
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          borderWidth: 1,
          borderColor: C.border,
          gap: SPACING.sm,
        },
        rowUnread: { borderColor: theme.primary + '66' },
        rowLeft: { flex: 1, flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start' },
        unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: theme.primary, marginTop: 5 },
        rowTitle: { fontSize: 14, color: C.text, ...FONT.regular, marginBottom: 3 },
        rowTitleBold: { ...FONT.semibold },
        rowPreview: { fontSize: 12, color: C.textSecondary, lineHeight: 17 },
        rowTime: { fontSize: 11, color: C.textMuted, flexShrink: 0 },
      }),
    [C, theme.primary],
  );

  return (
    <TouchableOpacity
      style={[styles.row, isUnread && styles.rowUnread]}
      onPress={() => onPress(item)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${isUnread ? 'Unread. ' : ''}${item.title}. ${timeAgo(postedAt(item))}`}
    >
      <View style={styles.rowLeft}>
        {isUnread && <View style={styles.unreadDot} />}
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, isUnread && styles.rowTitleBold]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.rowPreview} numberOfLines={2}>{item.content}</Text>
        </View>
      </View>
      <Text style={styles.rowTime}>{timeAgo(postedAt(item))}</Text>
    </TouchableOpacity>
  );
}

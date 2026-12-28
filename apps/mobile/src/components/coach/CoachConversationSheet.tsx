import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { Text } from '../Text';
import { maxFontScaleFor } from '../../theme/typography';
import { Button, Icon, PressableScale, Sheet } from '../ui';
import type { CoachConversation } from '../../types';

/** Mirrors the API's 60-character title limit, for maxLength only. */
const TITLE_MAX_LENGTH = 60;

interface CoachConversationSheetProps {
  /** The chat whose options are open; null closes the sheet. */
  conversation: CoachConversation | null;
  onClose: () => void;
  onRename: (conversation: CoachConversation, title: string) => void;
  renaming: boolean;
  /** The caller asks for confirmation before deleting. */
  onDelete: (conversation: CoachConversation) => void;
}

/** Rename or delete one coach chat. */
export function CoachConversationSheet({ conversation, onClose, onRename, renaming, onDelete }: CoachConversationSheetProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  const [mode, setMode] = useState<'menu' | 'rename'>('menu');
  const [title, setTitle] = useState('');

  useEffect(() => {
    if (conversation) {
      setMode('menu');
      setTitle(conversation.title);
    }
  }, [conversation]);

  const trimmed = title.trim();

  return (
    <Sheet visible={conversation !== null} onClose={onClose} title={mode === 'rename' ? 'Rename chat' : conversation?.title}>
      {conversation && mode === 'menu' ? (
        <View style={styles.list}>
          <PressableScale
            onPress={() => setMode('rename')}
            style={[styles.option, { backgroundColor: C.background }]}
            accessibilityRole="button"
            accessibilityLabel="Rename chat"
            testID="coach-rename-option"
          >
            <Icon name="create-outline" size={20} color={C.text} />
            <Text style={[styles.optionText, { color: C.text }]}>Rename</Text>
          </PressableScale>
          <PressableScale
            onPress={() => {
              onClose();
              onDelete(conversation);
            }}
            style={[styles.option, { backgroundColor: C.background }]}
            accessibilityRole="button"
            accessibilityLabel="Delete chat"
            testID="coach-delete-option"
          >
            <Icon name="trash-outline" size={20} color={C.error} />
            <Text style={[styles.optionText, { color: C.error }]}>Delete chat</Text>
          </PressableScale>
        </View>
      ) : null}
      {conversation && mode === 'rename' ? (
        <View style={styles.list}>
          <BottomSheetTextInput
            value={title}
            onChangeText={setTitle}
            maxLength={TITLE_MAX_LENGTH}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={() => trimmed && onRename(conversation, trimmed)}
            placeholder="Chat name"
            placeholderTextColor={C.textMuted}
            accessibilityLabel="Chat name"
            testID="coach-rename-input"
            maxFontSizeMultiplier={maxFontScaleFor(INPUT_FONT_SIZE)}
            style={[styles.input, { color: C.text, backgroundColor: C.background, borderColor: C.border }]}
          />
          <Button
            label="Save"
            onPress={() => onRename(conversation, trimmed)}
            disabled={!trimmed || trimmed === conversation.title}
            status={renaming ? 'loading' : 'idle'}
            testID="coach-rename-save"
          />
        </View>
      ) : null}
    </Sheet>
  );
}

const INPUT_FONT_SIZE = 15;

const styles = StyleSheet.create({
  list: { gap: SPACING.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
    minHeight: 52,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.lg,
  },
  optionText: { fontSize: 15, ...FONT.semibold },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACING.md,
    fontSize: INPUT_FONT_SIZE,
    ...FONT.regular,
  },
});

import { Alert } from 'react-native';

/** Asks before deleting a coach chat; deleting removes every message in it. */
export function confirmDeleteChat(title: string, onConfirm: () => void): void {
  Alert.alert(`Delete "${title}"?`, "All its messages are deleted. This can't be undone.", [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onConfirm },
  ]);
}

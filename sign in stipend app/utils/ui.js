// utils/ui.js
// Cross-platform confirmation dialog. React Native Web does not fire the button
// callbacks of Alert.alert(...), so interactive confirms (like logout) silently
// do nothing on the web/PC build. On web we fall back to window.confirm.
import { Platform, Alert } from 'react-native';

// Cross-platform informational alert. React Native Web largely ignores
// Alert.alert, so plain messages (login errors, etc.) never show on the PC
// build. On web we fall back to window.alert.
export function notify(title, message) {
  if (Platform.OS === 'web') {
    const text = message ? `${title}\n\n${message}` : title;
    if (typeof window !== 'undefined' && typeof window.alert === 'function') window.alert(text);
    return;
  }
  Alert.alert(title, message);
}

export function confirmAsync(title, message, confirmLabel = 'OK') {
  if (Platform.OS === 'web') {
    const text = message ? `${title}\n\n${message}` : title;
    const ok = typeof window !== 'undefined' && typeof window.confirm === 'function'
      ? window.confirm(text)
      : true;
    return Promise.resolve(ok);
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}

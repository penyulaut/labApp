import { Alert, Platform, type AlertButton } from 'react-native';

export function showAlert(
  title: string,
  message?: string,
  buttons?: AlertButton[],
): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }

  const text = message ? `${title}\n\n${message}` : title;
  const list = buttons && buttons.length > 0 ? buttons : undefined;

  if (list && list.length > 1) {
    const cancelButton = list.find((button) => button.style === 'cancel');
    const confirmButton =
      list.find((button) => button.style !== 'cancel') ?? list[list.length - 1];
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      const confirmed = window.confirm(text);
      if (confirmed) {
        confirmButton?.onPress?.();
      } else {
        cancelButton?.onPress?.();
      }
      return;
    }
  }

  if (typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(text);
  }
  list?.[0]?.onPress?.();
}

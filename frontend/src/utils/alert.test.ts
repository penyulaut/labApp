import { beforeEach, describe, expect, it, vi } from 'vitest';

import { showAlert } from './alert';

const mockState = vi.hoisted(() => ({
  nativeAlertSpy: vi.fn(),
  platform: 'web' as 'ios' | 'android' | 'web',
}));

vi.mock('react-native', () => ({
  Alert: {
    alert: (...args: unknown[]) => mockState.nativeAlertSpy(...args),
  },
  Platform: {
    get OS() {
      return mockState.platform;
    },
  },
}));

describe('showAlert', () => {
  beforeEach(() => {
    mockState.nativeAlertSpy.mockReset();
    mockState.platform = 'web';
  });

  it('delegates to React Native Alert.alert on native platforms', () => {
    mockState.platform = 'ios';
    const buttons = [{ text: 'OK' }];
    showAlert('Judul', 'Pesan', buttons);
    expect(mockState.nativeAlertSpy).toHaveBeenCalledWith('Judul', 'Pesan', buttons);
  });

  it('uses window.alert for single-action alerts on web', () => {
    const webAlert = vi.fn();
    const onDone = vi.fn();
    vi.stubGlobal('window', { alert: webAlert });

    showAlert('Sukses', 'Data tersimpan.', [{ text: 'Selesai', onPress: onDone }]);

    expect(webAlert).toHaveBeenCalledWith('Sukses\n\nData tersimpan.');
    expect(onDone).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('uses window.confirm for cancel/confirm prompts on web', () => {
    const webConfirm = vi.fn(() => true);
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    vi.stubGlobal('window', { confirm: webConfirm });

    showAlert('Hapus?', 'Data akan dihapus.', [
      { text: 'Batal', style: 'cancel', onPress: onCancel },
      { text: 'Hapus', onPress: onConfirm },
    ]);

    expect(webConfirm).toHaveBeenCalledWith('Hapus?\n\nData akan dihapus.');
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

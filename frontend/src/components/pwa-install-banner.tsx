import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const DISMISS_KEY = 'labinfor.pwaBannerDismissed';

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches)
  );
}

function readInitialDismissed(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return true;
  if (isStandaloneMode()) return true;
  try {
    return window.localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function PwaInstallBanner() {
  const [dismissed, setDismissed] = useState(readInitialDismissed);
  const [iosHint] = useState(() => Platform.OS === 'web' && !isStandaloneMode() && isIosSafari());
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || dismissed) return;

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, [dismissed]);

  if (Platform.OS !== 'web' || dismissed || (!iosHint && !installPrompt)) {
    return null;
  }

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage failures.
    }
  };

  const triggerInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      dismiss();
    }
    setInstallPrompt(null);
  };

  return (
    <View style={styles.banner}>
      <View style={styles.copy}>
        <Text style={styles.title}>Pasang Aplikasi LabInfor</Text>
        <Text style={styles.body}>
          {installPrompt
            ? 'Pasang LabInfor di layar utama untuk akses cepat seperti aplikasi native.'
            : 'Di iPhone Safari: ketuk ikon Bagikan (Share), lalu pilih "Tambahkan ke Layar Utama".'}
        </Text>
        {installPrompt ? (
          <View style={styles.actions}>
            <AppButton compact title="Pasang Aplikasi" onPress={() => void triggerInstall()} />
          </View>
        ) : null}
      </View>
      <Pressable accessibilityLabel="Tutup info pasang aplikasi" onPress={dismiss} style={styles.close}>
        <Text style={styles.closeText}>✕</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 13,
    borderWidth: 1,
    borderColor: '#B7DFD1',
    borderRadius: 14,
    backgroundColor: colors.greenSoft,
  },
  copy: {
    flex: 1,
    gap: 5,
  },
  title: {
    color: colors.greenDark,
    fontSize: 13,
    fontWeight: '800',
  },
  body: {
    color: '#2B5B4E',
    fontSize: 11,
    lineHeight: 16,
  },
  actions: {
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  close: {
    padding: 4,
  },
  closeText: {
    color: colors.greenDark,
    fontSize: 14,
    fontWeight: '700',
  },
});

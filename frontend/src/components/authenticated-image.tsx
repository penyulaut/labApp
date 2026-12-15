import { Image, type ImageContentFit } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type StyleProp,
} from 'react-native';

import { apiFetchBlob, getAccessToken } from '@/api/client';
import { resolveMediaUrl } from '@/api/config';
import { colors } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';

type AuthenticatedImageProps = {
  path: string;
  style?: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
};

type WebMediaState = {
  path: string;
  url: string | null;
  failed: boolean;
};

export function AuthenticatedImage({
  path,
  style,
  contentFit = 'cover',
}: AuthenticatedImageProps) {
  const { accessToken } = useLabAssist();
  const [media, setMedia] = useState<WebMediaState>({ path: '', url: null, failed: false });

  useEffect(() => {
    if (Platform.OS !== 'web' || !path) return;

    let active = true;
    let createdUrl: string | null = null;

    apiFetchBlob(path)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setMedia({ path, url: createdUrl, failed: false });
      })
      .catch(() => {
        if (active) setMedia({ path, url: null, failed: true });
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [accessToken, path]);

  if (Platform.OS !== 'web') {
    const token = getAccessToken() || accessToken;
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
    return (
      <Image
        source={{ uri: resolveMediaUrl(path), headers }}
        style={style}
        contentFit={contentFit}
      />
    );
  }

  const isLoading = Boolean(path) && media.path !== path;
  if (isLoading) {
    return (
      <View style={[styles.placeholder, style]}>
        <ActivityIndicator color={colors.green} />
      </View>
    );
  }

  if (media.failed || !media.url) {
    return (
      <View style={[styles.placeholder, style]}>
        <Text style={styles.errorText}>Foto gagal dimuat.</Text>
      </View>
    );
  }

  return <Image source={{ uri: media.url }} style={style} contentFit={contentFit} />;
}

const styles = StyleSheet.create({
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2F4',
  },
  errorText: {
    color: colors.muted,
    fontSize: 12,
  },
});

import * as ImageManipulator from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

const MAX_UPLOAD_BYTES = 480 * 1024;

const COMPRESSION_STEPS = [
  { width: 1080, compress: 0.72 },
  { width: 840, compress: 0.6 },
  { width: 640, compress: 0.5 },
  { width: 480, compress: 0.45 },
  { width: 360, compress: 0.32 },
  { width: 240, compress: 0.2 },
];

async function getUriByteSize(uri: string): Promise<number> {
  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error('Foto hasil kompresi tidak dapat dibaca.');
    }
    const blob = await response.blob();
    return blob.size;
  }

  const info = new File(uri).info();
  if (!info.exists || typeof info.size !== 'number') {
    throw new Error('Ukuran foto hasil kompresi tidak dapat diperiksa.');
  }
  return info.size;
}

export async function compressPhotoUnderLimit(
  uri: string,
  originalWidth?: number,
): Promise<string> {
  for (const step of COMPRESSION_STEPS) {
    const actions =
      !originalWidth || originalWidth > step.width
        ? [{ resize: { width: step.width } }]
        : [];
    const result = await ImageManipulator.manipulateAsync(uri, actions, {
      compress: step.compress,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    const size = await getUriByteSize(result.uri);
    if (size > 0 && size <= MAX_UPLOAD_BYTES) {
      return result.uri;
    }
  }

  throw new Error('Foto terlalu besar untuk diunggah. Ambil ulang foto dengan pencahayaan cukup.');
}

import { File } from 'expo-file-system';
import { Platform } from 'react-native';

const MAX_UPLOAD_BYTES = 500 * 1024;

export async function appendPhotoToFormData(
  formData: FormData,
  fieldName: string,
  uri: string,
): Promise<void> {
  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error('Foto lokal tidak dapat dibaca untuk diunggah.');
    }
    const photo = await response.blob();
    if (photo.size > MAX_UPLOAD_BYTES) {
      throw new Error('Ukuran foto melebihi 500 KB. Ambil ulang foto.');
    }
    formData.append(fieldName, photo, 'photo.jpg');
    return;
  }

  const photo = new File(uri);
  const info = photo.info();
  if (!info.exists || typeof info.size !== 'number') {
    throw new Error('File foto tidak dapat dibaca. Ambil ulang foto sebelum mengirim.');
  }
  if (info.size > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran foto melebihi 500 KB. Ambil ulang foto.');
  }

  formData.append(fieldName, photo, photo.name || 'photo.jpg');
}

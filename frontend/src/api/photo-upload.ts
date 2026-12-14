import { File } from 'expo-file-system';
import { Platform } from 'react-native';

export async function appendPhotoToFormData(
  formData: FormData,
  fieldName: string,
  uri: string,
): Promise<void> {
  let photoBytes: ArrayBuffer;

  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error('Foto lokal tidak dapat dibaca untuk diunggah.');
    }
    photoBytes = await (await response.blob()).arrayBuffer();
  } else {
    const file = new File(uri);
    if (!file.exists) {
      throw new Error('File foto tidak ditemukan. Ambil ulang foto sebelum mengirim.');
    }
    photoBytes = await file.arrayBuffer();
  }

  const photo = new Blob([photoBytes], { type: 'image/jpeg' });
  formData.append(fieldName, photo, 'photo.jpg');
}

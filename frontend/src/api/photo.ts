import * as ImageManipulator from 'expo-image-manipulator';

const MAX_UPLOAD_BYTES = 480 * 1024;

const COMPRESSION_STEPS = [
  { width: 1080, compress: 0.72 },
  { width: 840, compress: 0.6 },
  { width: 640, compress: 0.5 },
  { width: 480, compress: 0.45 },
];

async function getUriByteSize(uri: string): Promise<number> {
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    return blob.size;
  } catch {
    return 0;
  }
}

export async function compressPhotoUnderLimit(
  uri: string,
  originalWidth?: number,
): Promise<string> {
  let lastUri = uri;

  for (const step of COMPRESSION_STEPS) {
    const actions =
      !originalWidth || originalWidth > step.width
        ? [{ resize: { width: step.width } }]
        : [];
    const result = await ImageManipulator.manipulateAsync(uri, actions, {
      compress: step.compress,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    lastUri = result.uri;

    const size = await getUriByteSize(result.uri);
    if (size > 0 && size <= MAX_UPLOAD_BYTES) {
      return result.uri;
    }
  }

  return lastUri;
}

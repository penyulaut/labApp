import { describe, expect, it, vi } from 'vitest';

import { appendPhotoToFormData } from './photo-upload';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-file-system', () => ({
  File: class MockFile {
    exists = true;

    async arrayBuffer() {
      return new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer;
    }
  },
}));

describe('photo upload FormData', () => {
  it('converts an Android file URI into a multipart-compatible JPEG Blob', async () => {
    const formData = new FormData();

    await appendPhotoToFormData(formData, 'photo', 'file:///cache/capture.jpg');

    const photo = formData.get('photo');
    expect(photo).toBeInstanceOf(Blob);
    expect(photo).toMatchObject({ type: 'image/jpeg', name: 'photo.jpg' });
    expect(Array.from(new Uint8Array(await (photo as Blob).arrayBuffer()))).toEqual([
      0xff, 0xd8, 0xff, 0xd9,
    ]);
  });
});

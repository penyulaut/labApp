import { describe, expect, it, vi } from 'vitest';

import { normalizeBodyInitAsync } from 'expo/src/winter/fetch/RequestUtils';

import { appendPhotoToFormData } from './photo-upload';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-file-system', () => ({
  File: class MockFile extends Blob {
    name: string;

    constructor(uri: string) {
      const oversized = uri.includes('oversized');
      super(
        [oversized ? new Uint8Array(500 * 1024 + 1) : new Uint8Array([0xff, 0xd8, 0xff, 0xd9])],
        { type: 'image/jpeg' },
      );
      this.name = 'capture.jpg';
    }

    info() {
      return { exists: true, size: this.size };
    }
  },
}));

describe('photo upload FormData', () => {
  it('serializes a native photo file as a valid Expo multipart part', async () => {
    const formData = new FormData();

    await appendPhotoToFormData(formData, 'photo', 'file:///cache/capture.jpg');

    const photo = formData.get('photo');
    expect(photo).toBeInstanceOf(Blob);
    expect(photo).toMatchObject({ type: 'image/jpeg', name: 'capture.jpg' });
    const request = await normalizeBodyInitAsync(formData);
    expect(request.overriddenHeaders?.[0]?.[1]).toMatch(/^multipart\/form-data; boundary=/);
    expect(new TextDecoder().decode(request.body ?? new Uint8Array())).toContain(
      'filename="capture.jpg"',
    );
  });

  it('rejects native files that exceed the backend multipart limit', async () => {
    const formData = new FormData();
    await expect(
      appendPhotoToFormData(formData, 'photo', 'file:///cache/oversized.jpg'),
    ).rejects.toThrow('Ukuran foto melebihi 500 KB');
    expect(formData.has('photo')).toBe(false);
  });
});

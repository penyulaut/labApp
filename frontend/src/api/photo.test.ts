import { beforeEach, describe, expect, it, vi } from 'vitest';

import { manipulateAsync } from 'expo-image-manipulator';

import { compressPhotoUnderLimit } from './photo';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-file-system', () => ({
  File: class MockFile {
    constructor(private readonly uri: string) {}

    info() {
      return {
        exists: true,
        size: this.uri.includes('always-oversized') || this.uri.endsWith('-0.72')
          ? 500 * 1024
          : 1000,
      };
    }
  },
}));
vi.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  manipulateAsync: vi.fn(async (uri: string, _actions: unknown[], options: { compress: number }) => ({
    uri: `${uri}-${options.compress}`,
    width: 240,
    height: 240,
  })),
}));

describe('photo compression size limits', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('continues compression until it is safely under the backend size limit', async () => {
    await expect(compressPhotoUnderLimit('file:///capture.jpg', 1600)).resolves.toBe(
      'file:///capture.jpg-0.6',
    );
    expect(manipulateAsync).toHaveBeenCalledTimes(2);
  });

  it('does not return a photo that remains over the limit after all compression steps', async () => {
    await expect(compressPhotoUnderLimit('file:///always-oversized.jpg', 1600)).rejects.toThrow(
      'Foto terlalu besar untuk diunggah',
    );
    expect(manipulateAsync).toHaveBeenCalledTimes(6);
  });
});

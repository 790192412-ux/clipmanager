import { describe, expect, it } from 'vitest';

import getFileExtension from './fileExtension';

describe('getFileExtension', () => {
  it('returns the extension for normal files', () => {
    expect(getFileExtension('clip.mp4')).toBe('mp4');
    expect(getFileExtension('clip.MP4')).toBe('mp4');
    expect(getFileExtension('archive.tar.gz')).toBe('gz');
  });

  it('accepts files whose base name is empty', () => {
    expect(getFileExtension('.mp4')).toBe('mp4');
    expect(getFileExtension('.png')).toBe('png');
  });

  it('rejects files without a real extension', () => {
    expect(getFileExtension('clip')).toBeUndefined();
    expect(getFileExtension('clip.')).toBeUndefined();
    expect(getFileExtension('')).toBeUndefined();
  });
});

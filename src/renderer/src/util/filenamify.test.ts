import { describe, expect, it } from 'vitest';

import filenamify from './filenamify';

describe('filenamify', () => {
  it('keeps chinese punctuation untouched', () => {
    expect(filenamify('1BOSS战-巨锤客万钧（死1）', 'win32')).toBe('1BOSS战-巨锤客万钧（死1）');
    expect(filenamify('45场景-圣母像（装了人偶）', 'win32')).toBe('45场景-圣母像（装了人偶）');
    expect(filenamify('24对话-接取「不灭侠胆」', 'win32')).toBe('24对话-接取「不灭侠胆」');
    expect(filenamify('标题，含。全角！？、等', 'win32')).toBe('标题，含。全角！？、等');
  });

  it('replaces windows-illegal characters with full-width look-alikes', () => {
    expect(filenamify('32记忆-倩倩2/3', 'win32')).toBe('32记忆-倩倩2／3');
    expect(filenamify(String.raw`a:b?c*d"e<f>g|h\i`, 'win32')).toBe('a：b？c＊d＂e＜f＞g｜h＼i');
  });

  it('still cannot escape the output directory', () => {
    expect(filenamify('../逃逸', 'win32')).toBe('..／逃逸');
  });

  it('replaces control characters with an underscore', () => {
    expect(filenamify('a\u0001b\u001Fc', 'win32')).toBe('a_b_c');
    expect(filenamify('a\u0000b', 'linux')).toBe('a_b');
  });

  it('keeps regular ascii names untouched', () => {
    const name = 'Clip_01 - part.2 (final)';
    expect(filenamify(name, 'win32')).toBe(name);
    expect(filenamify('', 'win32')).toBe('');
  });

  it('only forbids : on mac and / on linux', () => {
    expect(filenamify(String.raw`a:b/c\d`, 'darwin')).toBe(String.raw`a：b／c\d`);
    expect(filenamify(String.raw`a:b/c\d`, 'linux')).toBe(String.raw`a:b／c\d`);
  });
});

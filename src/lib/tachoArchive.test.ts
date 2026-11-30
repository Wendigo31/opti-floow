// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { keepUntil, sha256Hex } from './tachoArchive';

describe('archivage des fichiers tachy', () => {
  it('garde un an après la dernière journée du fichier', () => {
    expect(keepUntil('2026-11-20', new Date('2026-11-30T10:00:00Z'))).toBe('2027-11-30');
    expect(keepUntil('2027-01-15', new Date('2026-11-30T10:00:00Z'))).toBe('2028-01-15');
    expect(keepUntil(null, new Date('2026-11-30T10:00:00Z'))).toBe('2027-11-30');
  });
  it('empreinte du fichier', async () => {
    expect(await sha256Hex(new TextEncoder().encode('abc').buffer as ArrayBuffer)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

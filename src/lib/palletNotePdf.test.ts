import { describe, expect, it } from 'vitest';
import { buildPalletNotePdf, nextPalletNoteNumber, noteText, parseNoteText } from './palletNotePdf';

describe('bon de palettes', () => {
  it('numérote par année', () => {
    expect(nextPalletNoteNumber([null, 'Bon BP-2026-0007 · Conducteur : A', 'Bon BP-2025-0042'], '2026-12-04')).toBe('BP-2026-0008');
    expect(nextPalletNoteNumber([], '2027-01-02')).toBe('BP-2027-0001');
  });
  it('range et relit conducteur, véhicule et observations', () => {
    const n = noteText('BP-2026-0001', 'Marc Dupuy', 'AB-123-CD', '2 palettes abîmées');
    expect(parseNoteText(n)).toEqual({ number: 'BP-2026-0001', driver: 'Marc Dupuy', vehicle: 'AB-123-CD', obs: '2 palettes abîmées' });
    expect(parseNoteText('remarque libre').number).toBeNull();
  });
  it('produit un PDF d\'une page', () => {
    const pdf = buildPalletNotePdf({
      number: 'BP-2026-0001', date: '2026-12-04', company: { name: 'Démo Transports Garonne', address: '1 rue du Port, 31000 Toulouse' },
      client: 'Agri Garonne Coopérative', site: 'Quai 3', driver: 'Marc Dupuy', vehicle: 'AB-123-CD', reference: 'AFF-0042',
      lines: [{ type: 'EUR', given: 12, returned: 8 }, { type: 'Demi-palette', given: 0, returned: 2 }], note: 'Deux palettes abîmées',
    });
    expect(pdf.getNumberOfPages()).toBe(1);
  });
});

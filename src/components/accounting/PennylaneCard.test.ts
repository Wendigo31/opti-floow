import { describe, expect, it } from 'vitest';
import { invoiceFiles } from './PennylaneCard';

describe('Pennylane : documents envoyés', () => {
  it('ne garde que les factures et avoirs PDF du dossier', () => {
    const files = [
      { name: 'factures/F-2026-001.pdf', data: new Uint8Array([1]) },
      { name: 'avoirs/A-2026-001.pdf', data: new Uint8Array([1]) },
      { name: 'factures/recapitulatif-factures-2026-11.csv', data: 'x' },
      { name: 'paie/bulletin.pdf', data: new Uint8Array([1]) },
      { name: 'FEC.txt', data: 'x' },
    ];
    expect(invoiceFiles(files).map((f) => f.name)).toEqual(['factures/F-2026-001.pdf', 'avoirs/A-2026-001.pdf']);
  });
});

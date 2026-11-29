// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { appIdFromName, consumeHandoff, handoffUrl, listOtherApps } from './handoff';

const res = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 400, json: async () => body }) as unknown as Response;

describe('compte unique : passage entre logiciels', () => {
  it('reconnaît le logiciel à son nom', () => {
    expect(appIdFromName('OptiFret Commissionnaire')).toBe('optifret');
    expect(appIdFromName('OptiFlow')).toBe('optiflow');
    expect(appIdFromName('OptiXpress')).toBe('optixpress');
    expect(appIdFromName('Autre')).toBeNull();
  });

  it('liste les autres logiciels et refuse une adresse non https', async () => {
    const f = vi.fn().mockResolvedValueOnce(res({ apps: [{ app: 'optiflow', name: 'OptiFlow' }] }))
      .mockResolvedValueOnce(res({ url: 'http://opti-flow.app/?handoff=x' }));
    expect(await listOtherApps('optifret', 't', f)).toEqual([{ app: 'optiflow', name: 'OptiFlow' }]);
    await expect(handoffUrl('optifret', 'optiflow', 't', f)).rejects.toThrow('invalide');
  });

  it('échange le code de l\'adresse contre une session et le retire de l\'adresse', async () => {
    const code = 'a'.repeat(64);
    window.history.replaceState(null, '', `/accueil?x=1&handoff=${code}`);
    const supabase = {
      functions: { invoke: vi.fn().mockResolvedValue({ data: { token_hash: 'h' }, error: null }) },
      auth: { verifyOtp: vi.fn().mockResolvedValue({ error: null }) },
    };
    expect(await consumeHandoff(supabase as never)).toBe(true);
    expect(supabase.functions.invoke).toHaveBeenCalledWith('handoff', { body: { code } });
    expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({ type: 'magiclink', token_hash: 'h' });
    expect(window.location.search).toBe('?x=1');
  });

  it('ignore une adresse sans code ou un code mal formé', async () => {
    window.history.replaceState(null, '', '/?handoff=abc');
    const supabase = { functions: { invoke: vi.fn() }, auth: { verifyOtp: vi.fn() } };
    expect(await consumeHandoff(supabase as never)).toBe(false);
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });
});

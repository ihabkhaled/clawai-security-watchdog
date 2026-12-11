import { describe, expect, it, vi } from 'vitest';

import { MongoResponseSettingsStore } from '../mongo-response-stores';

vi.mock('../../shared/mongo-client', () => ({
  getDatabase: async () => ({ collection: () => ({ findOne: async () => null }) }),
}));

describe('auto-block default', () => {
  it('is off until an admin turns it on', async () => {
    await expect(new MongoResponseSettingsStore().get()).resolves.toMatchObject({
      enabled: false,
    });
  });
});

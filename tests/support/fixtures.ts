import { test as base, expect } from '@playwright/test';
import { RegistryPage } from '../pages/registry-page';
import type { CaseRecord } from './case-data';
import { CasesApi } from './cases-api';

interface Fixtures {
  /** API client that removes every case the test created once the test ends. */
  casesApi: CasesApi;
  /** The registry screen, already opened and loaded. */
  registryPage: RegistryPage;
  /** A valid case created through the API before the test starts. */
  seededCase: CaseRecord;
}

export const test = base.extend<Fixtures>({
  casesApi: async ({ request }, use) => {
    const api = new CasesApi(request);
    await use(api);
    await api.cleanup();
  },

  registryPage: async ({ page }, use) => {
    const registryPage = new RegistryPage(page);
    await registryPage.goto();
    await use(registryPage);
  },

  seededCase: async ({ casesApi }, use) => {
    await use(await casesApi.create());
  },
});

export { expect };

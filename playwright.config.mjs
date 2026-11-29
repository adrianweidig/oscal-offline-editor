import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/ui', timeout: 60000, fullyParallel: false, workers: 1,
  reporter: [['list'], ['json', { outputFile: 'output/playwright/results.json' }]],
  use: { headless: true, acceptDownloads: true, viewport: { width: 1440, height: 1000 }, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }, { name: 'firefox', use: { browserName: 'firefox' } }],
});

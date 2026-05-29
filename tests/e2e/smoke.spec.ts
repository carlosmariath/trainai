import { test, expect, _electron as electron } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const projectRoot = path.join(__dirname, '../..');
const mainEntry = path.join(projectRoot, 'dist/main/index.js');

test.beforeAll(() => {
  if (!fs.existsSync(mainEntry)) {
    throw new Error(
      `Built output not found at ${mainEntry}. Run "npm run build:e2e" or "vite build" first.`,
    );
  }
});

test('app boots and sidebar renders', async () => {
  const app = await electron.launch({
    args: [projectRoot],
    env: { ...process.env, NODE_ENV: 'test' },
  });

  try {
    const win = await app.firstWindow();
    // Wait for the renderer to fully load
    await win.waitForLoadState('domcontentloaded');

    await expect(win.getByText('TrainAI')).toBeVisible({ timeout: 15_000 });
    // Check nav links in the sidebar using exact role+name matching to avoid strict-mode
    // violations when the same word appears in headings or content.
    await expect(win.getByRole('link', { name: 'Cases', exact: true })).toBeVisible({ timeout: 5_000 });
    await expect(win.getByRole('link', { name: 'Agents', exact: true })).toBeVisible({ timeout: 5_000 });
    await expect(win.getByRole('link', { name: 'Runs', exact: true })).toBeVisible({ timeout: 5_000 });
  } finally {
    await app.close();
  }
});

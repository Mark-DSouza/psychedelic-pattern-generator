import { defineConfig, devices } from '@playwright/test';

// Browser tests run against the production build (vite preview), in Chromium with SwiftShader,
// a software WebGL renderer, so pictures come out the same on any machine without a GPU.
// CI is the reference machine for the visual baselines; see tests/README.md.
const PORT = 4173;

export default defineConfig({
  testDir: 'tests',
  testMatch: ['e2e/**/*.spec.ts', 'visual/**/*.spec.ts'],
  fullyParallel: false,
  workers: 1,                       // SwiftShader uses every CPU core; parallel pages slow each other
  forbidOnly: !!process.env.CI,
  // On CI a failed test runs once more, so the report shows whether it is flaky, but a test that
  // only passes on its retry still fails the job.
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: !!process.env.CI,
  timeout: 60_000,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list']],
  snapshotPathTemplate: '{testDir}/visual/__screenshots__/{arg}{ext}',
  expect: {
    // Pattern stills: a pixel counts as changed past about 4 levels of brightness, and up to 0.2% of
    // pixels (200 of a 400x250 still) may change. SwiftShader has given identical pixels on every
    // machine tried so far, so this only leaves room for rare rounding. A one-pixel seam along both
    // mirror lines changes about 0.65%, and a 6 degree palette hue shift about 16%, so both fail.
    // Interface screenshots allow a little more per pixel for text antialiasing.
    toMatchSnapshot: { threshold: 0.02, maxDiffPixelRatio: 0.002 },
    toHaveScreenshot: { threshold: 0.1, maxDiffPixelRatio: 0.01, animations: 'disabled', caret: 'hide' },
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices['Desktop Chrome'],
    viewport: { width: 640, height: 400 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
    trace: 'retain-on-failure',
    launchOptions: {
      // Optional: a local Chromium for machines where Playwright cannot download its own.
      executablePath: process.env.PW_CHROMIUM_PATH || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--font-render-hinting=none'],
    },
  },
  projects: [
    { name: 'e2e', testMatch: 'e2e/**/*.spec.ts' },
    { name: 'visual', testMatch: 'visual/**/*.spec.ts' },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});

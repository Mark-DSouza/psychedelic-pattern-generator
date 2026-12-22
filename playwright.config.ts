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
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list']],
  snapshotPathTemplate: '{testDir}/visual/__screenshots__/{arg}{ext}',
  expect: {
    // Pattern stills: a pixel counts as changed past about 4 levels of brightness, and up to 1% of
    // pixels may change (SwiftShader can round differently on another CPU). Shifting one palette's
    // hue range by 6 degrees changes about 16% of pixels, so real changes fail clearly.
    // Interface screenshots allow a little more per pixel for text antialiasing.
    toMatchSnapshot: { threshold: 0.02, maxDiffPixelRatio: 0.01 },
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

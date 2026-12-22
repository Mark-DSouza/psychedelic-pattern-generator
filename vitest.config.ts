import { defineConfig } from 'vitest/config';

// Unit tests run in Node. Functional tests run the real main.ts in jsdom with the WebGL renderer
// replaced by a stand-in, so they check the controls without a GPU. Browser tests use Playwright.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/functional/**/*.test.ts'],
    restoreMocks: true,
  },
});

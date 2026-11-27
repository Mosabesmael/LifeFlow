import { defineConfig, devices } from '@playwright/test'

const expo = process.env.LIFEFLOW_E2E_EXPO === '1'
const edge = process.env.LIFEFLOW_E2E_EDGE === '1'
const release = process.env.LIFEFLOW_E2E_RELEASE === '1'
const reuseExistingServer = !process.env.CI

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  timeout: 90_000,
  reporter: 'list',
  use: { trace: 'retain-on-failure', channel: edge ? 'msedge' : undefined },
  projects: [
    { name: 'web', testMatch: 'web.spec.ts', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5173' } },
    ...(expo ? [{ name: 'expo-web', testMatch: 'expo.spec.ts',
      use: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' as const, baseURL: 'http://localhost:8081' } }] : [])
  ],
  webServer: [
    { command: release ? 'npm run build && npm run preview' : 'npm run dev', url: 'http://localhost:5173',
      reuseExistingServer, timeout: 120_000 },
    ...(expo ? [{ command: 'npx expo start --web --localhost --port 8081', cwd: '../mobile',
      url: 'http://localhost:8081', reuseExistingServer, timeout: 180_000,
      env: { CI: '1', EXPO_OFFLINE: '1', EXPO_PUBLIC_API_URL: 'http://localhost:5080' } }] : [])
  ]
})

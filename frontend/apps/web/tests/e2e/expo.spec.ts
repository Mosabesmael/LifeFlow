import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { findVerificationLink } from './mailbox'

test('uses Expo screens to capture and open a task through the live API', async ({ page, request }) => {
  const email = `expo-${randomUUID()}@example.com`
  const password = 'This is a local test passphrase'
  const api = 'http://localhost:5080/api/v1'
  const response = await request.post(`${api}/auth/register`, {
    data: { email, password, displayName: 'Expo Test', language: 'en', timeZone: 'UTC' }
  })
  expect(response.status()).toBe(202)
  const link = new URL(await findVerificationLink(email))
  expect((await request.post(`${api}/auth/confirm-email`, { data: { email, code: link.searchParams.get('code') } })).status()).toBe(204)

  await page.goto('/')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await page.getByRole('button', { name: 'Quick add', exact: true }).click()
  await page.getByLabel('Task title').fill('Plan tomorrow')
  await page.getByRole('button', { name: 'Add task', exact: true }).last().click()
  await page.getByRole('button', { name: 'Inbox', exact: true }).click()
  await expect(page.getByText('Plan tomorrow', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  await page.getByRole('button', { name: 'New event', exact: true }).click()
  await page.getByLabel('Event title', { exact: true }).fill('Native route planning')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: /Native route planning/ })).toBeVisible()
})

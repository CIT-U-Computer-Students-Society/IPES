import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '../fixtures/test';

test('S10 keyboard-accessible sign in and automated accessibility scan @expanded', async ({ page, fixture, evidence }) => {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: false }).focus();
  await page.keyboard.type(fixture.users.member.email);
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  await evidence('login-accessibility', { violations: scan.violations.map(item => ({ id: item.id, impact: item.impact })) });
  expect(scan.violations).toEqual([]);
});

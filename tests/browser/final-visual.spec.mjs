import { expect, test } from '@playwright/test';

async function expectLandmarkCue(main) {
  await expect(main).toBeFocused();
  await expect(main).toHaveCSS('outline-style', 'none');
  await expect.poll(() => main.evaluate((element) => {
    const cue = getComputedStyle(element, '::before');
    return [element.matches(':focus-visible'), cue.borderBlockStartStyle, cue.borderBlockStartWidth];
  })).toEqual([true, 'solid', '3px']);
}

test('a keyboard product visit lands on a compact cue and keeps control focus visible', async ({ page }) => {
  await page.goto('/search?q=neon&platform=steam');
  const product = page.getByRole('link', { name: /Neon Divide/ });
  await product.focus();
  await product.press('Enter');
  await expect(page.getByRole('heading', { name: /Neon Divide/, level: 1 })).toBeVisible();
  await expectLandmarkCue(page.getByRole('main'));

  const back = page.getByRole('link', { name: 'Back to catalog' });
  await page.keyboard.press('Tab');
  await expect(back).toBeFocused();
  await expect(back).toHaveCSS('outline-style', 'solid');

  const alternative = page.getByRole('radio', { name: /Moonbase Keys/ });
  await page.getByRole('radio', { name: /Afterglow Games/ }).press('ArrowDown');
  await expect(alternative).toBeChecked();
  await expect(alternative).toBeFocused();
  await expect(page.getByRole('complementary', { name: 'Selected offer' })).toContainText('Moonbase Keys');

  await back.press('Enter');
  await expect(product).toBeFocused();
  await expect(page).toHaveURL(/\/search\?q=neon&platform=steam$/);
});

test('skip to content uses the landmark cue and resume enters the content tab order', async ({ page }) => {
  await page.goto('/product/dusk-harbor');
  await expect(page.getByRole('heading', { name: /Dusk Harbor/, level: 1 })).toBeVisible();

  const skip = page.getByRole('link', { name: 'Skip to content' });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expectLandmarkCue(page.getByRole('main'));
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Back to catalog' })).toBeFocused();
});

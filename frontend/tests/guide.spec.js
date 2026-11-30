import { test, expect } from '@playwright/test'
import { acceptConsent } from './helpers.js'

test('ilk açılışta nasıl kullanılır rehberi gösterilir, atlanır ve başlıktan yeniden açılır', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('ortak-guide-test', '1'))
  await acceptConsent(page)
  await page.goto('/')
  const guide = page.getByRole('dialog', { name: 'Nerede, ne yapacaksınız?' })
  await expect(guide).toBeVisible()
  await expect(page.getByText('Nasıl kullanılır? · 1/4')).toBeVisible()
  await page.getByRole('button', { name: 'İleri' }).click()
  await expect(page.getByRole('dialog', { name: 'Kimler geliyor?' })).toBeVisible()
  await page.getByRole('button', { name: 'Geri' }).click()
  await expect(guide).toBeVisible()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'İleri' }).click()
  await expect(page.getByRole('dialog', { name: 'Herkese uygun yeri görün' })).toBeVisible()
  await page.getByRole('button', { name: 'Başlayalım' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Seen once: not shown again after a reload.
  await page.reload()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Reopened from the header; Escape closes it.
  await page.getByRole('button', { name: 'Nasıl kullanılır?' }).first().click()
  await expect(page.getByRole('dialog', { name: 'Nerede, ne yapacaksınız?' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('rehber Atla ile kapanır ve sonuç alanı boşken ne yapılacağını söyler', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('ortak-guide-test', '1'))
  await acceptConsent(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Atla' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Öneriler burada görünecek')).toBeVisible()
})

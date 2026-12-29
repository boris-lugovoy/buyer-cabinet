import { test as base, expect, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import reference from '../src/data/invoice-reference.json' with { type: 'json' }
import positions from './positions.json' with { type: 'json' }
import { readFile } from 'node:fs/promises'

const test = base.extend<{ checkPage: void }>({
  checkPage: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })
      page.on('response', (response) => {
        if (response.status() >= 400) errors.push(response.url())
      })
      page.on('requestfailed', (request) => {
        if (
          request.resourceType() !== 'document' ||
          request.failure()?.errorText !== 'net::ERR_ABORTED'
        )
          errors.push(request.url() + ' ' + request.failure()?.errorText)
      })
      await page.goto('./')
      await expect(page.getByRole('heading', { name: 'Заявка №853933' })).toBeVisible()
      await use()
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})

async function checkTotal(page: Page) {
  const price = page.getByText('131 786 ₽', { exact: true })
  await expect(
    page
      .getByRole('region', { name: 'Стоимость и оплата' })
      .getByText('131 786 ₽', { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Состав заявки' }).getByText('131 786 ₽', { exact: true }),
  ).toBeVisible()
  await expect(price).toHaveCount(2)
}

test('Сверка каждой строки с учебным CSV', async ({ page }) => {
  const rows = page.locator('tbody tr')
  await expect(rows).toHaveCount(10)
  expect(positions).toHaveLength(10)
  for (const item of positions) {
    const row = rows.filter({ has: page.getByText(item.id, { exact: true }) })
    await expect(row).toHaveCount(1)
    const product = row.locator('th')
    if (item.supplier) {
      await expect(product.locator('strong')).toHaveText(item.supplier)
      await expect(product.locator('div')).toHaveText('В заявке: ' + item.client)
      await expect(product.locator('small')).toHaveText('Арт. ' + item.sku)
    } else {
      await expect(product.locator('strong')).toHaveText(item.client)
      await expect(product.locator('span')).toHaveText('Ожидает подбора')
      await expect(product.locator('div, small')).toHaveCount(0)
      await expect(row).not.toContainText('₽')
    }
    await expect(row.locator('td')).toHaveText([
      item.id,
      item.quantity,
      item.price,
      item.amount,
      item.eta,
    ])
    for (const cell of await row.locator('td, th strong, th div, th small').all())
      await expect(cell).toBeVisible()
  }
})

test('Исходная заявка, реквизиты и обновление страницы', async ({ page }, info) => {
  await expect(page.getByText('9 из 10')).toBeVisible()
  await checkTotal(page)
  await expect(page.locator('tbody tr')).toHaveCount(10)
  const first = page.locator('tbody tr').first()
  await expect(first).toContainText('Sinikon')
  await expect(first).toContainText('В заявке: Труба НПВХ')
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'test-results/' + info.project.name + '.png', fullPage: true })
  await page.getByRole('button', { name: /Реквизиты/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('dt')).toHaveText(['Организация', 'ИНН', 'КПП', 'Адрес', 'Эл. почта'])
  await expect(dialog.locator('dd')).toHaveText([
    'ООО Учебный покупатель',
    '0000000000',
    '000000000',
    'Учебный адрес, дом 0',
    'buyer@example.com',
  ])
  await expect(dialog.locator('p')).toHaveText(
    'Вымышленные учебные реквизиты. Не для реальных платежей.',
  )
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await page.reload()
  await expect(page.getByText('Подбираем товары')).toBeVisible()
})

test('Скачивание исходного PDF', async ({ page }) => {
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: /Скачать счёт/ }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('invoice-demo.pdf')
  const digest = createHash('sha256')
    .update(await readFile(await file.path()))
    .digest('hex')
  expect(digest).toBe(reference.pdfSha256)
})

test('Фильтр и поиск не меняют сумму', async ({ page }) => {
  await page.getByRole('button', { name: /Ожидают подбора/ }).click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody')).toContainText('Тройник DN160/110')
  await expect(page.locator('tbody')).not.toContainText('₽')
  await checkTotal(page)
  await page.getByRole('searchbox').fill('DEMO-008')
  await checkTotal(page)
  await page.getByText('Сбросить фильтры').click()
  await page.getByRole('button', { name: /Подобрано/ }).click()
  await expect(page.locator('tbody tr')).toHaveCount(9)
  await checkTotal(page)
  await page.getByRole('searchbox').fill('demo-008')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody')).toContainText('48 700 ₽')
  await checkTotal(page)
})

test('Согласование и оплата независимы', async ({ page }) => {
  const scenario = page.getByRole('combobox')
  await scenario.selectOption('review')
  await expect(page.getByText(/синтетические данные/)).toBeVisible()
  await expect(page.getByRole('link')).toHaveCount(0)
  await expect(page.locator('[aria-current=step]')).toContainText('Согласование')
  await expect(page.getByText('Счёт не выставлен')).toBeVisible()
  await page.getByRole('button', { name: 'Согласовать предложение' }).press('Enter')
  await expect(page.getByText('Предложение согласовано')).toBeFocused()
  await expect(page.locator('[aria-current=step]')).toContainText('Ждём счёт')
  await expect(page.getByText('Согласование')).not.toHaveAttribute('aria-current')
  await expect(page.getByRole('link')).toHaveCount(0)
  await expect(page.getByText('Предложение согласовано')).toBeVisible()
  await expect(page.getByText('Счёт не выставлен')).toBeVisible()
  await scenario.selectOption('preparing')
  await expect(page.getByText('Оплачено', { exact: true })).toBeVisible()
  await page.reload()
  await expect(scenario).toHaveValue('original')
})

test('Нет горизонтального переполнения', async ({ page }) => {
  for (const width of [320, 375, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => document.fonts.ready)
    if (width <= 760) {
      const cell = page.locator('tbody td[data-label="Отгрузка"]').first()
      expect(await cell.evaluate((el) => el.clientWidth)).toBeGreaterThan(width * 0.75)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
  }
})

test('Управление с клавиатуры и возврат фокуса', async ({ page }) => {
  await page.keyboard.press('Tab')
  await expect(page.getByRole('combobox')).toBeFocused()
  await page.keyboard.press('Tab')
  const payer = page.getByRole('button', { name: /Реквизиты/ })
  await expect(payer).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Закрыть' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(payer).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: /Скачать счёт/ })).toBeFocused()
})

test('У синтетических сценариев нет ссылки на исходный счёт', async ({ page }) => {
  for (const [name, stage] of Object.entries({
    received: 'Получена',
    matching: 'Подбор',
    review: 'Согласование',
    preparing: 'Подготовка',
    shipped: 'Отгружена',
  })) {
    await page.getByRole('combobox').selectOption(name)
    await expect(page.getByText(/синтетические данные/)).toBeVisible()
    await expect(page.getByRole('link')).toHaveCount(0)
    await expect(page.locator('[aria-current=step]')).toContainText(stage)
  }
})

test('Длинный сценарий и этапы помещаются на узком экране', async ({ page }) => {
  const select = page.getByRole('combobox')
  await select.selectOption('review')
  for (const width of [320, 359, 360, 375, 390, 530, 768]) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => document.fonts.ready)
    const fits = await select.evaluate((element: HTMLSelectElement) => {
      const css = getComputedStyle(element)
      const context = document.createElement('canvas').getContext('2d')!
      context.font = css.font
      const available =
        element.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
      return context.measureText(element.selectedOptions[0]!.textContent).width <= available
    })
    expect(fits, 'Переключатель при ширине ' + width).toBe(true)
    await expect(page.getByRole('button', { name: 'Согласовать предложение' })).toBeVisible()
    await page.getByRole('button', { name: 'Согласовать предложение' }).click()
    const overflowing = await page
      .locator('section, ol, header, button')
      .evaluateAll((elements) =>
        elements.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.tagName),
      )
    expect(overflowing, 'Переполнение при ширине ' + width).toEqual([])
    await select.selectOption('original')
    await select.selectOption('review')
  }
})

test('Tab проходит фильтры и поиск в визуальном порядке', async ({ page }) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.getByRole('link').focus()
    const controls = [
      ...(await page.getByRole('group').getByRole('button').all()),
      page.getByRole('searchbox'),
    ]
    let previous = { x: 0, y: 0 }
    for (const control of controls) {
      await page.keyboard.press('Tab')
      await expect(control).toBeFocused()
      const current = await control.evaluate((el) => {
        const box = el.getBoundingClientRect()
        return { x: box.x, y: box.y + scrollY + box.height / 2 }
      })
      expect(
        current.y > previous.y + 3 ||
          (Math.abs(current.y - previous.y) <= 3 && current.x > previous.x),
      ).toBe(true)
      previous = current
    }
  }
})

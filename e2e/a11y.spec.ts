import { expect, test } from '@playwright/test'

/** Keyboard walk: toolbar → canvas → layers → properties, focus ring visible. */
test('tab order reaches every region with a visible focus ring', async ({ page }) => {
  await page.goto('/')
  // Draw something so the panels have content.
  const canvas = page.getByRole('application', { name: '画布' })
  const box = (await canvas.boundingBox())!
  await page.getByRole('button', { name: '矩形' }).click()
  await page.mouse.move(box.x + 60, box.y + 60)
  await page.mouse.down()
  await page.mouse.move(box.x + 160, box.y + 140, { steps: 5 })
  await page.mouse.up()

  const seen: string[] = []
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      // BODY means focus wrapped past the last control; not a control itself.
      if (!el || el === document.body) return null
      const style = getComputedStyle(el)
      return {
        label: el.getAttribute('aria-label') ?? el.textContent?.slice(0, 12) ?? el.tagName,
        region: el.closest('[data-testid="toolbar"]')
          ? 'toolbar'
          : el.closest('[role="tree"]')
            ? 'layers'
            : el.closest('.properties-panel')
              ? 'properties'
              : el.closest('.topbar')
                ? 'topbar'
                : 'other',
        outlineWidth: style.outlineWidth,
        outlineStyle: style.outlineStyle,
      }
    })
    if (info) seen.push(`${info.region}:${info.label}:${info.outlineStyle}`)
  }
  const regions = new Set(seen.map((s) => s.split(':')[0]))
  expect(regions.has('toolbar')).toBe(true)
  expect(regions.has('layers')).toBe(true)
  expect(regions.has('properties')).toBe(true)
  // Every focused control shows a solid outline (the focus ring).
  for (const entry of seen) {
    expect(entry.endsWith(':solid')).toBe(true)
  }
})

test('reduced motion disables transitions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 900, height: 800 })
  await page.goto('/')
  const duration = await page.evaluate(() => {
    const el = document.querySelector('.app-sidebar') as HTMLElement
    return getComputedStyle(el).transitionDuration
  })
  // The global reduce rule forces ~0s on everything.
  expect(parseFloat(duration)).toBeLessThan(0.01)
})

test('tablet drawer opens and closes', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 })
  await page.goto('/')
  // Draw and select a shape so the properties panel has fields.
  const canvas = page.getByRole('application', { name: '画布' })
  const box = (await canvas.boundingBox())!
  await page.getByRole('button', { name: '矩形' }).click()
  await page.mouse.move(box.x + 60, box.y + 60)
  await page.mouse.down()
  await page.mouse.move(box.x + 160, box.y + 140, { steps: 5 })
  await page.mouse.up()
  const toggle = page.getByRole('button', { name: '展开面板' })
  await expect(toggle).toBeVisible()
  await toggle.click()
  await expect(page.getByRole('button', { name: '收起面板' })).toBeVisible()
  // The properties panel is reachable inside the open drawer.
  await expect(page.getByLabel('填充颜色', { exact: true })).toBeVisible()
})

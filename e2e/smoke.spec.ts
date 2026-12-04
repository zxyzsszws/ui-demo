import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test('draw select recolor export', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '矩形' }).click()
  const canvas = page.getByRole('application', { name: '画布' })
  const box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x + 300, box.y + 250, { steps: 8 })
  await page.mouse.up()
  await page.getByRole('button', { name: '选择' }).click()
  await page.mouse.click(box.x + 200, box.y + 175)
  const fill = page.getByLabel('填充颜色', { exact: true })
  await fill.fill('#FF0000')
  await fill.press('Enter')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出' }).click()
  await page.getByRole('menuitem', { name: '导出 SVG' }).click()
  const file = await (await download).path()
  const svg = fs.readFileSync(file!, 'utf8')
  expect(svg).toContain('<rect')
  expect(svg).toContain('#FF0000')
})

test('undo redo and zoom controls', async ({ page }) => {
  await page.goto('/')
  const canvas = page.getByRole('application', { name: '画布' })
  const box = (await canvas.boundingBox())!
  // Draw a rect by dragging with the rect tool.
  await page.getByRole('button', { name: '矩形' }).click()
  await page.mouse.move(box.x + 50, box.y + 50)
  await page.mouse.down()
  await page.mouse.move(box.x + 150, box.y + 120, { steps: 5 })
  await page.mouse.up()
  await expect(page.locator('[data-node-id]')).toHaveCount(1)
  // Undo removes it, redo brings it back.
  await page.getByRole('button', { name: '撤销' }).click()
  await expect(page.locator('[data-node-id]')).toHaveCount(0)
  await page.getByRole('button', { name: '重做' }).click()
  await expect(page.locator('[data-node-id]')).toHaveCount(1)
  // Zoom display reacts to the zoom buttons.
  await expect(page.getByTestId('zoom-display')).toHaveText('100%')
  await page.getByRole('button', { name: '放大' }).click()
  await expect(page.getByTestId('zoom-display')).not.toHaveText('100%')
})

test('keyboard shortcuts draw and delete', async ({ page }) => {
  await page.goto('/')
  const canvas = page.getByRole('application', { name: '画布' })
  const box = (await canvas.boundingBox())!
  await page.keyboard.press('r')
  await page.mouse.move(box.x + 80, box.y + 80)
  await page.mouse.down()
  await page.mouse.move(box.x + 180, box.y + 160, { steps: 5 })
  await page.mouse.up()
  await expect(page.locator('[data-node-id]')).toHaveCount(1)
  // The new shape is selected; Delete removes it.
  await page.keyboard.press('Delete')
  await expect(page.locator('[data-node-id]')).toHaveCount(0)
})

test('layers panel lists and renames', async ({ page }) => {
  await page.goto('/')
  const canvas = page.getByRole('application', { name: '画布' })
  const box = (await canvas.boundingBox())!
  await page.getByRole('button', { name: '椭圆' }).click()
  await page.mouse.move(box.x + 60, box.y + 60)
  await page.mouse.down()
  await page.mouse.move(box.x + 160, box.y + 140, { steps: 5 })
  await page.mouse.up()
  const row = page.getByRole('treeitem').first()
  await expect(row).toContainText('椭圆')
  await row.getByText('椭圆').dblclick()
  const input = page.locator('.layer-rename')
  await input.fill('我的椭圆')
  await input.press('Enter')
  await expect(page.getByRole('treeitem').first()).toContainText('我的椭圆')
})

test('narrow layouts do not scroll horizontally', async ({ page }) => {
  for (const width of [1440, 1024, 375]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  }
  // At phone width the desktop hint is shown.
  await expect(page.getByText('建议在桌面端使用')).toBeVisible()
})

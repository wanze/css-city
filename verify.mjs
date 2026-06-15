import { chromium } from 'playwright'

const URL = process.env.URL || 'http://localhost:4188/'

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })

const errors = []
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message))

await page.goto(URL, { waitUntil: 'networkidle' })
await page.waitForSelector('.iso-ground', { timeout: 5000 })
await page.waitForTimeout(800)

const objCount = async () => page.locator('.iso-object').count()
console.log('initial objects:', await objCount())
await page.screenshot({ path: 'shot-initial.png' })

async function measureFps(label, durationMs, work) {
  await page.evaluate(() => {
    window.__f = 0
    window.__t0 = performance.now()
    const loop = () => {
      window.__f++
      window.__raf = requestAnimationFrame(loop)
    }
    window.__raf = requestAnimationFrame(loop)
  })
  if (work) await work()
  else await page.waitForTimeout(durationMs)
  const s = await page.evaluate(() => {
    cancelAnimationFrame(window.__raf)
    return { f: window.__f, ms: performance.now() - window.__t0 }
  })
  console.log(`FPS ${label}: ${(s.f / (s.ms / 1000)).toFixed(1)}`)
}

await measureFps('idle (27 objects)', 1500)

// ---- Pan test: with no tool selected, dragging the ground should pan ----
const box0 = await page.locator('.iso-ground').boundingBox()
const px = box0.x + box0.width / 2
const py = box0.y + box0.height / 2
const panOf = () =>
  page
    .locator('.iso-world')
    .evaluate((el) => el.style.getPropertyValue('--pan-x') + ',' + el.style.getPropertyValue('--pan-y'))
console.log('pan before drag:', await panOf())
await page.mouse.move(px, py)
await page.mouse.down()
for (let i = 1; i <= 20; i++) await page.mouse.move(px - i * 6, py - i * 4)
await page.mouse.up()
console.log('pan after drag (no tool):', await panOf())

// ---- Select the Road tool and paint a big grid of roads to stress the scene ----
async function pickTool(name) {
  await page.locator('.tool', { hasText: name }).click()
}
const box = await page.locator('.iso-ground').boundingBox()
const cx = box.x + box.width / 2
const cy = box.y + box.height / 2

await pickTool('Road')
// paint several horizontal + vertical strokes across the middle of the scene
async function stroke(x0, y0, x1, y1, steps = 24) {
  await page.mouse.move(x0, y0)
  await page.mouse.down()
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps)
  }
  await page.mouse.up()
}
for (let r = -5; r <= 5; r++) {
  await stroke(cx - 320, cy + r * 22, cx + 320, cy + r * 22)
}
await pickTool('House')
for (let r = -4; r <= 4; r++) {
  await stroke(cx - 300, cy + r * 24 + 11, cx + 300, cy + r * 24 + 11)
}
const heavy = await objCount()
console.log('objects after stress paint:', heavy)

const rotate = page.locator('.icon-btn[title="Rotate right"]')

// idle FPS with the heavy scene (no interaction) — the case that should be 60
await page.waitForTimeout(500)
await measureFps(`idle (${heavy} objects)`, 1500)

// FPS while drag-painting ROADS (the realistic heavy-drag case)
await pickTool('Road')
await measureFps(`drag-paint roads (${heavy}+ objects)`, 0, async () => {
  await page.mouse.move(cx - 300, cy + 80)
  await page.mouse.down()
  for (let i = 0; i < 60; i++) await page.mouse.move(cx - 300 + i * 10, cy + 80 + Math.sin(i / 4) * 30)
  await page.mouse.up()
})

// FPS during camera rotations
await measureFps('camera rotate', 0, async () => {
  for (let k = 0; k < 4; k++) {
    await rotate.click()
    await page.waitForTimeout(650)
  }
})

await page.waitForTimeout(400)
await page.screenshot({ path: 'shot-stress.png' })

// cursor sanity: what cursor does the ground compute under the pointer?
const groundCursor = await page.evaluate(() => getComputedStyle(document.querySelector('.iso-ground')).cursor)
console.log('ground cursor with tool active:', groundCursor)

console.log('console errors:', errors.length ? errors : 'none')
await browser.close()

// Whole-page capture (canvas + Legendaries / Feel Lab panels). GRANT=1 grants everything first.
export default async ({ page, adv, out }) => {
  await page.evaluate(() => { const g = window.__game; g.enemies = []; g.spawner.paused = true })
  if (process.env.GRANT) await page.keyboard.press('g')
  await adv(900)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/${process.env.TAG || 'page'}.png` })
  console.log(await page.evaluate(() => JSON.stringify(JSON.parse(window.render_game_to_text()).gear.worn)))
}

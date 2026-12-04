// ms/frame (sim + render) in three states: plain, all legendaries worn, holding a full L3 charge.
export default async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = window.__game
    const run = () => { for (let i = 0; i < 40; i++) { g.step(1 / 60); g.render() } const t0 = performance.now(); for (let i = 0; i < 120; i++) { g.step(1 / 60); g.render() } return Math.round((performance.now() - t0) / 120 * 100) / 100 }
    g.manual = true
    const plain = run()
    g.legend.grantAll(); g.legend.equipT = 9
    const geared = run()
    g.input.press('attack'); for (let i = 0; i < 200; i++) g.step(1 / 60)
    const charging = run()
    g.input.release('attack')
    return { plain, geared, chargingL3: charging, tier: g.hc.tier, buf: `${g.renderer.low.width}x${g.renderer.low.height}` }
  })
  console.log(JSON.stringify(r))
}

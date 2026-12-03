export default async ({ page }) => {
  const r = await page.evaluate(() => {
    const g = window.__game
    for (let i = 0; i < 30; i++) g.render()
    const t0 = performance.now()
    for (let i = 0; i < 60; i++) { g.step(1 / 60); g.render() }
    const per = (performance.now() - t0) / 60
    return { perFrameMs: per, buf: [g.renderer.idx.length], baked: g.renderer.baker.baked, queue: g.renderer.baker.queue.length }
  })
  console.log(JSON.stringify(r))
}

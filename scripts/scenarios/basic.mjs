export default async ({ page, adv, state, key, canvasShot, out }) => {
  await adv(500)
  await canvasShot('01_start')
  await page.screenshot({ path: `${out}/00_page.png` })
  console.log(JSON.stringify(await state()))
}

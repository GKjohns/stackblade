// Resolve a Playwright install (none is a project dependency). Set PLAYWRIGHT_PATH to override.
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const candidates = [process.env.PLAYWRIGHT_PATH, 'playwright', `${process.env.HOME}/Programming/Workspace/onair/node_modules/playwright`].filter(Boolean)
let pw
for (const c of candidates) { try { pw = require(c); break } catch {} }
if (!pw) throw new Error('playwright not found; set PLAYWRIGHT_PATH')
export const { chromium } = pw

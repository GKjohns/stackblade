// 3x5 pixel font, drawn straight into an index buffer.
const G: Record<string, string> = {
  'A': '010101111101101', 'B': '110101110101110', 'C': '011100100100011', 'D': '110101101101110',
  'E': '111100110100111', 'F': '111100110100100', 'G': '011100101101011', 'H': '101101111101101',
  'I': '111010010010111', 'J': '001001001101010', 'K': '101101110101101', 'L': '100100100100111',
  'M': '101111111101101', 'N': '110101101101101', 'O': '010101101101010', 'P': '110101110100100',
  'Q': '010101101110011', 'R': '110101110101101', 'S': '011100010001110', 'T': '111010010010010',
  'U': '101101101101111', 'V': '101101101101010', 'W': '101101111111101', 'X': '101101010101101',
  'Y': '101101010010010', 'Z': '111001010100111',
  '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
  '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010',
  '8': '111101111101111', '9': '111101111001110',
  ' ': '000000000000000', '!': '010010010000010', '.': '000000000000010', ':': '000010000010000',
  '/': '001001010100100', '-': '000000111000000', '+': '000010111010000', 'x': '000101010101000',
  '?': '110001010000010', '\'': '010010000000000', ',': '000000000010100', '%': '101001010100101',
  '>': '100010001010100', '<': '001010100010001', '(': '010100100100010', ')': '010001001001010'
}

export function textWidth(s: string, scale = 1) {
  return s.length * 4 * scale - scale
}

// Draws text with a 1px outline (ring) so it reads on any background.
export function drawText(buf: Uint8Array, W: number, H: number, s: string, x: number, y: number,
  color: number, outlineColor: number | null = 25, scale = 1) {
  x = Math.round(x)
  y = Math.round(y)
  const plot = (px: number, py: number, c: number) => {
    if (px < 0 || py < 0 || px >= W || py >= H) return
    buf[py * W + px] = c
  }
  const pass = (ox: number, oy: number, c: number) => {
    for (let k = 0; k < s.length; k++) {
      const g = G[s[k]!.toUpperCase()] ?? G[s[k]!] ?? G['?']!
      for (let r = 0; r < 5; r++) {
        for (let q = 0; q < 3; q++) {
          if (g[r * 3 + q] !== '1') continue
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              plot(x + ox + k * 4 * scale + q * scale + sx, y + oy + r * scale + sy, c)
            }
          }
        }
      }
    }
  }
  if (outlineColor !== null) {
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]] as const) pass(ox, oy, outlineColor)
  }
  pass(0, 0, color)
}

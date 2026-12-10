jest.unmock('./generate-nonce')

const { generateNonce } = require('./generate-nonce')

describe('generateNonce', () => {
  it('returns a base64 encoded string', () => {
    const nonce = generateNonce()

    expect(typeof nonce).toBe('string')
    // Base64 string contains only alphanumeric, +, /, and =
    expect(nonce).toMatch(/^[A-Za-z0-9+/]+=*$/)
  })

  it('returns a 24 character base64 string (16 bytes encoded)', () => {
    const nonce = generateNonce()

    // 16 bytes of random data encoded to base64 = 24 characters
    expect(nonce).toHaveLength(24)
  })

  it('returns different values on each call', () => {
    const nonce1 = generateNonce()
    const nonce2 = generateNonce()

    expect(nonce1).not.toBe(nonce2)
  })

  it('returns a suitable value for CSP nonce attribute', () => {
    const nonce = generateNonce()

    // Should be a valid nonce for CSP (no spaces or special chars that would break HTML)
    expect(nonce).not.toContain(' ')
    expect(nonce).not.toContain('"')
    expect(nonce).not.toContain("'")
    expect(nonce).not.toContain('<')
    expect(nonce).not.toContain('>')
  })

  it('generates unpredictable values', () => {
    const nonces = Array.from({ length: 10 }, () => generateNonce())

    // All 10 nonces should be unique
    const uniqueNonces = new Set(nonces)
    expect(uniqueNonces.size).toBe(10)
  })
})

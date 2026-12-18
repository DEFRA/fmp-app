/**
 * @jest-environment jsdom
 */
import { loadProxyDetails } from './about.js'

const text = (id) => document.getElementById(id).textContent

describe('about', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <li id="fmp-proxy-version">Version: ?</li>
      <li id="fmp-proxy-revision">Revision: ?</li>`
    jest.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => jest.restoreAllMocks())

  it('should show the proxy version and revision', async () => {
    globalThis.fetch = jest.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ ok: true, service: 'fmp-proxy', version: '1.2.3', revision: '12345678' })
    }))

    await loadProxyDetails()

    expect(globalThis.fetch).toHaveBeenCalledWith('/proxy/health-check')
    expect(text('fmp-proxy-version')).toBe('Version: 1.2.3')
    expect(text('fmp-proxy-revision')).toBe('Revision: 12345678')
  })

  it('should show not available if the response is not ok', async () => {
    globalThis.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 500 }))

    await loadProxyDetails()

    expect(text('fmp-proxy-version')).toBe('Version: not available')
    expect(text('fmp-proxy-revision')).toBe('Revision: not available')
  })

  it('should show not available if the fetch fails', async () => {
    globalThis.fetch = jest.fn(() => Promise.reject(new Error('network down')))

    await loadProxyDetails()

    expect(text('fmp-proxy-version')).toBe('Version: not available')
  })

  it('should not throw if the page has no proxy elements', async () => {
    document.body.innerHTML = ''
    globalThis.fetch = jest.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ version: '1.2.3', revision: '12345678' })
    }))

    await expect(loadProxyDetails()).resolves.toBeUndefined()
  })
})

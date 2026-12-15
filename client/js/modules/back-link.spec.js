/**
 * @jest-environment jsdom
 */

describe('back-link module', () => {
  let historyBackSpy

  beforeEach(() => {
    historyBackSpy = jest.spyOn(window.history, 'back').mockImplementation(() => {})
    jest.resetModules()
    document.body.innerHTML = ''
  })

  afterEach(() => {
    historyBackSpy.mockRestore()
  })

  it('should attach click handlers to back-link elements', () => {
    const { initBackLinks } = require('./back-link.js')

    const backLink = document.createElement('a')
    backLink.setAttribute('data-back-link', '')
    backLink.href = '#'
    document.body.appendChild(backLink)

    initBackLinks()
    document.dispatchEvent(new Event('DOMContentLoaded'))

    backLink.click()

    expect(historyBackSpy).toHaveBeenCalledTimes(1)
  })
})

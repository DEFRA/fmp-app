const hapi = require('@hapi/hapi')
const { config } = require('../../../config')

describe('register-cookie plugin', () => {
  describe('when proxyPrivateKey is missing', () => {
    it('throws an error requiring proxyPrivateKey environment variable', async () => {
      const registerCookie = require('../register-cookie')
      const server = hapi.server()

      // Temporarily remove proxyPrivateKey from config
      const originalKey = config.proxyPrivateKey
      config.proxyPrivateKey = undefined

      try {
        await expect(server.register(registerCookie)).rejects.toThrow(
          'proxyPrivateKey environment variable is required for secure cookie signing'
        )
      } finally {
        // Restore the original value
        config.proxyPrivateKey = originalKey
      }
    })
  })

  describe('when proxyPrivateKey is provided', () => {
    it('registers the plugin without errors', async () => {
      const registerCookie = require('../register-cookie')
      const server = hapi.server()

      await expect(server.register(registerCookie)).resolves.not.toThrow()
      await server.stop()
    })
  })
})

const { config } = require('../../config')

exports.plugin = {
  name: 'register-cookie',
  register: (server, _options) => {
    if (!config.proxyPrivateKey) {
      throw new Error('proxyPrivateKey environment variable is required for secure cookie signing')
    }
    // Cookie used to store a successful p4 request to stop duplication
    server.state('p4Request', {
      ttl: null, // ttl is session
      isSecure: config.siteUrl.startsWith('https'),
      path: '/',
      isSameSite: false,
      isHttpOnly: true,
      encoding: 'base64json',
      clearInvalid: true,
      strictHeader: true
    })
    // Cookie used to store p4 request customer name and email address
    server.state('p4Customer', {
      ttl: null, // ttl is session
      isSecure: config.siteUrl.startsWith('https'),
      path: '/',
      isSameSite: 'Strict',
      isHttpOnly: true,
      encoding: 'iron',
      password: config.proxyPrivateKey,
      clearInvalid: true,
      strictHeader: true
    })
  }
}

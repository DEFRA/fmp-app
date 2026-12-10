const hapi = require('@hapi/hapi')
const { generateNonce } = require('./common/utils/generate-nonce')
const { config } = require('./../config')
const CatboxMemory = require('@hapi/catbox-memory')
const { OS_ACCOUNT_NUMBER } = require('./constants')

async function createServer () {
  // Create the hapi server
  const server = hapi.server({
    port: config.server.port,
    state: {
      strictHeader: false
    },
    routes: {
      validate: {
        options: {
          abortEarly: false
        }
      },
      security: true
    },
    cache: [
      {
        name: 'FMFP',
        provider: {
          constructor: CatboxMemory.Engine,
          options: {
            maxByteSize: 10000,
            minCleanupIntervalMsec: 1000,
            cloneBuffersOnGet: false
          }
        }
      }
    ]
  })

  // Cached server methods
  // Register the server methods
  const serverMethods = require('./server-methods/server-methods')

  for (const method of serverMethods) {
    server.method(method.name, method.method, method.options)
  }
  server.method(require('./services/pso-contact'))
  server.method(require('./services/floodZoneByPolygon'))

  // Register the plugins
  await server.register(require('@hapi/inert'))
  await server.register(require('@hapi/h2o2'))
  await server.register(require('./plugins/views'))
  await server.register(require('./plugins/crumb'))
  await server.register(require('./plugins/cookies'))
  await server.register(require('./plugins/router'))
  await server.register(require('./plugins/error-pages'))
  await server.register(require('blipp'))
  await server.register(require('./plugins/full-url'))
  await server.register(require('./plugins/register-cookie'))
  await server.register(require('./plugins/fmp-cookie'))
  if (!process.env.NOLOG) {
    await server.register(require('./plugins/logging'))
  }

  server.ext('onPreResponse', async (request, h) => {
    if (!request.response.isBoom && request.response?.source?.context) {
      request.response.source.context.osAccountNumber = OS_ACCOUNT_NUMBER
      request.response.source.context.currentYear = new Date().getFullYear()

      const nonce = generateNonce()
      request.response.source.context.cspNonce = nonce

      // Whitelist for allowed script and resource sources in the Content-Security-Policy header
      // This is added to lower change/prevent inline script injection risks
      // When adding external scripts, make sure to include the appropriate sources in the CSP header.
      // old/outdated CSP headers will need to be reviewed and updated/removed accordingly.
      const csp = [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}' 'unsafe-eval' blob: https://*.arcgis.com https://is.arcgis.com https://www.googletagmanager.com`,
        "worker-src 'self' blob:",
        "style-src 'self' 'unsafe-inline' https://*.arcgis.com https://is.arcgis.com https://raw.githubusercontent.com",
        "img-src 'self' data: blob: https:",
        "font-src 'self'",
        "connect-src 'self' https://*.arcgis.com https://is.arcgis.com https://raw.githubusercontent.com https://www.googletagmanager.com https://*.analytics.google.com https://stats.g.doubleclick.net",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'"
      ].join('; ')

      request.response.header('Content-Security-Policy', csp)
    }

    request.response.header('cache-control', 'no-cache')
    request.response.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload')
    return h.continue
  })

  return server
}

module.exports = createServer

const { generateNonce } = require('./common/utils/generate-nonce')

// Whitelist for allowed script and resource sources in the Content-Security-Policy header
// This is added to lower change/prevent inline script injection risks
// When adding external scripts, make sure to include the appropriate sources in the CSP header.
// old/outdated CSP headers will need to be reviewed and updated/removed accordingly.
const getCSP = (nonce) => {
  return [
    "default-src 'self'",
    'frame-src https://www.smartsurvey.co.uk',
    `script-src 'self' 'nonce-${nonce}' 'unsafe-eval' blob: https://*.arcgis.com https://is.arcgis.com https://www.googletagmanager.com https://www.smartsurvey.co.uk http://www.smartsurvey.co.uk`,
    "style-src 'self' 'unsafe-inline' https://*.arcgis.com https://is.arcgis.com https://raw.githubusercontent.com https://www.smartsurvey.co.uk",
    "img-src 'self' data: blob: https: https://www.smartsurvey.co.uk http://www.smartsurvey.co.uk",
    "font-src 'self'",
    "connect-src 'self' https://*.arcgis.com https://is.arcgis.com https://raw.githubusercontent.com https://www.googletagmanager.com https://*.analytics.google.com https://stats.g.doubleclick.net https://www.smartsurvey.co.uk",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' https://www.smartsurvey.co.uk"
  ].join('; ')
}

module.exports = { getCSP, generateNonce }

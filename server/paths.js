const path = require('path')

// process.env.FMP_BUNDLED is replaced at build time by webpack.config.mjs. When bundled, __dirname is build/server
const bundled = process.env.FMP_BUNDLED === 'true'

const clientDir = bundled ? path.join(__dirname, '../client') : 'build/client'

module.exports = {
  viewsDir: bundled ? path.join(__dirname, 'views') : 'server/views',
  clientDir,
  clientFilesDir: path.join(clientDir, 'files')
}

const { randomBytes } = require('crypto')

const generateNonce = () => {
  return randomBytes(16).toString('base64')
}

module.exports = { generateNonce }

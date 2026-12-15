describe('createServer logging registration', () => {
  let previousNoLog

  beforeEach(() => {
    previousNoLog = process.env.NOLOG
    jest.resetModules()
  })

  afterEach(() => {
    if (previousNoLog === undefined) {
      delete process.env.NOLOG
    } else {
      process.env.NOLOG = previousNoLog
    }
  })

  it('should not register logging plugin when NOLOG is set', async () => {
    process.env.NOLOG = 'true'
    const createServer = require('..')
    const server = await createServer()
    await server.initialize()
    const pluginNames = Object.keys(server.registrations)
    const hasPinoLogging = pluginNames.some((name) => name === 'hapi-pino' || name === 'logging')
    expect(hasPinoLogging).toEqual(false)
    await server.stop()
  })
})

describe('CSP compliance in templates', () => {
  const fs = require('fs')
  const path = require('path')

  it('should not contain unsafe javascript: URLs in template files', () => {
    const viewsDir = path.join(__dirname, '..', 'views')
    const templatesWithIssues = []

    const files = fs.readdirSync(viewsDir).filter((file) => {
      return file.endsWith('.html') || file.endsWith('.njk')
    })

    files.forEach((file) => {
      const filePath = path.join(viewsDir, file)
      const content = fs.readFileSync(filePath, 'utf-8')

      const unsafePatterns = [
        /href\s*=\s*["']javascript:/gi,
        /src\s*=\s*["']javascript:/gi,
        /action\s*=\s*["']javascript:/gi
      ]

      unsafePatterns.forEach((pattern) => {
        if (pattern.test(content)) {
          const lines = content.split('\n')
          const lineNumbers = []
          lines.forEach((line, index) => {
            if (pattern.test(line)) {
              lineNumbers.push(index + 1)
            }
          })
          templatesWithIssues.push(
            `${file} (lines: ${lineNumbers.join(', ')}): Contains javascript: URL which violates CSP`
          )
        }
      })
    })

    expect(templatesWithIssues.length).toBe(0)
  })
})

const UNKNOWN = 'not available'

const setText = (id, label, value) => {
  const element = document.getElementById(id)
  if (element) {
    element.textContent = `${label}: ${value}`
  }
}

const showProxyDetails = ({ version = UNKNOWN, revision = UNKNOWN } = {}) => {
  setText('fmp-proxy-version', 'Version', version)
  setText('fmp-proxy-revision', 'Revision', revision)
}

const loadProxyDetails = async () => {
  try {
    const response = await globalThis.fetch('/proxy/health-check')
    if (!response.ok) {
      throw new Error(`Proxy health-check returned ${response.status}`)
    }
    showProxyDetails(await response.json())
  } catch (error) {
    console.log(error.message)
    showProxyDetails()
  }
}

document.addEventListener('DOMContentLoaded', loadProxyDetails)

export { loadProxyDetails }

const { submitGetRequest } = require('../../__test-helpers__/server')
const { assertCopy } = require('../../__test-helpers__/copy')
const { mockPolygons } = require('../../services/__tests__/__mocks__/floodDataByPolygonMock')
const { config } = require('../../../config')
jest.mock('../../services/agol/getContacts')
jest.mock('../../services/is-location-in-england')
const { isInEngland } = require('../../services/is-location-in-england')
const constants = require('../../constants')

const url = '/next-steps'

const assertOrderFloodRiskDataButton = (expected = true) => {
  assertCopy('[data-testid="order-product4"]', expected && 'Order flood risk data')
  // Below email contact is hidden if the button is visible
  assertCopy('[data-testid="order-product4-email"]', !expected && 'To order flood risk data for this site, contact the Environment Agency team in Wessex at wessexenquiries@environment-agency.gov.uk')
}

describe('next-steps on internal', () => {
  beforeAll(() => { config.appType = 'internal' })
  beforeEach(() => {
    isInEngland.mockResolvedValue(true)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  it('redirects to england-only when polygon is not in England', async () => {
    isInEngland.mockResolvedValueOnce(false)

    const response = await submitGetRequest({ url: `${url}?polygon=${mockPolygons.optedOut.fz3_only}` }, null, 302)
    expect(response.headers.location).toEqual(constants.routes.ENGLAND_ONLY)
  })

  it('should show the "Order flood risk data" for opted out areas on internal', async () => {
    const response = await submitGetRequest({ url: `${url}?polygon=${mockPolygons.optedOut.fz3_only}` })
    document.body.innerHTML = response.payload
    assertOrderFloodRiskDataButton(true)
    expect(response.result).toMatchSnapshot()
  })
})

describe('next-steps on public', () => {
  beforeAll(() => { config.appType = 'public' })
  afterAll(() => { config.appType = 'internal' })
  beforeEach(() => {
    isInEngland.mockResolvedValue(true)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })
  it('should show the "Order flood risk data" for opted out areas on internal', async () => {
    const response = await submitGetRequest({ url: `${url}?polygon=${mockPolygons.optedOut.fz3_only}` })
    document.body.innerHTML = response.payload
    assertOrderFloodRiskDataButton(false)
    expect(response.result).toMatchSnapshot()
  })
})

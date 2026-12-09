const { submitPostRequest } = require('../../__test-helpers__/server')
const { getFloodZones } = require('../../services/agol/getFloodZones')
jest.mock('../../services/agol/getFloodZones', () => ({ getFloodZones: jest.fn() }))
const url = '/product-1'
const polygon = '[[111,111],[111,112],[112,112],[112,111],[111,111]]'

describe('product-1 request', () => {
  beforeEach(() => {
    getFloodZones.mockResolvedValue({ floodZone: '2', floodZoneLevel: 'medium' })
  })

  it('Should render the product-1 page, calculating the flood zone from the polygon', async () => {
    const options = { url, payload: { reference: 'test', scale: 10000, polygon, isRiskAdminArea: 'true' } }
    const response = await submitPostRequest(options, 200)
    expect(response.headers['content-type']).toContain('text/html')
    expect(getFloodZones).toHaveBeenCalledWith({ geometryType: 'esriGeometryPolygon', polygon })
    expect(response.payload).toContain('test')
    expect(response.payload).toContain(`showMapAsImage(${polygon})`)
  })

  it('Should accept a missing reference and scale, and not require isRiskAdminArea', async () => {
    const options = { url, payload: { reference: '', polygon } }
    await submitPostRequest(options, 200)
  })

  it('Should ignore a floodZone supplied in the payload', async () => {
    const options = { url, payload: { polygon, floodZone: '1' } }
    await submitPostRequest(options, 400)
  })

  it('Should fail validation when the payload is empty', async () => {
    await submitPostRequest({ url, payload: {} }, 400)
  })

  it('Should fail validation for invalid scale value', async () => {
    await submitPostRequest({ url, payload: { scale: 1, polygon } }, 400)
  })

  it('Should fail validation for invalid isRiskAdminArea', async () => {
    await submitPostRequest({ url, payload: { polygon, isRiskAdminArea: 'test' } }, 400)
  })

  it('Should return 400 for a polygon that is not valid', async () => {
    const invalid = '[[111,111],[111,112],[99999999,99999999],[111,111]]'
    await submitPostRequest({ url, payload: { polygon: invalid } }, 400)
  })

  it('Should return 400 for a polygon that is not JSON', async () => {
    await submitPostRequest({ url, payload: { polygon: 'alert(1)' } }, 400)
  })
})

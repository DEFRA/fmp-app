const { submitGetRequest, submitPostRequest } = require('../../__test-helpers__/server')
const { encodePolygon } = require('../../services/shape-utils')
const { isRiskAdminArea } = require('../../services/riskAdmin/isRiskAdminArea')
const { getFloodZones } = require('../../services/agol/getFloodZones')
jest.mock('../../services/agol/getFloodZones', () => ({ getFloodZones: jest.fn() }))
jest.mock('../../services/riskAdmin/isRiskAdminArea', () => ({ isRiskAdminArea: jest.fn() }))
const url = '/product-1'
const polygon = '[[111,111],[111,112],[112,112],[112,111],[111,111]]'
const encodedPolygon = encodePolygon(polygon)

describe('product-1 request', () => {
  beforeEach(() => {
    getFloodZones.mockResolvedValue({ floodZone: '2', floodZoneLevel: 'medium' })
    isRiskAdminArea.mockResolvedValue({ isRiskAdminArea: true })
  })

  describe('POST', () => {
    it('Should redirect to the GET route with reference, scale, quality and encodedPolygon', async () => {
      const response = await submitPostRequest({ url, payload: { reference: 'test', scale: 10000, quality: 'print', polygon } })
      expect(response.headers.location).toEqual(`${url}?${new URLSearchParams({ reference: 'test', scale: 10000, quality: 'print', encodedPolygon })}`)
      expect(isRiskAdminArea).not.toHaveBeenCalled()
    })

    it('Should accept a missing reference and scale', async () => {
      const response = await submitPostRequest({ url, payload: { reference: '', polygon } })
      expect(response.headers.location).toContain('scale=2500')
    })

    it('Should default the reference to an empty string when it is not supplied', async () => {
      const response = await submitPostRequest({ url, payload: { polygon } })
      expect(new URLSearchParams(response.headers.location.split('?')[1]).get('reference')).toEqual('')
    })

    it('Should fail validation when the payload is empty', async () => {
      await submitPostRequest({ url, payload: {} }, 400)
    })

    it('Should fail validation for invalid scale value', async () => {
      await submitPostRequest({ url, payload: { scale: 1, polygon } }, 400)
    })

    it('Should return 400 for a polygon that is not valid', async () => {
      const invalid = '[[111,111],[111,112],[99999999,99999999],[111,111]]'
      await submitPostRequest({ url, payload: { polygon: invalid } }, 400)
    })

    it('Should return 400 for a polygon that is not JSON', async () => {
      await submitPostRequest({ url, payload: { polygon: 'alert(1)' } }, 400)
    })
  })

  describe('GET', () => {
    it('Should render the product-1 page, querying the flood zone and risk admin area from the polygon', async () => {
      const response = await submitGetRequest({ url: `${url}?reference=test&scale=10000&encodedPolygon=${encodedPolygon}` })
      expect(response.headers['content-type']).toContain('text/html')
      expect(getFloodZones).toHaveBeenCalledWith({ geometryType: 'esriGeometryPolygon', polygon })
      expect(isRiskAdminArea).toHaveBeenCalledWith(polygon)
      expect(response.payload).toContain('test')
      expect(response.payload).toContain('data-map-width="2770.4"')
      expect(response.payload).toContain('1:10,000')
      expect(response.payload).toContain(`data-polygon="${polygon}"`)
    })

    it('Should accept an un-encoded polygon', async () => {
      const response = await submitGetRequest({ url: `${url}?polygon=${polygon}` })
      expect(isRiskAdminArea).toHaveBeenCalledWith(polygon)
      expect(response.payload).toContain(`data-polygon="${polygon}"`)
    })

    it('Should accept a missing reference and scale', async () => {
      await submitGetRequest({ url: `${url}?encodedPolygon=${encodedPolygon}` })
    })

    it('Should return 400 when neither polygon nor encodedPolygon is provided', async () => {
      await submitGetRequest({ url }, undefined, 400)
    })

    it('Should return 400 for an invalid scale', async () => {
      await submitGetRequest({ url: `${url}?scale=1&encodedPolygon=${encodedPolygon}` }, undefined, 400)
    })

    it('Should return 400 for an encodedPolygon that cannot be decoded to a valid polygon', async () => {
      await submitGetRequest({ url: `${url}?encodedPolygon=notapolygon` }, undefined, 400)
    })
  })
})

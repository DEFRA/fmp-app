const Boom = require('@hapi/boom')
const Joi = require('joi')
const { formatUKDateTimeToMinute } = require('@defra/fmp-utilities/dates')
const { getFloodZones } = require('../services/agol/getFloodZones')
const {
  getCentreOfPolygon,
  checkParamsForPolygon,
  polygonToArray
} = require('../services/shape-utils')

const MAX_REFERENCE_WIDTH = 25
const SCALE_2500 = 2500
const SCALE_10000 = 10000
const SCALE_25000 = 25000
const SCALE_50000 = 50000

const validatePolygon = (polygon) => {
  try {
    checkParamsForPolygon({ polygon })
    // Re-serialise so only validated coordinates are rendered into the page
    return JSON.stringify(polygonToArray(polygon))
  } catch (err) {
    throw Boom.badRequest(err.message)
  }
}

module.exports = [{
  method: 'POST',
  path: '/product-1',
  options: {
    description: 'Get Product 1 page',
    handler: async (request, h) => {
      const { scale, reference } = request.payload
      const polygon = validatePolygon(request.payload.polygon)
      const isRiskAdminArea = request.payload.isRiskAdminArea === 'true'
      const { floodZone, floodZoneLevel: riskLikelihood } = await getFloodZones({ geometryType: 'esriGeometryPolygon', polygon })
      const coordinates = getCentreOfPolygon(polygon)
      const location = `${Math.round(coordinates.x)}/${Math.round(coordinates.y)}`
      const createdDate = formatUKDateTimeToMinute(Date.now())
      return h.view('product-1', { polygon, scale, reference, isRiskAdminArea, floodZone, createdDate, location, riskLikelihood })
    },
    validate: {
      payload: Joi.object().keys({
        reference: Joi.string().allow('').max(MAX_REFERENCE_WIDTH).trim(),
        scale: Joi.number().valid(SCALE_2500, SCALE_10000, SCALE_25000, SCALE_50000).default(SCALE_2500),
        polygon: Joi.string().required(),
        isRiskAdminArea: Joi.string().valid('true', 'false').default('false')
      })
    }
  }
}]

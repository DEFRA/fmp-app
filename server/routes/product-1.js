const Boom = require('@hapi/boom')
const Joi = require('joi')
const { formatUKDateTimeToMinute } = require('@defra/fmp-utilities/dates')
const { getFloodZones } = require('../services/agol/getFloodZones')
const { isRiskAdminArea } = require('../services/riskAdmin/isRiskAdminArea')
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

// Width in metres of the map shown in the report for each scale
const MAP_WIDTH_BY_SCALE = {
  [SCALE_2500]: 692.6,
  [SCALE_10000]: 2770.4,
  [SCALE_25000]: 6926,
  [SCALE_50000]: 27704
}

// Accepts { polygon } or { encodedPolygon }, validates the coordinates and maps any failure to a 400
const getValidatedPolygon = (params) => {
  try {
    const { polygon } = checkParamsForPolygon(params)
    // Validate again so a decoded encodedPolygon is checked too
    const { encodedPolygon } = checkParamsForPolygon({ polygon })
    // Re-serialise so only validated coordinates are rendered into the page
    return { polygon: JSON.stringify(polygonToArray(polygon)), encodedPolygon }
  } catch (err) {
    throw Boom.badRequest(err.message)
  }
}

const referenceSchema = Joi.string().allow('').max(MAX_REFERENCE_WIDTH).trim()
const scaleSchema = Joi.number().valid(SCALE_2500, SCALE_10000, SCALE_25000, SCALE_50000).default(SCALE_2500)

module.exports = [{
  method: 'POST',
  path: '/product-1',
  options: {
    description: 'Redirect a Product 1 form submission to the Product 1 GET page',
    handler: (request, h) => {
      const { scale, reference, polygon } = request.payload
      const { encodedPolygon } = getValidatedPolygon({ polygon })
      const query = new URLSearchParams({ reference: reference ?? '', scale, encodedPolygon })
      return h.redirect(`/product-1?${query}`)
    },
    validate: {
      payload: Joi.object().keys({
        reference: referenceSchema,
        scale: scaleSchema,
        quality: Joi.string().valid('low', 'medium', 'high').default('medium'),
        polygon: Joi.string().required()
      })
    }
  }
}, {
  method: 'GET',
  path: '/product-1',
  options: {
    description: 'Get Product 1 page',
    handler: async (request, h) => {
      const { scale, reference } = request.query
      const { polygon } = getValidatedPolygon(request.query)
      const [{ isRiskAdminArea: isRiskAdmin }, { floodZone, floodZoneLevel: riskLikelihood }] = await Promise.all([
        isRiskAdminArea(polygon),
        getFloodZones({ geometryType: 'esriGeometryPolygon', polygon })
      ])
      const coordinates = getCentreOfPolygon(polygon)
      const location = `${Math.round(coordinates.x)}/${Math.round(coordinates.y)}`
      const createdDate = formatUKDateTimeToMinute(Date.now())
      return h.view('product-1', { polygon, scale, mapWidth: MAP_WIDTH_BY_SCALE[scale], reference, isRiskAdminArea: isRiskAdmin, floodZone, createdDate, location, riskLikelihood })
    },
    validate: {
      query: Joi.object().keys({
        reference: referenceSchema,
        scale: scaleSchema,
        polygon: Joi.string(),
        encodedPolygon: Joi.string(),
        // Temporary screenshot timing switches, read client-side by static-map.js
        imageFormat: Joi.string().valid('png', 'jpg'),
        imageQuality: Joi.number().min(1).max(100),
        imageScale: Joi.number().min(0.1).max(1)
      }).or('polygon', 'encodedPolygon')
    }
  }
}]

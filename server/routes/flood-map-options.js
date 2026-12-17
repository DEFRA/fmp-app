const Joi = require('joi')
const constants = require('../constants')
const { checkParamsForPolygon } = require('../services/shape-utils')

module.exports = {
  method: 'GET',
  path: constants.routes.FLOOD_MAP_OPTIONS,
  options: {
    description: 'Flood map options page',
    handler: (request, h) => {
      const { polygon, encodedPolygon } = checkParamsForPolygon(request.query)
      return h.view(constants.views.FLOOD_MAP_OPTIONS, { polygon, encodedPolygon })
    },
    validate: {
      query: Joi.object().keys({
        encodedPolygon: Joi.string().required()
      })
    }
  }
}

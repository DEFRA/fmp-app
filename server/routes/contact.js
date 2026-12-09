const Joi = require('joi')
const constants = require('../constants')
const { validateContactData } = require('./validateContactData')
const { checkParamsForPolygon } = require('../services/shape-utils')
const { isOverMaxArea } = require('../services/is-over-max-area')
const { isSafeRedirect } = require('../common/utils/is-safe-redirect')

module.exports = [
  {
    method: 'GET',
    path: constants.routes.CONTACT,
    options: {
      description: 'Get contact details page for product 4',
      handler: async (request, h) => {
        const { polygon, encodedPolygon } = checkParamsForPolygon(request.query)
        if (isOverMaxArea(polygon)) {
          return h.redirect(`${constants.routes.RESULTS}?encodedPolygon=${encodedPolygon}`)
        }
        const backLinkUrl =
          request.headers.referer?.indexOf('/next-steps') > -1
            ? `/next-steps?encodedPolygon=${encodedPolygon}`
            : `/results?encodedPolygon=${encodedPolygon}`

        // Validate that backLinkUrl is safe (relative path only, no javascript: or external hosts)
        if (!isSafeRedirect(backLinkUrl)) {
          backLinkUrl = `/results?encodedPolygon=${encodedPolygon}` // Safe default
        }

        const customerDetails = request.state.p4Customer ? {
          fullName: request.state.p4Customer.fullName,
          recipientemail: request.state.p4Customer.recipientemail
        } : {}

        return h.view(constants.views.CONTACT, {
          encodedPolygon,
          polygon,
          ...customerDetails,
          backLinkUrl
        })
      },
      validate: {
        query: Joi.object({
          polygon: Joi.string(),
          encodedPolygon: Joi.string()
        })
          .or('polygon', 'encodedPolygon')
          .messages({
            'object.missing': 'You must include either polygon or encodedPolygon in the query parameters.'
          })
      }
    }
  },
  {
    method: 'POST',
    path: constants.routes.CONTACT,
    options: {
      description: 'submits contact details to the check your details page',
      handler: async (request, h) => {
        const { polygon, encodedPolygon } = checkParamsForPolygon(request.payload)
        if (isOverMaxArea(polygon)) {
          return h.redirect(`${constants.routes.RESULTS}?encodedPolygon=${encodedPolygon}`)
        }
        const { errorSummary } = validateContactData(request.payload)
        if (errorSummary.length > 0) {
          return h.view(constants.views.CONTACT, {
            errorSummary,
            polygon,
            encodedPolygon,
            fullName: request.payload.fullName,
            recipientemail: request.payload.recipientemail
          })
        }
        // Store name and email in cookie
        h.state('p4Customer', {
          fullName: request.payload.fullName,
          recipientemail: request.payload.recipientemail
        })
        const fullName = encodeURIComponent(request.payload.fullName)
        const recipientemail = encodeURIComponent(request.payload.recipientemail)
        return h.redirect(`${constants.routes.CHECK_YOUR_DETAILS}?encodedPolygon=${encodedPolygon}&fullName=${fullName}&recipientemail=${recipientemail}`)
      }
    }
  }
]

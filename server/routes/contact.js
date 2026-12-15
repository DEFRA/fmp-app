const Joi = require('joi')
const constants = require('../constants')
const { validateContactData } = require('./validateContactData')
const { checkParamsForPolygon } = require('../services/shape-utils')
const { isOverMaxArea } = require('../services/is-over-max-area')
const { isInEngland } = require('../services/is-location-in-england')

module.exports = [
  {
    method: 'GET',
    path: constants.routes.CONTACT,
    options: {
      description: 'Get contact details page for product 4',
      handler: async (request, h) => {
        const { polygon, encodedPolygon } = checkParamsForPolygon(request.query)
        const contactData = await request.server.methods.getPsoContactsByPolygon(polygon)
        if (isOverMaxArea(polygon)) {
          return h.redirect(`${constants.routes.RESULTS}?encodedPolygon=${encodedPolygon}`)
        }
        if (!await isInEngland(contactData, polygon)) {
          return h.redirect(`${constants.routes.ENGLAND_ONLY}`)
        }
        const backLinkUrl = request.headers.referer?.indexOf('/next-steps') > -1 ? `/next-steps?encodedPolygon=${encodedPolygon}` : `/results?encodedPolygon=${encodedPolygon}`

        const customerDetails = request.state.p4Customer ? { fullName: request.state.p4Customer.fullName, recipientemail: request.state.p4Customer.recipientemail } : {}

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
        const contactData = await request.server.methods.getPsoContactsByPolygon(polygon)
        if (!await isInEngland(contactData, polygon)) {
          return h.redirect(`${constants.routes.ENGLAND_ONLY}?encodedPolygon=${encodedPolygon}`)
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

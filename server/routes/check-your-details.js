const { config } = require('../../config')
const wreck = require('@hapi/wreck')
const publishToQueueURL = config.functionAppUrl + '/order-product-four'
const { getAreaInHectares, getCentreOfPolygon, checkParamsForPolygon, encodePolygon } = require('../services/shape-utils')
const addressService = require('../services/address')
const constants = require('../constants')
const { validateContactData } = require('./validateContactData')
const { isOverMaxArea } = require('../services/is-over-max-area')
const { isInEngland } = require('../services/is-location-in-england')

const getFunctionAppResponse = async (data) => {
  const payload = JSON.parse(data)
  const postcode = await addressService.getPostcodeFromEastingorNorthing(
    payload?.x,
    payload?.y
  )
  payload.postcode = postcode

  return wreck.post(publishToQueueURL, { json: true, payload: JSON.stringify(payload) })
}

const swapPsoEmailAddress = (email) => {
  const emailReplaceMap = config.ceEmailReplaceMap
  return emailReplaceMap[email] || email
}

module.exports = [
  {
    method: 'GET',
    path: '/check-your-details',
    options: {
      description: 'Application Review Summary',
      handler: async (request, h) => {
        const { fullName = '', recipientemail = '' } = request.query
        const { polygon, encodedPolygon } = checkParamsForPolygon(request.query)
        const contactData = await request.server.methods.getPsoContactsByPolygon(polygon)
        if (isOverMaxArea(polygon)) {
          return h.redirect(`${constants.routes.RESULTS}?encodedPolygon=${encodedPolygon}`)
        }
        if (!await isInEngland(contactData, polygon)) {
          return h.redirect(`${constants.routes.ENGLAND_ONLY}`)
        }

        const { errorSummary } = validateContactData({ fullName, recipientemail })
        if (errorSummary.length > 0) {
          return h.view(constants.views.CONTACT, {
            errorSummary,
            encodedPolygon,
            polygon,
            fullName,
            recipientemail
          })
        }

        const { floodZone } = await request.server.methods.getFloodZoneByPolygon(polygon)
        const contactUrl = `/contact?encodedPolygon=${encodedPolygon}`
        const mapUrl = `/map?encodedPolygon=${encodedPolygon}`
        return h.view('check-your-details', { encodedPolygon, polygon, fullName, recipientemail, contactUrl, mapUrl, floodZone })
      }
    }
  },
  {
    method: 'POST',
    path: '/check-your-details',
    options: {
      description: 'submits the page to Confirmation Screen',
      handler: async (request, h) => {
        const { polygon, recipientemail, fullName } = request.payload
        if (isOverMaxArea(polygon)) {
          return h.redirect(`${constants.routes.RESULTS}?encodedPolygon=${encodePolygon(polygon)}`)
        }
        const psoResults = await request.server.methods.getPsoContactsByPolygon(polygon)
        const canRequestP4 = config.appType === 'internal' || psoResults.useAutomatedService === true
        // ← Add these lines
        if (!await isInEngland(psoResults, polygon)) {
          return h.redirect(`${constants.routes.ENGLAND_ONLY}?encodedPolygon=${encodeURIComponent(encodePolygon(polygon))}`)
        }
        if (!canRequestP4) {
          return h.redirect(`${constants.routes.CANNOT_REQUEST_P4}?encodedPolygon=${encodeURIComponent(encodePolygon(polygon))}`)
        }

        const coordinates = getCentreOfPolygon(polygon)
        const { floodZone } = await request.server.methods.getFloodZoneByPolygon(polygon)
        let applicationReferenceNumber

        // Check if p4Request is duplicate
        if (!request.state?.p4Request?.[polygon]) {
          // Send details to function app
          const plotSize = getAreaInHectares(polygon)
          const data = JSON.stringify({
            requestType: config.appType,
            name: fullName,
            customerEmail: recipientemail,
            x: coordinates.x,
            y: coordinates.y,
            polygon: `[${polygon}]`,
            floodZone,
            plotSize,
            areaName: psoResults.AreaName,
            psoEmailAddress: swapPsoEmailAddress(psoResults.EmailAddress),
            llfa: psoResults.LocalAuthorities || ''
          })
          try {
            const result = await getFunctionAppResponse(data)
            applicationReferenceNumber = result.payload.applicationReferenceNumber
            // Upsert p4Cookie to store app ref by polygon key
            const p4Cookie = request.state.p4Request || {}
            p4Cookie[polygon] = applicationReferenceNumber
            h.state('p4Request', p4Cookie)
          } catch (error) {
            console.log(
              '\nFailed to POST these data to the functionsApp /order-product-four:\n',
              data
            )
            console.log('Error\n', JSON.stringify(error))
            const redirectURL = `/order-not-submitted?encodedPolygon=${encodePolygon(polygon)}`
            return h.redirect(redirectURL)
          }
        } else {
          applicationReferenceNumber = request.state.p4Request[polygon]
        }

        // Forward details to confirmation page
        const queryParams = {
          applicationReferenceNumber,
          encodedPolygon: encodePolygon(polygon),
          recipientemail,
          floodZone
        }
        // During serializing, the UTF-8 encoding format is used to encode any character that requires percent-encoding.
        const query = new URLSearchParams(queryParams).toString()
        return h.redirect(`/confirmation?${query}`)
      }
    }
  }
]

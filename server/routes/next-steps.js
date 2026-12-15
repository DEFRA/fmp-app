const { config } = require('../../config')
const constants = require('../constants')
const pauseP1URL = config.functionAppUrl + '/product-one-config'
const { isRiskAdminArea } = require('../services/riskAdmin/isRiskAdminArea')
const {
  getAreaInHectares,
  getCentreOfPolygon,
  checkParamsForPolygon
} = require('../services/shape-utils')
const { getProductOnePause } = require('../services/getProductOnePause')
const { isInEngland } = require('../services/is-location-in-england')

module.exports = [
  {
    method: 'GET',
    path: '/next-steps',
    options: {
      description: 'Results Page',
      handler: async (request, h) => {
        const { polygon, encodedPolygon } = checkParamsForPolygon(request.query)
        const [contactData, floodData, { isRiskAdminArea: isRiskAdmin }] = await Promise.all([
          request.server.methods.getPsoContactsByPolygon(polygon),
          request.server.methods.getFloodZoneByPolygon(polygon),
          isRiskAdminArea(polygon)]
        )
        if (!await isInEngland(contactData, polygon)) {
          return h.redirect(`${constants.routes.ENGLAND_ONLY}`)
        }
        const pauseP1Data = await getProductOnePause(pauseP1URL)
        const showOrderProduct4Button = config.appType === 'internal' || contactData.useAutomatedService === true
        floodData.centreOfPolygon = getCentreOfPolygon(polygon)
        floodData.isRiskAdminArea = isRiskAdmin
        floodData.areaInHectares = getAreaInHectares(polygon)
        const over300Hectares = floodData.areaInHectares > constants.maxAreaInHectares
        return h.view('next-steps', { floodData, contactData, showOrderProduct4Button, encodedPolygon, polygon, pauseP1Data, over300Hectares })
      }
    }
  }
]

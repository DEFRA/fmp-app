const isEnglandService = require('./is-england')

const isInEngland = async (contactData, polygon) => {
  if (contactData.isEngland) {
    // isEngland is set to true in getPsoContactsByPolygon if there is an areaTeam
    // So we can be confident that the location is in England if there is an areaTeam
    return true
  }
  if (!contactData.LocalAuthorities) {
    // If there is no local authority data AND no area team
    // then we can be confident that the location is not in England - usually off the coast
    return false
  }
  // The local authority could potentially be Welsh or Scottish
  // so we need to do an is in england polygon check too if all else fails.
  // If this returns true, then we know we are at least partially in England,
  // and can proceed with the results page.
  // where it will show a contact the EA notice, in place of order a product 4 button.
  return isEnglandService.isPolygonInEngland(polygon)
}

module.exports = { isInEngland }

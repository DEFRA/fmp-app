const getAreaPolygon = require('area-polygon')
const { polygon: TurfPolygon, centroid, booleanValid, polygon, kinks } = require('@turf/turf')
const { encode, decode } = require('@mapbox/polyline')

const roundTo2Dp = (x) => Math.round(x * 100) / 100

// The extent of the map, in British National Grid metres. A site boundary can't lie outside it
// Full UK British National Grid extent
const BNG_WEST = 0
const BNG_SOUTH = 0
const BNG_EAST = 700000
const BNG_NORTH = 1300000

const isNumeric = (value) => typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')
const isBetween = (value, min, max) => isNumeric(value) && Number(value) >= min && Number(value) <= max
const isPointInExtent = (point) => Array.isArray(point) &&
  isBetween(point[0], BNG_WEST, BNG_EAST) &&
  isBetween(point[1], BNG_SOUTH, BNG_NORTH)
const isSimplePolygon = (polygonArray) => {
  try {
    const turfPolygon = polygon([polygonArray])
    // Check if polygon has any self-intersecting points (kinks)
    const selfIntersections = kinks(turfPolygon)

    // If there are any kinks, the polygon is not simple
    if (selfIntersections.features && selfIntersections.features.length > 0) {
      return false
    }
    return booleanValid(turfPolygon)
  } catch (e) {
    // If Turf throws an error processing the polygon, treat it as invalid geometry
    // Log for debugging but don't expose internal errors to the user
    console.debug('Polygon validation error:', e.message)
    return false
  }
}

// Huge values such as 1e308 hang the area and encoding calculations, so reject them before any maths is done
const validateCoordinates = (polygonArray) => {
  if (!polygonArray.every(isPointInExtent)) {
    throw new Error('Polygon coordinates must be numbers within the map extent')
  }
}

const getCentreOfPolygon = (polygon) => {
  polygon = polygonToArray(polygon)
  const turfPolygon = TurfPolygon([polygon])
  const turfCentre = centroid(turfPolygon)
  return {
    x: roundTo2Dp(turfCentre.geometry.coordinates[0]),
    y: roundTo2Dp(turfCentre.geometry.coordinates[1])
  }
}

const getArea = (polygon) => {
  polygon = polygonToArray(polygon)
  if (polygon) {
    return polygon.length && polygon.length > 2 ? getAreaPolygon(polygon) : 0
  }
  return undefined
}

const getAreaInHectares = (polygon) => {
  const areaInSqM = getArea(polygon)
  const areaInHectares = areaInSqM !== undefined ? Math.round((areaInSqM / 10000) * 100) / 100 : undefined
  return areaInHectares !== undefined ? `${areaInHectares}` : undefined
}

const polygonToArray = (polygon) => {
  if (!polygon) {
    return undefined
  }
  const array = Array.isArray(polygon) ? polygon : JSON.parse(polygon)
  if (array.length === 1 && Array.isArray(array[0])) {
    return array[0]
  }
  return array
}

// NB polygonStartEnd is only applicable if the polygon is a line or a single point - ie getArea(polygon) returns 0.
// it returns the start and end positions along the x axis
const polygonStartEnd = (polygon) => {
  polygon = polygon.sort(([x1, y1], [x2, y2]) => (x1 - x2 ? x1 - x2 : y1 - y2))
  return [polygon[0], polygon[polygon.length - 1]]
}

const _isPoint = (minMax) => minMax[0][0] === minMax[1][0] && minMax[0][1] === minMax[1][1]
const _isYBuff = ([[minX, minY], [maxX, maxY]]) => Math.abs(maxX - minX) >= Math.abs(maxY - minY)

// buffPolygon transforms a polygon with no area to
// a very small 1*1 polygon, if it's a point, or a 1 m wide line, if it's a line.
const buffPolygon = (polygon) => {
  const minMax = polygonStartEnd(polygon)
  const [[startX, startY], [endX, endY]] = minMax
  if (_isPoint(minMax)) {
    return [
      [startX, startY],
      [startX, startY + 1],
      [startX + 1, startY + 1],
      [startX + 1, startY],
      [startX, startY]
    ]
  }
  if (_isYBuff(minMax)) {
    return [
      [startX, startY],
      [startX, startY + 1],
      [endX, endY + 1],
      [endX, endY],
      [startX, startY]
    ]
  }
  return [
    [startX, startY],
    [endX, endY],
    [endX + 1, endY],
    [startX + 1, startY],
    [startX, startY]
  ]
}

const decodePolygonToArray = (polygonString) => {
  try {
    const polygonArray = JSON.parse(polygonString)
    if (Array.isArray(polygonArray) && Array.isArray(polygonArray[0])) {
      return polygonArray
    }
  } catch {
    return decode(polygonString)
  }
  const errorMsg = `Error - unhandled polygon array ${polygonString}`
  throw new Error(errorMsg)
}

const decodePolygon = (polygonString) => {
  const polygonArray = decodePolygonToArray(polygonString)
  validatePolygon(polygonArray)
  return JSON.stringify(polygonArray)
}

const validatePolygon = (polygonArray) => {
  validateCoordinates(polygonArray)
  // must not exceed the maximum number of vertices (done on client side but additional server side validation as well)
  const MAX_POLYGON_VERTICES = 500
  if (polygonArray.length > MAX_POLYGON_VERTICES) {
    throw new Error(`Polygon must have no more than ${MAX_POLYGON_VERTICES} vertices`)
  }
  // must have at least 4 points
  if (polygonArray.length < 4) {
    throw new Error('Polygon must have a length of at least 4')
  }
  const first = polygonArray[0]
  const last = polygonArray.at(polygonArray.length - 1)
  // first coordinates must match last
  if (first[0] !== last[0] || first[1] !== last[1]) {
    throw new Error('First and last coordinates should match')
  }

  // Validate that the polygon is simple (non-self-intersecting)
  if (!isSimplePolygon(polygonArray)) {
    throw new Error('Polygon geometry is invalid - site boundary must not self-intersect, overlap, or retrace itself')
  }
}

const encodePolygon = (polygonArray) => {
  if (typeof polygonArray !== 'string') {
    const polygonString = JSON.stringify(polygonArray)
    return encode(JSON.parse(polygonString))
  }
  return encode(JSON.parse(polygonArray))
}

const encodeQueryPolygonIfRequired = (queryObject) => {
  if (queryObject.encodedPolygon || queryObject.encode === false) {
    return queryObject.encodedPolygon
  }
  return encodePolygon(queryObject.polygon)
}

// call like this: checkParamsForPolygon({...request.query, encode: false}) if you don't require an encodedPolygon
const checkParamsForPolygon = (queryObject) => {
  if (queryObject.polygon) {
    const polygonArray = polygonToArray(queryObject.polygon)
    validateCoordinates(polygonArray)
    validatePolygon(polygonArray)
  }
  const encodedPolygon = encodeQueryPolygonIfRequired(queryObject)
  const polygon = queryObject.polygon ? queryObject.polygon : decodePolygon(encodedPolygon)
  return {
    encodedPolygon,
    polygon
  }
}

const WEST = 0
const SOUTH = 1
const EAST = 2
const NORTH = 3

const getExtents = (polygon) => {
  polygon = polygonToArray(polygon)
  return polygon.reduce((acc, [x, y]) => {
    acc[WEST] = Math.min(acc[WEST], x)
    acc[SOUTH] = Math.min(acc[SOUTH], y)
    acc[EAST] = Math.max(acc[EAST], x)
    acc[NORTH] = Math.max(acc[NORTH], y)
    return acc
  }, [Infinity, Infinity, -Infinity, -Infinity])
}

const getDimensions = (polygon) => {
  const extents = getExtents(polygon)
  return {
    width: roundTo2Dp(extents[EAST] - extents[WEST]),
    height: roundTo2Dp(extents[NORTH] - extents[SOUTH])
  }
}

module.exports = {
  getArea,
  getAreaInHectares,
  polygonToArray,
  buffPolygon,
  polygonStartEnd,
  getCentreOfPolygon,
  decodePolygon,
  encodePolygon,
  checkParamsForPolygon,
  getExtents,
  getDimensions,
  isSimplePolygon,
  validatePolygon
}

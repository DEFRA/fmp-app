const {
  getArea,
  getAreaInHectares,
  polygonToArray,
  buffPolygon,
  polygonStartEnd,
  encodePolygon,
  checkParamsForPolygon,
  getExtents,
  getDimensions,
  isSimplePolygon,
  validatePolygon
} = require('../../../server/services/shape-utils')
const zeroAreaPolygons = require('./__mocks__/zeroAreaPolygons')
const { encode } = require('@mapbox/polyline')

describe('shape-utils - polygonToArray', () => {
  it('polygonToArray should return an array for polygon strings "[[0,0],[0,10],[10,10],[10,0]]"', async () => {
    const polygonString = '[[0,0],[0,10],[10,10],[10,0]]'
    expect(polygonToArray(polygonString)).toEqual([
      [0, 0],
      [0, 10],
      [10, 10],
      [10, 0]
    ])
  })

  it('polygonToArray should return an array for polygon array [[0,0],[0,10],[10,10],[10,0]]', async () => {
    const polygonString = [
      [0, 0],
      [0, 10],
      [10, 10],
      [10, 0]
    ]
    expect(polygonToArray(polygonString)).toEqual([
      [0, 0],
      [0, 10],
      [10, 10],
      [10, 0]
    ])
  })
})

describe('shape-utils - getArea/getAreaInHectares', () => {
  const polygonsToTest = [
    /* [polygonString, area in m^2 (Number), 'Hectares (String to 2 dp)] */
    [undefined, undefined, undefined],
    ['', undefined, undefined],
    ['[]', 0, '0'],
    ['[[10,10]]', 0, '0'], // Point has 0 area
    ['[[10,10],[20,20]]', 0, '0'], // Line has 0 area
    ['[[0,0],[0,10],[10,0]]', 50, '0.01'], // Triangle
    ['[[866,0],[1866,0],[2732,500],[2732,1500],[1866,2000],[866,2000],[0,1500],[0,500]]', 4598000, '459.8'], // Irregular Hexagon
    ['[[0,0],[0,10],[10,10],[10,0]]', 100, '0.01'], // Square
    ['[[0,0],[0,10],[15,10],[15,5],[10,5],[10,0]]', 125, '0.01'], // 2 Squares butted together (one of 1/2 size of the other)
    ['[[100,0],[100,100],[250,100],[250,50],[200,50],[200,0]]', 12500, '1.25'] // 2 offset Squares butted together (one of 1/2 size of the other)
  ]

  polygonsToTest.forEach(([polygonString, expectedSqMeters, expectedHectares]) => {
    it(`getArea should return ${expectedSqMeters} for ${polygonString}`, async () => {
      expect(getArea(polygonString)).toEqual(expectedSqMeters)
    })

    it(`getAreaInHectares should return ${expectedHectares} for ${polygonString}`, async () => {
      expect(getAreaInHectares(polygonString)).toEqual(expectedHectares)
    })
    // Now repeat the same tests, but with polygon as an array instead of a string
    const polygon = polygonString ? JSON.parse(polygonString) : undefined
    it(`getArea should return ${expectedSqMeters} for ${polygonString} when it is an array`, async () => {
      expect(getArea(polygon)).toEqual(expectedSqMeters)
    })

    it(
      `getAreaInHectares should return ${expectedHectares} for ${polygonString} when it is an array`,
      async () => {
        expect(getAreaInHectares(polygon)).toEqual(expectedHectares)
      }
    )
  })

  zeroAreaPolygons.forEach(([zeroAreaPolygon, expectedBuffedPolygon, expectedMinMaxXY]) => {
    it(
      `polygonStartEnd for ${JSON.stringify(zeroAreaPolygon)} should return ${JSON.stringify(expectedMinMaxXY)}`,
      async () => {
        expect(polygonStartEnd(zeroAreaPolygon)).toEqual(expectedMinMaxXY)
      }
    )

    it(
      `buffPolygon should convert ${JSON.stringify(zeroAreaPolygon)} to ${JSON.stringify(expectedBuffedPolygon)}`,
      async () => {
        expect(buffPolygon(zeroAreaPolygon)).toEqual(expectedBuffedPolygon)
      }
    )
  })
})
describe('shape-utils - encode / decode polygon', () => {
  const polygon = [[300111, 300111], [300111, 300112], [300112, 300112], [300112, 300111], [300111, 300111]]
  const encodedPolygon = encode(polygon)
  const polygonString = '[[300111,300111],[300111,300112],[300112,300112],[300112,300111],[300111,300111]]'

  describe('shape-utils - encodePolygon', () => {
    it('should process polygons into objects if they come through as arrays', async () => {
      expect(encodePolygon(polygon)).toEqual(encodedPolygon)
    })
    it('should process string polygons into objects', async () => {
      expect(encodePolygon(polygonString)).toEqual(encodedPolygon)
    })
  })

  describe('shape-utils - checkParamsForPolygon', () => {
    it('should encode polygon if a polygon array is parsed', async () => {
      expect(checkParamsForPolygon({ polygon: polygonString })).toEqual({ encodedPolygon, polygon: polygonString })
    })
    it('should decode encoded polygon if a encodedPolygon is parsed', async () => {
      expect(checkParamsForPolygon({ encodedPolygon })).toEqual({ encodedPolygon, polygon: polygonString })
    })
  })
})

describe('shape-utils - coordinate validation', () => {
  const ring = (...points) => JSON.stringify([[300000, 300000], ...points, [300000, 300000]])

  it.each([
    ['1e308', ring([300000, 1e308], [1e308, 1e308])],
    ['a coordinate west of UK extent', ring([-1, 300000], [300010, 300010])],
    ['a coordinate east of UK extent', ring([700001, 300000], [300010, 300010])],
    ['a coordinate south of UK extent', ring([300000, -1], [300010, 300010])],
    ['a coordinate north of UK extent', ring([300000, 1300001], [300010, 300010])],
    ['a non-numeric coordinate', ring([300000, 'abc'], [300010, 300010])],
    ['an empty string coordinate', ring([300000, ''], [300010, 300010])],
    ['a null coordinate', ring([300000, null], [300010, 300010])],
    ['a point with a missing coordinate', ring([300000], [300010, 300010])],
    ['a point that is not an array', ring(5, [300010, 300010])]
  ])('checkParamsForPolygon rejects %s in the polygon parameter', (_description, polygon) => {
    expect(() => checkParamsForPolygon({ polygon })).toThrow('Polygon coordinates must be numbers within the map extent')
  })

  it('checkParamsForPolygon accepts numeric strings and points on the UK extent edge', () => {
    const polygon = '[[0,0],["700000",0],[700000,1300000],[0,1300000],[0,0]]'
    expect(checkParamsForPolygon({ polygon, encode: false }).polygon).toBe(polygon)
  })

  it('decodes a polygon within range from an encoded polygon', () => {
    const polygon = [[300000, 500000], [300010, 500000], [300010, 500010], [300000, 500000]]
    expect(JSON.parse(checkParamsForPolygon({ encodedPolygon: encode(polygon) }).polygon)).toEqual(polygon)
  })

  it('rejects an encoded polygon whose decoded coordinates are out of range', () => {
    const encodedPolygon = encode([[0, 0], [0, 99999999], [99999999, 99999999], [0, 0]])
    expect(() => checkParamsForPolygon({ encodedPolygon })).toThrow('Polygon coordinates must be numbers within the map extent')
  })

  it('accepts a valid Scottish polygon with coordinates within the full UK British National Grid extent', () => {
    // Real Scottish coordinates (central Scotland/Edinburgh area)
    // Easting: 320000-330000, Northing: 670000-680000
    // This tests that the validation supports the full UK extent (0-700000, 0-1300000)
    // Previously this would fail with current England-only bounds (80000-660000, 0-660000)
    const scottishPolygon = '[[320000,670000],[330000,670000],[330000,680000],[320000,680000],[320000,670000]]'
    expect(checkParamsForPolygon({ polygon: scottishPolygon, encode: false }).polygon).toBe(scottishPolygon)
  })

  it('accepts a valid Scottish polygon passed as array', () => {
    // Test Scottish polygon in array format (not string)
    const scottishPolygon = [[325000, 675000], [335000, 675000], [335000, 685000], [325000, 685000], [325000, 675000]]
    expect(() => checkParamsForPolygon({ polygon: scottishPolygon, encode: false })).not.toThrow()
  })

  it('accepts coordinates at the far northern edge of the UK grid extent', () => {
    // Test coordinates near the maximum northing (1,300,000)
    // Currently this would fail with the old England-only bounds (max north: 660,000)
    const northernPolygon = '[[300000,1200000],[310000,1200000],[310000,1250000],[300000,1250000],[300000,1200000]]'
    expect(() => checkParamsForPolygon({ polygon: northernPolygon, encode: false })).not.toThrow()
  })
})

describe('shape-utils - polygon vertex count validation', () => {
  it('accepts a polygon with the maximum allowed vertices (500)', () => {
    // Create a valid circular/spiral polygon with 500 vertices (499 unique + 1 closing)
    const vertices = Array.from({ length: 499 }, (_, i) => {
      const angle = (i / 499) * Math.PI * 2
      const radius = 1000
      return [
        Math.round(300000 + radius * Math.cos(angle)),
        Math.round(500000 + radius * Math.sin(angle))
      ]
    })
    vertices.push(vertices[0]) // Close the polygon
    expect(() => validatePolygon(vertices)).not.toThrow()
  })

  it('rejects a polygon with more than 500 vertices', () => {
    const vertices = Array.from({ length: 500 }, (_, i) => [300000 + i, 500000 + (i % 100)])
    vertices.push(vertices[0]) // Close the polygon
    expect(() => validatePolygon(vertices)).toThrow()
  })

  it('accepts a typical UK polygon with normal vertex count', () => {
    // Test a standard polygon (5 vertices for rectangle)
    const polygon = '[[300000,500000],[310000,500000],[310000,510000],[300000,510000],[300000,500000]]'
    expect(() => checkParamsForPolygon({ polygon, encode: false })).not.toThrow()
  })
})

describe('shape-utils - non-simple polygon validation (CVE: unvalidated site boundary)', () => {
  // Self-looping polygon (sub-loop traced inside northern half)
  const subLoop = JSON.stringify([[348100, 311300], [348500, 311300], [348500, 311700], [348100, 311700], [348120, 311520], [348480, 311520], [348480, 311680], [348120, 311680], [348100, 311300]])
  it('should reject a self-looping polygon', () => {
    expect(() => checkParamsForPolygon({ polygon: subLoop })).toThrow('Polygon geometry is invalid')
  })

  it('should return false when polygon is invalid or causes an error', () => {
    // Test with invalid polygon that might cause an error in Turf processing
    const invalidPolygon = null
    expect(isSimplePolygon(invalidPolygon)).toBe(false)
  })
})

describe('shape-utils - getExtents/getDimensions', () => {
  const polygonsToTest = [
    /* [polygon, [west, south, east, north], { width, height }] */
    ['[[10,20],[30,50]]', [10, 20, 30, 50], { width: 20, height: 30 }], // Line
    ['[[0,0],[0,10],[10,10],[10,0],[0,0]]', [0, 0, 10, 10], { width: 10, height: 10 }], // Square
    ['[[-5,-15],[20,3],[7,42],[-5,-15]]', [-5, -15, 20, 42], { width: 25, height: 57 }], // Triangle spanning negative coordinates
    ['[[1.005,2.005],[3.115,7.225],[1.005,2.005]]', [1.005, 2.005, 3.115, 7.225], { width: 2.11, height: 5.22 }] // Decimals rounded to 2dp
  ]

  polygonsToTest.forEach(([polygonString, expectedExtents, expectedDimensions]) => {
    it(`getExtents should return ${JSON.stringify(expectedExtents)} for ${polygonString}`, async () => {
      expect(getExtents(polygonString)).toEqual(expectedExtents)
    })

    it(`getDimensions should return ${JSON.stringify(expectedDimensions)} for ${polygonString}`, async () => {
      expect(getDimensions(polygonString)).toEqual(expectedDimensions)
    })
  })

  it('getExtents should accept a polygon array', async () => {
    expect(getExtents([[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]])).toEqual([0, 0, 10, 10])
  })

  it('getExtents should unwrap a nested polygon array', async () => {
    expect(getExtents([[[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]]])).toEqual([0, 0, 10, 10])
  })

  it('getDimensions should accept a polygon array', async () => {
    expect(getDimensions([[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]])).toEqual({ width: 10, height: 10 })
  })
})

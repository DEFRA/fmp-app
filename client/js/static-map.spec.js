const mockArcgisCoreMocks = require('./__test-helpers__/arcgisCoreMocks')
jest.mock('@arcgis/core/Map', () => mockArcgisCoreMocks.Map)
jest.mock('@arcgis/core/views/MapView', () => mockArcgisCoreMocks.MapView)
jest.mock('@arcgis/core/layers/WMTSLayer', () => mockArcgisCoreMocks.WMTSLayer)
jest.mock('@arcgis/core/layers/support/TileInfo', () => mockArcgisCoreMocks.TileInfo)
jest.mock('@arcgis/core/geometry/Point', () => mockArcgisCoreMocks.Point)
jest.mock('@arcgis/core/geometry/Extent', () => mockArcgisCoreMocks.Extent)
jest.mock('@arcgis/core/layers/GraphicsLayer', () => mockArcgisCoreMocks.GraphicsLayer)
jest.mock('@arcgis/core/Graphic', () => mockArcgisCoreMocks.Graphic)
jest.mock('@arcgis/core/widgets/ScaleBar', () => mockArcgisCoreMocks.ScaleBar)
const mockWhenOnce = jest.fn()
jest.mock('@arcgis/core/core/reactiveUtils.js', () => ({ whenOnce: mockWhenOnce }))
jest.mock('@defra/fmp-map', () => ({
  FmpMap: { getDefraMapConfig: jest.fn() }
}))

const { FmpMap } = require('@defra/fmp-map')
const { showMap, doScreenshot, convertToImage } = require('./static-map.js')
const { createMapView } = require('./map-helpers.js')

const mockMapConstructor = mockArcgisCoreMocks.Map.default
const mockMapViewConstructor = mockArcgisCoreMocks.MapView.default
const mockGraphicsLayerConstructor = mockArcgisCoreMocks.GraphicsLayer.default
const mockGraphicConstructor = mockArcgisCoreMocks.Graphic.default
const mockGraphicsLayerAdd = jest.fn()

const polygonArray = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]

describe('static-map', () => {
  let mockView

  beforeEach(() => {
    FmpMap.getDefraMapConfig.mockResolvedValue({ fmpProxyUrl: 'http://localhost:3005' })
    mockArcgisCoreMocks.TileInfo.default.create.mockReturnValue({ lods: [] })
    mockMapConstructor.mockImplementation(function (args) { this.layers = args.layers })
    mockGraphicsLayerConstructor.mockImplementation(function (args) {
      this.args = args
      this.add = mockGraphicsLayerAdd
    })
    mockGraphicConstructor.mockImplementation(function (args) { Object.assign(this, args) })
    mockView = { on: jest.fn(), ui: { add: jest.fn(), padding: {} }, updating: false }
    mockMapViewConstructor.mockImplementation(function (args) {
      this.config = args
      Object.assign(this, mockView)
    })
    mockWhenOnce.mockResolvedValue()
    document.body.innerHTML = '<div class="esri-view-surface" tabindex="0" role="application"></div>'
  })

  describe('showMap', () => {
    const expectedNavigationValues = {
      actionMap: {
        mouseWheel: 'none',
      },
      browserTouchPanEnabled: false
    }
    it('should build a map with the base layer and a boundary graphics layer', async () => {
      await showMap(polygonArray)

      expect(mockGraphicsLayerConstructor).toHaveBeenCalledWith({ id: 'boundary', title: 'Site Boundary' })
      expect(mockGraphicsLayerAdd).toHaveBeenCalledWith(mockGraphicConstructor.mock.instances[0])
      const { layers } = mockMapConstructor.mock.calls[0][0]
      expect(layers[1]).toBe(mockGraphicsLayerConstructor.mock.instances[0])
    })

    it('should create a map view with default navigation and disable mouse-wheel zoom', async () => {
      const view = await showMap(polygonArray)

      expect(view.config.navigation).toEqual(expectedNavigationValues)
      const [, handler] = view.on.mock.calls.find(([name]) => name === 'mouse-wheel')
      const event = { stopPropagation: jest.fn() }
      handler(event)
      expect(event.stopPropagation).toHaveBeenCalled()
    })

    it('should centre the map on the polygon and show exactly the requested width when one is given', async () => {
      mockArcgisCoreMocks.Point.default.mockImplementation(function (args) { Object.assign(this, args) })
      mockArcgisCoreMocks.Extent.default.mockImplementation(function (args) { Object.assign(this, args) })

      const view = await showMap(polygonArray, 60)

      const { xmin, xmax, ymin, ymax } = view.config.extent
      expect(xmax - xmin).toBe(60)
      expect((xmin + xmax) / 2).toBe(5)
      expect((ymin + ymax) / 2).toBe(5)
      expect((ymax - ymin) / (xmax - xmin)).toBeCloseTo(768 / 912)
    })

    it('should use the extent around the polygon when no width is given', async () => {
      mockArcgisCoreMocks.Point.default.mockImplementation(function (args) { Object.assign(this, args) })
      mockArcgisCoreMocks.Extent.default.mockImplementation(function (args) { Object.assign(this, args) })

      const view = await showMap(polygonArray)

      const { xmin, xmax, ymin, ymax } = view.config.extent
      expect([xmin, ymin, xmax, ymax]).toEqual([-155, -125, 165, 135])
    })

    it('should default navigation the navigation values', () => {
      const view = createMapView({}, polygonArray)
      expect(view.config.navigation).toEqual(expectedNavigationValues)
    })

    it('should wait for the view to finish updating, then remove the map tabindex and role', async () => {
      const view = await showMap(polygonArray)

      const isReady = mockWhenOnce.mock.calls[0][0]
      view.updating = true
      expect(isReady()).toBe(false)
      const mapDiv = document.querySelector('.esri-view-surface')
      expect(mapDiv.hasAttribute('tabindex')).toBe(false)
      expect(mapDiv.hasAttribute('role')).toBe(false)
    })
  })

  describe('doScreenshot quality', () => {
    afterEach(() => window.history.replaceState({}, '', '/'))

    it.each([
      ['screen', { format: 'jpg', quality: 80, width: 1692, height: 1505 }],
      ['print', { format: 'png', width: 2256, height: 2006 }],
      [undefined, { format: 'jpg', quality: 80, width: 1692, height: 1505 }]
    ])('should take a screenshot for quality %s', async (quality, expected) => {
      window.history.replaceState({}, '', quality ? `/?quality=${quality}` : '/')
      document.body.innerHTML = '<img id="screenshot-image-not-ready"><div class="esri-component esri-scale-bar esri-widget"></div>'
      const view = { takeScreenshot: jest.fn().mockResolvedValue({ dataUrl: 'data:image/png;base64,abc' }) }

      await doScreenshot(view)

      expect(view.takeScreenshot).toHaveBeenCalledWith(expected)
    })
  })

  describe('doScreenshot', () => {
    beforeEach(() => {
      document.body.innerHTML = `
        <img id="screenshot-image-not-ready" />
        <div class="esri-component esri-scale-bar esri-widget">100 m</div>
      `
    })

    it('should take a screen quality screenshot by default and show it with a copy of the scale bar', async () => {
      const view = { takeScreenshot: jest.fn().mockResolvedValue({ dataUrl: 'data:image/png;base64,abc' }) }

      const result = await doScreenshot(view)

      expect(result).toBe(view)
      expect(view.takeScreenshot).toHaveBeenCalledWith({ format: 'jpg', quality: 80, width: 1692, height: 1505 })
      const image = document.getElementById('screenshot-image')
      expect(image.src).toBe('data:image/png;base64,abc')
      expect(document.getElementById('screenshot-image-not-ready')).toBeNull()
      expect(image.nextElementSibling.classList.contains('esri-scale-bar')).toBe(true)
      expect(document.querySelectorAll('.esri-scale-bar')).toHaveLength(2)
    })

    it('should put the copy of the scale bar inside the legend values when there is one', async () => {
      document.body.insertAdjacentHTML('beforeend', '<div class="map-legend-values"></div>')
      const view = { takeScreenshot: jest.fn().mockResolvedValue({ dataUrl: 'data:image/png;base64,abc' }) }

      await doScreenshot(view)

      expect(document.querySelector('.map-legend-values > .esri-scale-bar')).not.toBeNull()
    })

    it('should take the screenshot only once the view has finished updating', async () => {
      const view = { updating: true, takeScreenshot: jest.fn().mockResolvedValue({ dataUrl: 'data:image/png;base64,abc' }) }

      await convertToImage(view)

      const isReady = mockWhenOnce.mock.calls[0][0]
      expect(isReady()).toBe(false)
      view.updating = false
      expect(isReady()).toBe(true)
      expect(view.takeScreenshot).toHaveBeenCalled()
    })
  })
})

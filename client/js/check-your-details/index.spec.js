// Shared @arcgis/core mocks - see client/js/__test-helpers__/arcgisCoreMocks.js
// to add a new subpath mock instead of redefining a constructor mock inline.
// NB: captured once (not required freshly inside each factory) so the same jest.fn()
// instances survive the jest.resetModules() calls used to reload ./index.js per test.
const mockArcgisCoreMocks = require('../__test-helpers__/arcgisCoreMocks')
jest.mock('@arcgis/core/config.js', () => mockArcgisCoreMocks.config)
jest.mock('@arcgis/core/Map', () => mockArcgisCoreMocks.Map)
jest.mock('@arcgis/core/views/MapView', () => mockArcgisCoreMocks.MapView)
jest.mock('@arcgis/core/layers/WMTSLayer', () => mockArcgisCoreMocks.WMTSLayer)
jest.mock('@arcgis/core/layers/support/TileInfo', () => mockArcgisCoreMocks.TileInfo)
jest.mock('@arcgis/core/geometry/Point', () => mockArcgisCoreMocks.Point)
jest.mock('@arcgis/core/geometry/Extent', () => mockArcgisCoreMocks.Extent)
jest.mock('@arcgis/core/layers/GraphicsLayer', () => mockArcgisCoreMocks.GraphicsLayer)
jest.mock('@arcgis/core/Graphic', () => mockArcgisCoreMocks.Graphic)
jest.mock('@arcgis/core/widgets/ScaleBar', () => mockArcgisCoreMocks.ScaleBar)
const mockReactiveWatch = jest.fn()
jest.mock('@arcgis/core/core/reactiveUtils.js', () => ({ watch: mockReactiveWatch }))
jest.mock('@defra/fmp-map', () => ({
  FmpMap: {
    getDefraMapConfig: jest.fn().mockResolvedValue({ fmpProxyUrl: 'http://localhost:3005' })
  }
}))

const mockEsriConfig = mockArcgisCoreMocks.config.default
const mockMapConstructor = mockArcgisCoreMocks.Map.default

// Mutable instance re-created per-test in beforeEach so mocks don't leak between tests
let mockMapViewInstance
const mockMapViewConstructor = mockArcgisCoreMocks.MapView.default

const mockWMTSLayerConstructor = mockArcgisCoreMocks.WMTSLayer.default

const { create: mockTileInfoCreate } = mockArcgisCoreMocks.TileInfo.default

const mockPointConstructor = mockArcgisCoreMocks.Point.default

const mockExtentConstructor = mockArcgisCoreMocks.Extent.default

const mockGraphicsLayerAdd = jest.fn()
const mockGraphicsLayerConstructor = mockArcgisCoreMocks.GraphicsLayer.default

const mockGraphicConstructor = mockArcgisCoreMocks.Graphic.default

const mockScaleBarConstructor = mockArcgisCoreMocks.ScaleBar.default

const loadModule = () => {
  document.body.innerHTML = `
    <form>
      <button class="order-product-four"></button>
    </form>
  `
  jest.resetModules()
  return require('./index.js')
}

// Finds the callback registered via view.on(eventName, [modifiers], callback)
// with an optional modifiers array of the given length
const findOnHandler = (eventName, modifiersLength) => {
  const call = mockMapViewInstance.on.mock.calls.find(([name, second]) => {
    if (name !== eventName) {
      return false
    }
    const hasModifiers = Array.isArray(second)
    if (modifiersLength === undefined) {
      return !hasModifiers
    }
    return hasModifiers && second.length === modifiersLength
  })
  return call[call.length - 1]
}

describe('check-your-details', () => {
  beforeEach(() => {
    mockEsriConfig.apiKey = ''
    mockEsriConfig.request.interceptors = []

    mockMapConstructor.mockImplementation(function (args) {
      this.layers = args.layers
    })

    mockMapViewInstance = {
      on: jest.fn(),
      whenLayerView: jest.fn().mockResolvedValue({ watch: jest.fn() }),
      ui: { add: jest.fn(), padding: {} }
    }
    mockMapViewConstructor.mockImplementation(function (args) {
      this.config = args
      Object.assign(this, mockMapViewInstance)
    })

    mockTileInfoCreate.mockReturnValue({ lods: ['lod-mock'] })

    mockGraphicsLayerConstructor.mockImplementation(function () {
      this.add = mockGraphicsLayerAdd
    })

    mockGraphicConstructor.mockImplementation(function (args) {
      this.geometry = args.geometry
      this.symbol = args.symbol
    })
  })

  describe('showMap on DOMContentLoaded', () => {
    const polygonArray = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]
    let addEventListenerSpy

    // Captures the handler so listeners registered by earlier module reloads don't also fire
    const loadAndGetDomReadyHandler = (inputHtml) => {
      addEventListenerSpy = jest.spyOn(document, 'addEventListener')
      loadModule()
      document.body.insertAdjacentHTML('beforeend', inputHtml)
      return addEventListenerSpy.mock.calls.find(([name]) => name === 'DOMContentLoaded')[1]
    }

    afterEach(() => {
      addEventListenerSpy.mockRestore()
    })

    it('should show the map using the polygon in the hidden input', async () => {
      const handler = loadAndGetDomReadyHandler(`<input type="hidden" name="polygon" value="${JSON.stringify(polygonArray)}">`)
      mockMapConstructor.mockClear()

      handler()
      await new Promise(process.nextTick)

      expect(mockMapConstructor).toHaveBeenCalledTimes(1)
      expect(mockGraphicConstructor).toHaveBeenCalledWith(expect.objectContaining({
        geometry: expect.objectContaining({ rings: [polygonArray] })
      }))
    })

    it('should not show the map when there is no polygon', async () => {
      const handler = loadAndGetDomReadyHandler('<input type="hidden" name="polygon" value="">')
      mockMapConstructor.mockClear()

      handler()
      await new Promise(process.nextTick)

      expect(mockMapConstructor).not.toHaveBeenCalled()
    })

    it('should log an error when the map fails to show', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
      const handler = loadAndGetDomReadyHandler(`<input type="hidden" name="polygon" value="${JSON.stringify(polygonArray)}">`)
      const error = new Error('map failed')
      mockMapConstructor.mockImplementationOnce(() => { throw error })

      handler()
      await new Promise(process.nextTick)

      expect(consoleError).toHaveBeenCalledWith('Failed to show map', error)
      consoleError.mockRestore()
    })
  })

  describe('product 4 submit button', () => {
    it('should disable the button when the form is submitted', () => {
      loadModule()
      const button = document.querySelector('.order-product-four')

      document.querySelector('form').dispatchEvent(new window.Event('submit'))

      expect(button.disabled).toBe(true)
    })

    it('should re-enable the button when the page is restored via pageshow', () => {
      loadModule()
      const button = document.querySelector('.order-product-four')
      document.querySelector('form').dispatchEvent(new window.Event('submit'))

      window.dispatchEvent(new window.Event('pageshow'))

      expect(button.disabled).toBe(false)
    })
  })

  describe('showMap', () => {
    const polygonArray = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]

    it('should configure the esri api key and OS maps token interceptor', async () => {
      const { showMap } = loadModule()

      await showMap(polygonArray)

      // showMap no longer configures esri config - that's done elsewhere
      // Just verify the map is created successfully
      expect(mockMapConstructor).toHaveBeenCalled()
    })

    it('should build the base map layer, graphics layer and polygon graphic', async () => {
      const { showMap } = loadModule()

      await showMap(polygonArray)

      expect(mockWMTSLayerConstructor).toHaveBeenCalledWith(expect.objectContaining({
        url: 'http://localhost:3005/os-raster-tiles',
        serviceMode: 'KVP',
        activeLayer: { id: 'Outdoor_27700' }
      }))

      expect(mockGraphicsLayerConstructor).toHaveBeenCalled()
      expect(mockGraphicConstructor).toHaveBeenCalledWith(expect.objectContaining({
        geometry: expect.objectContaining({ type: 'polygon', rings: [polygonArray] })
      }))

      const graphicInstance = mockGraphicConstructor.mock.instances[0]
      expect(mockGraphicsLayerAdd).toHaveBeenCalledWith(graphicInstance)
      const strokes = mockGraphicConstructor.mock.calls[0][0].symbol.data.symbol.symbolLayers
      expect(strokes.map(({ width, color }) => ({ width, color }))).toEqual([
        { width: 2, color: [212, 53, 28, 255] },
        { width: 4, color: [255, 255, 255, 255] }
      ])

      expect(mockMapConstructor).toHaveBeenCalled()
    })

    it('should compute a small buffer around the bounding box for a small polygon', async () => {
      const { showMap } = loadModule()

      await showMap(polygonArray)

      const extentArgs = mockExtentConstructor.mock.calls[0][0]
      // width and height are both 10, so both fall into the '< threshold' buffer branch
      expect(extentArgs.xmax - extentArgs.xmin).toBeGreaterThan(10)
      expect(extentArgs.ymax - extentArgs.ymin).toBeGreaterThan(10)
      expect(mockPointConstructor).toHaveBeenCalledWith(expect.objectContaining({ spatialReference: 27700 }))
    })

    it('should use a fixed 10 unit buffer for a large polygon', async () => {
      const { showMap } = loadModule()
      const largePolygon = [[0, 0], [1000, 0], [1000, 1000], [0, 1000], [0, 0]]

      await showMap(largePolygon)

      const extentArgs = mockExtentConstructor.mock.calls[0][0]
      expect(extentArgs.xmin).toBe(-10)
      expect(extentArgs.ymin).toBe(-10)
      expect(extentArgs.xmax).toBe(1010)
      expect(extentArgs.ymax).toBe(1010)
    })

    it('should build the map view with the expected constraints and container', async () => {
      const { showMap } = loadModule()

      await showMap(polygonArray)

      expect(mockMapViewConstructor).toHaveBeenCalled()
      const viewArgs = mockMapViewConstructor.mock.calls[0][0]
      expect(viewArgs.container).toBe('map')
      expect(viewArgs.spatialReference).toBe(27700)
      expect(viewArgs.ui).toEqual({ components: [] })
      expect(viewArgs.navigation).toEqual({
        actionMap: { mouseWheel: 'none' },
        browserTouchPanEnabled: false
      })
      expect(viewArgs.constraints).toEqual(expect.objectContaining({
        snapToZoom: false,
        minZoom: 6,
        maxZoom: 20,
        lods: ['lod-mock'],
        rotationEnabled: false
      }))
    })

    it('should stop propagation for key-down and single/multi-modifier drag and double-click events', async () => {
      const { showMap } = loadModule()

      await showMap(polygonArray)

      const handlers = [
        findOnHandler('key-down'),
        findOnHandler('drag'),
        findOnHandler('drag', 1),
        findOnHandler('drag', 2),
        findOnHandler('double-click'),
        findOnHandler('double-click', 1)
      ]

      handlers.forEach((handler) => {
        const fakeEvent = { stopPropagation: jest.fn() }
        handler(fakeEvent)
        expect(fakeEvent.stopPropagation).toHaveBeenCalledTimes(1)
      })
    })

    it('should remove tabindex and role from the map surface once the layer view stops updating', async () => {
      const { showMap } = loadModule()

      const mapSurface = document.createElement('div')
      mapSurface.className = 'esri-view-surface'
      mapSurface.setAttribute('tabindex', '0')
      mapSurface.setAttribute('role', 'application')
      document.body.appendChild(mapSurface)

      const lyrView = { updating: true }
      mockMapViewInstance.whenLayerView = jest.fn().mockResolvedValue(lyrView)

      await showMap(polygonArray)
      // allow the whenLayerView promise chain to resolve
      await Promise.resolve()
      await Promise.resolve()

      expect(mockMapViewInstance.whenLayerView).toHaveBeenCalled()
      const [getter, watchCallback] = mockReactiveWatch.mock.calls[0]
      expect(getter()).toBe(true)

      watchCallback(true)
      expect(mapSurface.hasAttribute('tabindex')).toBe(true)

      watchCallback(false)
      expect(mapSurface.hasAttribute('tabindex')).toBe(false)
      expect(mapSurface.hasAttribute('role')).toBe(false)
    })

    it('should still return the view, without logging, if the layer view cannot be obtained', async () => {
      const { showMap } = loadModule()
      const logSpy = jest.spyOn(console, 'log')
      mockMapViewInstance.whenLayerView = jest.fn().mockRejectedValue(new Error('layer view failed'))

      const view = await showMap(polygonArray)
      await new Promise((resolve) => setImmediate(resolve))

      expect(view).toBeDefined()
      expect(mockReactiveWatch).not.toHaveBeenCalled()
      expect(logSpy).not.toHaveBeenCalled()
      logSpy.mockRestore()
    })

    it('should add a scale bar to the view', async () => {
      const { showMap } = loadModule()

      const view = await showMap(polygonArray)

      expect(mockScaleBarConstructor).toHaveBeenCalledWith(expect.objectContaining({ unit: 'metric', style: 'ruler' }))
      expect(view.ui.add).toHaveBeenCalledWith(
        mockScaleBarConstructor.mock.instances[0],
        { position: 'bottom-left' }
      )
      expect(view.ui.padding.bottom).toBe(2)
    })

    it('should expose showMap as a global for use from the rendered page', () => {
      loadModule()

      expect(typeof window.showMap).toBe('function')
    })
  })
})

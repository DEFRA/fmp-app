const mockShowMap = jest.fn()
const mockConvertToImage = jest.fn()
jest.mock('../static-map.js', () => ({ showMap: mockShowMap, convertToImage: mockConvertToImage }))
const mockVectorTileLayer = jest.fn()
jest.mock('@arcgis/core/layers/VectorTileLayer.js', () => ({ __esModule: true, default: mockVectorTileLayer }))
const mockFeatureLayer = jest.fn()
jest.mock('@arcgis/core/layers/FeatureLayer.js', () => ({ __esModule: true, default: mockFeatureLayer }))
const mockCreateStackedLineSymbol = jest.fn()
jest.mock('../map-helpers.js', () => ({ createStackedLineSymbol: mockCreateStackedLineSymbol }))
jest.mock('@arcgis/core/assets.js', () => ({}))
jest.mock('axios', () => ({ post: jest.fn() }))
const mockCreateStackedLineSymbolCalls = []
mockCreateStackedLineSymbol.mockImplementation((layers) => {
  mockCreateStackedLineSymbolCalls.push(layers)
  return 'stacked-line-symbol'
})

const axios = require('axios')
const { showMapAsImage, getPdf, initialisePage } = require('./product-1-client.js')

const flushPromises = () => new Promise((resolve) => setImmediate(resolve))

const readFile = (file) => new Promise((resolve) => {
  const reader = new window.FileReader()
  reader.onload = () => resolve(reader.result)
  reader.readAsText(file)
})

describe('product-1-client', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe('showMapAsImage', () => {
    const polygonArray = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]
    let view

    beforeEach(() => {
      document.body.innerHTML = '<div id="map--result"></div>'
      const boundaryLayer = { id: 'boundary' }
      view = {
        map: {
          layers: { add: jest.fn() },
          allLayers: { items: [{ id: 'base' }, boundaryLayer, { id: 'flood-zones' }, { id: 'main-rivers' }] },
          reorder: jest.fn(),
          destroy: jest.fn()
        }
      }
      mockShowMap.mockResolvedValue(view)
      mockConvertToImage.mockImplementation(async (v) => v)
      mockVectorTileLayer.mockImplementation(function (args) { Object.assign(this, args) })
      mockFeatureLayer.mockImplementation(function (args) { Object.assign(this, args) })
    })

    it('should add the flood zones, main rivers, flood storage and flood defences layers to the map', async () => {
      await showMapAsImage(polygonArray, 240)

      expect(mockShowMap).toHaveBeenCalledWith(polygonArray, 240)
      expect(mockVectorTileLayer).toHaveBeenCalledWith(expect.objectContaining({
        id: 'flood-zones', url: '/proxy/esri-tiles/flood-zones', opacity: 0.5
      }))
      expect(mockFeatureLayer).toHaveBeenCalledWith(expect.objectContaining({
        id: 'main-rivers',
        url: '/proxy/esri-service/main-rivers/FeatureServer',
        renderer: { type: 'simple', symbol: 'stacked-line-symbol' }
      }))
      expect(mockFeatureLayer).toHaveBeenCalledWith(expect.objectContaining({
        id: 'flood-storage',
        url: '/proxy/esri-service/flood-storage/FeatureServer',
        renderer: expect.objectContaining({ type: 'simple' })
      }))
      expect(mockFeatureLayer).toHaveBeenCalledWith(expect.objectContaining({
        id: 'flood-defences',
        url: '/proxy/esri-service/flood-defences/FeatureServer',
        renderer: {
          type: 'simple',
          symbol: { type: 'simple-line', width: '3px', color: '#f47738' }
        }
      }))
      expect(view.map.layers.add).toHaveBeenCalledWith(mockVectorTileLayer.mock.instances[0])
      expect(view.map.layers.add).toHaveBeenCalledWith(mockFeatureLayer.mock.instances[0])
      expect(view.map.layers.add).toHaveBeenCalledWith(mockFeatureLayer.mock.instances[1])
      expect(view.map.layers.add).toHaveBeenCalledWith(mockFeatureLayer.mock.instances[2])
    })

    it('should draw main rivers as a dark line over a wider white line', async () => {
      await showMapAsImage(polygonArray)

      expect(mockCreateStackedLineSymbolCalls).toContainEqual([
        { width: 3, color: [18, 57, 61, 255], capStyle: 'Butt', joinStyle: 'Round' },
        { width: 5, color: [255, 255, 255, 255], capStyle: 'Butt', joinStyle: 'Round' }
      ])
    })

    it('should draw flood storage as crossed hatching with white halos', async () => {
      await showMapAsImage(polygonArray)

      const floodStorageCall = mockFeatureLayer.mock.calls.find(([args]) => args.id === 'flood-storage')
      const symbolLayers = floodStorageCall[0].renderer.symbol.data.symbol.symbolLayers

      expect(symbolLayers).toHaveLength(5)
      expect(symbolLayers[0]).toEqual({
        type: 'CIMSolidStroke',
        enable: true,
        width: 1,
        color: [18, 57, 61, 255]
      })
      expect(symbolLayers.slice(1).map(({ rotation }) => rotation)).toEqual([45, 135, 45, 135])
      expect(symbolLayers.slice(1).map((layer) => layer.lineSymbol.symbolLayers[0].width)).toEqual([1, 1, 2, 2])
    })

    it('should move the boundary to the top, convert the map to an image, then destroy the map', async () => {
      const boundaryLayer = view.map.allLayers.items[1]

      await showMapAsImage(polygonArray)

      expect(view.map.reorder).toHaveBeenCalledWith(boundaryLayer, 3)
      expect(mockConvertToImage).toHaveBeenCalledWith(view)
      expect(view.map.destroy).toHaveBeenCalled()
      expect(document.getElementById('map--result')).toBeNull()
    })

    it('should remove the please wait message and enable the buttons once the image is ready', async () => {
      document.body.innerHTML += `
        <p class="please-wait">Please wait</p>
        <button id="print-button" disabled aria-disabled="true"></button>
        <button id="download-pdf-button" disabled aria-disabled="true"></button>`
      mockShowMap.mockResolvedValue(view)

      await showMapAsImage(polygonArray)

      expect(document.querySelector('.please-wait')).toBeNull()
      ;['print-button', 'download-pdf-button'].forEach((id) => {
        const button = document.getElementById(id)
        expect(button.disabled).toBe(false)
        expect(button.hasAttribute('aria-disabled')).toBe(false)
      })
    })

    it('should log, and not throw, if the map cannot be created', async () => {
      const error = new Error('map failed')
      mockShowMap.mockRejectedValue(error)

      await expect(showMapAsImage(polygonArray)).resolves.toBeUndefined()

      expect(console.log).toHaveBeenCalledWith(error)
      expect(mockConvertToImage).not.toHaveBeenCalled()
    })

    it('should log, and not throw, if showMap throws synchronously', async () => {
      const error = new Error('sync failure')
      mockShowMap.mockImplementation(() => { throw error })

      await expect(showMapAsImage(polygonArray)).resolves.toBeUndefined()

      expect(console.log).toHaveBeenCalledWith(error)
    })
  })

  describe('initialisePage', () => {
    it('should wire up the print and pdf buttons and render the map from the polygon data attribute', async () => {
      document.body.innerHTML = `
        <button id="print-button"></button>
        <button id="download-pdf-button"></button>
        <div id="map--result" data-polygon="[[0,0],[10,0],[10,10],[0,0]]" data-map-width="600"></div>`
      mockShowMap.mockResolvedValue({ map: { layers: { add: jest.fn() }, allLayers: { items: [{}, {}] }, reorder: jest.fn(), destroy: jest.fn() } })
      mockConvertToImage.mockResolvedValue()
      window.print = jest.fn()

      await initialisePage()
      document.getElementById('print-button').click()

      expect(mockShowMap).toHaveBeenCalledWith([[0, 0], [10, 0], [10, 10], [0, 0]], 600)
      expect(window.print).toHaveBeenCalled()
    })

    it('should download the pdf when the pdf button is clicked', async () => {
      document.body.innerHTML = `
        <button id="print-button"></button>
        <button id="download-pdf-button"></button>
        <div id="map--result" data-polygon="[[0,0],[10,0],[10,10],[0,0]]"></div>`
      mockShowMap.mockResolvedValue({ map: { layers: { add: jest.fn() }, allLayers: { items: [{}, {}] }, reorder: jest.fn(), destroy: jest.fn() } })
      mockConvertToImage.mockResolvedValue()
      globalThis.fetch = jest.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve('css'), blob: () => Promise.resolve(new Blob(['png'], { type: 'image/png' })) }))
      axios.post.mockResolvedValue({ data: 'pdf-bytes' })
      window.URL.createObjectURL = jest.fn(() => 'blob:pdf-url')
      jest.spyOn(window.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

      await initialisePage()
      document.getElementById('download-pdf-button').click()
      await flushPromises()

      expect(axios.post).toHaveBeenCalledWith('/proxy/gotenberg', expect.any(window.FormData), { responseType: 'blob' })
    })
  })

  describe('getPdf', () => {
    let appendSpy
    let clickSpy

    beforeEach(() => {
      document.head.innerHTML = `
        <link rel="stylesheet" href="/assets/application.css">
        <link rel="stylesheet" href="/node_modules/govuk-frontend/all.css">
        <link rel="icon" href="/assets/favicon.ico">
        <script src="/assets/product-1-client.js"></script>
      `
      document.body.innerHTML = '<h1>Flood map</h1><img src="/assets/images/ea-logo.svg"><script>window.showMapAsImage()</script>'
      globalThis.fetch = jest.fn((url) => Promise.resolve({ ok: true, text: () => Promise.resolve(`css from ${url}`), blob: () => Promise.resolve(new Blob(['png'], { type: 'image/png' })) }))
      window.URL.createObjectURL = jest.fn(() => 'blob:pdf-url')
      axios.post.mockResolvedValue({ data: 'pdf-bytes' })
      appendSpy = jest.spyOn(window.FormData.prototype, 'append')
      clickSpy = jest.spyOn(window.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    })

    const getAppendedFiles = () => appendSpy.mock.calls.map(([, file]) => file)

    it('should send the page html and css to gotenberg', async () => {
      await getPdf()
      await flushPromises()

      expect(globalThis.fetch).toHaveBeenCalledWith('/assets/application.css', { method: 'GET', cache: 'force-cache' })
      expect(globalThis.fetch).toHaveBeenCalledWith('/assets/product-1.css', { method: 'GET', cache: 'force-cache' })
      expect(getAppendedFiles().map((file) => file.name)).toEqual(['index.html', 'application.css', 'product-1.css', 'ea-logo.svg'])
      expect(await readFile(getAppendedFiles()[0])).toContain('src="ea-logo.svg"')
      expect(await readFile(getAppendedFiles()[1])).toBe('css from /assets/application.css')
      expect(axios.post).toHaveBeenCalledWith('/proxy/gotenberg', expect.any(window.FormData), { responseType: 'blob' })
    })

    it('should send inline images as separate binary files and skip the network idle wait', async () => {
      document.body.innerHTML = '<img id="map" src="data:image/png;base64,iVBORw0KGgo=">'

      await getPdf()
      await flushPromises()

      const html = await readFile(getAppendedFiles()[0])
      expect(html).toContain('src="image-0.png"')
      expect(html).not.toContain('base64')
      expect(appendSpy.mock.calls.map(([, file]) => file.name).filter(Boolean)).toContain('image-0.png')
      expect(appendSpy).toHaveBeenCalledWith('skipNetworkIdleEvent', 'true')
      expect(appendSpy).toHaveBeenCalledWith('preferCssPageSize', 'true')
    })

    it('should strip scripts and non-local stylesheets, and flatten stylesheet paths for gotenberg', async () => {
      await getPdf()
      await flushPromises()

      const html = await readFile(getAppendedFiles()[0])
      expect(html.startsWith('<!DOCTYPE html>\n<html')).toBe(true)
      expect(html).toContain('<h1>Flood map</h1>')
      expect(html).not.toContain('<script')
      expect(html).toContain('<link rel="stylesheet" href="application.css">')
      expect(html).not.toContain('node_modules')
      expect(html).not.toContain('favicon')
      // the live page is left untouched
      expect(document.querySelectorAll('script')).toHaveLength(2)
    })

    it('should download the returned pdf', async () => {
      await getPdf()
      await flushPromises()

      expect(window.URL.createObjectURL).toHaveBeenCalledWith(expect.any(window.Blob))
      const link = clickSpy.mock.instances[0]
      expect(link.href).toBe('blob:pdf-url')
      expect(link.getAttribute('download')).toBe('file.pdf')
    })

    it('should log the error message if the pdf request fails', async () => {
      axios.post.mockRejectedValue(new Error('gotenberg unavailable'))

      await getPdf()
      await flushPromises()

      expect(console.log).toHaveBeenCalledWith('gotenberg unavailable')
      expect(clickSpy).not.toHaveBeenCalled()
    })

    it('should still send the pdf request, without the logo, if the logo cannot be loaded', async () => {
      globalThis.fetch = jest.fn((url) => Promise.resolve(
        url.endsWith('.svg') ? { ok: false, status: 404 } : { ok: true, text: () => Promise.resolve('css') }
      ))

      await getPdf()
      await flushPromises()

      expect(console.log).toHaveBeenCalledWith('Unable to load /assets/images/ea-logo.svg: 404')
      expect(getAppendedFiles().map((file) => file.name)).not.toContain('ea-logo.svg')
      expect(axios.post).toHaveBeenCalled()
    })
  })
})

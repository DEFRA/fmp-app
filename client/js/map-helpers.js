import { FmpMap } from '@defra/fmp-map'
import MapView from '@arcgis/core/views/MapView'
import WMTSLayer from '@arcgis/core/layers/WMTSLayer'
import TileInfo from '@arcgis/core/layers/support/TileInfo'
import Point from '@arcgis/core/geometry/Point'
import Extent from '@arcgis/core/geometry/Extent'
import Graphic from '@arcgis/core/Graphic'
import ScaleBar from '@arcgis/core/widgets/ScaleBar'
import { polygon, centroid, bbox } from '@turf/turf'

export const spatialReference = 27700 // NOSONAR

const buffBoundingBox = (bBox) => {
  const width = bBox[2] - bBox[0] // NOSONAR
  const height = bBox[3] - bBox[1] // NOSONAR
  const widthBuff = width < 300 ? (320 - width) / 2 : 10 // NOSONAR
  const heightBuff = height < 240 ? (260 - height) / 2 : 10 // NOSONAR
  return [
    bBox[0] - widthBuff,
    bBox[1] - heightBuff,
    bBox[2] + widthBuff, // NOSONAR
    bBox[3] + heightBuff // NOSONAR
  ]
}

const getCentreAndExtents = (polygonArray) => {
  const turfPolygon = polygon([polygonArray])
  const turfCentre = centroid(turfPolygon)
  const turfBBox = buffBoundingBox(bbox(turfPolygon))
  const center = new Point({ x: turfCentre.geometry.coordinates[0], y: turfCentre.geometry.coordinates[1], spatialReference })
  const extent = new Extent({ xmin: turfBBox[0], ymin: turfBBox[1], xmax: turfBBox[2], ymax: turfBBox[3], spatialReference }) // NOSONAR
  return { center, extent }
}

// The product-1 map container is 912 x 768px, so the extent keeps that aspect ratio to show exactly the requested width
const PRODUCT_1_MAP_ASPECT_RATIO = 768 / 912 // NOSONAR

const getFixedWidthExtent = (center, widthInMetres) => {
  const halfWidth = widthInMetres / 2
  const halfHeight = halfWidth * PRODUCT_1_MAP_ASPECT_RATIO
  return new Extent({
    xmin: center.x - halfWidth,
    ymin: center.y - halfHeight,
    xmax: center.x + halfWidth,
    ymax: center.y + halfHeight,
    spatialReference
  })
}

// Builds a line symbol from stacked strokes. CIM draws the first stroke on top.
export const createStackedLineSymbol = (strokes) => ({
  type: 'cim',
  data: {
    type: 'CIMSymbolReference',
    symbol: {
      type: 'CIMLineSymbol',
      symbolLayers: strokes.map(({ width, color, ...rest }) => ({
        type: 'CIMSolidStroke',
        enable: true,
        width,
        color,
        ...rest
      }))
    }
  }
})

export const createBoundaryGraphic = (polygonArray) => new Graphic({
  geometry: { type: 'polygon', rings: [polygonArray], spatialReference },
  symbol: createStackedLineSymbol([
    { width: 2, color: [212, 53, 28, 255] }, // NOSONAR
    { width: 4, color: [255, 255, 255, 255] } // NOSONAR
  ])
})

export const createBaseMapLayer = async () => {
  const { fmpProxyUrl } = await FmpMap.getDefraMapConfig()
  return new WMTSLayer({
    url: `${fmpProxyUrl}/os-raster-tiles`,
    serviceMode: 'KVP',
    activeLayer: {
      id: 'Outdoor_27700'
    }
  })
}

const disableZoomInteractions = (view) => {
  view.on('key-down', (event) => event.stopPropagation())
  view.on('drag', (event) => event.stopPropagation())
  view.on('drag', ['Shift'], (event) => event.stopPropagation())
  view.on('drag', ['Shift', 'Control'], (event) => event.stopPropagation())
  view.on('double-click', (event) => event.stopPropagation())
  view.on('double-click', ['Control'], (event) => event.stopPropagation())
}

export const removeMapAccessibilityAttributes = () => {
  const mapDiv = document.getElementsByClassName('esri-view-surface')[0]
  mapDiv.removeAttribute('tabindex')
  mapDiv.removeAttribute('role')
}

export const createMapView = (map, polygonArray, mapWidthInMetres) => {
  const { center, extent: defaultExtent } = getCentreAndExtents(polygonArray)
  const extent = mapWidthInMetres ? getFixedWidthExtent(center, mapWidthInMetres) : defaultExtent

  const view = new MapView({
    map,
    container: 'map',
    spatialReference,
    center,
    extent,
    ui: { components: [] }, // Removes Zoom Buttons and attribution
    navigation: {
      actionMap: { mouseWheel: 'none' },
      browserTouchPanEnabled: false
    },
    constraints: {
      snapToZoom: false,
      minZoom: 6, // NOSONAR
      maxZoom: 20, // NOSONAR
      lods: TileInfo.create({ spatialReference: { wkid: spatialReference } }).lods,
      rotationEnabled: false
    }
  })
  disableZoomInteractions(view)

  const scaleBar = new ScaleBar({ view, unit: 'metric', style: 'ruler' }) // NOSONAR
  view.ui.add(scaleBar, { position: 'bottom-left' })
  view.ui.padding.bottom = 2 // NOSONAR - creates a small gap (rather than the default 14 px) below the scale bar.
  return view
}

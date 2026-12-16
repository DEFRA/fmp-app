import ArcGisMap from '@arcgis/core/Map'
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer'
import { whenOnce } from '@arcgis/core/core/reactiveUtils.js'
import {
  createBaseMapLayer,
  createBoundaryGraphic,
  createMapView,
  removeMapAccessibilityAttributes
} from './map-helpers.js'

const showMap = async (polygonArray, mapWidthInMetres) => {
  const baseMapLayer = await createBaseMapLayer()
  const graphicsLayer = new GraphicsLayer({ id: 'boundary', title: 'Site Boundary' })
  graphicsLayer.add(createBoundaryGraphic(polygonArray))

  const myMap = new ArcGisMap({
    layers: [baseMapLayer, graphicsLayer]
  })

  const view = createMapView(myMap, polygonArray, mapWidthInMetres)
  view.on('mouse-wheel', (event) => event.stopPropagation())

  return whenOnce(() => !view.updating).then(() => {
    removeMapAccessibilityAttributes()
    return view
  })
}

// Base size is the 300dpi equivalent of the 722×642 map container. Smaller JPEGs make the PDF much faster to generate.
const MAP_CONTAINER_WIDTH_PX = 722 // NOSONAR
const MAP_CONTAINER_HEIGHT_PX = 642 // NOSONAR
const CSS_DPI = 96 // NOSONAR
const PRINT_DPI = 300 // NOSONAR
const PRINT_RESOLUTION_FACTOR = PRINT_DPI / CSS_DPI
const SCREENSHOT_BASE_WIDTH_PX = Math.round(MAP_CONTAINER_WIDTH_PX * PRINT_RESOLUTION_FACTOR) // 2256
const SCREENSHOT_BASE_HEIGHT_PX = Math.round(MAP_CONTAINER_HEIGHT_PX * PRINT_RESOLUTION_FACTOR) // 2006

const SCREENSHOT_OPTIONS_BY_QUALITY = {
  print: { format: 'png', scale: 1 },
  screen: { format: 'jpg', quality: 80, scale: 0.75 }
}

const getScreenshotOptions = () => {
  const requested = new URLSearchParams(globalThis.location.search).get('quality')
  const { scale, ...options } = SCREENSHOT_OPTIONS_BY_QUALITY[requested] ?? SCREENSHOT_OPTIONS_BY_QUALITY.screen
  return { ...options, width: Math.round(SCREENSHOT_BASE_WIDTH_PX * scale), height: Math.round(SCREENSHOT_BASE_HEIGHT_PX * scale) }
}

export const doScreenshot = (view) => {
  return view.takeScreenshot(getScreenshotOptions()).then(function (screenshot) {
    const imageElement = document.getElementById('screenshot-image-not-ready')
    imageElement.src = screenshot.dataUrl
    imageElement.id = 'screenshot-image'
    // The screenshot image does not have a scaleBar.
    // So, we move the scaleBar out of the map and into the legend values (or after the image if there is
    // no legend) and use css to place it
    const scaleBarClone = document.querySelector('.esri-component.esri-scale-bar.esri-widget').cloneNode(true)
    const legend = document.querySelector('.map-legend-values')
    if (legend) {
      legend.append(scaleBarClone)
    } else {
      imageElement.after(scaleBarClone)
    }
    return view
  })
}

export const convertToImage = async (view) => {
  return whenOnce(() => !view.updating).then(() => doScreenshot(view))
}

// Add these as globals so they can be called from the html page, which will inject the polygon.
// This approach avoids the need to import this as a module, which limits browser compatibility.
window.showMap = showMap
// Also export the methods, so they can be used for unit testing
export { showMap }

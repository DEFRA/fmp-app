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

// 300dpi equivalent of the 722×642 map container (screen is 96dpi, scale factor = 300/96 ≈ 3.125)
export const doScreenshot = (view) => {
  return view.takeScreenshot({ format: 'png', width: 2256, height: 2006 }).then(function (screenshot) {
    const imageElement = document.getElementById('screenshot-image-not-ready')
    imageElement.src = screenshot.dataUrl
    imageElement.id = 'screenshot-image'
    // The screenshot image does not have a scaleBar.
    // So, we move the scaleBar out of the map and after the generated image
    // and use css to place it
    const scaleBarClone = document.querySelector('.esri-component.esri-scale-bar.esri-widget').cloneNode(true)
    imageElement.after(scaleBarClone)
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

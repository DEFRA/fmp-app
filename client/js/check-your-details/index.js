import ArcGisMap from '@arcgis/core/Map'
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer'
import { watch } from '@arcgis/core/core/reactiveUtils.js'
import {
  createBaseMapLayer,
  createBoundaryGraphic,
  createMapView,
  removeMapAccessibilityAttributes
} from '../map-helpers.js'

const showMap = async (polygonArray) => {
  const baseMapLayer = await createBaseMapLayer()
  const graphicsLayer = new GraphicsLayer()
  graphicsLayer.add(createBoundaryGraphic(polygonArray))

  const myMap = new ArcGisMap({
    layers: [baseMapLayer, graphicsLayer]
  })

  const view = createMapView(myMap, polygonArray, { actionMap: { mouseWheel: 'none' } })

  view.whenLayerView(graphicsLayer).then((lyrView) => {
    watch(() => lyrView.updating, (val) => {
      if (!val) {
        removeMapAccessibilityAttributes()
      }
    })
  }).catch(() => {
    // Intentionally ignored: the accessibility tweak is best-effort and the map still works without it
  })

  return view
}

// Prevent 2nd p4 submission
document.getElementsByTagName('form')[0].addEventListener('submit', () => {
  document.querySelector('.order-product-four').disabled = true
})
// Re-enable submit button if user navigates back to page
window.addEventListener('pageshow', () => {
  document.querySelector('.order-product-four').disabled = false
})

// The polygon is rendered into a hidden input, so no inline script is needed in the html page.
document.addEventListener('DOMContentLoaded', () => {
  const polygonValue = document.querySelector('input[name="polygon"]')?.value
  if (polygonValue) {
    showMap(JSON.parse(polygonValue)).catch((err) => console.error('Failed to show map', err))
  }
})

window.showMap = showMap
// Also export the methods, so they can be used for unit testing
export { showMap }

import { showMap, convertToImage } from './static-map.js'
import VectorTileLayer from '@arcgis/core/layers/VectorTileLayer.js'
import FeatureLayer from '@arcgis/core/layers/FeatureLayer.js'
import axios from 'axios'
import '@arcgis/core/assets.js'

const addVectorTileLayerToMap = (view, url, id) => {
  const vectorTileLayer = new VectorTileLayer({
    id,
    url,
    opacity: 0.75,
    visible: true
  })
  view.map.layers.add(vectorTileLayer)
  return view
}

const addFeatureLayerToMap = (view, url, id) => {
  const featureLayer = new FeatureLayer({
    id,
    url,
    opacity: 0.75,
    renderer: {
      type: 'simple',
      // CIM symbol layers are drawn in reverse order: the first entry is on top
      symbol: {
        type: 'cim',
        data: {
          type: 'CIMSymbolReference',
          symbol: {
            type: 'CIMLineSymbol',
            symbolLayers: [
              {
                type: 'CIMSolidStroke',
                enable: true,
                capStyle: 'Butt',
                joinStyle: 'Round',
                width: 3,
                color: [18, 57, 61, 255]
              },
              {
                type: 'CIMSolidStroke',
                enable: true,
                capStyle: 'Butt',
                joinStyle: 'Round',
                width: 5,
                color: [255, 255, 255, 255]
              }
            ]
          }
        }
      }
    },

    visible: true
  })
  view.map.layers.add(featureLayer)
  return view
}

const showMapAsImage = async (polygonArray) => {
  let view
  try {
    view = await showMap(polygonArray, true)
      .then((view) => addVectorTileLayerToMap(view, '/proxy/esri-tiles/flood-zones', 'flood-zones'))
      .then((view) => addFeatureLayerToMap(view, '/proxy/esri-service/main-rivers/FeatureServer', 'main-rivers'))
      .then((view) => { // Move the polygon to the top
        view.map.reorder(view.map.allLayers.items[1], view.map.allLayers.items.length - 1)
        return view
      })
      .then(convertToImage)
      .then((view) => {
        // Destroy the map to free up resources
        view.map.destroy()
        // Remove the map's container element
        document.getElementById('map--result').remove()
      }).catch((error) => {
        console.log(error)
      })
    return view
  } catch (error) {
    console.log(error)
  }
}

const getPdf = async () => {
  const html = getHtmlForConversion()
  const applicationCss = await getCss('application.css')
  const checkYourDetailsCss = await getCss('check-your-details.css')
  const headers = {
    'Content-Type': 'application/x-www-form-urlencoded'
  }
  const formData = new FormData()
  formData.append('files[]', new File([html], 'index.html', { type: 'text/html' }))
  formData.append('files[]', new File([applicationCss], 'application.css', { type: 'text/css' }))
  formData.append('files[]', new File([checkYourDetailsCss], 'check-your-details.css', { type: 'text/css' }))
  const gotenburgUrl = '/proxy/gotenburg'
  doAxiosPost(gotenburgUrl, formData, headers)
}

const doAxiosPost = async (gotenburgUrl, formData, headers) => {
  await axios.post(gotenburgUrl, formData, { responseType: 'blob' })
    .then((response) => {
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'file.pdf')
      document.body.appendChild(link)
      link.click()
    }).catch((error) => {
      console.log(error.message)
    })
}

const getHtmlForConversion = () => {
  const clone = document.getElementsByTagName('html')[0].cloneNode(true)
  Array.from(clone.getElementsByTagName('script')).forEach((element) => element.remove())
  Array.from(clone.getElementsByTagName('link')).filter((element) => {
    if (element.getAttribute('rel') !== 'stylesheet') {
      return true
    }
    if (element.getAttribute('href')?.match('node_modules')) {
      return true
    }
    // Gotenburg requires all files to be at root level, so remove /assets/ from the paths
    element.setAttribute('href', element.getAttribute('href').replace('/assets/', ''))
    return false
  }).forEach((element) => element.remove())
  return clone.outerHTML
}

const getCss = async (cssFilename) => {
  const response = await globalThis.fetch(`/assets/${cssFilename}`, { method: 'GET', cache: 'force-cache' })
  const contents = await response.text()
  return contents
}

// Add these as globals so they can be called from the html page, which will inject the polygon.
// This approach avoids the need to import this as a module, which limits browser compatibility.
window.getPdf = getPdf
window.showMapAsImage = showMapAsImage
// Also export the methods, so they can be used for unit testing
export { showMapAsImage, getPdf }

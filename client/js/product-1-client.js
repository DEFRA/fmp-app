import { showMap, convertToImage } from './static-map.js'
import VectorTileLayer from '@arcgis/core/layers/VectorTileLayer.js'
import FeatureLayer from '@arcgis/core/layers/FeatureLayer.js'
import { createStackedLineSymbol } from './map-helpers.js'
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
      symbol: createStackedLineSymbol([
        { width: 3, color: [18, 57, 61, 255], capStyle: 'Butt', joinStyle: 'Round' }, // NOSONAR
        { width: 5, color: [255, 255, 255, 255], capStyle: 'Butt', joinStyle: 'Round' } // NOSONAR
      ])
    },

    visible: true
  })
  view.map.layers.add(featureLayer)
  return view
}

const showMapAsImage = async (polygonArray) => {
  try {
    const view = await showMap(polygonArray)
    addVectorTileLayerToMap(view, '/proxy/esri-tiles/flood-zones', 'flood-zones')
    addFeatureLayerToMap(view, '/proxy/esri-service/main-rivers/FeatureServer', 'main-rivers')
    // Move the polygon to the top
    view.map.reorder(view.map.allLayers.items[1], view.map.allLayers.items.length - 1)
    await convertToImage(view)
    // Destroy the map to free up resources
    view.map.destroy()
    // Remove the map's container element
    document.getElementById('map--result').remove()
  } catch (error) {
    console.log(error)
  }
}

const getPdf = async () => {
  const html = getHtmlForConversion()
  const applicationCss = await getCss('application.css')
  const checkYourDetailsCss = await getCss('check-your-details.css')
  const formData = new FormData()
  formData.append('files[]', new File([html], 'index.html', { type: 'text/html' }))
  formData.append('files[]', new File([applicationCss], 'application.css', { type: 'text/css' }))
  formData.append('files[]', new File([checkYourDetailsCss], 'check-your-details.css', { type: 'text/css' }))
  const gotenbergUrl = '/proxy/gotenberg'
  await doAxiosPost(gotenbergUrl, formData)
}

const doAxiosPost = async (gotenbergUrl, formData) => {
  await axios.post(gotenbergUrl, formData, { responseType: 'blob' })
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
    // Gotenberg requires all files to be at root level, so remove /assets/ from the paths
    element.setAttribute('href', element.getAttribute('href').replace('/assets/', ''))
    return false
  }).forEach((element) => element.remove())
  // outerHTML excludes the doctype, which Gotenberg needs to render in standards mode
  return `<!DOCTYPE html>\n${clone.outerHTML}`
}

const getCss = async (cssFilename) => {
  const response = await globalThis.fetch(`/assets/${cssFilename}`, { method: 'GET', cache: 'force-cache' })
  const contents = await response.text()
  return contents
}

const initialisePage = () => {
  document.getElementById('print-button').addEventListener('click', () => window.print())
  document.getElementById('download-pdf-button').addEventListener('click', () => getPdf())
  const { polygon } = document.getElementById('map--result').dataset
  return showMapAsImage(JSON.parse(polygon))
}

document.addEventListener('DOMContentLoaded', initialisePage)

// Also export the methods, so they can be used for unit testing
export { showMapAsImage, getPdf, initialisePage }

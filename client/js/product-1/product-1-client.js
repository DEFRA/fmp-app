import { showMap, convertToImage } from '../static-map.js'
import VectorTileLayer from '@arcgis/core/layers/VectorTileLayer.js'
import FeatureLayer from '@arcgis/core/layers/FeatureLayer.js'
import { createStackedLineSymbol } from '../map-helpers.js'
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

const mainRiversRenderer = {
  type: 'simple',
  symbol: createStackedLineSymbol([
    { width: 3, color: [18, 57, 61, 255], capStyle: 'Butt', joinStyle: 'Round' }, // NOSONAR
    { width: 5, color: [255, 255, 255, 255], capStyle: 'Butt', joinStyle: 'Round' } // NOSONAR
  ])
}

const HATCH_SEPARATION = 8
const HATCH_ROTATIONS = [45, 135]

const createHatchFill = (rotation, width, color) => ({
  type: 'CIMHatchFill',
  enable: true,
  rotation,
  separation: HATCH_SEPARATION,
  lineSymbol: {
    type: 'CIMLineSymbol',
    symbolLayers: [{ type: 'CIMSolidStroke', enable: true, width, color, capStyle: 'Butt' }]
  }
})

// CIM draws the first layer on top, so both hatch directions are drawn over both white halos
const floodStorageRenderer = {
  type: 'simple',
  symbol: {
    type: 'cim',
    data: {
      type: 'CIMSymbolReference',
      symbol: {
        type: 'CIMPolygonSymbol',
        symbolLayers: [
          { type: 'CIMSolidStroke', enable: true, width: 1, color: [18, 57, 61, 255] }, // NOSONAR
          ...HATCH_ROTATIONS.map((rotation) => createHatchFill(rotation, 1, [18, 57, 61, 255])), // NOSONAR
          ...HATCH_ROTATIONS.map((rotation) => createHatchFill(rotation, 2, [255, 255, 255, 255])) // NOSONAR
        ]
      }
    }
  }
}

const floodDefencesRenderer = {
  type: 'simple',
  symbol: {
    type: 'simple-line',
    width: '3px',
    color: '#f47738'
  }
}

const addFeatureLayerToMap = (view, url, id, renderer) => {
  const featureLayer = new FeatureLayer({
    id,
    url,
    opacity: 0.75,
    renderer,
    visible: true
  })
  view.map.layers.add(featureLayer)
  return view
}

const showMapAsImage = async (polygonArray, mapWidthInMetres) => {
  try {
    const view = await showMap(polygonArray, mapWidthInMetres)
    addVectorTileLayerToMap(view, '/proxy/esri-tiles/flood-zones', 'flood-zones')
    addFeatureLayerToMap(view, '/proxy/esri-service/main-rivers/FeatureServer', 'main-rivers', mainRiversRenderer)
    addFeatureLayerToMap(view, '/proxy/esri-service/flood-storage/FeatureServer', 'flood-storage', floodStorageRenderer)
    addFeatureLayerToMap(view, '/proxy/esri-service/flood-defences/FeatureServer', 'flood-defences', floodDefencesRenderer)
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
  const timings = { startedAt: Date.now() }
  const { html, images } = getHtmlForConversion()
  timings.htmlMs = Date.now() - timings.startedAt
  const cssStart = Date.now()
  const applicationCss = await getCss('application.css')
  const checkYourDetailsCss = await getCss('check-your-details.css')
  timings.cssMs = Date.now() - cssStart
  const formData = new FormData()
  formData.append('files[]', new File([html], 'index.html', { type: 'text/html' }))
  formData.append('files[]', new File([applicationCss], 'application.css', { type: 'text/css' }))
  formData.append('files[]', new File([checkYourDetailsCss], 'check-your-details.css', { type: 'text/css' }))
  images.forEach(({ name, blob }) => formData.append('files[]', new File([blob], name, { type: blob.type })))
  // Avoid waiting for the network idle event; everything needed is sent in the request
  formData.append('skipNetworkIdleEvent', 'true')
  timings.payloadBytes = html.length + applicationCss.length + checkYourDetailsCss.length +
    images.reduce((total, { blob }) => total + blob.size, 0)
  timings.prepMs = Date.now() - timings.startedAt
  const gotenbergUrl = '/proxy/gotenberg'
  await doAxiosPost(gotenbergUrl, formData, timings)
}

const doAxiosPost = async (gotenbergUrl, formData, timings = { startedAt: Date.now() }) => {
  const postStart = Date.now()
  const { startedAt, ...prepTimings } = timings
  await axios.post(gotenbergUrl, formData, {
    responseType: 'blob',
    headers: { 'X-Client-Timings': JSON.stringify(prepTimings) }
  })
    .then((response) => {
      const responseAt = Date.now()
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'file.pdf')
      document.body.appendChild(link)
      link.click()
      let proxyTimings
      try {
        proxyTimings = JSON.parse(response.headers?.['x-proxy-timings'])
      } catch {
        proxyTimings = undefined
      }
      console.log('PDF timings', {
        ...prepTimings,
        postRoundTripMs: responseAt - postStart,
        blobAndDownloadMs: Date.now() - responseAt,
        totalMs: Date.now() - startedAt,
        pdfBytes: response.data?.size,
        proxyTimings
      })
    }).catch((error) => {
      console.log(error.message)
    })
}

const dataUrlToBlob = (dataUrl) => {
  const [header, base64] = dataUrl.split(',')
  const type = header.match(/^data:([^;]+)/)[1]
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.codePointAt(i)
  }
  return new Blob([bytes], { type })
}

// Send inline base64 images as binary files rather than inflating the html by a third
const extractInlineImages = (clone) => {
  return Array.from(clone.getElementsByTagName('img'))
    .filter((element) => element.getAttribute('src')?.startsWith('data:'))
    .map((element, index) => {
      const blob = dataUrlToBlob(element.getAttribute('src'))
      const name = `image-${index}.${blob.type.split('/')[1]}`
      // Setting src on the clone would make the browser request the file; swap the attribute after serialising
      element.removeAttribute('src')
      element.setAttribute('data-inline-image', name)
      return { name, blob }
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
  const images = extractInlineImages(clone)
  const html = images.reduce(
    (markup, { name }) => markup.replace(`data-inline-image="${name}"`, `src="${name}"`),
    `<!DOCTYPE html>\n${clone.outerHTML}`
  )
  return { html, images }
}

const getCss = async (cssFilename) => {
  const response = await globalThis.fetch(`/assets/${cssFilename}`, { method: 'GET', cache: 'force-cache' })
  const contents = await response.text()
  return contents
}

const initialisePage = () => {
  document.getElementById('print-button').addEventListener('click', () => window.print())
  document.getElementById('download-pdf-button').addEventListener('click', () => getPdf())
  const { polygon, mapWidth } = document.getElementById('map--result').dataset
  return showMapAsImage(JSON.parse(polygon), Number(mapWidth))
}

document.addEventListener('DOMContentLoaded', initialisePage)

// Also export the methods, so they can be used for unit testing
export { showMapAsImage, getPdf, initialisePage }

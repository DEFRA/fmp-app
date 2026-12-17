const { submitGetRequest } = require('../../__test-helpers__/server')
const constants = require('../../constants')
const { encode } = require('@mapbox/polyline')
const url = constants.routes.FLOOD_MAP_OPTIONS
const encodedPolygon = encode([[300111, 300111], [300111, 300113], [300113, 300112], [300112, 300111], [300111, 300111]])

describe('flood-map-options', () => {
  it('should render a form that posts the options to product-1 with a Continue button', async () => {
    const response = await submitGetRequest({ url: `${url}?encodedPolygon=${encodedPolygon}` })
    document.body.innerHTML = response.payload
    const form = document.querySelector('#product-1-form')
    expect(form.getAttribute('method')).toBe('POST')
    expect(form.getAttribute('action')).toBe('/product-1')
    expect(document.querySelector('details')).toBeNull()
    expect(form.querySelector('[name="polygon"]').value).not.toBe('')
    expect(['reference', 'scale', 'quality'].every((name) => form.querySelector(`[name="${name}"]`))).toBe(true)
    expect(form.querySelector('button[type="submit"]').textContent.trim()).toBe('Continue')
  })

  it('should return 400 when no polygon is provided', async () => {
    await submitGetRequest({ url }, '', 400)
  })
})

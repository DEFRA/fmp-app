import { definePage } from './.utils/page.js'
import { button, link, backLink as back } from './.utils/form-controls.js'

export const page = definePage({
  slug: '/check-your-details',
  title: 'Check your details before requesting your data'
})

export const backLink = back()
export const orderButton = button('Order flood risk data')
export const changeNameLink = link('Change Change name')
export const changeEmailLink = link('Change Change email address')
export const changeLocationLink = link('Change Change location')

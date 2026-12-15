import { test } from '../../fixtures.js'
import { pages } from '../../pages/index.js'
import { areaData } from '../../data/location-data.js'
import { userData } from '../../data/user-data.js'
import { invalidEmails } from '../../data/validation-data/invalid-contact-data.js'

test.describe('Contact page', () => {
  test.beforeEach(async ({ steps }) => {
    await steps.open({ ...pages.contact.page, slug: pages.contact.slug(areaData.Yorkshire.polygon) })
  })

  test('navigates to check your details page after entering valid contact details and submitting', async ({ steps }) => {
    await steps.type(pages.contact.fullNameInput, userData.name)
    await steps.type(pages.contact.emailInput, userData.email)
    await steps.submit()
    await steps.expectOn(pages.checkYourDetails.page)
  })

  test('returns to contact page when clicking back on check your details page', async ({ steps }) => {
    await steps.type(pages.contact.fullNameInput, userData.name)
    await steps.type(pages.contact.emailInput, userData.email)
    await steps.submit()
    await steps.expectOn(pages.checkYourDetails.page)

    await steps.clickLink(pages.checkYourDetails.backLink)
    await steps.expectOn(pages.contact.page)
  })

  test('shows validation error when submitting without entering details', async ({ steps }) => {
    await steps.submit()
    await steps.expectErrorText(pages.contact.missingNameError)
    await steps.expectErrorText(pages.contact.missingEmailError)
  })

  for (const invalidEmail of invalidEmails) {
    test(`shows validation error when entering invalid email '${invalidEmail}'`, async ({ steps }) => {
      await steps.type(pages.contact.fullNameInput, userData.name)
      await steps.type(pages.contact.emailInput, invalidEmail)
      await steps.submit()
      await steps.expectErrorText(pages.contact.missingEmailError)
    })
  }
})

import { test } from '../../fixtures.js'
import { pages } from '../../pages/index.js'

test.describe('flood zone results explained page', { tag: '@noDeps' }, () => {
  test.beforeEach(async ({ steps }) => {
    await steps.open(pages.floodZoneResultsExplained.page)
  })

  test('displays page content', async ({ steps }) => {
    await steps.expectText('Flood zones and what they mean')
  })
})

test.describe('flood zone results explained page - external links', { tag: '@urlCheck' }, () => {
  test.beforeEach(async ({ steps }) => {
    await steps.open(pages.floodZoneResultsExplained.page)
  })

  test('navigates to Flood risk assessments: applying for planning permission', async ({ steps }) => {
    await steps.clickLink(pages.floodZoneResultsExplained.needFloodRiskAssessmentLink)
    await steps.expectUrlContains('applying-for-planning-permission')
  })

  test('navigates to Defra data services platform', async ({ steps }) => {
    await steps.clickLink(pages.floodZoneResultsExplained.defraDataServicesPlatformLink)
    await steps.expectUrlContains('data-requirements-library')
  })
})

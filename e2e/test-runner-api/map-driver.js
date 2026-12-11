import { expect } from '@playwright/test'
import { FormDriver } from './form-driver.js'
import * as mapPage from '../pages/map.page.js'

export class MapDriver extends FormDriver {
  async getFeatureToggle (element) {
    const switchToggle = this.page.getByRole('switch', { name: element.text, exact: true }).first()
    if (await switchToggle.count()) {
      return switchToggle
    }
    const checkboxToggle = this.page.getByRole('checkbox', { name: element.text, exact: true }).first()
    if (await checkboxToggle.count()) {
      return checkboxToggle
    }
    throw new Error(`getFeatureToggle(): no switch or checkbox found for '${element.text}'`)
  }

  // ---- Actions ---- //

  async waitForMapToLoad () {
    await expect(this.page.locator('#map-viewport')).toBeVisible()
    await expect(this.page.getByRole('slider', { name: 'Layer opacity' })).toBeVisible()
    await this.page.waitForLoadState('networkidle')
  }

  async expandSection (section) {
    const button = this.#sectionButton(section)
    const expanded = await button.getAttribute('aria-expanded')
    if (expanded !== 'true') {
      await button.click()
    }
  }

  async chooseMenuOption (element) {
    if (element.type === 'menuButtonOption') {
      await this.page.getByRole('button', { name: element.text, exact: true }).first().click()
      return
    }
    if (element.type === 'menuItemOption') {
      await this.page.getByRole('menuitem', { name: element.text, exact: true }).first().click()
      return
    }
    if (element.type === 'menuRadioOption') {
      await this.page.getByRole('radio', { name: element.text, exact: true }).check({ force: true })
      return
    }
    throw new Error(`chooseMenuOption(): unsupported element type '${element.type}'`)
  }

  async openSearch () {
    await this.page.getByRole('button', { name: /search/i }).first().click()
  }

  async search (query) {
    await this.page.getByRole('combobox').fill(query)
  }

  async selectSearchResult () {
    const input = this.page.getByRole('combobox')
    await input.press('ArrowDown')
    await input.press('Enter')
    await this.page.waitForLoadState('networkidle')
  }

  async dismissPanel (panel) {
    await this.#panel(panel).getByRole('button', { name: /close/i }).click()
  }

  async zoomIn (times = 3) {
    const zoom = async (remaining) => {
      if (remaining <= 0) {
        return
      }
      await this.clickButton(mapPage.zoomInButton)
      await this.page.waitForLoadState('networkidle')
      await zoom(remaining - 1)
    }
    await zoom(times)
  }

  async addSquare () {
    await this.chooseMenuOption(mapPage.addSquareOption)
  }

  async confirmBoundaryAndContinue () {
    await this.clickButton(mapPage.frameDoneButton)
    await this.clickButton(mapPage.getSummaryReportButton)
  }

  // ---- Assertions ---- //

  async expectSectionVisible (section) {
    await expect(this.#sectionButton(section)).toBeVisible()
  }

  async expectGroupVisible (group) {
    await expect(this.page.getByRole('group', { name: group.text, exact: true }).first()).toBeVisible()
  }

  async expectPanelVisible (panel) {
    await expect(this.#panel(panel)).toBeVisible()
  }

  async expectPanelHidden (panel) {
    await expect(this.#panel(panel)).toBeHidden()
  }

  async expectEnabled (element) {
    const item = this.page.getByRole('menuitem', { name: element.text, exact: true }).first()
    await expect(item).toBeVisible()
    const ariaDisabled = await item.getAttribute('aria-disabled')
    expect(ariaDisabled !== 'true').toBe(true)
  }

  async expectDisabled (element) {
    const item = this.page.getByRole('menuitem', { name: element.text, exact: true }).first()
    await expect(item).toBeVisible()
    const ariaDisabled = await item.getAttribute('aria-disabled')
    expect(ariaDisabled).toBe('true')
  }

  async expectSliderAttributes (name, attrs) {
    const slider = this.page.getByRole('slider', { name })
    await expect(slider).toBeVisible()
    await Promise.all(Object.entries(attrs).map(async ([attr, value]) => {
      if (value instanceof RegExp) {
        const actual = await slider.getAttribute(attr)
        expect(actual).toMatch(value)
        return
      }
      await expect(slider).toHaveAttribute(attr, value)
    }))
  }

  async expectUrlChanged (prevUrl) {
    await expect(this.page).not.toHaveURL(prevUrl)
  }

  currentUrl () {
    return this.page.url()
  }

  async expectSearchReady () {
    await expect(this.page.getByRole('combobox')).toBeVisible()
  }

  async expectMapReady () {
    await expect(this.page).toHaveURL(/\/map(?:\?|$)/)
    await expect(this.page.locator('#map-viewport')).toBeVisible()
  }

  async expectMapPanelReady () {
    await this.expectMapReady()
    await this.expectGroupVisible(mapPage.datasetsGroup)
    await this.expectGroupVisible(mapPage.climateChangeGroup)
    await this.expectGroupVisible(mapPage.mapFeaturesGroup)
  }

  // ---- Composite assertions ---- //

  async assertRadiosUpdateMap (options) {
    await Promise.all(options.map((opt) => expect(this.page.getByRole('radio', { name: opt.text, exact: true })).toBeVisible()))
    await this.chooseMenuOption(options[0])
    let prevUrl = this.page.url()

    const iterateOptions = async (remainingOptions) => {
      if (remainingOptions.length === 0) {
        return
      }
      const option = remainingOptions[0]
      await this.chooseMenuOption(option)
      await expect(this.page).not.toHaveURL(prevUrl)
      prevUrl = this.page.url()
      await iterateOptions(remainingOptions.slice(1))
    }

    await iterateOptions(options.slice(1))
  }

  async assertSwitchUpdatesKey (element) {
    const keyDialog = this.#panel(mapPage.keyPanel)
    await expect(keyDialog).toBeVisible()

    const toggle = await this.getFeatureToggle(element)
    await expect(toggle).toBeVisible()
    await expect(toggle).not.toBeChecked()

    const before = (await keyDialog.textContent()) ?? ''
    await toggle.click()

    await expect(toggle).toBeChecked()
    await expect(keyDialog).not.toHaveText(before, { timeout: 10000 })
  }

  // ---- Private ---- //

  #sectionButton (section) {
    return this.page.getByRole('button', { name: new RegExp(`^${section.text}$`) }).first()
  }

  #panel (panel) {
    return this.page.getByRole('dialog', { name: new RegExp(`^${panel.text}$`, 'i') })
  }
}

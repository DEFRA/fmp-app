const { assertCopy } = require('../../__test-helpers__/copy')
const {
  submitGetRequest,
  submitPostRequest,
  getServer
} = require('../../__test-helpers__/server')
const constants = require('../../constants')
const { config } = require('../../../config')
const { mockPolygons } = require('../../services/__tests__/__mocks__/floodZoneByPolygonMock')
const { getCentreOfPolygon, encodePolygon } = require('../../services/shape-utils')
jest.mock('../../services/agol/getContacts')
jest.mock('../../services/address')
jest.mock('../../services/pso-contact-by-polygon.js')
const wreck = require('@hapi/wreck')
const user = {
  fullName: 'John Smith',
  email: 'john.smith@email.com'
}
const overLimitPolygon = '[[300000,300000],[300000,302000],[302000,302000],[302000,300000],[300000,300000]]'
const url = '/check-your-details'
const { encode } = require('@mapbox/polyline')
const overLimitEncodedPolygon = encode([[300000, 300000], [300000, 302000], [302000, 302000], [302000, 300000], [300000, 300000]])
let postSpy
jest.mock('../../services/is-location-in-england')
const { isInEngland } = require('../../services/is-location-in-england')

describe('Check your details page', () => {
  beforeEach(() => {
    isInEngland.mockResolvedValue(true)
    postSpy = jest.spyOn(wreck, 'post').mockImplementation(() => {
      return {
        payload: {
          applicationReferenceNumber: '12345',
          nextTask: 'SEND_CONFIRMATION_EMAIL'
        }
      }
    })
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe('GET', () => {
    const floodZoneGets = [
      { polygon: mockPolygons.fz1_only, floodZone: '1' },
      { polygon: mockPolygons.fz2_only, floodZone: '2' },
      { polygon: mockPolygons.fz3_only, floodZone: '3' }
    ]
    const encodedPolygon = encode([[300111, 300111], [300111, 300112], [300112, 300112], [300112, 300111], [300111, 300111]])
    floodZoneGets.forEach(({ polygon, floodZone }) => {
      it(`Happy get request for a flood zone ${floodZone} information`, async () => {
        const response = await submitGetRequest({ url: `${url}?polygon=${polygon}&fullName=${user.fullName}&recipientemail=${user.email}` }, 'Check your details before requesting your data')
        document.body.innerHTML = response.payload
        assertCopy('title', 'Check your details before requesting your data - Flood map for planning - GOV.UK')
        assertCopy('.govuk-summary-list__row > dd.govuk-summary-list__value', user.fullName)
        assertCopy('.govuk-summary-list__row:nth-child(2) > dd.govuk-summary-list__value', user.email)
        assertCopy('.govuk-summary-list__row:nth-child(4) > dd.govuk-summary-list__value', floodZone)
      })
    })
    const longFullName = 'test'.repeat(51)
    const tests = [
      [
        'Should serve contact view with error message if fullname in url is > 200 chars',
        `${url}?polygon=${mockPolygons.fz1_only}&fullName=${longFullName}&recipientemail=${user.email}`
      ], [
        'Should serve contact view with error message if fullname is missing',
        `${url}?polygon=${mockPolygons.fz1_only}&recipientemail=${user.email}`
      ], [
        'Should serve contact view with error message if recipientemail is missing',
        `${url}?polygon=${mockPolygons.fz1_only}&fullName=${user.fullName}`
      ], [
        'Should serve contact view with error message if fullname in url is > 200 chars, url polygon encoded',
        `${url}?encodedPolygon=${encodedPolygon}&fullName=${longFullName}&recipientemail=${user.email}`
      ], [
        'Should serve contact view with error message if fullname is missing, url polygon encoded',
        `${url}?encodedPolygon=${encodedPolygon}&recipientemail=${user.email}`
      ], [
        'Should serve contact view with error message if recipientemail is missing, url polygon encoded',
        `${url}?encodedPolygon=${encodedPolygon}&fullName=${user.fullName}`
      ]
    ]
    tests.forEach(([description, checkYourDetailsUrl]) => {
      it(description, async () => {
        const response = await submitGetRequest({ url: checkYourDetailsUrl }, 'Order your flood risk data')
        console.log(response.result)
        expect(response.result).toMatchSnapshot()
      })
    })

    it('Redirects to results when encoded polygon exceeds 300 hectares', async () => {
      const response = await submitGetRequest({ url: `${url}?encodedPolygon=${overLimitEncodedPolygon}&fullName=${user.fullName}&recipientemail=${user.email}` }, null, 302)
      expect(response.headers.location).toEqual(`/results?encodedPolygon=${overLimitEncodedPolygon}`)
    })

    it('redirects to england-only when polygon is not in England', async () => {
      const polygon = mockPolygons.fz1_only

      isInEngland.mockResolvedValueOnce(false)

      const response = await submitGetRequest({ url: `${url}?polygon=${polygon}&fullName=${user.fullName}&recipientemail=${user.email}` }, null, 302)
      expect(response.headers.location).toEqual(constants.routes.ENGLAND_ONLY)
    })
  })

  describe('POST', () => {
    beforeEach(() => {
      // Set default mock for getPsoContactsByPolygon
      const { getPsoContactsByPolygon } = require('../../services/pso-contact-by-polygon')
      getPsoContactsByPolygon.mockResolvedValue({
        isEngland: true,
        LocalAuthorities: 'North Yorkshire',
        useAutomatedService: true,
        AreaName: 'Yorkshire',
        EmailAddress: 'neyorkshire@environment-agency.gov.uk'
      })

      isInEngland.mockResolvedValue(true)

      postSpy = jest.spyOn(wreck, 'post').mockImplementation(() => {
        return {
          payload: {
            applicationReferenceNumber: '12345',
            nextTask: 'SEND_CONFIRMATION_EMAIL'
          }
        }
      })
    })

    afterEach(() => {
      jest.clearAllMocks()
    })

    it('redirects to england-only when polygon is not in England on POST', async () => {
      const polygon = mockPolygons.fz1_only
      const { getPsoContactsByPolygon } = require('../../services/pso-contact-by-polygon')

      getPsoContactsByPolygon.mockResolvedValueOnce({
        isEngland: false,
        LocalAuthorities: 'North Yorkshire',
        useAutomatedService: true,
        AreaName: 'Yorkshire',
        EmailAddress: 'neyorkshire@environment-agency.gov.uk'
      })

      isInEngland.mockResolvedValueOnce(false)

      const response = await submitPostRequest({
        url,
        payload: {
          recipientemail: user.email,
          fullName: user.fullName,
          polygon
        }
      }, 302)

      expect(response.headers.location).toEqual(`${constants.routes.ENGLAND_ONLY}?encodedPolygon=${encodeURIComponent(encodePolygon(polygon))}`)
    })

    // Must run before the tests below, which add onPreHandler extensions that always set a p4Request cookie
    it('Happy post: stores the application reference in a new p4Request cookie when none was sent', async () => {
      const polygon = mockPolygons.fz1_only
      const response = await submitPostRequest({
        url,
        payload: { recipientemail: user.email, fullName: user.fullName, polygon }
      })

      expect(wreck.post).toHaveBeenCalledTimes(1)
      expect(response.headers['set-cookie'].join(';')).toContain('p4Request=')
    })

    // Makes a first request with no cookie
    const postTests = [
      {
        description: 'Happy post: request with p4request made with no p4Request cookie',
        payload: {
          recipientemail: user.email,
          fullName: user.fullName,
          polygon: mockPolygons.fz1_only
        },
        p4Cookie: {},
        expectedAppRef: '12345',
        expectedZoneNumber: '1',
        expectedWreckCalls: 1
      },
      {
        description: 'Happy post: Attempts a 2nd duplicate request and wreck should not be called to make p4',
        payload: {
          recipientemail: user.email,
          fullName: user.fullName,
          polygon: mockPolygons.fz1_only
        },
        p4Cookie: { [mockPolygons.fz1_only]: '12345' },
        expectedAppRef: '12345',
        expectedZoneNumber: '1',
        expectedWreckCalls: 0
      },
      {
        description: 'Happy post: Attempts a 2nd non duplicate request and wreck should be called to make p4',
        payload: {
          recipientemail: user.email,
          fullName: user.fullName,
          polygon: mockPolygons.fz2_only
        },
        p4Cookie: { [mockPolygons.fz1_only]: '12346' },
        expectedAppRef: '12345',
        expectedZoneNumber: '2',
        expectedWreckCalls: 1
      }
    ]

    postTests.forEach(({ description, payload, p4Cookie, expectedAppRef, expectedZoneNumber, expectedWreckCalls }) => {
      const { polygon } = payload
      const { x, y } = getCentreOfPolygon(polygon)
      const queryParams = {
        applicationReferenceNumber: expectedAppRef,
        encodedPolygon: encodePolygon(polygon),
        recipientemail: payload.recipientemail,
        floodZone: expectedZoneNumber
      }
      const options = { url, payload }
      const preHandler = (request, h) => {
        request.state = { p4Request: p4Cookie }
        return h.continue
      }

      const llfa = payload.polygon === mockPolygons.fz1_only_no_la ? '' : 'North Yorkshire'
      const areaName = payload.polygon === mockPolygons.thames ? 'Thames' : 'Yorkshire'
      const psoEmailAddress = payload.polygon === mockPolygons.thames ? 'TH-WE-MAPPING-and-DATA@environment-agency.gov.uk' : 'neyorkshire@environment-agency.gov.uk'

      const expectedPayload = {
        requestType: 'internal',
        name: user.fullName,
        customerEmail: user.email,
        x,
        y,
        polygon: `[${polygon}]`,
        floodZone: expectedZoneNumber,
        plotSize: '0',
        areaName,
        psoEmailAddress,
        llfa,
        postcode: 'M1 1AA'
      }

      it(description, async () => {
        getServer().ext('onPreHandler', preHandler)

        const response = await submitPostRequest(options)
        expect(response.headers.location).toEqual(`/confirmation?${new URLSearchParams(queryParams).toString()}`)
        expect(response.request.state.p4Request).toEqual(p4Cookie)
        expect(wreck.post).toHaveBeenCalledTimes(expectedWreckCalls)
        if (expectedWreckCalls) {
          expect(postSpy).toHaveBeenCalledWith('http://dummyuri/order-product-four', { json: true, payload: JSON.stringify(expectedPayload) })
        }
      })
    })

    // Tests that need getPsoContactsByPolygon overrides
    const overrideTests = [
      {
        description: 'Happy post: request with p4request made with no p4Request cookie and no LA Returned',
        polygon: mockPolygons.fz1_only_no_la,
        psoMockReturn: {
          isEngland: true,
          LocalAuthorities: undefined,
          useAutomatedService: true,
          AreaName: 'Yorkshire',
          EmailAddress: 'neyorkshire@environment-agency.gov.uk'
        },
        expectedFloodZone: '1',
        shouldSubmitP4: true,
        appType: 'internal'
      },
      {
        description: 'Happy post: should replace the thames email address with the one in config',
        polygon: mockPolygons.thames,
        psoMockReturn: {
          isEngland: true,
          LocalAuthorities: 'Thames',
          useAutomatedService: true,
          AreaName: 'Thames',
          EmailAddress: 'TH-WE-MAPPING-and-DATA@environment-agency.gov.uk'
        },
        expectedFloodZone: '1',
        shouldSubmitP4: true,
        appType: 'internal'
      },
      {
        description: 'Redirects to cannot-request-p4 and does not submit p4 request when polygon is not eligible for product 4',
        polygon: mockPolygons.optedOut.fz1_only,
        psoMockReturn: {
          isEngland: true,
          LocalAuthorities: 'North Yorkshire',
          useAutomatedService: false,
          AreaName: 'Yorkshire',
          EmailAddress: 'neyorkshire@environment-agency.gov.uk'
        },
        expectedFloodZone: '1',
        shouldSubmitP4: false,
        appType: 'public'
      },
      {
        description: 'Redirects to cannot-request-p4 when a duplicate p4Request cookie exists for an ineligible polygon',
        polygon: mockPolygons.optedOut.fz1_only,
        psoMockReturn: {
          isEngland: true,
          LocalAuthorities: 'North Yorkshire',
          useAutomatedService: false,
          AreaName: 'Yorkshire',
          EmailAddress: 'neyorkshire@environment-agency.gov.uk'
        },
        expectedFloodZone: '1',
        shouldSubmitP4: false,
        appType: 'public',
        p4Cookie: { [mockPolygons.optedOut.fz1_only]: '12345' }
      }
    ]

    overrideTests.forEach(({ description, polygon, psoMockReturn, expectedFloodZone, shouldSubmitP4, appType, p4Cookie = {} }) => {
      it(description, async () => {
        const originalAppType = config.appType
        config.appType = appType

        const { getPsoContactsByPolygon } = require('../../services/pso-contact-by-polygon')
        getPsoContactsByPolygon.mockResolvedValueOnce(psoMockReturn)

        const options = {
          url,
          payload: {
            recipientemail: user.email,
            fullName: user.fullName,
            polygon
          }
        }

        const preHandler = (request, h) => {
          request.state = { p4Request: p4Cookie }
          return h.continue
        }

        try {
          getServer().ext('onPreHandler', preHandler)
          const response = await submitPostRequest(options)

          if (shouldSubmitP4) {
            expect(response.headers.location).toContain('/confirmation?')
            expect(wreck.post).toHaveBeenCalled()
          } else {
            expect(response.headers.location).toEqual(`/cannot-request-p4?encodedPolygon=${encodeURIComponent(encodePolygon(polygon))}`)
            expect(wreck.post).toHaveBeenCalledTimes(0)
          }
        } finally {
          config.appType = originalAppType
        }
      })
    })
    // Sad paths
    // Wreck returns an error
    it('Sad: Wreck returns an error for p4Request', async () => {
      const options = {
        url,
        payload: {
          recipientemail: 'john.smith@email.com',
          fullName: 'John Smith',
          polygon: mockPolygons.fz1_only_gt_1_ha
        }
      }
      wreck.post.mockImplementation(() => {
        throw new Error()
      })
      const response = await submitPostRequest(options)
      expect(response.headers.location).toEqual(`/order-not-submitted?encodedPolygon=${encodePolygon(options.payload.polygon)}`)
    })

    it('Redirects to cannot-request-p4 and does not submit p4 request when polygon is not eligible for product 4', async () => {
      const originalAppType = config.appType
      config.appType = 'public'
      const polygon = mockPolygons.optedOut.fz1_only
      const options = {
        url,
        payload: {
          recipientemail: user.email,
          fullName: user.fullName,
          polygon
        }
      }

      try {
        const response = await submitPostRequest(options)
        expect(response.headers.location).toEqual(`/cannot-request-p4?encodedPolygon=${encodeURIComponent(encodePolygon(polygon))}`)
        expect(wreck.post).toHaveBeenCalledTimes(0)
      } finally {
        config.appType = originalAppType
      }
    })

    it('Redirects to cannot-request-p4 when a duplicate p4Request cookie exists for an ineligible polygon', async () => {
      const originalAppType = config.appType
      config.appType = 'public'
      const polygon = mockPolygons.optedOut.fz1_only
      const options = {
        url,
        payload: {
          recipientemail: user.email,
          fullName: user.fullName,
          polygon
        }
      }

      try {
        const p4RequestCookie = Buffer.from(JSON.stringify({ [polygon]: '12345' })).toString('base64')
        options.headers = { cookie: `p4Request=${p4RequestCookie}` }
        const response = await submitPostRequest(options)
        expect(response.headers.location).toEqual(`/cannot-request-p4?encodedPolygon=${encodeURIComponent(encodePolygon(polygon))}`)
        expect(wreck.post).toHaveBeenCalledTimes(0)
      } finally {
        config.appType = originalAppType
      }
    })

    it('Redirects to results and does not submit p4 request when polygon exceeds 300 hectares', async () => {
      const response = await submitPostRequest({
        url,
        payload: {
          recipientemail: user.email,
          fullName: user.fullName,
          polygon: overLimitPolygon
        }
      })

      expect(response.headers.location).toEqual(`/results?encodedPolygon=${overLimitEncodedPolygon}`)
      expect(wreck.post).toHaveBeenCalledTimes(0)
    })
  })
})

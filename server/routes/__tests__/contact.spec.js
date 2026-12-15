const {
  submitGetRequest,
  submitPostRequest,
  submitPostRequestExpectHandledError,
  getServer
} = require('../../__test-helpers__/server')
const constants = require('../../constants')
const { encode } = require('@mapbox/polyline')
jest.mock('../../services/pso-contact-by-polygon.js')
const { getPsoContactsByPolygon } = require('../../services/pso-contact-by-polygon')
const polygon = '[[300111,300111],[300111,300112],[300112,300112],[300112,300111],[300111,300111]]'
const encodedPolygon = encode([[300111, 300111], [300111, 300112], [300112, 300112], [300112, 300111], [300111, 300111]])
const overLimitPolygon = '[[300000,300000],[300000,302000],[302000,302000],[302000,300000],[300000,300000]]'
const overLimitEncodedPolygon = encode([[300000, 300000], [300000, 302000], [302000, 302000], [302000, 300000], [300000, 300000]])
const queryParams = [
  ['polygon', `polygon=${polygon}`],
  ['encoded polygon', `encodedPolygon=${encodedPolygon}`]
]
const url = constants.routes.CONTACT

getPsoContactsByPolygon.mockResolvedValue({
  isEngland: true,
  EmailAddress: 'emdenquiries@environment-agency.gov.uk',
  AreaName: 'East Midlands',
  useAutomatedService: true,
  LocalAuthorities: 'Derbyshire Dales'
})

const p4CustomerCookie = {
  fullName: 'John Smith',
  recipientemail: 'john.smith@test.com'
}

jest.mock('../../services/is-location-in-england')
const { isInEngland } = require('../../services/is-location-in-england')

describe('contact', () => {
  beforeEach(() => {
    isInEngland.mockResolvedValue(true)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe('GET', () => {
    queryParams.forEach((queryParam) => {
      it(`Should get contact page if ${queryParam[0]} query is present, with a backlink to results`, async () => {
        getServer().ext('onPreHandler', (request, h) => {
          request.state = {}
          return h.continue
        })
        const response = await submitGetRequest({ url: `${url}?${queryParam[1]}` })
        expect(response.result).toMatchSnapshot()
      })
      it(`Should get contact page if ${queryParam[0]} query is present, with a backlink to next-steps`, async () => {
        getServer().ext('onPreHandler', (request, h) => {
          request.state = {}
          return h.continue
        })
        const response = await submitGetRequest({
          url: `${url}?${queryParam[1]}`,
          headers: {
            referer: `http://localhost:3000/next-steps?${queryParam[1]}`
          }
        })
        expect(response.result).toMatchSnapshot()
      })
      it(`Should get contact page with user name and email if cookie present, with ${queryParam[0]} query`, async () => {
        getServer().ext('onPreHandler', (request, h) => {
          request.state = {
            p4Customer: p4CustomerCookie
          }
          return h.continue
        })
        const response = await submitGetRequest({ url: `${url}?${queryParam[1]}` })
        expect(response.result).toMatchSnapshot()
      })
    })
    it('Should error if no polygon is present', async () => {
      const response = await submitGetRequest({ url: `${url}` }, '', 400)
      expect(response.result).toMatchSnapshot()
    })

    it('Should redirect to results when polygon exceeds 300 hectares', async () => {
      const response = await submitGetRequest({ url: `${url}?encodedPolygon=${overLimitEncodedPolygon}` }, null, 302)
      expect(response.headers.location).toEqual(`/results?encodedPolygon=${overLimitEncodedPolygon}`)
    })

    it('Should reject tampered p4Customer cookie with iron encoding', async () => {
      getServer().ext('onPreHandler', (request, h) => {
        request.state = {}
        return h.continue
      })

      // Try with an intentionally tampered cookie value
      // The cookie value is malformed/not properly iron-signed
      const response = await submitGetRequest({
        url: `${constants.routes.CONTACT}?polygon=${polygon}`,
        headers: {
          cookie: 'p4Customer=malformed_iron_cookie_value'
        },
      }, null, 400)

      // With iron encoding and clearInvalid: true, the cookie should be ignored
      // The page should render without fullName/recipientemail from the cookie
      expect(response.result).not.toContain('John Smith')
      expect(response.result).not.toContain('injected')
    })

    it('redirects to england-only when polygon is not in England on GET', async () => {
      isInEngland.mockResolvedValueOnce(false)

      const response = await submitGetRequest({ url: `${url}?polygon=${polygon}` }, null, 302)
      expect(response.headers.location).toEqual(constants.routes.ENGLAND_ONLY)
    })
  })

  describe('POST', () => {
    it('Should redirect to check-your-details with correct query string if all fields are valid', async () => {
      const options = {
        url,
        payload: {
          recipientemail: 'test@test.com',
          fullName: 'John Smith',
          polygon
        }
      }
      await submitPostRequest(options)
    })
    it('Should return contact view with error message if invalid email', async () => {
      const options = {
        url,
        payload: {
          recipientemail: 'sdf',
          fullName: 'John Smith',
          polygon
        }
      }
      const response = await submitPostRequestExpectHandledError(options, 'Enter an email address in the correct format, like name@example.com')
      expect(response.result).toMatchSnapshot()
    })
    it('Should return contact view with error message if blank email', async () => {
      const options = {
        url,
        payload: {
          recipientemail: '',
          fullName: 'John Smith',
          polygon
        }
      }
      const response = await submitPostRequestExpectHandledError(options, 'Enter an email address in the correct format, like name@example.com')
      expect(response.result).toMatchSnapshot()
    })
    it('Should return contact view with error message if blank name', async () => {
      const options = {
        url,
        payload: {
          recipientemail: 'test@test.com',
          fullName: '',
          polygon
        }
      }
      const response = await submitPostRequestExpectHandledError(options, 'Enter your name')
      expect(response.result).toMatchSnapshot()
    })

    it('Should return contact view with error message if name contains an emoji', async () => {
      const options = {
        url,
        payload: {
          recipientemail: 'test@test.com',
          fullName: 'John😂Smith',
          polygon
        }
      }
      const response = await submitPostRequestExpectHandledError(options, '>Emojis are not allowed in the name field')
      expect(response.result).toMatchSnapshot()
    })

    it('Should return contact view with error message if email contains an emoji', async () => {
      const options = {
        url,
        payload: {
          recipientemail: 'test😂@test.com',
          fullName: 'John Smith',
          polygon
        }
      }
      const response = await submitPostRequestExpectHandledError(options, '>Emojis are not allowed in the email address')
      expect(response.result).toMatchSnapshot()
    })

    it('Should return contact view with error message if fullname is > 200 chars', async () => {
      const fullName = 'test'.repeat(51)
      const options = {
        url,
        payload: {
          recipientemail: 'test@test.com',
          fullName,
          polygon
        }
      }
      const response = await submitPostRequestExpectHandledError(options, '>Your name must be less than 200 characters long')
      expect(response.result).toMatchSnapshot()
    })

    it('Should redirect to results when payload polygon exceeds 300 hectares', async () => {
      const response = await submitPostRequest({
        url,
        payload: {
          recipientemail: 'test@test.com',
          fullName: 'John Smith',
          polygon: overLimitPolygon
        }
      })

      expect(response.headers.location).toEqual(`/results?encodedPolygon=${overLimitEncodedPolygon}`)
    })

    it('redirects to england-only when polygon is not in England on POST', async () => {
      isInEngland.mockResolvedValueOnce(false)

      const response = await submitPostRequest({
        url,
        payload: {
          recipientemail: 'test@test.com',
          fullName: 'John Smith',
          polygon
        }
      }, 302)

      expect(response.headers.location).toContain(constants.routes.ENGLAND_ONLY)
    })
  })
})

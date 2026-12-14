import { resolveApiBaseUrl } from './url-resolver.js'

/**
 * @typedef {object} CphAssociation
 * @property {string} cph
 * @property {string} role
 */

/**
 * @typedef {object} ApiErrorResponse
 * @property {string} [type]
 * @property {string} [title]
 * @property {number} [status]
 * @property {string} [detail]
 * @property {string} [instance]
 * @property {Record<string, string[]>} [errors]
 */

/**
 * @typedef {object} HoldingAddress
 * @property {number | null} udprn
 * @property {string | null} addressLine1
 * @property {string | null} addressLine2
 * @property {string | null} postTown
 * @property {string | null} locality
 * @property {string | null} postcode
 * @property {string | null} country
 */

/**
 * @typedef {object} HoldingLocation
 * @property {string | null} osMapReference
 * @property {number | null} easting
 * @property {number | null} northing
 * @property {HoldingAddress} address
 */

/**
 * @typedef {object} HoldingRole
 * @property {string} code
 * @property {string[]} species
 */

/**
 * @typedef {object} HoldingAssociation
 * @property {string} customerNumber
 * @property {string | null} title
 * @property {string | null} firstName
 * @property {string | null} lastName
 * @property {string | null} name
 * @property {string} partyType
 * @property {string | null} email
 * @property {string | null} mobile
 * @property {string | null} telephone
 * @property {string[]} [emails]
 * @property {string[]} [mobiles]
 * @property {string[]} [telephones]
 * @property {HoldingRole[]} roles
 */

/**
 * @typedef {object} HoldingMark
 * @property {string} mark
 * @property {string | null} startDate
 * @property {string | null} endDate
 * @property {string[]} species
 */

/**
 * @typedef {object} HoldingDetail
 * @property {string} identifier
 * @property {string | null} holdingType
 * @property {string | null} name
 * @property {string | null} startDate
 * @property {string | null} endDate
 * @property {HoldingLocation} location
 * @property {HoldingAssociation[]} associations
 * @property {string[]} allowedSpecies
 * @property {HoldingMark[]} marks
 */

/**
 * @typedef {object} EnsureUserAccountRequest
 * @property {string | null} [sub]
 * @property {string | null} [email]
 * @property {string | null} [given_name]
 * @property {string | null} [family_name]
 */

/**
 * @typedef {object} UserAccountCphAssociation
 * @property {string | null} [id]
 * @property {string | null} [cphNumber]
 * @property {string | null} [role]
 * @property {string | null} [partyId]
 * @property {string | null} [holdingId]
 * @property {string | null} [holdingName]
 */

/**
 * @typedef {object} UserAccountDto
 * @property {string | null} [id]
 * @property {string | null} [subject]
 * @property {string} email
 * @property {string | null} [firstName]
 * @property {string | null} [lastName]
 * @property {string | null} [displayName]
 * @property {UserAccountCphAssociation[] | null} [cphAssociations]
 * @property {string | null} [associationsRefreshedDate]
 * @property {string} lastUpdatedDate
 */

/**
 * @typedef {object} HoldingDetailPaginatedResult
 * @property {number} count
 * @property {number} totalCount
 * @property {HoldingDetail[] | null} values
 * @property {number} page
 * @property {number} pageSize
 * @property {number} totalPages
 * @property {boolean} hasNextPage
 * @property {boolean} hasPreviousPage
 * @property {string | null} [nextCursor]
 */

/**
 * @typedef {object} KrdsRequestOptions
 * @property {Record<string, string>} [headers]
 * @property {Record<string, string>} [params]
 */

/**
 * @typedef {KrdsRequestOptions & { page?: number, pageSize?: number, sort?: string, order?: string, search?: string }} GetHoldingsOptions
 */

export class KrdsApiClient {
  /**
   * @param {import('@playwright/test').APIRequestContext} request
   * @param {string} [baseUrl]
   * @param {string} [apiKey]
   * @param {string} [apiBasicAuth]
   */
  constructor(
    request,
    baseUrl = resolveApiBaseUrl(),
    apiKey = process.env.GATEWAY_API_KEY || process.env.API_KEY || '',
    apiBasicAuth = process.env.KRDS_API_BASIC_AUTH ||
      process.env.API_BASIC_AUTH ||
      ''
  ) {
    this.request = request
    this.baseUrl = baseUrl
    this.apiKey = apiKey
    this.apiBasicAuth = apiBasicAuth
  }

  /**
   * @param {string} path
   * @returns {string}
   */
  resolveUrl(path) {
    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path
    }
    return `${this.baseUrl}${path.replace(/^\//, '')}`
  }

  /**
   * @param {string} path
   * @param {Parameters<import('@playwright/test').APIRequestContext['get']>[1]} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  get(path, options) {
    return this.request.get(this.resolveUrl(path), options)
  }

  /**
   * @param {string} path
   * @param {Parameters<import('@playwright/test').APIRequestContext['post']>[1]} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  post(path, options) {
    return this.request.post(this.resolveUrl(path), options)
  }

  /**
   * Generates standard authentication headers for ls-keeper-data-api
   * @param {Record<string, string>} [customHeaders]
   * @returns {Record<string, string>}
   */
  getHeaders(customHeaders) {
    /** @type {Record<string, string>} */
    const headers = {
      'x-api-key': this.apiKey
    }
    if (this.apiBasicAuth) {
      headers['Authorization'] = `Basic ${this.apiBasicAuth}`
    }
    return { ...headers, ...customHeaders }
  }

  /**
   * GET /api/v2/cph-associations
   * Retrieves CPH holdings associated with a user's email.
   *
   * @param {string} [email] - The user's email address (optional for negative testing)
   * @param {KrdsRequestOptions} [options] - Optional headers, query params, or overrides
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getCphAssociations(email, options = {}) {
    /** @type {Record<string, string>} */
    const params = {
      ...(email !== undefined ? { email } : {}),
      ...options.params
    }

    return this.get('api/v2/cph-associations', {
      headers: this.getHeaders(options.headers),
      params
    })
  }

  /**
   * GET /api/v2/holdings/{county}/{parish}/{holding}
   * Retrieves holding details for a CPH by its county, parish, and holding segments.
   * @param {string} county
   * @param {string} parish
   * @param {string} holding
   * @param {KrdsRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getHolding(county, parish, holding, options = {}) {
    return this.get(`api/v2/holdings/${county}/${parish}/${holding}`, {
      headers: this.getHeaders(options.headers),
      params: options.params
    })
  }

  /**
   * GET /api/v2/holdings
   * Retrieves a paginated list of holding details from the cached SAM read model.
   * @param {GetHoldingsOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getHoldings(options = {}) {
    const { page, pageSize, sort, order, search, headers, params } = options
    /** @type {Record<string, string>} */
    const queryParams = {
      ...(page !== undefined ? { page: String(page) } : {}),
      ...(pageSize !== undefined ? { pageSize: String(pageSize) } : {}),
      ...(sort !== undefined ? { sort } : {}),
      ...(order !== undefined ? { order } : {}),
      ...(search !== undefined ? { search } : {}),
      ...params
    }

    return this.get('api/v2/holdings', {
      headers: this.getHeaders(headers),
      params: queryParams
    })
  }

  /**
   * POST /api/v2/user-accounts
   * Ensures a user account exists, refreshing claims and rebuilding CPH associations.
   * @param {EnsureUserAccountRequest} payload
   * @param {KrdsRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async ensureUserAccount(payload, options = {}) {
    const headers = {
      ...this.getHeaders(options.headers),
      'Content-Type': 'application/json'
    }
    return this.post('api/v2/user-accounts', {
      headers,
      data: payload,
      params: options.params
    })
  }

  /**
   * GET /api/v2/user-accounts/{subject}
   * Retrieves a user account by identity provider subject claim.
   * @param {string} subject
   * @param {KrdsRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getUserAccount(subject, options = {}) {
    return this.get(`api/v2/user-accounts/${encodeURIComponent(subject)}`, {
      headers: this.getHeaders(options.headers),
      params: options.params
    })
  }

  /**
   * POST /api/admin/sqlite-cache/refresh
   * Forces the API to refresh its SQLite read-model cache from S3.
   * @param {'all' | 'read-model'} [cache='all']
   * @param {boolean} [force=true]
   * @param {KrdsRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async refreshSqliteCache(cache = 'all', force = true, options = {}) {
    return this.post('api/admin/sqlite-cache/refresh', {
      headers: this.getHeaders(options.headers),
      params: { cache, force: String(force), ...options.params }
    })
  }
}

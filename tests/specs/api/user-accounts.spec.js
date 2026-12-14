import fs from 'fs'
import path from 'path'
import { test, expect } from '../../fixtures/base.fixture.js'
test.describe
  .serial('KRDS API: /api/v2/user-accounts — User account lifecycle and session management', () => {
  let uniqueId
  let ownerEmail
  let expectedPartyId
  let testSub
  let testEmail
  test.beforeAll(() => {
    try {
      const statePath = path.resolve('.cache/api-setup.json')
      if (fs.existsSync(statePath)) {
        const state = JSON.parse(fs.readFileSync(statePath, 'utf8'))
        uniqueId = state.uniqueId
        ownerEmail = state.ownerEmail
        expectedPartyId = state.partyId
      }
    } catch {
      // Fallback if run standalone without setup
    }
    if (!uniqueId) {
      const fallbackId = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
      uniqueId = fallbackId
      ownerEmail = `owner.${fallbackId}@example.test`
      expectedPartyId = 'C3700099'
    }
    testSub = `sub-farmer-${uniqueId}`
    testEmail = `user.${uniqueId}@example.test`
  })
  test('should create a new user account with populated CPH associations from SAM read model (AC 1)', async ({
    apiClient
  }) => {
    const response = await apiClient.ensureUserAccount({
      sub: testSub,
      email: ownerEmail,
      given_name: 'Jane',
      family_name: 'Farmer'
    })
    expect(response.status()).toBe(201)
    const location = response.headers()['location']
    expect(location).toBe(`/api/v2/user-accounts/${testSub}`)
    const data = await response.json()
    expect(data.id).toBeTruthy()
    expect(data.subject).toBe(testSub)
    expect(data.email).toBe(ownerEmail)
    expect(data.firstName).toBe('Jane')
    expect(data.lastName).toBe('Farmer')
    expect(data.displayName).toBe('Jane Farmer')
    expect(Array.isArray(data.cphAssociations)).toBe(true)
    expect(data.cphAssociations.length).toBeGreaterThan(0)
    const association = data.cphAssociations.find(
      (a) => a.cphNumber === '37/004/0004'
    )
    expect(association).toBeDefined()
    expect(association.role).toBe('owner')
    expect(association.partyId).toBe(expectedPartyId)
    expect(association.holdingName).toBe('Feature 3')
    expect(data.associationsRefreshedDate).toBeIso8601Utc()
    expect(data.lastUpdatedDate).toBeIso8601Utc()
  })
  test('should create account with empty CPH associations when email has no holdings in SAM (AC 3)', async ({
    apiClient
  }) => {
    const noHoldingsSub = `sub-noholdings-${uniqueId}`
    const noHoldingsEmail = `no.holdings.${uniqueId}@example.test`
    const response = await apiClient.ensureUserAccount({
      sub: noHoldingsSub,
      email: noHoldingsEmail,
      given_name: 'No',
      family_name: 'Holdings'
    })
    expect(response.status()).toBe(201)
    const data = await response.json()
    expect(data.subject).toBe(noHoldingsSub)
    expect(data.email).toBe(noHoldingsEmail)
    expect(Array.isArray(data.cphAssociations)).toBe(true)
    expect(data.cphAssociations).toEqual([])
  })
  test('should accept uppercase email on create and preserve casing', async ({
    apiClient
  }) => {
    const casingSub = `sub-casing-${uniqueId}`
    const rawEmail = `casing.user.${uniqueId}@example.test`.toUpperCase()
    const response = await apiClient.ensureUserAccount({
      sub: casingSub,
      email: rawEmail,
      given_name: 'Case',
      family_name: 'Insensitive'
    })
    expect(response.status()).toBe(201)
    const data = await response.json()
    expect(data.email).toBe(rawEmail)
    expect(Array.isArray(data.cphAssociations)).toBe(true)
  })
  test('should update profile fields and return 200 OK for an existing recognized subject (AC 2)', async ({
    apiClient
  }) => {
    const response = await apiClient.ensureUserAccount({
      sub: testSub,
      email: ownerEmail,
      given_name: 'Janet',
      family_name: 'Smith'
    })
    expect(response.status()).toBe(200)
    const data = await response.json()
    expect(data.subject).toBe(testSub)
    expect(data.firstName).toBe('Janet')
    expect(data.lastName).toBe('Smith')
    expect(data.displayName).toBe('Janet Smith')
    expect(data.associationsRefreshedDate).toBeIso8601Utc()
    expect(data.lastUpdatedDate).toBeIso8601Utc()
  })
  test('should fully replace CPH associations rather than append duplicate records on refresh (AC 2)', async ({
    apiClient
  }) => {
    const response = await apiClient.ensureUserAccount({
      sub: testSub,
      email: ownerEmail,
      given_name: 'Janet',
      family_name: 'Smith'
    })
    expect(response.status()).toBe(200)
    const data = await response.json()
    const cphNumbers = data.cphAssociations.map((a) => a.cphNumber)
    const uniqueCphs = new Set(cphNumbers)
    expect(cphNumbers.length).toBe(uniqueCphs.size)
  })
  test('should retrieve existing user account session without recomputing associations (AC 5)', async ({
    apiClient
  }) => {
    const response = await apiClient.getUserAccount(testSub)
    expect(response.status()).toBe(200)
    const data = await response.json()
    expect(data.subject).toBe(testSub)
    expect(data.email).toBe(ownerEmail)
    expect(data.firstName).toBe('Janet')
    expect(data.lastName).toBe('Smith')
    expect(data.displayName).toBe('Janet Smith')
    expect(Array.isArray(data.cphAssociations)).toBe(true)
    expect(
      data.cphAssociations.some((a) => a.cphNumber === '37/004/0004')
    ).toBe(true)
  })
  test('should retrieve user account session when subject contains forward slashes [LKPR-274]', async ({
    apiClient
  }) => {
    const slashSub = `provider/tenant/${uniqueId}`
    const slashEmail = `slash.${uniqueId}@example.test`
    const createRes = await apiClient.ensureUserAccount({
      sub: slashSub,
      email: slashEmail,
      given_name: 'Slash',
      family_name: 'Subject'
    })
    expect(createRes.status()).toBe(201)
    const getRes = await apiClient.getUserAccount(slashSub)
    expect(getRes.status()).toBe(200)
    const data = await getRes.json()
    expect(data.subject).toBe(slashSub)
    expect(data.email).toBe(slashEmail)
  })
  test('should return 404 Not Found RFC 7807 problem details for an unknown subject (AC 5)', async ({
    apiClient
  }) => {
    const response = await apiClient.getUserAccount('unknown-subject-999999999')
    await expect(response).toBeApiError(404, { title: 'Not Found' })
  })
  test('should return 422 Unprocessable Content when the subject claim is missing or empty', async ({
    apiClient
  }) => {
    const response = await apiClient.ensureUserAccount({
      sub: '',
      email: testEmail,
      given_name: 'Jane',
      family_name: 'Farmer'
    })
    await expect(response).toBeApiError(422, { field: 'Subject' })
  })
  test('should return 422 Unprocessable Content when the email claim is missing or empty', async ({
    apiClient
  }) => {
    const response = await apiClient.ensureUserAccount({
      sub: `sub-noemail-${uniqueId}`,
      email: '',
      given_name: 'Jane',
      family_name: 'Farmer'
    })
    await expect(response).toBeApiError(422, { field: 'Email' })
  })
  test('should return 422 Unprocessable Content when the email claim has an invalid format', async ({
    apiClient
  }) => {
    const response = await apiClient.ensureUserAccount({
      sub: `sub-bademail-${uniqueId}`,
      email: 'not-a-valid-email',
      given_name: 'Jane',
      family_name: 'Farmer'
    })
    await expect(response).toBeApiError(422, { field: 'Email' })
  })
  test('should return 422 Unprocessable Content when given_name or family_name is missing', async ({
    apiClient
  }) => {
    const resNoFirst = await apiClient.ensureUserAccount({
      sub: `sub-nofirst-${uniqueId}`,
      email: testEmail,
      given_name: '',
      family_name: 'Farmer'
    })
    await expect(resNoFirst).toBeApiError(422, { field: 'GivenName' })
    const resNoLast = await apiClient.ensureUserAccount({
      sub: `sub-nolast-${uniqueId}`,
      email: testEmail,
      given_name: 'Jane',
      family_name: ''
    })
    await expect(resNoLast).toBeApiError(422, { field: 'FamilyName' })
  })
  test('should create a new user account with 201 Created when a returning user logs in with a new subject for an existing email', async ({
    apiClient
  }) => {
    const newSub = `sub-reissued-${uniqueId}`
    const response = await apiClient.ensureUserAccount({
      sub: newSub,
      email: ownerEmail,
      given_name: 'Returning',
      family_name: 'Keeper'
    })
    expect(response.status()).toBe(201)
    const data = await response.json()
    expect(data.id).toBeTruthy()
    expect(data.subject).toBe(newSub)
    expect(data.email).toBe(ownerEmail)
    expect(data.displayName).toBe('Returning Keeper')
    expect(Array.isArray(data.cphAssociations)).toBe(true)
    expect(data.cphAssociations.length).toBeGreaterThan(0)
  })
  test('should trim leading and trailing whitespace on email and accurately resolve CPH associations [LKPR-273]', async ({
    apiClient
  }) => {
    const paddedSub = `sub-padded-${uniqueId}`
    const response = await apiClient.ensureUserAccount({
      sub: paddedSub,
      email: `  ${ownerEmail}  `,
      given_name: 'Whitespace',
      family_name: 'Trimmed'
    })
    expect(response.status()).toBe(201)
    const data = await response.json()
    expect(data.subject).toBe(paddedSub)
    expect(data.email).toBe(ownerEmail)
    expect(Array.isArray(data.cphAssociations)).toBe(true)
    expect(
      data.cphAssociations.some((a) => a.cphNumber === '37/004/0004')
    ).toBe(true)
  })

  test('should resolve CPH associations when onboarding with a secondary email from a comma-delimited list (LKPR-701)', async ({
    apiClient
  }) => {
    const response = await apiClient.ensureUserAccount({
      sub: `sub-secondary-email-${uniqueId}`,
      email: 'multi.owner.secondary@example.test',
      given_name: 'Multi',
      family_name: 'Owner'
    })

    expect([200, 201]).toContain(response.status())
    const data = await response.json()

    expect(data.email).toBe('multi.owner.secondary@example.test')
    expect(
      data.cphAssociations.some(
        (a) => a.cphNumber === '37/006/0006' && a.role === 'owner'
      )
    ).toBe(true)
  })
  test('should return 401 Unauthorized on POST /ensure when Authorization header is missing or invalid', async ({
    apiClient
  }) => {
    const gatewayKey = process.env.GATEWAY_API_KEY || process.env.API_KEY || ''
    const resNoAuth = await apiClient.post('api/v2/user-accounts', {
      headers: {
        'x-api-key': gatewayKey,
        'Content-Type': 'application/json'
      },
      data: {
        sub: `sub-auth-${uniqueId}`,
        email: testEmail,
        given_name: 'Auth',
        family_name: 'Test'
      }
    })
    expect(resNoAuth.status()).toBe(401)
    const resInvalidAuth = await apiClient.post('api/v2/user-accounts', {
      headers: {
        'x-api-key': gatewayKey,
        Authorization: 'Basic aW52YWxpZC11c2VyOmludmFsaWQtcGFzcw==',
        'Content-Type': 'application/json'
      },
      data: {
        sub: `sub-auth-${uniqueId}`,
        email: testEmail,
        given_name: 'Auth',
        family_name: 'Test'
      }
    })
    expect(resInvalidAuth.status()).toBe(401)
  })
  test('should return 401 Unauthorized on GET /session when Authorization header is missing or invalid', async ({
    apiClient
  }) => {
    const gatewayKey = process.env.GATEWAY_API_KEY || process.env.API_KEY || ''
    const resNoAuth = await apiClient.get(`api/v2/user-accounts/${testSub}`, {
      headers: {
        'x-api-key': gatewayKey
      }
    })
    expect(resNoAuth.status()).toBe(401)
    const resInvalidAuth = await apiClient.get(
      `api/v2/user-accounts/${testSub}`,
      {
        headers: {
          'x-api-key': gatewayKey,
          Authorization: 'Basic aW52YWxpZC11c2VyOmludmFsaWQtcGFzcw=='
        }
      }
    )
    expect(resInvalidAuth.status()).toBe(401)
  })
})

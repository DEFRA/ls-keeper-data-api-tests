import { test, expect } from '../../fixtures/base.fixture.js'
import {
  assertActiveCleanseIssue,
  readCleanseSetupState
} from '../../helpers/cleanse-client.js'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

test.describe
  .serial('Cleanse Rule 9: Inconsistent Telephone Numbers in CTS and SAM (LKPR-189)', () => {
  let setupState

  test.beforeAll(() => {
    setupState = readCleanseSetupState()
  })

  test('should register Rule 9 in the active rule book with errorCode 09, priority 9, and description Inconsistent-telephone-numbers-in-CTS-and-Sam', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getRules()
    expect(response.status()).toBe(200)

    const rules = await response.json()
    const rule09 = rules.find((r) => r.ruleId === '9')

    expect(rule09).toBeDefined()
    expect(rule09).toMatchObject({
      ruleId: '9',
      ruleNumber: '9',
      name: 'Inconsistent telephone numbers in CTS and Sam',
      errorCode: '09',
      errorDescription: 'Inconsistent-telephone-numbers-in-CTS-and-Sam',
      priority: 9,
      status: 'active'
    })
  })

  test('should raise an active Rule 9 issue when CTS telephone numbers do not match SAM holder numbers of the same type', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getIssues({
      groupId: 'cts-sam',
      ruleId: '9',
      status: 'active',
      searchTerm: '32/199/9001'
    })
    expect(response.status()).toBe(200)

    const body = await response.json()
    expect(body.pageNumber).toBe(1)
    expect(body.totalCount).toBe(1)
    expect(body.totalPages).toBe(1)
    expect(body.items).toHaveLength(1)

    const issue = body.items[0]
    assertActiveCleanseIssue(issue, {
      ruleId: '9',
      runId: setupState.runId
    })
    expect(issue.context).toMatchObject({
      cph: '32/199/9001',
      ruleNumber: '9',
      errorCode: '09',
      errorDescription: 'Inconsistent-telephone-numbers-in-CTS-and-Sam',
      ctsLocationNumber: 'AH-32/199/9001',
      ctsPremisesType: 'AH',
      ctsCountyName: 'PENSHIRE East',
      ctsKeeperSurname: 'KEEPER4',
      ctsKeeperPostCode: 'SW1A 1AA',
      ctsKeeperTelNumber: '01234 567894',
      ctsKeeperMobileNumber: '07123 456784',
      samHolderLandlines: '01234567890',
      samHolderMobiles: '07123456789',
      samHoldsSomeCtsNumbers: 'false',
      samFeatureName: 'Land At Farm 4'
    })
    expect(issue.context.samHoldingId).toMatch(UUID_REGEX)

    const detailResponse = await cleanseClient.getIssue(issue.id)
    expect(detailResponse.status()).toBe(200)
    expect(await detailResponse.json()).toEqual(issue)
  })

  test('should not raise Rule 9 when numbers match after formatting normalisation, any of multiple holders matches, or numbers/SAM are absent', async ({
    cleanseClient
  }) => {
    // 40/139/0012 matches after +44/whitespace normalisation; 28/166/7000 has 1 of 2 SAM holders matching;
    // 31/124/0042 has no numbers (Rule 5); 21/173/0011 has no SAM holder; 05/301/0127 is absent from SAM (Rule 2).
    for (const cph of [
      '40/139/0012',
      '28/166/7000',
      '31/124/0042',
      '21/173/0011',
      '05/301/0127'
    ]) {
      const response = await cleanseClient.getIssues({
        groupId: 'cts-sam',
        ruleId: '9',
        status: 'active',
        searchTerm: cph
      })
      expect(response.status()).toBe(200)
      const body = await response.json()
      expect(body.totalCount).toBe(0)
      expect(body.items).toEqual([])
    }
  })
})

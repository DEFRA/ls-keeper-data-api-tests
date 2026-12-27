import { test, expect } from '../../fixtures/base.fixture.js'
import {
  assertActiveCleanseIssue,
  readCleanseSetupState
} from '../../helpers/cleanse-client.js'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

test.describe
  .serial('Cleanse Rule 5: No Telephone Numbers Across CTS and SAM (LKPR-187)', () => {
  let setupState

  test.beforeAll(() => {
    setupState = readCleanseSetupState()
  })

  test('should register Rule 5 in the active rule book with errorCode 05, priority 6, and description No-telephone-number-in-CTS-or-Sam', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getRules()
    expect(response.status()).toBe(200)

    const rules = await response.json()
    const rule05 = rules.find((r) => r.ruleId === '5')

    expect(rule05).toBeDefined()
    expect(rule05).toMatchObject({
      ruleId: '5',
      ruleNumber: '5',
      name: 'No telephone number in CTS or Sam',
      errorCode: '05',
      errorDescription: 'No-telephone-number-in-CTS-or-Sam',
      priority: 6,
      status: 'active'
    })
  })

  test('should raise an active Rule 5 issue when neither CTS nor SAM holds a telephone number (AC01)', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getIssues({
      groupId: 'cts-sam',
      ruleId: '5',
      status: 'active',
      searchTerm: '31/124/0042'
    })
    expect(response.status()).toBe(200)

    const body = await response.json()
    expect(body.pageNumber).toBe(1)
    expect(body.totalCount).toBe(1)
    expect(body.totalPages).toBe(1)
    expect(body.items).toHaveLength(1)

    const issue = body.items[0]
    assertActiveCleanseIssue(issue, {
      ruleId: '5',
      runId: setupState.runId
    })
    expect(issue.context).toMatchObject({
      cph: '31/124/0042',
      ruleNumber: '5',
      errorCode: '05',
      errorDescription: 'No-telephone-number-in-CTS-or-Sam',
      ctsLocationNumber: 'AH-31/124/0042',
      ctsPremisesType: 'AH',
      ctsCountyName: 'ASHSHIRE Vale',
      ctsKeeperSurname: 'KEEPER1',
      ctsKeeperPostCode: 'SW1A 1AA',
      samFeatureName: 'FARM 1'
    })
    expect(issue.context.samHoldingId).toMatch(UUID_REGEX)

    const detailResponse = await cleanseClient.getIssue(issue.id)
    expect(detailResponse.status()).toBe(200)
    expect(await detailResponse.json()).toEqual(issue)
  })

  test('should not raise Rule 5 when CTS or SAM holds a telephone number or when CPH is absent from SAM', async ({
    cleanseClient
  }) => {
    // 21/173/0011 has a CTS keeper phone; 32/199/9001 has both CTS and SAM holder phones;
    // 05/301/0127 has no CTS phone but is absent from SAM (subordinate to Rule 2).
    for (const cph of ['21/173/0011', '32/199/9001', '05/301/0127']) {
      const response = await cleanseClient.getIssues({
        groupId: 'cts-sam',
        ruleId: '5',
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

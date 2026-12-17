import { test, expect } from '../../fixtures/base.fixture.js'
import {
  assertActiveCleanseIssue,
  readCleanseSetupState
} from '../../helpers/cleanse-client.js'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

test.describe
  .serial('Cleanse Rule 4: No Email Address in CTS or SAM (LKPR-186)', () => {
  let setupState

  test.beforeAll(() => {
    setupState = readCleanseSetupState()
  })

  test('should register Rule 4 in the active rule book with errorCode 04, priority 5, and description No-email-address-in-CTS-or-Sam', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getRules()
    expect(response.status()).toBe(200)

    const rules = await response.json()
    const rule04 = rules.find((r) => r.ruleId === '4')

    expect(rule04).toBeDefined()
    expect(rule04).toMatchObject({
      ruleId: '4',
      ruleNumber: '4',
      name: 'No email address in CTS or Sam',
      errorCode: '04',
      errorDescription: 'No-email-address-in-CTS-or-Sam',
      priority: 5,
      status: 'active'
    })
  })

  test('should raise an active Rule 4 issue when neither CTS nor SAM holds an email address (AC01)', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getIssues({
      groupId: 'cts-sam',
      ruleId: '4',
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
      ruleId: '4',
      runId: setupState.runId
    })
    expect(issue.context).toMatchObject({
      cph: '31/124/0042',
      ruleNumber: '4',
      errorCode: '04',
      errorDescription: 'No-email-address-in-CTS-or-Sam',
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

  test('should not raise Rule 4 when CTS or SAM holds an email address or when CPH is absent from SAM', async ({
    cleanseClient
  }) => {
    // 21/173/0011 has a CTS keeper email; 32/199/9001 has both CTS and SAM holder emails;
    // 05/301/0127 has no CTS email but is absent from SAM (subordinate to Rule 2).
    for (const cph of ['21/173/0011', '32/199/9001', '05/301/0127']) {
      const response = await cleanseClient.getIssues({
        groupId: 'cts-sam',
        ruleId: '4',
        status: 'active',
        searchTerm: cph
      })
      expect(response.status()).toBe(200)
      const body = await response.json()
      expect(body.totalCount).toBe(0)
      expect(body.items).toEqual([])
    }
  })

  test('should expose Rule 4 settings on GET /v1/settings', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getSettings()
    expect(response.status()).toBe(200)

    const settings = await response.json()
    expect(typeof settings.rule04IncludeSamKeepers).toBe('boolean')
    expect(typeof settings.rule04IncludeCtsLocationEmail).toBe('boolean')
  })
})

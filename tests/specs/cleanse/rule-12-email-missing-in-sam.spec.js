import { test, expect } from '../../fixtures/base.fixture.js'
import {
  assertActiveCleanseIssue,
  readCleanseSetupState
} from '../../helpers/cleanse-client.js'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

test.describe
  .serial('Cleanse Rule 12: Email Addresses in CTS but Missing in SAM (LKPR-183)', () => {
  let setupState

  test.beforeAll(() => {
    setupState = readCleanseSetupState()
  })

  test('should register Rule 12 in the active rule book with errorCode 12, priority 8, and description Email-address-in-CTS-missing-in-Sam', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getRules()
    expect(response.status()).toBe(200)

    const rules = await response.json()
    const rule12 = rules.find((r) => r.ruleId === '12')

    expect(rule12).toBeDefined()
    expect(rule12).toMatchObject({
      ruleId: '12',
      ruleNumber: '12',
      name: 'Email address in CTS, missing in Sam',
      errorCode: '12',
      errorDescription: 'Email-address-in-CTS-missing-in-Sam',
      priority: 8,
      status: 'active'
    })
  })

  test('should raise an active Rule 12 issue when CTS holds an email address but SAM has none', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getIssues({
      groupId: 'cts-sam',
      ruleId: '12',
      status: 'active',
      searchTerm: '21/173/0011'
    })
    expect(response.status()).toBe(200)

    const body = await response.json()
    expect(body.pageNumber).toBe(1)
    expect(body.totalCount).toBe(1)
    expect(body.totalPages).toBe(1)
    expect(body.items).toHaveLength(1)

    const issue = body.items[0]
    assertActiveCleanseIssue(issue, {
      ruleId: '12',
      runId: setupState.runId
    })
    expect(issue.context).toMatchObject({
      cph: '21/173/0011',
      ruleNumber: '12',
      errorCode: '12',
      errorDescription: 'Email-address-in-CTS-missing-in-Sam',
      ctsLocationNumber: 'AH-21/173/0011',
      ctsPremisesType: 'AH',
      ctsCountyName: 'BRACKENSHIRE North',
      ctsKeeperSurname: 'KEEPER2',
      ctsKeeperPostCode: 'SW1A 1AA',
      ctsKeeperEmailAddress: 'cts.keeper2@example.test',
      samFeatureName: 'FARM 2'
    })
    expect(issue.context.samHoldingId).toMatch(UUID_REGEX)

    const detailResponse = await cleanseClient.getIssue(issue.id)
    expect(detailResponse.status()).toBe(200)
    expect(await detailResponse.json()).toEqual(issue)
  })

  test('should not raise Rule 12 when SAM holds an email address, CTS has no email, or CPH is absent from SAM', async ({
    cleanseClient
  }) => {
    // 32/199/9001, 40/139/0012, 28/166/7000 all have emails on SAM holders;
    // 31/124/0042 has no email (Rule 4); 05/301/0127 is absent from SAM (Rule 2).
    for (const cph of [
      '32/199/9001',
      '40/139/0012',
      '28/166/7000',
      '31/124/0042',
      '05/301/0127'
    ]) {
      const response = await cleanseClient.getIssues({
        groupId: 'cts-sam',
        ruleId: '12',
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

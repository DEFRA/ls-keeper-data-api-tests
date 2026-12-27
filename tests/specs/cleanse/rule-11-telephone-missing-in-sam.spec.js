import { test, expect } from '../../fixtures/base.fixture.js'
import {
  assertActiveCleanseIssue,
  readCleanseSetupState
} from '../../helpers/cleanse-client.js'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

test.describe
  .serial('Cleanse Rule 11: Telephone Numbers Present in CTS but Missing in SAM (LKPR-181)', () => {
  let setupState

  test.beforeAll(() => {
    setupState = readCleanseSetupState()
  })

  test('should register Rule 11 in the active rule book with errorCode 11, priority 10, and description Telephone-number-in-CTS-missing-in-Sam', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getRules()
    expect(response.status()).toBe(200)

    const rules = await response.json()
    const rule11 = rules.find((r) => r.ruleId === '11')

    expect(rule11).toBeDefined()
    expect(rule11).toMatchObject({
      ruleId: '11',
      ruleNumber: '11',
      name: 'Telephone number in CTS, missing in Sam',
      errorCode: '11',
      errorDescription: 'Telephone-number-in-CTS-missing-in-Sam',
      priority: 10,
      status: 'active'
    })
  })

  test('should raise an active Rule 11 issue when CTS holds telephone numbers but SAM has none of that type', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getIssues({
      groupId: 'cts-sam',
      ruleId: '11',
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
      ruleId: '11',
      runId: setupState.runId
    })
    expect(issue.context).toMatchObject({
      cph: '21/173/0011',
      ruleNumber: '11',
      errorCode: '11',
      errorDescription: 'Telephone-number-in-CTS-missing-in-Sam',
      ctsLocationNumber: 'AH-21/173/0011',
      ctsPremisesType: 'AH',
      ctsCountyName: 'BRACKENSHIRE North',
      ctsKeeperSurname: 'KEEPER2',
      ctsKeeperPostCode: 'SW1A 1AA',
      ctsKeeperTelNumber: '01234 567892',
      ctsKeeperMobileNumber: '07123 456782',
      ctsMissingNumbers:
        'KeeperTelNumber: 01234567892; KeeperMobileNumber: 07123456782',
      samMissingTypes: 'landline, mobile',
      samFeatureName: 'FARM 2'
    })
    expect(issue.context.samHoldingId).toMatch(UUID_REGEX)

    const detailResponse = await cleanseClient.getIssue(issue.id)
    expect(detailResponse.status()).toBe(200)
    expect(await detailResponse.json()).toEqual(issue)
  })

  test('should not raise Rule 11 when SAM holds matching types, CTS has no numbers, or CPH is absent from SAM', async ({
    cleanseClient
  }) => {
    // 32/199/9001, 40/139/0012, 28/166/7000 all have both landline and mobile on SAM holders;
    // 31/124/0042 has no numbers (Rule 5); 05/301/0127 is absent from SAM (Rule 2).
    for (const cph of [
      '32/199/9001',
      '40/139/0012',
      '28/166/7000',
      '31/124/0042',
      '05/301/0127'
    ]) {
      const response = await cleanseClient.getIssues({
        groupId: 'cts-sam',
        ruleId: '11',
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

import { test, expect } from '../../fixtures/base.fixture.js'
import {
  assertActiveCleanseIssue,
  readCleanseSetupState
} from '../../helpers/cleanse-client.js'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

test.describe
  .serial('Cleanse Rule 6: Inconsistent Email Addresses Across CTS and SAM (LKPR-188)', () => {
  let setupState

  test.beforeAll(() => {
    setupState = readCleanseSetupState()
  })

  test('should register Rule 6 in the active rule book with errorCode 06, priority 7, and description Inconsistent-email-addresses-in-CTS-and-Sam', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getRules()
    expect(response.status()).toBe(200)

    const rules = await response.json()
    const rule06 = rules.find((r) => r.ruleId === '6')

    expect(rule06).toBeDefined()
    expect(rule06).toMatchObject({
      ruleId: '6',
      ruleNumber: '6',
      name: 'Inconsistent email addresses in CTS and Sam',
      errorCode: '06',
      errorDescription: 'Inconsistent-email-addresses-in-CTS-and-Sam',
      priority: 7,
      status: 'active'
    })
  })

  test('should raise an active Rule 6 issue when CTS keeper email does not match any SAM holder email (AC01)', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getIssues({
      groupId: 'cts-sam',
      ruleId: '6',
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
      ruleId: '6',
      runId: setupState.runId
    })
    expect(issue.context).toMatchObject({
      cph: '32/199/9001',
      ruleNumber: '6',
      errorCode: '06',
      errorDescription: 'Inconsistent-email-addresses-in-CTS-and-Sam',
      ctsLocationNumber: 'AH-32/199/9001',
      ctsPremisesType: 'AH',
      ctsCountyName: 'PENSHIRE East',
      ctsKeeperSurname: 'KEEPER4',
      ctsKeeperPostCode: 'SW1A 1AA',
      ctsKeeperEmailAddress: 'cts.keeper4@example.test',
      ctsUnmatchedEmails: 'cts.keeper4@example.test',
      samHolderEmails: 'c9900001@example.test',
      samHoldsSomeCtsEmails: 'false',
      samFeatureName: 'Land At Farm 4'
    })
    expect(issue.context.samHoldingId).toMatch(UUID_REGEX)

    const detailResponse = await cleanseClient.getIssue(issue.id)
    expect(detailResponse.status()).toBe(200)
    expect(await detailResponse.json()).toEqual(issue)
  })

  test('should not raise Rule 6 when emails match case-insensitively, any of multiple holders matches, or emails/SAM are absent', async ({
    cleanseClient
  }) => {
    // 40/139/0012 matches case-insensitively; 28/166/7000 has 1 of 2 SAM holders matching;
    // 31/124/0042 has no emails (Rule 4); 21/173/0011 has no SAM holder; 05/301/0127 is absent from SAM (Rule 2).
    for (const cph of [
      '40/139/0012',
      '28/166/7000',
      '31/124/0042',
      '21/173/0011',
      '05/301/0127'
    ]) {
      const response = await cleanseClient.getIssues({
        groupId: 'cts-sam',
        ruleId: '6',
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

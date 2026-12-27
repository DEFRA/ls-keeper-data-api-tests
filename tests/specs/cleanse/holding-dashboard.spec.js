import { test, expect } from '../../fixtures/base.fixture.js'

const GROUP_ID = 'cts-sam'
const TEST_CPH = '31/124/0042'

test.describe('Cleanse Holding Dashboard (LKPR-547)', () => {
  test('should return holding details, derived status, issues, notes, and history via GET /v1/holdings', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getHolding(GROUP_ID, TEST_CPH)
    expect(response.status()).toBe(200)

    const holding = await response.json()
    expect(holding.cph).toBe(TEST_CPH)
    expect(holding.groupId).toBe(GROUP_ID)
    expect(['todo', 'in-progress', 'suppressed', 'closed']).toContain(
      holding.status
    )
    expect(Array.isArray(holding.issues)).toBe(true)
    expect(holding.issues.length).toBeGreaterThan(0)
    expect(Array.isArray(holding.notes)).toBe(true)
    expect(Array.isArray(holding.history)).toBe(true)
  })

  test('should return 404 when no issues exist for the CPH and 400 when groupId or cph is missing', async ({
    cleanseClient
  }) => {
    const notFoundRes = await cleanseClient.getHolding(GROUP_ID, '99/999/9999')
    expect(notFoundRes.status()).toBe(404)

    const missingParamRes = await cleanseClient.getHolding(GROUP_ID, '')
    expect(missingParamRes.status()).toBe(400)
  })

  test('should list coded action types and outcome reasons via GET /v1/lists/{list} and return 404 for unknown lists', async ({
    cleanseClient
  }) => {
    for (const list of [
      'action-types',
      'action-categories',
      'resolved-reasons',
      'cant-resolve-reasons'
    ]) {
      const res = await cleanseClient.getList(list, { activeOnly: true })
      expect(res.status()).toBe(200)
      expect(Array.isArray(await res.json())).toBe(true)
    }

    const unknownRes = await cleanseClient.getList('unknown-list')
    expect(unknownRes.status()).toBe(404)
  })

  test('should add an immutable note via POST /v1/holdings/notes and reject notes over 2000 characters', async ({
    cleanseClient
  }) => {
    const tooLongRes = await cleanseClient.addHoldingNote({
      groupId: GROUP_ID,
      cph: TEST_CPH,
      text: 'x'.repeat(2001)
    })
    expect(tooLongRes.status()).toBe(400)

    const noteText = `LKPR-547 automated note ${Date.now()}`
    const createRes = await cleanseClient.addHoldingNote({
      groupId: GROUP_ID,
      cph: TEST_CPH,
      text: noteText
    })
    expect(createRes.status()).toBe(201)

    const holdingRes = await cleanseClient.getHolding(GROUP_ID, TEST_CPH)
    expect(holdingRes.status()).toBe(200)
    const holding = await holdingRes.json()
    expect(holding.notes.some((n) => n.text === noteText)).toBe(true)
  })

  test('should reject legacy ignored status, missing reason on nonactionable, and stale expectedVersion on POST /v1/holdings/workflow-status', async ({
    cleanseClient
  }) => {
    const holdingRes = await cleanseClient.getHolding(GROUP_ID, TEST_CPH)
    expect(holdingRes.status()).toBe(200)
    const holding = await holdingRes.json()
    const firstIssue = holding.issues[0]

    // Legacy 'ignored' status is no longer accepted
    const ignoredRes = await cleanseClient.updateHoldingIssues({
      groupId: GROUP_ID,
      cph: TEST_CPH,
      workflowStatus: 'ignored',
      issues: [{ id: firstIssue.id, expectedVersion: firstIssue.version }]
    })
    expect(ignoredRes.status()).toBe(400)

    // Retired 'in-progress' transition (LKPR-819) is rejected
    const inProgressRes = await cleanseClient.updateHoldingIssues({
      groupId: GROUP_ID,
      cph: TEST_CPH,
      workflowStatus: 'in-progress',
      issues: [{ id: firstIssue.id, expectedVersion: firstIssue.version }]
    })
    expect(inProgressRes.status()).toBe(400)
    expect((await inProgressRes.json()).code).toBe('issue.invalid_transition')

    // Can't resolve (nonactionable) requires a reasonId
    const missingReasonRes = await cleanseClient.updateHoldingIssues({
      groupId: GROUP_ID,
      cph: TEST_CPH,
      workflowStatus: 'nonactionable',
      issues: [{ id: firstIssue.id, expectedVersion: firstIssue.version }]
    })
    expect(missingReasonRes.status()).toBe(400)

    // Stale expectedVersion returns 409 Conflict
    const conflictRes = await cleanseClient.updateHoldingIssues({
      groupId: GROUP_ID,
      cph: TEST_CPH,
      workflowStatus: 'resolved',
      issues: [{ id: firstIssue.id, expectedVersion: firstIssue.version + 999 }]
    })
    expect(conflictRes.status()).toBe(409)
  })

  test('should update holding derived status via POST /v1/holdings/workflow-status and restore it', async ({
    cleanseClient
  }) => {
    const initialRes = await cleanseClient.getHolding(GROUP_ID, TEST_CPH)
    expect(initialRes.status()).toBe(200)
    const initial = await initialRes.json()

    // Resolve all active issues -> derived holding status becomes closed
    const resolveRes = await cleanseClient.updateHoldingIssues({
      groupId: GROUP_ID,
      cph: TEST_CPH,
      workflowStatus: 'resolved',
      issues: initial.issues.map((i) => ({
        id: i.id,
        expectedVersion: i.version
      }))
    })
    expect(resolveRes.status()).toBe(200)

    const updatedRes = await cleanseClient.getHolding(GROUP_ID, TEST_CPH)
    expect(updatedRes.status()).toBe(200)
    const updated = await updatedRes.json()
    expect(updated.status).toBe('closed')

    // Restore back to todo so downstream state stays clean
    const restoreRes = await cleanseClient.updateHoldingIssues({
      groupId: GROUP_ID,
      cph: TEST_CPH,
      workflowStatus: 'todo',
      issues: updated.issues.map((i) => ({
        id: i.id,
        expectedVersion: i.version
      }))
    })
    expect(restoreRes.status()).toBe(200)

    const restoredRes = await cleanseClient.getHolding(GROUP_ID, TEST_CPH)
    expect(restoredRes.status()).toBe(200)
    const restored = await restoredRes.json()
    expect(restored.status).toBe('todo')
  })

  test('should record holding actions via POST /v1/holdings/actions when active action types exist', async ({
    cleanseClient
  }) => {
    const listRes = await cleanseClient.getList('action-types', {
      activeOnly: true
    })
    expect(listRes.status()).toBe(200)
    const actionTypes = await listRes.json()

    if (actionTypes.length === 0) {
      const emptyRes = await cleanseClient.recordHoldingActions({
        groupId: GROUP_ID,
        cph: TEST_CPH,
        actionTypeIds: []
      })
      expect(emptyRes.status()).toBe(400)
      return
    }

    const actionNote = `LKPR-547 action note ${Date.now()}`
    const recordRes = await cleanseClient.recordHoldingActions({
      groupId: GROUP_ID,
      cph: TEST_CPH,
      actionTypeIds: [actionTypes[0].id],
      note: actionNote
    })
    expect(recordRes.status()).toBe(201)

    const holdingRes = await cleanseClient.getHolding(GROUP_ID, TEST_CPH)
    expect(holdingRes.status()).toBe(200)
    const holding = await holdingRes.json()
    expect(holding.notes.some((n) => n.text === actionNote)).toBe(true)
  })

  test('should reject GET /v1/users and PUT /v1/users/{id}/assignable from non-UserDirectory API key callers with 403', async ({
    cleanseClient
  }) => {
    const usersRes = await cleanseClient.get('v1/users', {
      headers: cleanseClient.getHeaders()
    })
    expect(usersRes.status()).toBe(403)

    const assignableRes = await cleanseClient.put(
      'v1/users/00000000-0000-0000-0000-000000000000/assignable',
      {
        headers: {
          ...cleanseClient.getHeaders(),
          'Content-Type': 'application/json'
        },
        data: { isAssignable: false }
      }
    )
    expect(assignableRes.status()).toBe(403)
  })
})

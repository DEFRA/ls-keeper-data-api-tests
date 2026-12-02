import { test, expect } from '../../fixtures/base.fixture.js'
import {
  readCleanseSetupState,
  type CleanseCphIssuesDto,
  type CleanseIssueDto,
  type CleansePagedResult,
  type CleanseSettingsDto,
  type CleanseSetupState
} from '../../helpers/cleanse-client.js'

const MS_PER_DAY = 24 * 60 * 60 * 1000

test.describe
  .serial('Cleanse Minimum Issue Age: Settings & Filtering (LKPR-529)', () => {
  let setupState: CleanseSetupState

  test.beforeAll(() => {
    setupState = readCleanseSetupState()
  })

  test('should return service-wide settings with valid minimumIssueAgeDays via GET /v1/settings (BR2)', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.getSettings()
    expect(response.status()).toBe(200)

    const body = (await response.json()) as CleanseSettingsDto
    expect(Number.isInteger(body.minimumIssueAgeDays)).toBe(true)
    expect(body.minimumIssueAgeDays).toBeGreaterThanOrEqual(0)
    expect(body.minimumIssueAgeDays).toBeLessThanOrEqual(365)
  })

  test('should reject PUT /v1/settings from non-UserDirectory API key callers with 403 Forbidden', async ({
    cleanseClient
  }) => {
    const response = await cleanseClient.updateSettings({
      minimumIssueAgeDays: 14
    })
    expect(response.status()).toBe(403)
  })

  test('should exclude issues younger than minimumIssueAgeDays from GET /v1/issues when applyMinimumAge=true (BR1, BR4)', async ({
    cleanseClient
  }) => {
    const settingsRes = await cleanseClient.getSettings()
    expect(settingsRes.status()).toBe(200)
    const { minimumIssueAgeDays } =
      (await settingsRes.json()) as CleanseSettingsDto

    const unfilteredRes = await cleanseClient.getIssues({
      groupId: 'cts-sam',
      runId: setupState.runId,
      status: 'active',
      pageSize: 50
    })
    expect(unfilteredRes.status()).toBe(200)
    const unfiltered =
      (await unfilteredRes.json()) as CleansePagedResult<CleanseIssueDto>
    expect(unfiltered.totalCount).toBeGreaterThan(0)

    const filteredRes = await cleanseClient.getIssues({
      groupId: 'cts-sam',
      runId: setupState.runId,
      status: 'active',
      applyMinimumAge: true,
      pageSize: 50
    })
    expect(filteredRes.status()).toBe(200)
    const filtered =
      (await filteredRes.json()) as CleansePagedResult<CleanseIssueDto>

    const falseRes = await cleanseClient.getIssues({
      groupId: 'cts-sam',
      runId: setupState.runId,
      status: 'active',
      applyMinimumAge: false,
      pageSize: 50
    })
    expect(falseRes.status()).toBe(200)
    const withFalse =
      (await falseRes.json()) as CleansePagedResult<CleanseIssueDto>
    expect(withFalse.totalCount).toBe(unfiltered.totalCount)

    if (minimumIssueAgeDays > 0) {
      const cutoffMs = Date.now() - minimumIssueAgeDays * MS_PER_DAY
      for (const issue of filtered.items) {
        expect(Date.parse(issue.createdAtUtc)).toBeLessThanOrEqual(cutoffMs)
      }
      // Issues created by cleanse-setup in the current run are younger than minimumIssueAgeDays
      const recentCount = unfiltered.items.filter(
        (i) => Date.parse(i.createdAtUtc) > cutoffMs
      ).length
      if (recentCount === unfiltered.items.length) {
        expect(filtered.totalCount).toBe(0)
        expect(filtered.items).toHaveLength(0)
      }
    } else {
      expect(filtered.totalCount).toBe(unfiltered.totalCount)
    }
  })

  test('should exclude issues younger than minimumIssueAgeDays and empty groups from GET /v1/issues/by-cph when applyMinimumAge=true (BR1, BR4)', async ({
    cleanseClient
  }) => {
    const settingsRes = await cleanseClient.getSettings()
    expect(settingsRes.status()).toBe(200)
    const { minimumIssueAgeDays } =
      (await settingsRes.json()) as CleanseSettingsDto

    const unfilteredRes = await cleanseClient.getIssuesByCph({
      groupId: 'cts-sam',
      runId: setupState.runId,
      status: 'active',
      pageSize: 50
    })
    expect(unfilteredRes.status()).toBe(200)
    const unfiltered =
      (await unfilteredRes.json()) as CleansePagedResult<CleanseCphIssuesDto>
    expect(unfiltered.totalCount).toBeGreaterThan(0)

    const filteredRes = await cleanseClient.getIssuesByCph({
      groupId: 'cts-sam',
      runId: setupState.runId,
      status: 'active',
      applyMinimumAge: true,
      pageSize: 50
    })
    expect(filteredRes.status()).toBe(200)
    const filtered =
      (await filteredRes.json()) as CleansePagedResult<CleanseCphIssuesDto>

    if (minimumIssueAgeDays > 0) {
      const cutoffMs = Date.now() - minimumIssueAgeDays * MS_PER_DAY
      for (const group of filtered.items) {
        expect(group.issues.length).toBeGreaterThan(0)
        for (const issue of group.issues) {
          expect(Date.parse(issue.createdAtUtc)).toBeLessThanOrEqual(cutoffMs)
        }
      }
      const allRecent = unfiltered.items.every((g) =>
        g.issues.every((i) => Date.parse(i.createdAtUtc) > cutoffMs)
      )
      if (allRecent) {
        expect(filtered.totalCount).toBe(0)
        expect(filtered.items).toHaveLength(0)
      }
    } else {
      expect(filtered.totalCount).toBe(unfiltered.totalCount)
    }
  })

  test('should still return a recent issue directly via GET /v1/issues/{id} regardless of minimumIssueAgeDays', async ({
    cleanseClient
  }) => {
    const listRes = await cleanseClient.getIssues({
      groupId: 'cts-sam',
      runId: setupState.runId,
      status: 'active',
      pageSize: 1
    })
    expect(listRes.status()).toBe(200)
    const list = (await listRes.json()) as CleansePagedResult<CleanseIssueDto>
    expect(list.items.length).toBeGreaterThan(0)

    const target = list.items[0]
    const detailRes = await cleanseClient.getIssue(target.id)
    expect(detailRes.status()).toBe(200)
    const detail = (await detailRes.json()) as CleanseIssueDto
    expect(detail.id).toBe(target.id)
  })
})

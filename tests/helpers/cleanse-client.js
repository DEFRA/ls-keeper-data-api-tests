import fs from 'fs'
import path from 'path'
import { expect } from '@playwright/test'
import { resolveCleanseBaseUrl } from './url-resolver.js'

/**
 * @typedef {object} CleanseSetupState
 * @property {string} runId
 * @property {number} recordsProcessed
 * @property {string | null} completedAtUtc
 */

const CLEANSE_SETUP_STATE_PATH = path.resolve('.cache', 'cleanse-setup.json')

/**
 * Persists the completed Cleanse setup run metadata to `.cache/cleanse-setup.json`.
 * @param {CleanseSetupState} state
 * @returns {void}
 */
export function writeCleanseSetupState(state) {
  const cacheDir = path.dirname(CLEANSE_SETUP_STATE_PATH)
  if (!fs.existsSync(cacheDir)) {
    fs.mkdirSync(cacheDir, { recursive: true })
  }
  fs.writeFileSync(
    CLEANSE_SETUP_STATE_PATH,
    JSON.stringify(state, null, 2),
    'utf8'
  )
}

/**
 * Reads and validates the Cleanse setup state written by `cleanse.setup.js`.
 * @param {number} [expectedRecordsProcessed=8]
 * @returns {CleanseSetupState}
 */
export function readCleanseSetupState(expectedRecordsProcessed = 8) {
  expect(
    fs.existsSync(CLEANSE_SETUP_STATE_PATH),
    `Expected Cleanse setup state file at ${CLEANSE_SETUP_STATE_PATH}. Run cleanse-setup first.`
  ).toBe(true)

  /** @type {CleanseSetupState} */
  const state = JSON.parse(fs.readFileSync(CLEANSE_SETUP_STATE_PATH, 'utf8'))

  expect(state.runId).toBeTruthy()
  expect(state.recordsProcessed).toBe(expectedRecordsProcessed)
  return state
}

/**
 * Asserts the common envelope, lifecycle timestamps, and run linkage for an active Cleanse issue.
 * @param {CleanseIssueDto} issue
 * @param {{ ruleId: string, runId: string, groupId?: string }} options
 * @returns {void}
 */
export function assertActiveCleanseIssue(issue, options) {
  const groupId = options.groupId ?? 'cts-sam'
  const idPattern = new RegExp(`^${options.ruleId}-[A-Z2-7]{16}$`)

  expect(issue.id).toMatch(idPattern)
  expect(issue.groupId).toBe(groupId)
  expect(issue.ruleId).toBe(options.ruleId)
  expect(issue.runId).toBe(options.runId)
  expect(issue.status).toBe('active')
  expect(issue.workflowStatus).toBe('todo')
  expect(issue.createdAtUtc).toBeIso8601Utc()
  expect(issue.updatedAtUtc).toBeIso8601Utc()
  expect(issue.activatedAtUtc).toBeIso8601Utc()
  expect(issue.deactivatedAtUtc).toBeNull()
}

/**
 * @template T
 * @typedef {object} CleansePagedResult
 * @property {T[]} items
 * @property {number} pageNumber
 * @property {number} pageSize
 * @property {number} totalCount
 * @property {number} totalPages
 */

/**
 * @typedef {object} CleanseRuleDto
 * @property {string} ruleId
 * @property {string} ruleNumber
 * @property {string} name
 * @property {string} errorCode
 * @property {string} errorDescription
 * @property {string} summary
 * @property {number} priority
 * @property {string} status
 */

/**
 * @typedef {object} CleanseIssueDto
 * @property {string} id
 * @property {string} groupId
 * @property {string} ruleId
 * @property {string} runId
 * @property {string} status
 * @property {string} workflowStatus
 * @property {string | null} assignedTo
 * @property {string | null} notes
 * @property {string | null} externalNotes
 * @property {string | null} priority
 * @property {string | null} externalReceivedAtUtc
 * @property {string | null} suppressionExpiresAtUtc
 * @property {Record<string, string | undefined>} context
 * @property {string} createdAtUtc
 * @property {string} updatedAtUtc
 * @property {string} activatedAtUtc
 * @property {string | null} deactivatedAtUtc
 * @property {number} version
 * @property {string | null} [assignedUserId]
 * @property {string | null} [assignedUserFullName]
 * @property {string | null} [assignmentDetachedAtUtc]
 */

/**
 * @typedef {object} CleanseRuleRunDto
 * @property {string} runId
 * @property {string} groupId
 * @property {string} state
 * @property {string} startedAtUtc
 * @property {string | null} finishedAtUtc
 * @property {string | null} abandonReason
 * @property {number} detectionsProcessed
 * @property {number} issuesCreated
 * @property {number} issuesReactivated
 * @property {number} issuesUpdated
 * @property {number} issuesUnchanged
 * @property {number} issuesDeactivated
 * @property {string | null} currentStage
 * @property {number} recordsProcessed
 * @property {number} recordsTotal
 * @property {number} progressPercent
 * @property {number} elapsedSeconds
 * @property {string | null} estimatedCompletionAtUtc
 * @property {string | null} heartbeatAtUtc
 * @property {boolean} cancellationRequested
 * @property {string | null} failureMessage
 * @property {string | null} [failureDetail]
 */

/**
 * @typedef {object} CleanseSettingsDto
 * @property {number} minimumIssueAgeDays
 */

/**
 * @typedef {object} CleanseCphIssuesDto
 * @property {string} cph
 * @property {string | null} [holdingStatus]
 * @property {string | null} [assignedTo]
 * @property {string | null} [assignedUserId]
 * @property {string | null} [assignedUserFullName]
 * @property {CleanseIssueDto[]} issues
 */

/**
 * @typedef {object} CleanseRequestOptions
 * @property {Record<string, string>} [headers]
 * @property {Record<string, string>} [params]
 */

/**
 * @typedef {CleanseRequestOptions & {
 *   groupId?: string,
 *   ruleId?: string,
 *   runId?: string,
 *   status?: string,
 *   workflowStatus?: string,
 *   assignedTo?: string,
 *   unassigned?: boolean,
 *   searchTerm?: string,
 *   applyMinimumAge?: boolean,
 *   sortBy?: string,
 *   sortDirection?: string,
 *   pageNumber?: number,
 *   pageSize?: number
 * }} GetCleanseIssuesOptions
 */

export class CleanseApiClient {
  /**
   * @param {import('@playwright/test').APIRequestContext} request
   * @param {string} [baseUrl]
   * @param {string} [gatewayApiKey]
   * @param {string} [cleanseApiKey]
   */
  constructor(
    request,
    baseUrl = resolveCleanseBaseUrl(),
    gatewayApiKey = process.env.GATEWAY_API_KEY || process.env.API_KEY || '',
    cleanseApiKey = process.env.CLEANSE_API_KEY || ''
  ) {
    this.request = request
    this.baseUrl = baseUrl
    this.gatewayApiKey = gatewayApiKey
    this.cleanseApiKey = cleanseApiKey
  }

  /**
   * @param {string} targetPath
   * @returns {string}
   */
  resolveUrl(targetPath) {
    if (targetPath.startsWith('http://') || targetPath.startsWith('https://')) {
      return targetPath
    }
    return `${this.baseUrl}${targetPath.replace(/^\//, '')}`
  }

  /**
   * @param {string} targetPath
   * @param {Parameters<import('@playwright/test').APIRequestContext['get']>[1]} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  get(targetPath, options) {
    return this.request.get(this.resolveUrl(targetPath), options)
  }

  /**
   * @param {string} targetPath
   * @param {Parameters<import('@playwright/test').APIRequestContext['post']>[1]} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  post(targetPath, options) {
    return this.request.post(this.resolveUrl(targetPath), options)
  }

  /**
   * @param {string} targetPath
   * @param {Parameters<import('@playwright/test').APIRequestContext['put']>[1]} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  put(targetPath, options) {
    return this.request.put(this.resolveUrl(targetPath), options)
  }

  /**
   * Generates authentication headers for ls-cleanse-api
   * @param {Record<string, string>} [customHeaders]
   * @returns {Record<string, string>}
   */
  getHeaders(customHeaders) {
    /** @type {Record<string, string>} */
    const headers = {}
    if (this.gatewayApiKey) {
      headers['x-api-key'] = this.gatewayApiKey
    }
    if (this.cleanseApiKey) {
      headers['x-cleanse-api-key'] = this.cleanseApiKey
    }
    return { ...headers, ...customHeaders }
  }

  /**
   * GET /v1/rules
   * Retrieves the registered Cleanse rule book in execution order.
   * @param {CleanseRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getRules(options = {}) {
    return this.get('v1/rules', {
      headers: this.getHeaders(options.headers),
      params: options.params
    })
  }

  /**
   * @param {GetCleanseIssuesOptions} options
   * @returns {Record<string, string>}
   */
  buildIssueQueryParams(options) {
    const {
      groupId,
      ruleId,
      runId,
      status,
      workflowStatus,
      assignedTo,
      unassigned,
      searchTerm,
      applyMinimumAge,
      sortBy,
      sortDirection,
      pageNumber,
      pageSize,
      params
    } = options

    return {
      ...(groupId !== undefined ? { groupId } : {}),
      ...(ruleId !== undefined ? { ruleId } : {}),
      ...(runId !== undefined ? { runId } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(workflowStatus !== undefined ? { workflowStatus } : {}),
      ...(assignedTo !== undefined ? { assignedTo } : {}),
      ...(unassigned !== undefined ? { unassigned: String(unassigned) } : {}),
      ...(searchTerm !== undefined ? { searchTerm } : {}),
      ...(applyMinimumAge !== undefined
        ? { applyMinimumAge: String(applyMinimumAge) }
        : {}),
      ...(sortBy !== undefined ? { sortBy } : {}),
      ...(sortDirection !== undefined ? { sortDirection } : {}),
      ...(pageNumber !== undefined ? { pageNumber: String(pageNumber) } : {}),
      ...(pageSize !== undefined ? { pageSize: String(pageSize) } : {}),
      ...params
    }
  }

  /**
   * GET /v1/issues
   * Searches Cleanse issues with optional filtering and pagination.
   * @param {GetCleanseIssuesOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getIssues(options = {}) {
    return this.get('v1/issues', {
      headers: this.getHeaders(options.headers),
      params: this.buildIssueQueryParams(options)
    })
  }

  /**
   * GET /v1/issues/by-cph
   * Searches Cleanse issues grouped by CPH with optional filtering and pagination.
   * @param {GetCleanseIssuesOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getIssuesByCph(options = {}) {
    return this.get('v1/issues/by-cph', {
      headers: this.getHeaders(options.headers),
      params: this.buildIssueQueryParams(options)
    })
  }

  /**
   * GET /v1/settings
   * Retrieves the service-wide Cleanse settings.
   * @param {CleanseRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getSettings(options = {}) {
    return this.get('v1/settings', {
      headers: this.getHeaders(options.headers),
      params: options.params
    })
  }

  /**
   * GET /v1/holdings
   * Retrieves the holding dashboard payload (issues, derived status, notes, history) for a CPH.
   * @param {string} groupId
   * @param {string} cph
   * @param {CleanseRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getHolding(groupId, cph, options = {}) {
    return this.get('v1/holdings', {
      headers: this.getHeaders(options.headers),
      params: {
        ...(groupId !== undefined ? { groupId } : {}),
        ...(cph !== undefined ? { cph } : {}),
        ...options.params
      }
    })
  }

  /**
   * POST /v1/holdings/notes
   * Adds an immutable note to a holding.
   * @param {{ groupId: string, cph: string, text: string }} payload
   * @param {CleanseRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async addHoldingNote(payload, options = {}) {
    return this.post('v1/holdings/notes', {
      headers: {
        'Content-Type': 'application/json',
        ...this.getHeaders(options.headers)
      },
      data: payload
    })
  }

  /**
   * POST /v1/holdings/actions
   * Records coded actions (and optional note) against a holding.
   * @param {{ groupId: string, cph: string, actionTypeIds: string[], note?: string | null }} payload
   * @param {CleanseRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async recordHoldingActions(payload, options = {}) {
    return this.post('v1/holdings/actions', {
      headers: {
        'Content-Type': 'application/json',
        ...this.getHeaders(options.headers)
      },
      data: payload
    })
  }

  /**
   * POST /v1/holdings/workflow-status
   * Updates workflow status for one or more issues on a holding (all-or-nothing).
   * @param {{ groupId: string, cph: string, workflowStatus: string, issues: Array<{ id: string, expectedVersion: number }>, reasonId?: string | null, suppressUntilUtc?: string | null, note?: string | null }} payload
   * @param {CleanseRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async updateHoldingIssues(payload, options = {}) {
    return this.post('v1/holdings/workflow-status', {
      headers: {
        'Content-Type': 'application/json',
        ...this.getHeaders(options.headers)
      },
      data: payload
    })
  }

  /**
   * GET /v1/lists/{list}
   * Retrieves entries from an admin-managed coded list (action-types, resolved-reasons, cant-resolve-reasons).
   * @param {string} list
   * @param {CleanseRequestOptions & { activeOnly?: boolean }} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getList(list, options = {}) {
    return this.get(`v1/lists/${encodeURIComponent(list)}`, {
      headers: this.getHeaders(options.headers),
      params: {
        ...(options.activeOnly !== undefined
          ? { activeOnly: String(options.activeOnly) }
          : {}),
        ...options.params
      }
    })
  }

  /**
   * PUT /v1/settings
   * Updates the service-wide Cleanse settings (requires UserDirectory caller policy).
   * @param {{ minimumIssueAgeDays: number }} body
   * @param {CleanseRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async updateSettings(body, options = {}) {
    return this.put('v1/settings', {
      headers: {
        ...this.getHeaders(options.headers),
        'Content-Type': 'application/json'
      },
      data: body,
      params: options.params
    })
  }

  /**
   * GET /v1/issues/{id}
   * Retrieves a single Cleanse issue by its deterministic ID.
   * @param {string} id
   * @param {CleanseRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getIssue(id, options = {}) {
    return this.get(`v1/issues/${encodeURIComponent(id)}`, {
      headers: this.getHeaders(options.headers),
      params: options.params
    })
  }

  /**
   * GET /v1/runs
   * Searches rule run history.
   * @param {{ groupId?: string, state?: string, pageNumber?: number, pageSize?: number }} [params]
   * @param {CleanseRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getRuns(params = {}, options = {}) {
    /** @type {Record<string, string>} */
    const queryParams = {
      ...(params.groupId !== undefined ? { groupId: params.groupId } : {}),
      ...(params.state !== undefined ? { state: params.state } : {}),
      ...(params.pageNumber !== undefined
        ? { pageNumber: String(params.pageNumber) }
        : {}),
      ...(params.pageSize !== undefined
        ? { pageSize: String(params.pageSize) }
        : {}),
      ...options.params
    }

    return this.get('v1/runs', {
      headers: this.getHeaders(options.headers),
      params: queryParams
    })
  }

  /**
   * GET /v1/runs/{runId}
   * Retrieves status and counters for a single Cleanse rule run.
   * @param {string} runId
   * @param {CleanseRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async getRun(runId, options = {}) {
    return this.get(`v1/runs/${encodeURIComponent(runId)}`, {
      headers: this.getHeaders(options.headers),
      params: options.params
    })
  }

  /**
   * POST /v1/runs/trigger
   * Triggers the built-in Cleanse rules engine in the background.
   * @param {CleanseRequestOptions} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  async triggerRun(options = {}) {
    return this.post('v1/runs/trigger', {
      headers: this.getHeaders(options.headers),
      params: options.params
    })
  }

  /**
   * Polls a Cleanse rule run until it reaches 'completed'.
   * @param {string} runId
   * @param {number} [timeout=120000]
   * @param {number} [interval=1500]
   * @returns {Promise<CleanseRuleRunDto>}
   */
  async pollRunUntilComplete(runId, timeout = 120000, interval = 1500) {
    /** @type {CleanseRuleRunDto | undefined} */
    let latestRun

    await expect
      .poll(
        async () => {
          const response = await this.getRun(runId)
          expect(
            response.ok(),
            `Get run ${runId} failed with HTTP ${response.status()} at [${response.url()}]: ${await response.text()}`
          ).toBeTruthy()

          latestRun = /** @type {CleanseRuleRunDto} */ (await response.json())

          if (
            latestRun.state === 'failed' ||
            latestRun.state === 'abandoned' ||
            latestRun.state === 'cancelled'
          ) {
            throw new Error(
              `Cleanse run ${runId} ended in state '${latestRun.state}': ${latestRun.failureMessage || latestRun.abandonReason || JSON.stringify(latestRun)}`
            )
          }

          return latestRun.state === 'completed'
        },
        {
          message: `Cleanse run ${runId} did not reach 'completed' state within ${timeout}ms.`,
          timeout,
          intervals: [interval]
        }
      )
      .toBeTruthy()

    return /** @type {CleanseRuleRunDto} */ (latestRun)
  }

  /**
   * Waits for any in-flight run to finish, triggers a fresh Cleanse rule run, and polls until completed.
   * @param {number} [timeout=120000]
   * @param {number} [interval=1500]
   * @returns {Promise<CleanseRuleRunDto>}
   */
  async triggerAndWaitForRun(timeout = 120000, interval = 1500) {
    // If a run is currently in flight, wait for it to finish before triggering a new pass
    const runningRes = await this.getRuns({
      groupId: 'cts-sam',
      state: 'running',
      pageSize: 1
    })
    if (runningRes.ok()) {
      /** @type {CleansePagedResult<CleanseRuleRunDto>} */
      const runningBody = await runningRes.json()
      if (runningBody.items.length > 0) {
        await this.pollRunUntilComplete(
          runningBody.items[0].runId,
          timeout,
          interval
        )
      }
    }

    const triggerRes = await this.triggerRun()
    expect(
      triggerRes.status(),
      `Trigger Cleanse run failed with HTTP ${triggerRes.status()} at [${triggerRes.url()}]: ${await triggerRes.text()}`
    ).toBe(202)

    /** @type {CleanseRuleRunDto} */
    const triggered = await triggerRes.json()
    return this.pollRunUntilComplete(triggered.runId, timeout, interval)
  }
}

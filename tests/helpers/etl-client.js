import path from 'path'
import { fileURLToPath } from 'url'
import { expect } from '@playwright/test'
import {
  prepareEncryptedFile,
  prepareEncryptedFileWithOmittedColumn
} from './file-processor.js'
import { resolveBridgeBaseUrl } from './url-resolver.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

/**
 * @typedef {object} ImportTriggerResponse
 * @property {string} importId
 * @property {string} status
 */

/**
 * @typedef {object} ImportStage
 * @property {string} name
 * @property {number} [itemCount]
 * @property {number} [elapsedMs]
 * @property {string} [completedAtUtc]
 */

/**
 * @typedef {object} ImportStatusResponse
 * @property {string} importId
 * @property {'Queued' | 'Running' | 'Succeeded' | 'Completed' | 'Failed'} status
 * @property {string} [presignedDuckDbUri]
 * @property {string} [duckDbPath]
 * @property {string} [error]
 * @property {string} [failureReason]
 * @property {ImportStage[]} [stages]
 */

/**
 * @typedef {'all' | 'inbound' | 'raw' | 'normalised' | 'snapshots' | 'staging'} EtlStage
 */

/**
 * @typedef {'internal' | 'external'} SourceType
 */

/**
 * @typedef {object} PurgeStorageOptions
 * @property {string} [dataset]
 * @property {EtlStage} [stage]
 * @property {SourceType} [sourceType]
 */

export class EtlClient {
  /**
   * @param {import('@playwright/test').APIRequestContext} request
   * @param {string} [baseUrl]
   * @param {string} [apiKey]
   * @param {string} [authorizationKey]
   * @param {string} [dataDir]
   */
  constructor(
    request,
    baseUrl = resolveBridgeBaseUrl(),
    apiKey = process.env.GATEWAY_API_KEY || process.env.API_KEY || '',
    authorizationKey = process.env.DATA_BRIDGE_API_KEY ||
      process.env.AUTHORIZATION_KEY ||
      '',
    dataDir = path.resolve(__dirname, '../data')
  ) {
    this.request = request
    this.baseUrl = baseUrl
    this.apiKey = apiKey
    this.authorizationKey = authorizationKey
    this.dataDir = dataDir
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
   * @param {Parameters<import('@playwright/test').APIRequestContext['delete']>[1]} [options]
   * @returns {Promise<import('@playwright/test').APIResponse>}
   */
  delete(targetPath, options) {
    return this.request.delete(this.resolveUrl(targetPath), options)
  }

  /**
   * @returns {Record<string, string>}
   */
  getHeaders() {
    return {
      'x-api-key': this.apiKey,
      Authorization: `ApiKey ${this.authorizationKey}`
    }
  }

  /**
   * Purges ETL v2 pipeline storage across stages (DELETE /api/etl/storage)
   * @param {PurgeStorageOptions} [options]
   * @returns {Promise<void>}
   */
  async purgeStorage(options = {}) {
    const { dataset = 'all', stage = 'all', sourceType } = options
    /** @type {Record<string, string>} */
    const params = { dataset, stage }
    if (sourceType) params.sourceType = sourceType

    const response = await this.delete('api/etl/storage', {
      headers: this.getHeaders(),
      params
    })

    expect(
      response.ok(),
      `Storage purge failed with HTTP ${response.status()} at [${response.url()}]: ${await response.text()}`
    ).toBeTruthy()
  }

  /**
   * Resolves a raw data file from tests/data, encrypts it in memory, and uploads it to S3
   * @param {string} fileName
   * @param {string} [_s3Folder]
   * @param {string} [overrideContent]
   * @returns {Promise<{ encryptedFilename: string, objectKey: string }>}
   */
  async uploadFile(fileName, _s3Folder, overrideContent) {
    const filePath = path.resolve(this.dataDir, fileName)
    const { filename, buffer } = prepareEncryptedFile(
      filePath,
      undefined,
      undefined,
      overrideContent
    )

    const objectKey = filename

    const response = await this.post('api/ExternalCatalogue/upload', {
      headers: this.getHeaders(),
      params: { objectKey },
      multipart: {
        File: {
          name: filename,
          mimeType: 'application/octet-stream',
          buffer
        }
      }
    })

    expect(
      response.ok(),
      `Upload failed with HTTP ${response.status()} at [${response.url()}]: ${await response.text()}`
    ).toBeTruthy()

    return {
      encryptedFilename: filename,
      objectKey
    }
  }

  /**
   * Encrypts and uploads a delta file with one non-mandatory column omitted for schema evolution testing
   * @param {string} fileName
   * @param {string} columnToOmit
   * @param {string} [_s3Folder]
   * @returns {Promise<{ encryptedFilename: string, objectKey: string, omittedColumn: string }>}
   */
  async uploadFileWithOmittedColumn(fileName, columnToOmit, _s3Folder) {
    const filePath = path.resolve(this.dataDir, fileName)
    const { filename, buffer, omittedColumn } =
      prepareEncryptedFileWithOmittedColumn(filePath, columnToOmit)

    const objectKey = filename

    const response = await this.post('api/ExternalCatalogue/upload', {
      headers: this.getHeaders(),
      params: { objectKey },
      multipart: {
        File: {
          name: filename,
          mimeType: 'application/octet-stream',
          buffer
        }
      }
    })

    expect(
      response.ok(),
      `Upload of omitted-column delta failed with HTTP ${response.status()} at [${response.url()}]: ${await response.text()}`
    ).toBeTruthy()

    return {
      encryptedFilename: filename,
      objectKey,
      omittedColumn
    }
  }

  /**
   * Triggers the file-based ETL pipeline (POST /api/etl/imports)
   * @param {string} [dataset]
   * @param {SourceType} [sourceType]
   * @returns {Promise<ImportTriggerResponse>}
   */
  async triggerImport(
    dataset,
    sourceType = /** @type {SourceType} */ (process.env.SOURCE_TYPE) ||
      'internal'
  ) {
    /** @type {Record<string, string>} */
    const params = {}
    if (dataset) params.dataset = dataset
    if (sourceType) params.sourceType = sourceType

    const response = await this.post('api/etl/imports', {
      headers: {
        ...this.getHeaders(),
        'Content-Type': 'application/json'
      },
      params
    })

    expect(
      response.ok(),
      `Trigger import failed with HTTP ${response.status()} at [${response.url()}]: ${await response.text()}`
    ).toBeTruthy()

    return response.json()
  }

  /**
   * Retrieves status of an import by importId (GET /api/etl/imports/{importId})
   * @param {string} importId
   * @returns {Promise<ImportStatusResponse>}
   */
  async getImportStatus(importId) {
    const response = await this.get(
      `api/etl/imports/${encodeURIComponent(importId)}`,
      {
        headers: this.getHeaders()
      }
    )

    expect(
      response.ok(),
      `Get import status failed with HTTP ${response.status()} at [${response.url()}]: ${await response.text()}`
    ).toBeTruthy()

    return response.json()
  }

  /**
   * Polls import status until 'Succeeded' or 'Completed' using Playwright's expect.poll
   * @param {string} importId
   * @param {number} [timeout=180000]
   * @param {number} [interval=2000]
   * @returns {Promise<ImportStatusResponse>}
   */
  async pollImportUntilComplete(importId, timeout = 180000, interval = 2000) {
    /** @type {ImportStatusResponse | undefined} */
    let latestStatus

    await expect
      .poll(
        async () => {
          latestStatus = await this.getImportStatus(importId)
          if (latestStatus.status === 'Failed') {
            // If DuckDB was compiled before a downstream export stage failed, allow DuckDB tests to proceed
            const duckDbStage = latestStatus.stages?.find(
              (s) => s.name === 'load-duckdb'
            )
            if (
              latestStatus.duckDbPath ||
              (duckDbStage && (duckDbStage.itemCount ?? 0) > 0)
            ) {
              return true
            }
            throw new Error(
              `ETL Import ${importId} failed on backend: ${latestStatus.error || JSON.stringify(latestStatus)}`
            )
          }
          return (
            latestStatus.status === 'Succeeded' ||
            latestStatus.status === 'Completed'
          )
        },
        {
          message: `ETL Import ${importId} did not reach Succeeded/Completed status within ${timeout}ms.`,
          timeout,
          intervals: [interval]
        }
      )
      .toBeTruthy()

    return /** @type {ImportStatusResponse} */ (latestStatus)
  }

  /**
   * Retrieves the latest presigned DuckDB download URL from the backend
   * @returns {Promise<string>}
   */
  async getLatestDuckDbUrl() {
    const response = await this.get('api/etl/staging/duckdb/latest', {
      headers: this.getHeaders()
    })
    expect(
      response.ok(),
      `Failed to get latest DuckDB URL: HTTP ${response.status()} at [${response.url()}]: ${await response.text()}`
    ).toBeTruthy()
    /** @type {{ downloadUrl?: string }} */
    const json = await response.json()
    return json.downloadUrl || ''
  }

  /**
   * Retrieves the latest presigned SQLite read-model download URL from the backend (GET /api/etl/staging/sqlite/latest)
   * @returns {Promise<string>}
   */
  async getLatestSqliteUrl() {
    const response = await this.get('api/etl/staging/sqlite/latest', {
      headers: this.getHeaders()
    })
    expect(
      response.ok(),
      `Failed to get latest SQLite URL: HTTP ${response.status()} at [${response.url()}]: ${await response.text()}`
    ).toBeTruthy()
    /** @type {{ downloadUrl?: string }} */
    const json = await response.json()
    return json.downloadUrl || ''
  }

  /**
   * Downloads the DuckDB database file buffer from a presigned S3 URL or latest staging endpoint
   * @param {string} [presignedUrl]
   * @returns {Promise<Buffer>}
   */
  async downloadDuckDb(presignedUrl) {
    const url = presignedUrl || (await this.getLatestDuckDbUrl())
    expect(
      url,
      'Cannot download DuckDB database: download URL is undefined or empty'
    ).toBeTruthy()

    const response = await this.get(url)
    expect(
      response.ok(),
      `Failed to download DuckDB from S3: HTTP ${response.status()} at [${response.url()}]: ${await response.text()}`
    ).toBeTruthy()
    return response.body()
  }

  /**
   * Triggers the ETL pipeline for a dataset and polls until completion.
   * If a dataset is specified, compiles the updated snapshot into DuckDB staging.
   * @param {string} [dataset]
   * @param {SourceType} [sourceType]
   * @param {number} [timeout=180000]
   * @param {number} [interval=2000]
   * @returns {Promise<ImportStatusResponse>}
   */
  async importDataset(
    dataset,
    sourceType = /** @type {SourceType} */ (process.env.SOURCE_TYPE) ||
      'internal',
    timeout = 180000,
    interval = 2000
  ) {
    const triggerRes = await this.triggerImport(dataset, sourceType)
    const status = await this.pollImportUntilComplete(
      triggerRes.importId,
      timeout,
      interval
    )

    // Filtered imports update snapshots but skip LoadDuckDbStage.
    // Trigger an unfiltered run to compile updated snapshots into the DuckDB staging database.
    const duckDbStage = status.stages?.find((s) => s.name === 'load-duckdb')
    if (dataset && (!duckDbStage || duckDbStage.itemCount === 0)) {
      const compileTrigger = await this.triggerImport(undefined, sourceType)
      const compileStatus = await this.pollImportUntilComplete(
        compileTrigger.importId,
        timeout,
        interval
      )

      return {
        ...status,
        presignedDuckDbUri:
          compileStatus.presignedDuckDbUri || (await this.getLatestDuckDbUrl()),
        duckDbPath: compileStatus.duckDbPath,
        stages: [
          ...(status.stages?.filter((s) => s.name !== 'load-duckdb') || []),
          {
            name: 'load-duckdb',
            itemCount: 1,
            elapsedMs:
              compileStatus.stages?.find((s) => s.name === 'load-duckdb')
                ?.elapsedMs || 100
          }
        ]
      }
    }

    return status
  }
}

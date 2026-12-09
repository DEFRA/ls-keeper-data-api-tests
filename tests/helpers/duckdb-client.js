import { DuckDBInstance } from '@duckdb/node-api'
import fs from 'fs'
import path from 'path'
import os from 'os'

export class DuckDbClient {
  /** @type {DuckDBInstance | null} */
  instance = null
  /** @type {import('@duckdb/node-api').DuckDBConnection | null} */
  connection = null
  /** @type {string | null} */
  tempFilePath = null

  /**
   * Opens a DuckDB database from a file path
   * @param {string} filePath
   * @returns {Promise<void>}
   */
  async openFromFile(filePath) {
    this.instance = await DuckDBInstance.create(filePath, {
      access_mode: 'READ_ONLY'
    })
    this.connection = await this.instance.connect()
  }

  /**
   * Opens a DuckDB database directly from a binary Buffer
   * @param {Buffer} buffer
   * @returns {Promise<void>}
   */
  async openFromBuffer(buffer) {
    this.tempFilePath = path.join(
      os.tmpdir(),
      `duckdb_${Date.now()}_${Math.random().toString(36).substring(7)}.duckdb`
    )
    fs.writeFileSync(this.tempFilePath, buffer)
    await this.openFromFile(this.tempFilePath)
  }

  /**
   * Executes a SQL query and returns rows as an array of structured objects
   * @template [T=Record<string, unknown>]
   * @param {string} sql
   * @returns {Promise<T[]>}
   */
  async query(sql) {
    const reader = await this.connection.runAndReadAll(sql)
    return /** @type {T[]} */ (reader.getRowObjectsJson())
  }

  /**
   * Returns list of all table names in the database
   * @returns {Promise<string[]>}
   */
  async getTableNames() {
    /** @type {{ table_name: string }[]} */
    const rows = await this.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'main';"
    )
    return rows.map((r) => r.table_name)
  }

  /**
   * Returns a map of column_name -> data_type for a specific table from DuckDB information_schema
   * @param {string} tableName
   * @returns {Promise<Record<string, string>>}
   */
  async getColumnTypes(tableName) {
    /** @type {{ column_name: string, data_type: string }[]} */
    const rows = await this.query(
      `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'main' AND table_name = '${tableName}';`
    )
    /** @type {Record<string, string>} */
    const columnTypes = {}
    for (const row of rows) {
      columnTypes[row.column_name] = row.data_type
    }
    return columnTypes
  }

  /**
   * Returns total row count for a specific table
   * @param {string} tableName
   * @returns {Promise<number>}
   */
  async getRowCount(tableName) {
    /** @type {{ count: number }[]} */
    const rows = await this.query(`SELECT COUNT(*) as count FROM ${tableName};`)
    return Number(rows[0]?.count ?? 0)
  }

  /**
   * Fetches all records from a table
   * @template [T=Record<string, unknown>]
   * @param {string} tableName
   * @returns {Promise<T[]>}
   */
  async getTableRows(tableName) {
    return this.query(`SELECT * FROM ${tableName};`)
  }

  /**
   * Closes connection and cleans up temporary file
   * @returns {Promise<void>}
   */
  async close() {
    this.connection?.closeSync()
    this.connection = null
    this.instance = null

    if (this.tempFilePath && fs.existsSync(this.tempFilePath)) {
      try {
        fs.unlinkSync(this.tempFilePath)
      } catch {
        // cleanup ignore
      }
      this.tempFilePath = null
    }
  }
}

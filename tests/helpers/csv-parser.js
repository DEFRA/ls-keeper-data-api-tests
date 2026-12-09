import fs from 'fs'
import { parse } from 'csv-parse/sync'

/**
 * Reads and parses a PSV/CSV file from disk into an array of objects
 * @template [T=Record<string, string>]
 * @param {string} filePath
 * @param {string} [delimiter]
 * @returns {T[]}
 */
export function parseCsvFile(filePath, delimiter) {
  const content = fs.readFileSync(filePath, 'utf8')
  const firstLine = content.split(/\r?\n/)[0] || ''
  const resolvedDelimiter = delimiter || (firstLine.includes('|') ? '|' : ',')
  if (firstLine.startsWith('H|') || firstLine.startsWith('H,')) {
    const hcdt = parseHcdt(content, resolvedDelimiter)
    return hcdt.dataRows.map((row) => {
      /** @type {Record<string, string>} */
      const record = {}
      hcdt.columns.forEach((col, idx) => {
        record[col] = String(row[idx] ?? '').trim()
      })
      return /** @type {T} */ (record)
    })
  }
  return parsePsvOrCsv(content, resolvedDelimiter)
}

/**
 * Parses a standard PSV/CSV string into an array of objects
 * @template [T=Record<string, string>]
 * @param {string} content
 * @param {string} [delimiter='|']
 * @returns {T[]}
 */
export function parsePsvOrCsv(content, delimiter = '|') {
  /** @type {Record<string, string>[]} */
  const records = parse(content, {
    delimiter,
    quote: '"',
    relax_quotes: true,
    escape: '"',
    trim: true,
    skip_empty_lines: true,
    columns: true,
    relax_column_count: true
  })

  return records.map((record) => {
    /** @type {Record<string, string>} */
    const cleaned = {}
    for (const [key, value] of Object.entries(record)) {
      cleaned[key.trim()] = String(value ?? '').trim()
    }
    return /** @type {T} */ (cleaned)
  })
}

/**
 * Parsed representation of an H/C/D/T multi-record envelope file
 * @typedef {object} HcdtParsedData
 * @property {string[]} header
 * @property {string[]} columns
 * @property {string[][]} dataRows
 * @property {string[]} trailer
 */

/**
 * Parses a legacy H/C/D/T envelope file
 * @param {string} content
 * @param {string} [delimiter='|']
 * @returns {HcdtParsedData}
 */
export function parseHcdt(content, delimiter = '|') {
  /** @type {string[][]} */
  const lines = parse(content, {
    delimiter,
    trim: true,
    skip_empty_lines: true,
    relax_column_count: true
  })

  /** @type {string[]} */
  let header = []
  /** @type {string[]} */
  let columns = []
  /** @type {string[][]} */
  const dataRows = []
  /** @type {string[]} */
  let trailer = []

  for (const line of lines) {
    if (!line || line.length === 0) continue
    const recordType = line[0]?.trim()

    if (recordType === 'H') {
      header = line
    } else if (recordType === 'C') {
      columns = line.slice(1).map((c) => c.trim())
    } else if (recordType === 'D') {
      dataRows.push(line)
    } else if (recordType === 'T') {
      trailer = line
    }
  }

  return { header, columns, dataRows, trailer }
}

export const URL_REGEXP = /^https?:\/\/[^\s]+$/
export const AI_RETRY_DELAY_REGEXP = /retry in ([\d.]+)s/i
export const DATE_REGEXP = /^\d{4}-\d{2}-\d{2}$/
export const TRANSACTION_AMOUNT_RANGE_REGEXP = /^([<>]=?\d+(\.\d+)?)+$/
export const TRANSACTION_AMOUNT_COMPARISON_REGEXP = /([<>]=?)(\d+(?:\.\d+)?)/g

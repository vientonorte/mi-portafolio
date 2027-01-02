/**
 * Parser del reporte de liberaciones de Mercado Pago.
 * Conserva solo ids, montos y estados. Descarta cualquier columna de PII.
 */

const KEEP = {
  DATE: 'date',
  SOURCE_ID: 'sourceId',
  EXTERNAL_REFERENCE: 'externalReference',
  RECORD_TYPE: 'recordType',
  DESCRIPTION: 'description',
  NET_CREDIT_AMOUNT: 'netCreditAmount',
  NET_DEBIT_AMOUNT: 'netDebitAmount',
  GROSS_AMOUNT: 'grossAmount',
  MP_FEE_AMOUNT: 'mpFeeAmount',
  TAXES_AMOUNT: 'taxesAmount',
  REFUND_ID: 'refundId',
};

const AMOUNT_KEYS = new Set([
  'netCreditAmount',
  'netDebitAmount',
  'grossAmount',
  'mpFeeAmount',
  'taxesAmount',
]);

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function toAmount(value) {
  if (value == null || value === '') return 0;
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/**
 * @param {string} csv
 * @returns {Array<object>}
 */
export function parseReleaseReportCsv(csv) {
  const text = String(csv ?? '').replace(/^\uFEFF/, '').trim();
  if (!text) return [];
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toUpperCase());
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const row = {
      date: '',
      sourceId: '',
      externalReference: '',
      recordType: '',
      description: '',
      netCreditAmount: 0,
      netDebitAmount: 0,
      grossAmount: 0,
      mpFeeAmount: 0,
      taxesAmount: 0,
      refundId: '',
    };
    headers.forEach((header, idx) => {
      const key = KEEP[header];
      if (!key) return;
      const raw = cols[idx] == null ? '' : String(cols[idx]).trim();
      row[key] = AMOUNT_KEYS.has(key) ? toAmount(raw) : raw;
    });
    rows.push(row);
  }
  return rows;
}

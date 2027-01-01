// How names of parts say their language: with four letters at the end.
export const CODES = ['JpJa', 'UsEn', 'UsSp', 'UsFr', 'EuEn', 'EuSp', 'EuFr', 'EuGe', 'EuIt', 'EuDu', 'CnSi', 'KrKo', 'TwTr'];
/** "TxtStartUsEn" → "UsEn"; '' for a part of every language. */
export const codeIn = (name) => { const c = name.slice(-4); return name.length > 4 && CODES.includes(c) ? c : ''; };

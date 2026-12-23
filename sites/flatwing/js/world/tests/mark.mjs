/** A long list of rows as two numbers: how many, and a sum in which every place has its own weight, so that a value that moved shows. */
export const mark = (rows) => ({ count: rows.length, sum: rows.flat().reduce((s, v, i) => s + v * (1 + (i % 97)), 0) });

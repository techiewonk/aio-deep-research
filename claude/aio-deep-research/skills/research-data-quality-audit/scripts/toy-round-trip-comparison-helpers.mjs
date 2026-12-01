export const sorted = values => [...values].sort();
export const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const unique = values => [...new Set(values)];

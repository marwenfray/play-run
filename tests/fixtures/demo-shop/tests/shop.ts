export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

export function total(prices: number[], discountCode?: string): number {
  const sum = prices.reduce((a, b) => a + b, 0)
  // The bug the demo shows: the code is checked, but never applied.
  if (discountCode === 'SAVE10') void sum
  return sum
}

export function search(term: string): string[] {
  const products = ['blue shirt', 'red shirt', 'green hat']
  return products.filter((name) => name.includes(term))
}
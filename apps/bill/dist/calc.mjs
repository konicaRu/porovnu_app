// Money is stored in the smallest currency unit. No floating-point money sums.
export function parseDecimal(value, maximum = 100000000) {
  const normalized = String(value).trim().replace(/[\s\u00a0\u202f]/gu, '').replace(',', '.');
  if (!/^\d+(?:\.\d{0,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const units = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(units) && units >= 0 && units <= maximum * 100 ? units : null;
}

export function calculate(bill, tipBasisPoints, weights) {
  if (!Number.isSafeInteger(bill) || bill < 0 || bill > 10000000000 ||
      !Number.isInteger(tipBasisPoints) || tipBasisPoints < 0 || tipBasisPoints > 10000 ||
      !Array.isArray(weights) || weights.length < 1 || weights.length > 50 ||
      weights.some(weight => !Number.isInteger(weight) || weight < 1 || weight > 10000)) {
    throw new RangeError('Invalid calculation inputs');
  }
  const tips = Number((BigInt(bill) * BigInt(tipBasisPoints) + 5000n) / 10000n);
  const total = bill + tips;
  const weightSum = BigInt(weights.reduce((sum, weight) => sum + weight, 0));
  const fractions = weights.map((weight, index) => {
    const numerator = BigInt(total) * BigInt(weight);
    return { index, amount: Number(numerator / weightSum), remainder: numerator % weightSum };
  });
  const amounts = fractions.map(item => item.amount);
  const leftover = total - amounts.reduce((sum, amount) => sum + amount, 0);
  // Largest remainder allocation keeps the receipt total exact and deterministic.
  const ranked = [...fractions].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1);
  for (let i = 0; i < leftover; i++) amounts[ranked[i].index]++;
  return { bill, tips, total, amounts, allocatedRemainder: leftover > 0 };
}

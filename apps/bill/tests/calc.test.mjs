import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, parseDecimal } from '../dist/calc.mjs';

test('Russian money input, exact decimals and invalid values', () => {
  assert.equal(parseDecimal('4 800,50'), 480050);
  assert.equal(parseDecimal('1\u202f234.09'), 123409);
  assert.equal(parseDecimal('0,01'), 1);
  assert.equal(parseDecimal('100000000'), 10000000000);
  for (const value of ['', '-1', 'abc', '1,234', '1.2.3', 'Infinity', '1e3', '100000000,01']) assert.equal(parseDecimal(value), null);
  assert.equal(parseDecimal('100,01', 100), null);
});

test('Dinner for four with 10% tip', () => {
  const result = calculate(480000, 1000, [100,100,100,100]);
  assert.equal(result.tips, 48000);
  assert.equal(result.total, 528000);
  assert.deepEqual(result.amounts, [132000,132000,132000,132000]);
});

test('One hundred rubles split three ways preserves every kopek', () => {
  const result = calculate(10000, 0, [100,100,100]);
  assert.deepEqual(result.amounts, [3334,3333,3333]);
  assert.equal(result.allocatedRemainder, true);
});

test('Weighted split and half-kopek tip rounding', () => {
  assert.deepEqual(calculate(480000, 0, [100,200,100]).amounts, [120000,240000,120000]);
  assert.equal(calculate(5, 1000, [100]).tips, 1);
  assert.deepEqual(calculate(1, 0, [100,200,100]).amounts, [0,1,0]);
});

test('All supported party sizes conserve totals, including zero and maximum bills', () => {
  for (let size = 1; size <= 50; size++) {
    for (const bill of [0, 1, 2, 99, 10000, 9999999999, 10000000000]) {
      for (const tips of [0, 1, 750, 1250, 10000]) {
        for (const weights of [Array(size).fill(100), Array.from({ length: size }, (_, i) => (i + 1) * 137)]) {
          const result = calculate(bill, tips, weights);
          assert.equal(result.amounts.reduce((sum, amount) => sum + amount, 0), result.total);
          assert.equal(result.total, result.bill + result.tips);
          assert.ok(result.amounts.every(amount => Number.isSafeInteger(amount) && amount >= 0));
        }
      }
    }
  }
});

test('Invalid party sizes, zero shares and unsafe inputs are rejected', () => {
  for (const args of [[100,0,[]], [100,0,[0]], [100,0,[NaN]], [100,0,Array(51).fill(100)], [-1,0,[100]], [1,10001,[100]], [10000000001,0,[100]]]) assert.throws(() => calculate(...args), RangeError);
});

'use strict';

// K is (kg solute/kg solvent) / (kg solute/kg carrier).
const bounds = {
  carrierKgH: [0.001, 1e7],
  impurityLow: [1e-5, 1e4], impurityHigh: [1e-5, 1e4],
  productLow: [1e-5, 1e4], productHigh: [1e-5, 1e4],
  removePct: [0.01, 99.99], retainPct: [0.01, 99.99],
  solventKgH: [0, 1e12]
};

function validate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Expected a case object');
  for (const key of Object.keys(input)) {
    if (key !== 'availableKgH' && !Object.hasOwn(bounds, key)) throw Error('Unknown field: ' + key);
  }
  if (Object.hasOwn(input,'availableKgH') &&
      (!Number.isFinite(input.availableKgH) || input.availableKgH < 0.001 || input.availableKgH > 1e12))
    throw Error('Available solvent must be between 0.001 and 1e12 kg/h or blank');
  for (const [key, [lo, hi]] of Object.entries(bounds)) {
    const v = input[key];
    if (!Number.isFinite(v) || v < lo || v > hi) throw Error(key + ' must be between ' + lo + ' and ' + hi);
  }
  for (const k of ['impurity','product']) {
    if (input[k+'Low'] > input[k+'High']) throw Error('Check the ' + k + ' K range. Low must not exceed high.');
  }
}

// Evaluate log of reciprocal raffinate fraction without powers of a large E.
// At E = 1 the countercurrent sum is simply N+1.
function logRatio(mode, n, e) {
  if (mode === 'cross') return n * Math.log1p(e/n);
  const r = e > 1 ? 1/e : e;
  let tail = 0;
  for (let i = 0; i < n; i++) tail = r * (1 + tail);
  return Math.log1p(tail) + (e > 1 ? n * Math.log(e) : 0);
}

function factor(mode, n, transfer) {
  const goal = -Math.log1p(-transfer);
  if (mode === 'cross') return n * Math.expm1(goal/n);
  // Single-contact requirement brackets every countercurrent solution.
  let low = 0, high = Math.expm1(goal);
  for (let i = 0; i < 75; i++) {
    const mid = (low + high)/2;
    if (logRatio(mode,n,mid) < goal) low = mid;
    else high = mid;
  }
  return high;
}

function solve(input) {
  validate(input);
  const {carrierKgH:f, solventKgH:s, impurityLow:il, impurityHigh:ih,
         productLow:pl, productHigh:ph, removePct, retainPct} = input;
  const rows = [];
  for (const mode of ['counter','cross']) {
    for (let stages = 1; stages <= 12; stages++) {
      const lower = f * factor(mode, stages, removePct/100);
      const upper = f * factor(mode, stages, 1-retainPct/100);
      const probe = k => logRatio(mode, stages, k*s/f);
      for (const basis of ['bounds','midpoint']) {
        const ki = basis === 'bounds' ? il : (il+ih)/2;
        const kp = basis === 'bounds' ? ph : (pl+ph)/2;
        const minKgH = lower/ki, retentionMaxKgH = upper/kp;
        const availableKgH = input.availableKgH ?? null;
        const maxKgH = Math.min(retentionMaxKgH, availableKgH ?? Infinity);
        const removalPct = -100*Math.expm1(-probe(ki));
        const recoveryPct = 100*Math.exp(-probe(kp));
        const feasible = minKgH <= maxKgH*(1+1e-12);
        rows.push({mode, stages, basis, impurityK:ki, productK:kp, minKgH, maxKgH,
          retentionMaxKgH, availableKgH, supplyLimited:maxKgH<retentionMaxKgH,
          shortfallKgH:availableKgH===null?null:Math.max(0,minKgH-availableKgH),
          feasible, solventKgH:s, removalPct, recoveryPct,
          passes:feasible && s >= minKgH*(1-1e-12) && s <= maxKgH*(1+1e-12)});
      }
    }
  }
  return {input:{...input}, rows};
}

function csv(result) {
  const keys = Object.keys(result.rows[0]);
  return [keys.join(','), ...result.rows.map(row=>keys.map(k=>row[k]).join(','))].join('\n')+'\n';
}

if (typeof module !== 'undefined') {
  module.exports = {solve, csv, logRatio, factor};
  if (require.main === module) {
    try {
      const [file, option, ...extra] = process.argv.slice(2);
      if (!file || (option !== undefined && option !== '--csv') || extra.length)
        throw Error('Usage: node window.js case.json [--csv]');
      const fs = require('node:fs');
      if (fs.statSync(file).size > 65536) throw Error('Case exceeds 64 KiB');
      const result = solve(JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/,'')));
      process.stdout.write(option ? csv(result) : JSON.stringify(result,null,2)+'\n');
    } catch (error) {
      console.error(error.message);
      process.exitCode = 2;
    }
  }
}

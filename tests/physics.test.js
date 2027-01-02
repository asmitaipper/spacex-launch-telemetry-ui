const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const ctx = { window: {}, Date, Math, JSON, Object, Array, Set, String, Number, Boolean };
ctx.window = ctx;

for (const f of ["js/missions.js", "js/physics.js"]) {
  vm.runInNewContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
}

const { MISSIONS, POLL_STATIONS, buildMilestones } = ctx.window.ORBIT.missions;
const { formatMET, sampleTelemetry, precomputeProfile } = ctx.window.ORBIT.physics;

assert.strictEqual(MISSIONS.length, 3, "Expected 3 mission profiles");
assert.strictEqual(POLL_STATIONS.length, 9, "Expected 9 FD poll stations");

assert.strictEqual(formatMET(-15), "T-00:00:15");
assert.strictEqual(formatMET(74), "T+00:01:14");

for (const m of MISSIONS) {
  const pad = sampleTelemetry(m, -10);
  assert.strictEqual(pad.altitudeKm, 0);
  assert.strictEqual(pad.velocityMs, 0);
  assert.strictEqual(pad.stage, 1);

  const maxq = sampleTelemetry(m, 74);
  assert(maxq.qKpa > 10, `Expected measurable Max-Q on ${m.id}, got ${maxq.qKpa}`);

  const meco = sampleTelemetry(m, m.mecoSec + 2);
  assert.strictEqual(meco.stage, 2);

  const seco = sampleTelemetry(m, m.secoSec + 5);
  assert(seco.altitudeKm >= m.targetApogeeKm * 0.98);
  assert(seco.velocityMs >= m.targetVelocityMs * 0.98);

  const landed = sampleTelemetry(m, m.landingSec + 1);
  assert.strictEqual(landed.boosterAltKm, 0);
  assert.strictEqual(landed.boosterPhase, "LANDED");

  const profile = precomputeProfile(m, 560);
  assert(profile.length >= 250);

  const ms = buildMilestones(m);
  assert(ms.length >= 10);
}

// Verify engine-out lowers velocity & thrust
const nom = sampleTelemetry(MISSIONS[0], 110, { engineOutCount: 0 });
const eo = sampleTelemetry(MISSIONS[0], 110, { engineOutCount: 2 });
assert(eo.velocityMs < nom.velocityMs, "Engine-out should reduce velocity");
assert(eo.gForce < nom.gForce, "Engine-out should reduce G-load");

console.log("ALL SPACEX ORBITAL PHYSICS & MISSION TESTS PASSED");

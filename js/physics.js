(function (global) {
  const { buildMilestones } = global.ORBIT.missions;

  const RHO_SEA_LEVEL = 1.225; // kg/m^3
  const SCALE_HEIGHT_M = 8500;
  const SPEED_OF_SOUND_SL = 340.3;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * clamp(t, 0, 1);
  }

  function smoothstep(t) {
    const x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function formatMET(seconds) {
    const sign = seconds < 0 ? "-" : "+";
    const abs = Math.abs(Math.round(seconds));
    const h = Math.floor(abs / 3600);
    const m = Math.floor((abs % 3600) / 60);
    const s = abs % 60;
    return `T${sign}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  /**
   * Compute full deterministic physics frame at mission elapsed time `t` (seconds).
   * Range: t in [-15, 560]. Supports live `engineOutCount` and `windShearOffset`.
   */
  function sampleTelemetry(mission, t, opts = {}) {
    const { engineOutCount = 0, windShear = false, sensorDrift = false } = opts;
    const thrustFactor = clamp((9 - engineOutCount) / 9, 0.45, 1.0);
    const meco = mission.mecoSec;
    const seco = mission.secoSec;
    const land = mission.landingSec;
    const isCrew = mission.id === "crew-demo";

    // Pre-launch on pad
    if (t < 0) {
      const chill = t >= -10 ? (10 + t) * 8 : 0;
      return {
        t,
        met: formatMET(t),
        phase: t >= -3 ? "IGNITION" : "TERMINAL COUNT",
        stage: 1,
        altitudeKm: 0,
        velocityMs: 0,
        downrangeKm: 0,
        mach: 0,
        qKpa: 0,
        gForce: 1.0,
        throttlePct: t >= -3 ? Math.round((t + 3) * 33) : 0,
        pitchDeg: 90,
        rollDeg: 0,
        yawDeg: 0,
        s1PropPct: 100,
        s2PropPct: 100,
        boosterAltKm: 0,
        boosterDownrangeKm: 0,
        boosterVelMs: 0,
        boosterPhase: "ON PAD",
        boosterBurnActive: t >= -3,
        fairingDeployed: false,
        chamberPressureBar: t >= -3 ? Math.round(280 * ((t + 3) / 3)) : Math.round(chill)
      };
    }

    // Stage 1 vs Stage 2 orbital profile
    let altitudeKm = 0;
    let velocityMs = 0;
    let downrangeKm = 0;
    let throttlePct = 100;
    let gForce = 1.25;
    let pitchDeg = 90;
    let s1PropPct = 100;
    let s2PropPct = 100;
    let phase = "ASCENT";
    const stage = t < meco ? 1 : 2;

    if (t <= meco) {
      const u = t / meco;
      // Max-Q throttle bucket around t=62..84
      if (t >= 56 && t <= 86) {
        const bell = Math.sin(((t - 56) / 30) * Math.PI);
        throttlePct = Math.round(lerp(100, 72, bell));
      }
      // Altitude rises smoothly to ~72-78km at MECO
      const mecoAlt = mission.targetApogeeKm * 0.33;
      altitudeKm = mecoAlt * Math.pow(u, 1.88) * lerp(0.92, 1.0, thrustFactor);
      // Velocity rises smoothly to ~2250 m/s at MECO
      velocityMs = 2250 * Math.pow(u, 1.38) * thrustFactor;
      downrangeKm = 112 * Math.pow(u, 2.05);
      // Gravity-turn pitch from 90° vertical to ~26° at MECO
      pitchDeg = lerp(90, 26, Math.pow(u, 0.72));
      // Accelerating G-load as fuel depletes (Crew capped gently)
      const rawG = lerp(1.22, isCrew ? 3.55 : 4.15, Math.pow(u, 1.4)) * (throttlePct / 100);
      gForce = clamp(rawG * thrustFactor, 0.9, 4.5);
      s1PropPct = Math.max(8.5, 100 - u * 91.5); // reserve ~8.5% for landing burns
      phase = t < 5 ? "LIFTOFF" : (t >= 64 && t <= 84 ? "MAX-Q BUCKET" : "STAGE 1 ASCENT");
    } else {
      s1PropPct = 8.5;
      const u2 = clamp((t - meco) / (seco - meco), 0, 1);
      const mecoAlt = mission.targetApogeeKm * 0.33;
      altitudeKm = mecoAlt + (mission.targetApogeeKm - mecoAlt) * Math.pow(u2, 0.78);
      velocityMs = 2250 + (mission.targetVelocityMs - 2250) * smoothstep(u2 * 1.03);
      downrangeKm = 112 + 1280 * Math.pow(u2, 1.28);
      pitchDeg = lerp(24, 1.5, smoothstep(u2));
      if (t < meco + 8) {
        throttlePct = 0;
        gForce = 0.05;
        phase = "STAGE SEPARATION";
      } else if (t < seco) {
        throttlePct = u2 > 0.88 ? Math.round(lerp(100, 62, (u2 - 0.88) / 0.12)) : 100;
        gForce = lerp(0.85, isCrew ? 3.2 : 3.7, Math.pow(u2, 1.15));
        phase = "STAGE 2 ORBIT BURN";
      } else {
        throttlePct = 0;
        gForce = 0.0;
        phase = "ORBITAL INSERTION (SECO)";
      }
      s2PropPct = Math.max(0, 100 - u2 * 96.5);
    }

    // Dynamic pressure q = 0.5 * rho * v^2 (peaks cleanly around t=68..78s!)
    const rho = RHO_SEA_LEVEL * Math.exp(-(altitudeKm * 1000) / SCALE_HEIGHT_M);
    const qKpa = (0.5 * rho * velocityMs * velocityMs) / 1000;
    const soundSpeed = Math.max(295, SPEED_OF_SOUND_SL - altitudeKm * 1.9);
    const mach = velocityMs / soundSpeed;

    // Booster (Stage 1) return & landing trajectory
    let boosterAltKm = altitudeKm;
    let boosterDownrangeKm = downrangeKm;
    let boosterVelMs = velocityMs;
    let boosterPhase = "ASCENDING";
    let boosterBurnActive = t <= meco;

    if (t > meco) {
      const bt = clamp((t - meco) / (land - meco), 0, 1);
      const mecoAlt = mission.targetApogeeKm * 0.33;
      const apogeeBoost = mecoAlt + 42;
      const endDownrange = mission.recoveryType === "rtls" ? 12 : 635;

      if (t >= land) {
        boosterAltKm = 0;
        boosterDownrangeKm = endDownrange;
        boosterVelMs = 0;
        boosterPhase = "LANDED";
        boosterBurnActive = false;
        s1PropPct = 0.8;
      } else {
        // Parabolic ballistic arc up to apogeeBoost then descend cleanly to 0
        const arc = 4 * bt * (1 - bt);
        const drop = (1 - bt) * mecoAlt;
        boosterAltKm = Math.max(0, drop + arc * (apogeeBoost - mecoAlt * 0.5));
        boosterDownrangeKm = lerp(112, endDownrange, Math.pow(bt, 0.88));
        boosterVelMs =
          bt < 0.25 ? lerp(2150, 1180, bt / 0.25) :
          bt < 0.65 ? lerp(1180, 1580, (bt - 0.25) / 0.4) :
          bt < 0.84 ? lerp(1580, 320, (bt - 0.65) / 0.19) :
          lerp(320, 4, (bt - 0.84) / 0.16);

        if (bt < 0.12) { boosterPhase = "FLIP MANEUVER"; boosterBurnActive = false; }
        else if (t >= 362 && t <= 392) { boosterPhase = "ENTRY BURN"; boosterBurnActive = true; s1PropPct = lerp(8.5, 4.1, (t - 362) / 30); }
        else if (t >= land - 30) { boosterPhase = "LANDING BURN"; boosterBurnActive = true; s1PropPct = lerp(4.1, 0.8, (t - (land - 30)) / 30); }
        else { boosterPhase = "GRID FIN GLIDE"; boosterBurnActive = false; }
      }
    }

    // Optional anomaly perturbations
    const rollDeg = windShear ? Math.sin(t * 0.9) * 6.5 : Math.sin(t * 0.12) * 0.6;
    const yawDeg = windShear ? Math.cos(t * 0.7) * 4.8 : Math.cos(t * 0.09) * 0.4;
    const driftAlt = sensorDrift ? Math.sin(t * 0.4) * 3.8 : 0;

    return {
      t: Math.round(t * 10) / 10,
      met: formatMET(t),
      phase,
      stage,
      altitudeKm: Number(Math.max(0, altitudeKm + driftAlt).toFixed(2)),
      velocityMs: Math.round(velocityMs),
      downrangeKm: Number(downrangeKm.toFixed(1)),
      mach: Number(mach.toFixed(2)),
      qKpa: Number(Math.min(48, qKpa).toFixed(2)),
      gForce: Number(gForce.toFixed(2)),
      throttlePct,
      pitchDeg: Number(pitchDeg.toFixed(1)),
      rollDeg: Number(rollDeg.toFixed(1)),
      yawDeg: Number(yawDeg.toFixed(1)),
      s1PropPct: Number(s1PropPct.toFixed(1)),
      s2PropPct: Number(s2PropPct.toFixed(1)),
      boosterAltKm: Number(boosterAltKm.toFixed(2)),
      boosterDownrangeKm: Number(boosterDownrangeKm.toFixed(1)),
      boosterVelMs: Math.round(boosterVelMs),
      boosterPhase,
      boosterBurnActive,
      fairingDeployed: mission.fairingSec ? t >= mission.fairingSec : false,
      chamberPressureBar: throttlePct > 0 ? Math.round(300 * (throttlePct / 100)) : 0,
      engineOutCount
    };
  }

  function precomputeProfile(mission, maxSec = 560) {
    const samples = [];
    for (let t = -15; t <= maxSec; t += 2) {
      samples.push(sampleTelemetry(mission, t));
    }
    return samples;
  }

  global.ORBIT = global.ORBIT || {};
  global.ORBIT.physics = {
    formatMET,
    sampleTelemetry,
    precomputeProfile,
    buildMilestones
  };
})(window);

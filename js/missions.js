(function (global) {
  const MISSIONS = [
    {
      id: "starlink-g9",
      code: "SL-G9-14",
      name: "Starlink Group 9-14",
      vehicle: "Falcon 9 Block 5",
      booster: "B1080.11",
      pad: "LC-39A · Kennedy Space Center",
      recovery: "ASDS · A Shortfall of Gravitas",
      recoveryType: "droneship",
      payloadKg: 16200,
      orbit: "LEO 295 × 340 km",
      inclinationDeg: 53.2,
      targetApogeeKm: 224,
      targetVelocityMs: 7580,
      mecoSec: 152,
      fairingSec: 196,
      secoSec: 515,
      landingSec: 498,
      weather: { windKts: 11, upperShear: "Low", ceilingFt: 8400, tempC: 24, probGo: 92 },
      summary: "High-cadence broadband constellation deployment featuring nominal Max-Q throttle bucket, droneship downrange landing, and automated fairing recovery."
    },
    {
      id: "crew-demo",
      code: "CD-ISS-8",
      name: "Crew Dragon ISS Transfer",
      vehicle: "Falcon 9 · Crew Rated",
      booster: "B1082.4",
      pad: "LC-39A · Kennedy Space Center",
      recovery: "RTLS · Landing Zone 1",
      recoveryType: "rtls",
      payloadKg: 12500,
      orbit: "ISS 408 × 416 km",
      inclinationDeg: 51.6,
      targetApogeeKm: 212,
      targetVelocityMs: 7690,
      mecoSec: 158,
      fairingSec: null, // Crew Dragon uses trunk, no fairing separation
      secoSec: 532,
      landingSec: 472,
      weather: { windKts: 8, upperShear: "Nominal", ceilingFt: 12000, tempC: 22, probGo: 96 },
      summary: "Human-rated ascent profile with continuous launch-abort envelope, smoother G-load limit (< 3.8 G), and return-to-launch-site booster recovery."
    },
    {
      id: "polar-sat",
      code: "SSO-V07",
      name: "HelioSync Earth Observation",
      vehicle: "Falcon 9 Block 5",
      booster: "B1075.9",
      pad: "SLC-4E · Vandenberg SFB",
      recovery: "ASDS · Of Course I Still Love You",
      recoveryType: "droneship",
      payloadKg: 5400,
      orbit: "SSO 520 × 525 km",
      inclinationDeg: 97.6,
      targetApogeeKm: 248,
      targetVelocityMs: 7490,
      mecoSec: 146,
      fairingSec: 188,
      secoSec: 505,
      landingSec: 486,
      weather: { windKts: 15, upperShear: "Moderate", ceilingFt: 4200, tempC: 17, probGo: 84 },
      summary: "High-inclination Sun-synchronous polar launch flying south over the Pacific Ocean with steep lofted booster entry trajectory."
    }
  ];

  const POLL_STATIONS = [
    { id: "BOOSTER", label: "Booster", role: "Stage 1 Propulsion & TVC", status: "GO" },
    { id: "RETRO",   label: "Retro",   role: "Recovery Trajectory", status: "GO" },
    { id: "FIDO",    label: "FIDO",    role: "Flight Dynamics Officer", status: "GO" },
    { id: "GUIDO",   label: "GUIDO",   role: "Guidance & Navigation", status: "GO" },
    { id: "PROP",    label: "PROP",    role: "LOX / RP-1 Cryogenics", status: "GO" },
    { id: "GNC",     label: "GNC",     role: "Attitude & Grid Fins", status: "GO" },
    { id: "RANGE",   label: "Range",   role: "Airspace & Sea Keep-Out", status: "GO" },
    { id: "WX",      label: "Weather", role: "Launch Commit Criteria", status: "GO" },
    { id: "LD",      label: "LD",      role: "Launch Director Poll", status: "GO" }
  ];

  function buildMilestones(mission) {
    const list = [
      { t: -15, code: "TERM",    title: "Terminal Count Auto-Sequence", detail: "Flight computers assume control" },
      { t: -3,  code: "IGN",     title: "Engine Ignition Sequence",     detail: "9 Merlin 1D engines spin up" },
      { t: 0,   code: "LIFTOFF", title: "Liftoff",                      detail: `${mission.vehicle} clears ${mission.pad.split("·")[0].trim()}` },
      { t: 58,  code: "SUP",     title: "Supersonic (Mach 1.0)",        detail: "Passing through sound barrier" },
      { t: 74,  code: "MAXQ",    title: "Max-Q",                        detail: "Peak aerodynamic dynamic pressure" },
      { t: mission.mecoSec, code: "MECO", title: "MECO & Stage Sep",    detail: "Main Engine Cutoff · Pneumatic push" },
      { t: mission.mecoSec + 8, code: "SES1", title: "Stage 2 Ignition", detail: "MVac engine burns to orbit" }
    ];
    if (mission.fairingSec) {
      list.push({ t: mission.fairingSec, code: "FAIR", title: "Fairing Separation", detail: "Both payload fairing halves deployed" });
    }
    list.push(
      { t: 372, code: "ENTRY", title: "Booster Entry Burn", detail: "3-engine deceleration in upper atmosphere" },
      { t: mission.landingSec - 28, code: "LBURN", title: "Booster Landing Burn", detail: "Center engine hover-slam profile" },
      { t: mission.landingSec, code: "LAND", title: "Booster Touchdown", detail: `Touchdown on ${mission.recovery.split("·")[0].trim()}` },
      { t: mission.secoSec, code: "SECO", title: "SECO · Nominal Orbit", detail: `Insertion into ${mission.orbit}` }
    );
    return list.sort((a, b) => a.t - b.t);
  }

  global.ORBIT = global.ORBIT || {};
  global.ORBIT.missions = { MISSIONS, POLL_STATIONS, buildMilestones };
})(window);

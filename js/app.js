(function (global) {
  const { MISSIONS, POLL_STATIONS, buildMilestones } = global.ORBIT.missions;
  const { formatMET, sampleTelemetry, precomputeProfile } = global.ORBIT.physics;
  const { drawTrajectory, drawLineChart, renderAttitudeSvg, renderOctawebSvg } = global.ORBIT.renderer;
  const audio = global.ORBIT.audio;

  const state = {
    tab: "deck", // deck | plots | poll | missions | recorder
    mission: MISSIONS[0],
    profile: [],
    milestones: [],
    t: -15,
    running: false,
    aborted: false,
    speed: 5,
    poll: POLL_STATIONS.map(s => ({ ...s })),
    engines: Array(9).fill(true), // true = nominal, false = engine-out fault
    windShear: false,
    sensorDrift: false,
    eventLog: [],
    triggeredMilestones: new Set(),
    lastCountdownTick: -15
  };

  let rafId = null;
  let lastTs = 0;

  const mainEl = document.getElementById("mainContent");
  const phasePill = document.getElementById("phasePill");
  const metClock = document.getElementById("metClock");
  const launchBtn = document.getElementById("launchBtn");
  const timelineSlider = document.getElementById("timelineSlider");
  const toastRegion = document.getElementById("toastRegion");

  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    toastRegion.appendChild(el);
    setTimeout(() => el.remove(), 2500);
  }

  function logEvent(tSec, msg, level = "info") {
    state.eventLog.unshift({ met: formatMET(tSec), msg, level });
    state.eventLog = state.eventLog.slice(0, 50);
  }

  function loadMission(missionId) {
    const found = MISSIONS.find(m => m.id === missionId) || MISSIONS[0];
    state.mission = found;
    state.profile = precomputeProfile(found, 560);
    state.milestones = buildMilestones(found);
    state.t = -15;
    state.running = false;
    state.aborted = false;
    state.engines = Array(9).fill(true);
    state.windShear = false;
    state.sensorDrift = false;
    state.triggeredMilestones.clear();
    state.eventLog = [{ met: "T-00:00:15", msg: `Loaded mission ${found.code} (${found.name}).`, level: "ok" }];
    document.getElementById("hdrMissionSub").textContent = `${found.code} · ${found.vehicle.toUpperCase()}`;
    renderJumpButtons();
    render();
  }

  function engineOutCount() {
    return state.engines.filter(e => !e).length;
  }

  function currentFrame() {
    return sampleTelemetry(state.mission, state.t, {
      engineOutCount: engineOutCount(),
      windShear: state.windShear,
      sensorDrift: state.sensorDrift
    });
  }

  function isLaunchCleared() {
    return !state.poll.some(s => s.status === "NO-GO");
  }

  function checkMilestones(t) {
    state.milestones.forEach(m => {
      if (t >= m.t && !state.triggeredMilestones.has(m.code)) {
        state.triggeredMilestones.add(m.code);
        logEvent(m.t, `${m.title} — ${m.detail}`, m.code === "MAXQ" ? "warn" : (m.code === "LAND" || m.code === "SECO" ? "ok" : "info"));
        if (state.running) {
          if (m.code === "LIFTOFF") audio.liftoffWhoosh();
          else audio.milestoneChime();
        }
      }
    });
  }

  function renderJumpButtons() {
    const jumps = [
      { label: "T-15", t: -15 },
      { label: "Liftoff", t: 0 },
      { label: "Max-Q", t: 74 },
      { label: "MECO", t: state.mission.mecoSec },
      { label: "Landing", t: state.mission.landingSec },
      { label: "SECO", t: state.mission.secoSec }
    ];
    document.getElementById("milestoneJumps").innerHTML = jumps
      .map(j => `<button type="button" class="jump-btn" data-jump="${j.t}">${j.label}</button>`)
      .join("");
  }

  function updateChrome(frame) {
    metClock.textContent = frame.met;
    timelineSlider.value = String(Math.round(state.t));
    launchBtn.textContent = state.running ? "❚❚ Hold" : (state.t > -15 && state.t < 560 && !state.aborted ? "▶ Resume" : "▶ Start");

    if (state.aborted) {
      phasePill.textContent = "ABORT / HOLD";
      phasePill.className = "phase-pill abort";
    } else if (!isLaunchCleared() && state.t < 0) {
      phasePill.textContent = "POLL NO-GO";
      phasePill.className = "phase-pill abort";
    } else if (frame.t >= 64 && frame.t <= 84) {
      phasePill.textContent = "MAX-Q THROTTLE";
      phasePill.className = "phase-pill maxq";
    } else if (!state.running && state.t > -15 && state.t < 560) {
      phasePill.textContent = "HOLD";
      phasePill.className = "phase-pill hold";
    } else {
      phasePill.textContent = frame.phase;
      phasePill.className = "phase-pill";
    }
  }

  // =========================================================================
  // 5 Station Views
  // =========================================================================

  function renderDeck(frame) {
    const eOut = engineOutCount();
    const s1FuelPct = Math.round(frame.s1PropPct);
    const s2FuelPct = Math.round(frame.s2PropPct);

    return `
      <section class="telem-strip">
        <div class="t-box accent-cobalt">
          <small>ALTITUDE</small>
          <strong id="mAlt">${frame.altitudeKm.toFixed(1)} km</strong>
          <span id="mMach">Mach ${frame.mach.toFixed(2)}</span>
        </div>
        <div class="t-box accent-iris">
          <small>VELOCITY</small>
          <strong id="mVel">${frame.velocityMs.toLocaleString()} m/s</strong>
          <span id="mDown">Downrange ${frame.downrangeKm.toFixed(0)} km</span>
        </div>
        <div class="t-box accent-amber">
          <small>DYNAMIC PRESS.</small>
          <strong id="mQ">${frame.qKpa.toFixed(1)} kPa</strong>
          <span id="mG">${frame.gForce.toFixed(2)} G · Thr ${frame.throttlePct}%</span>
        </div>
        <div class="t-box accent-teal">
          <small>STAGE 1 BOOSTER</small>
          <strong id="mBAlt">${frame.boosterAltKm.toFixed(1)} km</strong>
          <span id="mBPhase">${frame.boosterPhase}</span>
        </div>
        <div class="t-box accent-cobalt">
          <small>VEHICLE STAGE</small>
          <strong id="mStage">Stage ${frame.stage}</strong>
          <span id="mFair">${frame.fairingDeployed ? "Fairing Deployed" : (state.mission.fairingSec ? "Fairing Attached" : "Dragon Trunk")}</span>
        </div>
        <div class="t-box ${eOut > 0 ? "accent-amber" : "accent-teal"}">
          <small>CHAMBER PRESS.</small>
          <strong id="mBar">${frame.chamberPressureBar} bar</strong>
          <span id="mEng">${9 - eOut}/9 Merlin nominal</span>
        </div>
      </section>

      <div class="deck-grid">
        <section class="panel">
          <div class="panel-head">
            <h2>Live Dual-Stage Orbital Trajectory · ${state.mission.pad}</h2>
            <span class="mono" style="font-size:11px;color:var(--cobalt)">Target: ${state.mission.orbit} · ${state.mission.inclinationDeg}°</span>
          </div>
          <div class="traj-canvas-wrap">
            <canvas id="trajectoryCanvas" aria-label="Animated orbital launch trajectory"></canvas>
          </div>
        </section>

        <div style="display:flex;flex-direction:column;gap:16px">
          <section class="panel">
            <div class="panel-head">
              <h2>Attitude &amp; Octaweb (Click engine to fault)</h2>
              <span class="mono" style="font-size:10.5px;color:${eOut ? "var(--coral)" : "var(--teal)"}">${eOut ? `${eOut} FAULT` : "ALL NOMINAL"}</span>
            </div>
            <div class="sub-instruments">
              <div id="attitudeBox">${renderAttitudeSvg(frame)}</div>
              <div id="octawebBox">${renderOctawebSvg(state.engines, frame)}</div>
            </div>
            <div class="prop-bars">
              <div class="prop-row">
                <div class="prop-head"><span>Stage 1 LOX / RP-1</span><span id="s1PropTxt">${s1FuelPct}%</span></div>
                <div class="bar-track"><div class="bar-fill" id="s1PropBar" style="width:${s1FuelPct}%;background:var(--cobalt)"></div></div>
              </div>
              <div class="prop-row">
                <div class="prop-head"><span>Stage 2 LOX / RP-1</span><span id="s2PropTxt">${s2FuelPct}%</span></div>
                <div class="bar-track"><div class="bar-fill" id="s2PropBar" style="width:${s2FuelPct}%;background:var(--iris)"></div></div>
              </div>
            </div>
          </section>

          <section class="panel">
            <div class="panel-head">
              <h2>Flight Callout Feed</h2>
              <span class="mono" style="font-size:10.5px;color:var(--ink-muted)">${state.eventLog.length} events</span>
            </div>
            <div class="event-feed" id="eventFeed">
              ${state.eventLog.map(ev => `<div class="ev-item ${ev.level}"><strong>${ev.met}</strong><span>${ev.msg}</span></div>`).join("")}
            </div>
          </section>
        </div>
      </div>
    `;
  }

  function renderPlots(frame) {
    return `
      <div class="panel" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <div>
          <h2 style="margin:0;font-size:16px">Multi-Axis Ascent Telemetry Plots</h2>
          <span style="font-size:12.5px;color:var(--ink-secondary)">Solid curves show elapsed flight data; faint lines show planned trajectory through T+560s.</span>
        </div>
        <span class="mono" style="color:var(--cobalt);font-weight:700">${frame.met} · ${frame.phase}</span>
      </div>
      <div class="plots-grid">
        <div class="panel"><div class="panel-head"><h2>Altitude (km) — Stage 2 vs Booster</h2></div><div class="plot-canvas-box"><canvas id="plotAlt"></canvas></div></div>
        <div class="panel"><div class="panel-head"><h2>Velocity (m/s)</h2></div><div class="plot-canvas-box"><canvas id="plotVel"></canvas></div></div>
        <div class="panel"><div class="panel-head"><h2>Dynamic Pressure / Max-Q (kPa)</h2></div><div class="plot-canvas-box"><canvas id="plotQ"></canvas></div></div>
        <div class="panel"><div class="panel-head"><h2>Acceleration Load (G) &amp; Fuel %</h2></div><div class="plot-canvas-box"><canvas id="plotG"></canvas></div></div>
      </div>
    `;
  }

  function renderPoll() {
    const cleared = isLaunchCleared();
    return `
      <div class="panel" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
        <div>
          <h2 style="margin:0;font-size:18px">Flight Director Go / No-Go Readiness Poll</h2>
          <span style="font-size:13px;color:var(--ink-secondary)">Toggle any console station below. Marking any station <strong>NO-GO</strong> blocks automated launch commit at T-0.</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <span class="phase-pill ${cleared ? "" : "abort"}">${cleared ? "ALL STATIONS GO" : "LAUNCH INHIBITED"}</span>
          <button type="button" class="btn btn-sm" id="allGoBtn">Set All GO</button>
        </div>
      </div>
      <div class="poll-grid">
        ${state.poll.map(s => `
          <div class="poll-card ${s.status}">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong style="font-size:16px">${s.id}</strong>
              <span class="mono" style="font-size:11px;font-weight:700">${s.status}</span>
            </div>
            <span style="font-size:12px;color:var(--ink-secondary)">${s.role}</span>
            <div class="poll-actions">
              ${["GO", "HOLD", "NO-GO"].map(opt => `<button type="button" class="poll-btn ${s.status === opt ? "active" : ""}" data-poll="${s.id}:${opt}">${opt}</button>`).join("")}
            </div>
          </div>`).join("")}
      </div>
    `;
  }

  function renderMissions() {
    return `
      <div class="panel">
        <h2 style="margin:0 0 4px;font-size:18px">Select Flight Mission Profile</h2>
        <span style="font-size:13px;color:var(--ink-secondary)">Switching profiles recalculates the full physics ascent, booster RTLS vs. ASDS landing arc, fairing timeline, and weather brief.</span>
      </div>
      <div class="missions-grid">
        ${MISSIONS.map(m => `
          <article class="mission-card ${m.id === state.mission.id ? "selected" : ""}">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="mono" style="font-size:11px;font-weight:700;color:var(--cobalt)">${m.code}</span>
              <span class="phase-pill">${m.weather.probGo}% GO</span>
            </div>
            <h3 style="margin:0;font-size:19px">${m.name}</h3>
            <p style="margin:0;font-size:13px;color:var(--ink-secondary)">${m.summary}</p>
            <div style="font-family:var(--font-mono);font-size:11.5px;display:flex;flex-direction:column;gap:4px;padding-top:10px;border-top:1px solid var(--border)">
              <div><strong>Booster:</strong> ${m.booster}</div>
              <div><strong>Pad:</strong> ${m.pad}</div>
              <div><strong>Orbit:</strong> ${m.orbit} (${m.inclinationDeg}°)</div>
              <div><strong>Payload:</strong> ${m.payloadKg.toLocaleString()} kg</div>
              <div><strong>Recovery:</strong> ${m.recovery}</div>
              <div><strong>Weather:</strong> ${m.weather.windKts} kt wind · ${m.weather.tempC}°C · ${m.weather.upperShear} shear</div>
            </div>
            <button type="button" class="btn ${m.id === state.mission.id ? "" : "btn-primary"}" style="margin-top:auto" data-select-mission="${m.id}">
              ${m.id === state.mission.id ? "Active Mission" : "Load Profile"}
            </button>
          </article>`).join("")}
      </div>
    `;
  }

  function renderRecorder() {
    const rows = state.profile.filter((_, idx) => idx % 3 === 0);
    return `
      <div class="panel" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
        <div>
          <h2 style="margin:0;font-size:18px">Flight Data Recorder &amp; Anomaly Lab</h2>
          <span style="font-size:13px;color:var(--ink-secondary)">Export every telemetry sample for Python/Jupyter analysis, or inject live perturbations.</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary btn-sm" id="exportCsvBtn">Download CSV</button>
          <button type="button" class="btn btn-sm" id="exportJsonBtn">Download JSON</button>
        </div>
      </div>

      <div class="panel" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <strong class="mono" style="font-size:11px;color:var(--ink-secondary)">ANOMALY INJECTION:</strong>
        <button type="button" class="btn btn-sm ${state.windShear ? "btn-danger" : ""}" id="toggleWindBtn">Wind Shear: ${state.windShear ? "ON" : "OFF"}</button>
        <button type="button" class="btn btn-sm ${state.sensorDrift ? "btn-danger" : ""}" id="toggleDriftBtn">Sensor Drift: ${state.sensorDrift ? "ON" : "OFF"}</button>
        <button type="button" class="btn btn-sm" id="restoreEnginesBtn">Restore All 9 Engines</button>
      </div>

      <div class="panel table-wrap">
        <table>
          <thead><tr><th>MET</th><th>Phase</th><th>Alt (km)</th><th>Vel (m/s)</th><th>Downrange</th><th>Max-Q (kPa)</th><th>G-Load</th><th>S1 Fuel</th><th>S2 Fuel</th><th>Booster</th></tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td><strong>${r.met}</strong></td>
                <td>${r.phase}</td>
                <td>${r.altitudeKm.toFixed(1)}</td>
                <td>${r.velocityMs}</td>
                <td>${r.downrangeKm.toFixed(0)}</td>
                <td>${r.qKpa.toFixed(1)}</td>
                <td>${r.gForce.toFixed(2)}</td>
                <td>${r.s1PropPct.toFixed(0)}%</td>
                <td>${r.s2PropPct.toFixed(0)}%</td>
                <td>${r.boosterPhase}</td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function paintCanvases(frame) {
    if (state.tab === "deck") {
      drawTrajectory(document.getElementById("trajectoryCanvas"), state.mission, state.profile, frame);
    } else if (state.tab === "plots") {
      drawLineChart(document.getElementById("plotAlt"), state.profile, frame.t, {
        unit: "km",
        series: [
          { color: "#2b629e", get: p => p.altitudeKm },
          { color: "#2a857a", get: p => p.boosterAltKm }
        ]
      });
      drawLineChart(document.getElementById("plotVel"), state.profile, frame.t, {
        unit: "m/s",
        series: [{ color: "#6959a6", get: p => p.velocityMs }]
      });
      drawLineChart(document.getElementById("plotQ"), state.profile, frame.t, {
        unit: "kPa",
        series: [{ color: "#c4821f", get: p => p.qKpa }]
      });
      drawLineChart(document.getElementById("plotG"), state.profile, frame.t, {
        unit: "G / %",
        maxOverride: 100,
        series: [
          { color: "#c84b52", get: p => p.gForce * 20 },
          { color: "#2a857a", get: p => p.s1PropPct }
        ]
      });
    }
  }

  function updateDeckInPlace(frame) {
    const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setText("mAlt", `${frame.altitudeKm.toFixed(1)} km`);
    setText("mMach", `Mach ${frame.mach.toFixed(2)}`);
    setText("mVel", `${frame.velocityMs.toLocaleString()} m/s`);
    setText("mDown", `Downrange ${frame.downrangeKm.toFixed(0)} km`);
    setText("mQ", `${frame.qKpa.toFixed(1)} kPa`);
    setText("mG", `${frame.gForce.toFixed(2)} G · Thr ${frame.throttlePct}%`);
    setText("mBAlt", `${frame.boosterAltKm.toFixed(1)} km`);
    setText("mBPhase", frame.boosterPhase);
    setText("mStage", `Stage ${frame.stage}`);
    setText("mFair", frame.fairingDeployed ? "Fairing Deployed" : (state.mission.fairingSec ? "Fairing Attached" : "Dragon Trunk"));
    setText("mBar", `${frame.chamberPressureBar} bar`);
    setText("mEng", `${9 - engineOutCount()}/9 Merlin nominal`);
    setText("s1PropTxt", `${Math.round(frame.s1PropPct)}%`);
    setText("s2PropTxt", `${Math.round(frame.s2PropPct)}%`);
    const b1 = document.getElementById("s1PropBar"); if (b1) b1.style.width = `${frame.s1PropPct}%`;
    const b2 = document.getElementById("s2PropBar"); if (b2) b2.style.width = `${frame.s2PropPct}%`;
    const att = document.getElementById("attitudeBox"); if (att) att.innerHTML = renderAttitudeSvg(frame);
    const oct = document.getElementById("octawebBox"); if (oct) oct.innerHTML = renderOctawebSvg(state.engines, frame);
    const ef = document.getElementById("eventFeed");
    if (ef) ef.innerHTML = state.eventLog.map(ev => `<div class="ev-item ${ev.level}"><strong>${ev.met}</strong><span>${ev.msg}</span></div>`).join("");
  }

  function render() {
    document.querySelectorAll(".mc-tab").forEach(b => b.classList.toggle("active", b.dataset.tab === state.tab));
    const frame = currentFrame();
    updateChrome(frame);
    if (state.tab === "plots") mainEl.innerHTML = renderPlots(frame);
    else if (state.tab === "poll") mainEl.innerHTML = renderPoll();
    else if (state.tab === "missions") mainEl.innerHTML = renderMissions();
    else if (state.tab === "recorder") mainEl.innerHTML = renderRecorder();
    else mainEl.innerHTML = renderDeck(frame);
    paintCanvases(frame);
    bindStationControls();
  }

  function exportFile(content, name, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function bindStationControls() {
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
    on("allGoBtn", () => { state.poll.forEach(s => { s.status = "GO"; }); logEvent(state.t, "Flight Director reset all stations to GO.", "ok"); render(); });
    on("exportCsvBtn", () => {
      const csv = [
        "t_sec,met,phase,stage,altitude_km,velocity_ms,downrange_km,q_kpa,g_force,s1_fuel_pct,s2_fuel_pct,booster_alt_km,booster_phase",
        ...state.profile.map(r => `${r.t},${r.met},"${r.phase}",${r.stage},${r.altitudeKm},${r.velocityMs},${r.downrangeKm},${r.qKpa},${r.gForce},${r.s1PropPct},${r.s2PropPct},${r.boosterAltKm},"${r.boosterPhase}"`)
      ].join("\n");
      exportFile(csv, `${state.mission.code.toLowerCase()}-telemetry.csv`, "text/csv;charset=utf-8");
      toast("Downloaded telemetry CSV");
    });
    on("exportJsonBtn", () => {
      exportFile(JSON.stringify({ mission: state.mission, telemetry: state.profile }, null, 2), `${state.mission.code.toLowerCase()}-telemetry.json`, "application/json");
      toast("Downloaded telemetry JSON");
    });
    on("toggleWindBtn", () => { state.windShear = !state.windShear; toast(`Wind shear ${state.windShear ? "enabled" : "cleared"}`); render(); });
    on("toggleDriftBtn", () => { state.sensorDrift = !state.sensorDrift; toast(`Sensor drift ${state.sensorDrift ? "enabled" : "cleared"}`); render(); });
    on("restoreEnginesBtn", () => { state.engines = Array(9).fill(true); logEvent(state.t, "All 9 Merlin engines restored to nominal.", "ok"); render(); });
  }

  // Main animation loop
  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dtSec = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;

    if (state.running && !state.aborted) {
      const nextT = state.t + dtSec * state.speed;
      if (state.t < 0 && nextT >= 0 && !isLaunchCleared()) {
        state.t = -1;
        state.running = false;
        logEvent(-1, "AUTO-HOLD at T-1s: Station marked NO-GO in readiness poll.", "alert");
        audio.alertTone();
        toast("Launch held — resolve NO-GO station in poll");
      } else {
        state.t = Math.min(560, nextT);
        if (state.t < 0 && Math.floor(state.t) !== state.lastCountdownTick) {
          state.lastCountdownTick = Math.floor(state.t);
          audio.countdownTick();
        }
        checkMilestones(state.t);
        if (state.t >= 560) {
          state.running = false;
          toast("Mission simulation complete!");
        }
      }
      const frame = currentFrame();
      updateChrome(frame);
      if (state.tab === "deck") updateDeckInPlace(frame);
      paintCanvases(frame);
    }

    rafId = requestAnimationFrame(loop);
  }

  // Event delegation
  document.addEventListener("click", e => {
    const t = e.target;
    const tab = t.closest("[data-tab]");
    if (tab) { state.tab = tab.dataset.tab; render(); return; }
    const spd = t.closest("[data-speed]");
    if (spd) {
      state.speed = Number(spd.dataset.speed);
      document.querySelectorAll(".spd-btn").forEach(b => b.classList.toggle("active", b === spd));
      return;
    }
    const jmp = t.closest("[data-jump]");
    if (jmp) {
      state.t = Number(jmp.dataset.jump);
      state.aborted = false;
      state.triggeredMilestones.clear();
      state.milestones.forEach(m => { if (m.t <= state.t) state.triggeredMilestones.add(m.code); });
      const f = currentFrame();
      updateChrome(f);
      render();
      return;
    }
    const eng = t.closest("[data-engine]");
    if (eng) {
      const idx = Number(eng.dataset.engine);
      state.engines[idx] = !state.engines[idx];
      logEvent(state.t, `Merlin Engine E${idx + 1} ${state.engines[idx] ? "restored to nominal" : "SHUTDOWN — thrust margin reduced"}.`, state.engines[idx] ? "ok" : "alert");
      if (!state.engines[idx]) audio.alertTone();
      toast(`Engine E${idx + 1} ${state.engines[idx] ? "ONLINE" : "OFFLINE (FAULT)"}`);
      render();
      return;
    }
    const poll = t.closest("[data-poll]");
    if (poll) {
      const [id, st] = poll.dataset.poll.split(":");
      const station = state.poll.find(s => s.id === id);
      if (station) {
        station.status = st;
        logEvent(state.t, `${id} polled ${st}.`, st === "NO-GO" ? "alert" : (st === "HOLD" ? "warn" : "ok"));
        render();
      }
      return;
    }
    const ms = t.closest("[data-select-mission]");
    if (ms) {
      loadMission(ms.dataset.selectMission);
      state.tab = "deck";
      render();
      toast(`Loaded ${state.mission.name}`);
    }
  });

  launchBtn.addEventListener("click", () => {
    if (state.t >= 560) state.t = -15;
    state.aborted = false;
    state.running = !state.running;
    if (state.running) lastTs = performance.now();
    updateChrome(currentFrame());
  });

  document.getElementById("resetBtn").addEventListener("click", () => loadMission(state.mission.id));

  document.getElementById("abortBtn").addEventListener("click", () => {
    state.running = false;
    state.aborted = true;
    logEvent(state.t, "ABORT / HOLD commanded by Flight Director.", "alert");
    audio.alertTone();
    toast("Flight ABORT / HOLD engaged");
    render();
  });

  timelineSlider.addEventListener("input", e => {
    state.t = Number(e.target.value);
    state.aborted = false;
    state.triggeredMilestones.clear();
    state.milestones.forEach(m => { if (m.t <= state.t) state.triggeredMilestones.add(m.code); });
    const frame = currentFrame();
    updateChrome(frame);
    if (state.tab === "deck") updateDeckInPlace(frame);
    paintCanvases(frame);
  });

  const audioBtn = document.getElementById("audioToggleBtn");
  audioBtn.addEventListener("click", () => {
    const on = audio.toggle();
    audioBtn.textContent = on ? "Audio: ON" : "Audio: OFF";
    audioBtn.classList.toggle("on", on);
  });

  window.addEventListener("resize", () => paintCanvases(currentFrame()));

  loadMission(MISSIONS[0].id);
  rafId = requestAnimationFrame(loop);
})(window);

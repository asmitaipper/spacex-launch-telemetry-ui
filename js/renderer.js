(function (global) {
  function drawTrajectory(canvas, mission, profile, frame) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const W = Math.max(320, Math.round(rect.width));
    const H = Math.max(240, Math.round(rect.height));
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);

    // Crisp aerospace daylight-to-upper-atmosphere gradient
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#dbe8f6");
    sky.addColorStop(0.5, "#eef4fb");
    sky.addColorStop(1, "#f7fafd");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Subtle precision coordinate grid
    ctx.strokeStyle = "rgba(43, 98, 158, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 40; x < W; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 32; y < H; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    const padL = 56;
    const padR = 36;
    const padT = 30;
    const padB = 44;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxDown = 1420;
    const maxAlt = mission.targetApogeeKm * 1.15;

    const sx = (down) => padL + (Math.max(0, Math.min(maxDown, down)) / maxDown) * plotW;
    const sy = (alt) => padT + plotH - (Math.max(0, Math.min(maxAlt, alt)) / maxAlt) * plotH;

    // Karman line (100 km)
    const kY = sy(100);
    ctx.strokeStyle = "rgba(105, 89, 166, 0.38)";
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(padL, kY); ctx.lineTo(W - padR, kY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#6959a6";
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    ctx.fillText("100 KM · KÁRMÁN LINE", padL + 8, kY - 6);

    // Curved Earth / Ocean horizon strip
    ctx.fillStyle = "#d3e3f2";
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, padT + plotH);
    ctx.quadraticCurveTo(W * 0.5, padT + plotH - 6, W, padT + plotH + 14);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#95b4d1";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, padT + plotH);
    ctx.quadraticCurveTo(W * 0.5, padT + plotH - 6, W, padT + plotH + 14);
    ctx.stroke();

    // Launch Pad marker
    const padX = sx(0);
    const padY = sy(0);
    ctx.fillStyle = "#1c334c";
    ctx.fillRect(padX - 6, padY - 12, 4, 12);
    ctx.fillRect(padX - 10, padY, 20, 4);
    ctx.fillStyle = "#48627d";
    ctx.font = '600 9.5px "IBM Plex Mono", monospace';
    ctx.fillText(mission.pad.split("·")[0].trim(), padX - 8, padY + 18);

    // Recovery Droneship / LZ-1 marker
    const recDown = mission.recoveryType === "rtls" ? 12 : 635;
    const recX = sx(recDown);
    const recY = sy(0) + (mission.recoveryType === "rtls" ? 0 : 4);
    ctx.fillStyle = "#2a857a";
    ctx.fillRect(recX - 14, recY, 28, 5);
    ctx.font = '600 9.5px "IBM Plex Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(mission.recoveryType === "rtls" ? "LZ-1" : "ASDS DRONESHIP", recX, recY + 18);
    ctx.textAlign = "left";

    // Planned orbital reference curve (faint dashed)
    ctx.strokeStyle = "rgba(43, 98, 158, 0.25)";
    ctx.setLineDash([4, 5]);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    profile.forEach((p, i) => {
      if (i === 0) ctx.moveTo(sx(p.downrangeKm), sy(p.altitudeKm));
      else ctx.lineTo(sx(p.downrangeKm), sy(p.altitudeKm));
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // Planned booster recovery curve (faint teal dashed)
    ctx.strokeStyle = "rgba(42, 133, 122, 0.28)";
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    let startedBoost = false;
    profile.forEach(p => {
      if (p.t < mission.mecoSec) return;
      if (!startedBoost) {
        ctx.moveTo(sx(p.boosterDownrangeKm), sy(p.boosterAltKm));
        startedBoost = true;
      } else {
        ctx.lineTo(sx(p.boosterDownrangeKm), sy(p.boosterAltKm));
      }
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // Live completed orbital trail (cobalt)
    ctx.strokeStyle = "#2b629e";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    let drawn = false;
    profile.forEach(p => {
      if (p.t > frame.t) return;
      if (!drawn) { ctx.moveTo(sx(p.downrangeKm), sy(p.altitudeKm)); drawn = true; }
      else ctx.lineTo(sx(p.downrangeKm), sy(p.altitudeKm));
    });
    if (drawn) ctx.lineTo(sx(frame.downrangeKm), sy(frame.altitudeKm));
    ctx.stroke();

    // Live completed booster return trail (teal)
    if (frame.t > mission.mecoSec) {
      ctx.strokeStyle = "#2a857a";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      let bDrawn = false;
      profile.forEach(p => {
        if (p.t < mission.mecoSec || p.t > frame.t) return;
        if (!bDrawn) { ctx.moveTo(sx(p.boosterDownrangeKm), sy(p.boosterAltKm)); bDrawn = true; }
        else ctx.lineTo(sx(p.boosterDownrangeKm), sy(p.boosterAltKm));
      });
      if (bDrawn) ctx.lineTo(sx(frame.boosterDownrangeKm), sy(frame.boosterAltKm));
      ctx.stroke();
    }

    // Active Stage 2 / Full stack sprite
    const vx = sx(frame.downrangeKm);
    const vy = sy(frame.altitudeKm);
    drawVehicleSprite(ctx, vx, vy, frame.pitchDeg, frame.throttlePct > 0, frame.stage === 1 ? "#2b629e" : "#6959a6", frame.t >= 64 && frame.t <= 84);

    // Fairing separation visual cue
    if (mission.fairingSec && frame.t >= mission.fairingSec && frame.t <= mission.fairingSec + 28) {
      const dt = frame.t - mission.fairingSec;
      ctx.fillStyle = "rgba(105, 89, 166, 0.7)";
      ctx.beginPath(); ctx.arc(vx - dt * 0.9, vy - 8 - dt * 0.35, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(vx - dt * 0.8, vy + 9 + dt * 0.35, 3, 0, Math.PI * 2); ctx.fill();
    }

    // Active Booster sprite after separation
    if (frame.t > mission.mecoSec) {
      const bx = sx(frame.boosterDownrangeKm);
      const by = sy(frame.boosterAltKm);
      drawVehicleSprite(ctx, bx, by, frame.boosterPhase === "LANDED" ? 90 : 108, frame.boosterBurnActive, "#2a857a", false, 0.82);

      // Callout label
      ctx.fillStyle = "#1d5e56";
      ctx.font = '700 10px "IBM Plex Mono", monospace';
      ctx.fillText(`S1 · ${frame.boosterPhase}`, Math.min(W - 140, bx + 12), Math.max(20, by - 6));
    }

    // Vehicle callout label
    ctx.fillStyle = "#1d446f";
    ctx.font = '700 10.5px "IBM Plex Mono", monospace';
    ctx.fillText(`${frame.stage === 1 ? "F9 STACK" : "STAGE 2"} · ${frame.altitudeKm.toFixed(1)} km`, Math.min(W - 170, vx + 14), Math.max(18, vy - 10));

    // Axis ticks
    ctx.fillStyle = "#5b748f";
    ctx.font = '500 9.5px "IBM Plex Mono", monospace';
    [0, 50, 100, 150, 200].forEach(alt => {
      if (alt <= maxAlt) {
        ctx.fillText(`${alt}k`, 10, sy(alt) + 3);
      }
    });
    [0, 350, 700, 1050, 1400].forEach(km => {
      ctx.fillText(`${km}km`, sx(km) - 12, H - 8);
    });

    ctx.restore();
  }

  function drawVehicleSprite(ctx, x, y, pitchDeg, flameOn, color, maxQHalo, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    if (maxQHalo) {
      ctx.strokeStyle = "rgba(196, 130, 31, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 18 * scale, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.rotate((-pitchDeg * Math.PI) / 180 + Math.PI / 2);
    ctx.scale(scale, scale);

    if (flameOn) {
      ctx.fillStyle = "#e08e2b";
      ctx.beginPath();
      ctx.moveTo(-3.5, 10);
      ctx.lineTo(0, 22 + Math.random() * 5);
      ctx.lineTo(3.5, 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(4, -5);
    ctx.lineTo(4, 10);
    ctx.lineTo(-4, 10);
    ctx.lineTo(-4, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawLineChart(canvas, profile, currentT, opts) {
    if (!canvas) return;
    const { series, unit, maxOverride = null } = opts;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const W = Math.max(260, Math.round(rect.width));
    const H = Math.max(150, Math.round(rect.height));
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const padL = 46, padR = 14, padT = 14, padB = 24;
    const pw = W - padL - padR;
    const ph = H - padT - padB;
    const allVals = series.flatMap(s => profile.map(p => s.get(p)));
    const maxV = maxOverride || Math.max(1, Math.ceil(Math.max(...allVals) * 1.1));
    const minT = -15, maxT = 560;

    const sx = t => padL + ((t - minT) / (maxT - minT)) * pw;
    const sy = v => padT + ph - (Math.max(0, v) / maxV) * ph;

    // Grid
    ctx.strokeStyle = "#e1eaf3";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const val = (maxV / 4) * i;
      const y = sy(val);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillStyle = "#6c849d";
      ctx.font = '500 9.5px "IBM Plex Mono", monospace';
      ctx.fillText(val >= 1000 ? `${(val / 1000).toFixed(1)}k` : String(Math.round(val)), 6, y + 3);
    }

    // Playhead cursor line
    const cx = sx(currentT);
    ctx.strokeStyle = "rgba(43, 98, 158, 0.35)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, padT + ph); ctx.stroke();
    ctx.setLineDash([]);

    series.forEach(s => {
      // Faint full curve
      ctx.strokeStyle = `${s.color}38`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      profile.forEach((p, i) => {
        if (i === 0) ctx.moveTo(sx(p.t), sy(s.get(p)));
        else ctx.lineTo(sx(p.t), sy(s.get(p)));
      });
      ctx.stroke();

      // Solid elapsed curve
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      let started = false;
      profile.forEach(p => {
        if (p.t > currentT) return;
        if (!started) { ctx.moveTo(sx(p.t), sy(s.get(p))); started = true; }
        else ctx.lineTo(sx(p.t), sy(s.get(p)));
      });
      ctx.stroke();
    });

    ctx.fillStyle = "#6c849d";
    ctx.font = '500 9.5px "IBM Plex Mono", monospace';
    ctx.fillText("T-15s", padL, H - 6);
    ctx.fillText("T+270s", sx(270) - 18, H - 6);
    ctx.fillText(`T+560s (${unit})`, W - padR - 72, H - 6);
    ctx.restore();
  }

  function renderAttitudeSvg(frame) {
    const pitchOffset = (90 - frame.pitchDeg) * 0.52;
    return `
      <svg viewBox="0 0 180 180" class="attitude-svg" aria-label="Vehicle attitude horizon">
        <defs>
          <clipPath id="attClip"><circle cx="90" cy="90" r="74"/></clipPath>
        </defs>
        <circle cx="90" cy="90" r="78" fill="#f1f6fb" stroke="#b9cce0" stroke-width="2"/>
        <g clip-path="url(#attClip)">
          <g transform="rotate(${frame.rollDeg.toFixed(1)} 90 90) translate(0 ${pitchOffset.toFixed(1)})">
            <rect x="0" y="-120" width="180" height="210" fill="#d9e8f6"/>
            <rect x="0" y="90" width="180" height="210" fill="#d8ebe7"/>
            <line x1="0" y1="90" x2="180" y2="90" stroke="#2b629e" stroke-width="2"/>
            ${[-30, -15, 15, 30].map(off => `<line x1="68" y1="${90 + off}" x2="112" y2="${90 + off}" stroke="#5b7896" stroke-width="1"/>`).join("")}
          </g>
        </g>
        <!-- Fixed spacecraft reticle -->
        <line x1="56" y1="90" x2="80" y2="90" stroke="#1c334c" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="100" y1="90" x2="124" y2="90" stroke="#1c334c" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="90" cy="90" r="3.5" fill="#2b629e"/>
        <text x="90" y="34" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" font-weight="700" fill="#2b629e">PITCH ${frame.pitchDeg.toFixed(1)}°</text>
        <text x="90" y="152" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" font-weight="700" fill="#2a857a">ROLL ${frame.rollDeg.toFixed(1)}°</text>
      </svg>
    `;
  }

  function renderOctawebSvg(engineStates, frame) {
    // 1 center engine + 8 outer ring engines
    const coords = [
      { id: 0, cx: 90, cy: 90 },
      ...Array.from({ length: 8 }, (_, i) => {
        const ang = (i * Math.PI) / 4 - Math.PI / 2;
        return { id: i + 1, cx: 90 + Math.cos(ang) * 48, cy: 90 + Math.sin(ang) * 48 };
      })
    ];
    const firing = frame.t >= -3 && (frame.stage === 1 || frame.boosterBurnActive);

    return `
      <svg viewBox="0 0 180 180" class="octaweb-svg" role="img" aria-label="Stage 1 Merlin 1D Octaweb engine cluster">
        <circle cx="90" cy="90" r="78" fill="#f3f7fb" stroke="#b9cce0" stroke-width="2"/>
        <circle cx="90" cy="90" r="70" fill="none" stroke="#d5e1ed" stroke-dasharray="4 4"/>
        ${coords.map(c => {
          const isOut = engineStates[c.id] === false;
          const isLandingBurn = frame.boosterPhase === "LANDING BURN" && c.id === 0;
          const isEntryBurn = frame.boosterPhase === "ENTRY BURN" && [0, 1, 5].includes(c.id);
          const lit = !isOut && ((frame.t < missionMecoSafe(frame) && firing) || isLandingBurn || isEntryBurn);
          const fill = isOut ? "#fce8ea" : lit ? "#d9f0ea" : "#eef3f8";
          const stroke = isOut ? "#c84b52" : lit ? "#2a857a" : "#9ab0c7";
          return `
            <g class="octa-engine" data-engine="${c.id}">
              <circle cx="${c.cx.toFixed(1)}" cy="${c.cy.toFixed(1)}" r="15" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/>
              ${lit ? `<circle cx="${c.cx.toFixed(1)}" cy="${c.cy.toFixed(1)}" r="7" fill="#e08e2b" opacity="0.88"/>` : ""}
              <text x="${c.cx.toFixed(1)}" y="${(c.cy + 3).toFixed(1)}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8.5" font-weight="700" fill="${isOut ? "#a8333a" : "#1c334c"}">${isOut ? "OFF" : `E${c.id + 1}`}</text>
            </g>`;
        }).join("")}
      </svg>
    `;
  }

  function missionMecoSafe(frame) {
    return frame.stage === 1 ? 9999 : -1;
  }

  global.ORBIT = global.ORBIT || {};
  global.ORBIT.renderer = {
    drawTrajectory,
    drawLineChart,
    renderAttitudeSvg,
    renderOctawebSvg
  };
})(window);

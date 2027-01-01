// Simple fake telemetry simulation

let tMinusSeconds = 10 * 60; // 10 minutes
let altitude = 0;
let velocity = 0;
let stage = 1;
let fuel = 100;

// DOM references
const timeEl = document.getElementById("timeToLaunch");
const altitudeEl = document.getElementById("altitude");
const velocityEl = document.getElementById("velocity");
const stageEl = document.getElementById("stage");
const fuelEl = document.getElementById("fuel");
const logEl = document.getElementById("eventLog");
const chart = document.getElementById("altitudeChart");
const chartReading = document.getElementById("chartReading");
const readings = [];

function formatT(seconds) {
  const sign = seconds >= 0 ? "-" : "+";
  const abs = Math.abs(seconds);
  const m = String(Math.floor(abs / 60)).padStart(2, "0");
  const s = String(abs % 60).padStart(2, "0");
  return `${sign}00:${m}:${s}`;
}

function appendEvent(message) {
  const li = document.createElement("li");
  const currentT = formatT(tMinusSeconds);
  li.textContent = `[T${currentT}] ${message}`;
  logEl.prepend(li);
}

function drawChart() {
  const context = chart.getContext("2d");
  const width = chart.clientWidth * window.devicePixelRatio;
  const height = chart.clientHeight * window.devicePixelRatio;
  chart.width = width;
  chart.height = height;
  context.clearRect(0, 0, width, height);
  context.strokeStyle = "rgba(148,163,184,.18)";
  context.lineWidth = 1;
  for (let row = 1; row < 4; row += 1) { const y = (height / 4) * row; context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke(); }
  if (readings.length < 2) return;
  const max = Math.max(10, ...readings);
  const step = width / Math.max(1, readings.length - 1);
  context.beginPath();
  readings.forEach((value, index) => { const x = index * step; const y = height - (value / max) * (height - 12) - 6; index ? context.lineTo(x, y) : context.moveTo(x, y); });
  context.strokeStyle = "#2dd4bf";
  context.lineWidth = 3 * window.devicePixelRatio;
  context.lineJoin = "round";
  context.stroke();
}

// Countdown / timeline
setInterval(() => {
  tMinusSeconds -= 1;
  timeEl.textContent = formatT(tMinusSeconds);

  // Simulate profile
  if (tMinusSeconds === 120) {
    appendEvent("Propellant loading complete.");
  }
  if (tMinusSeconds === 60) {
    appendEvent("Range is GO.");
  }
  if (tMinusSeconds === 10) {
    appendEvent("Engine chill started.");
  }
  if (tMinusSeconds === 0) {
    appendEvent("Liftoff! Vehicle has cleared the pad.");
  }
  if (tMinusSeconds === -30) {
    appendEvent("Max-Q reached.");
  }
  if (tMinusSeconds === -120 && stage === 1) {
    stage = 2;
    stageEl.textContent = stage;
    appendEvent("MECO and Stage 1 separation. Stage 2 ignition.");
  }

  // Telemetry evolution after liftoff
  if (tMinusSeconds <= 0) {
    altitude += 3.2; // km
    velocity += 250; // m/s
    fuel = Math.max(0, fuel - 0.4);

    altitudeEl.textContent = `${altitude.toFixed(1)} km`;
    velocityEl.textContent = `${velocity.toFixed(0)} m/s`;
    fuelEl.textContent = `${fuel.toFixed(0)}%`;
    readings.push(altitude);
    if (readings.length > 45) readings.shift();
    chartReading.textContent = `${altitude.toFixed(1)} km current`;
    drawChart();
  }
}, 1000);

window.addEventListener("resize", drawChart);
drawChart();

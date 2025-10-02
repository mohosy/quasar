const baseRateInput = document.getElementById("baseRate");
const liftInput = document.getElementById("lift");
const trafficInput = document.getElementById("traffic");
const priorInput = document.getElementById("prior");
const runBtn = document.getElementById("runBtn");
const shockBtn = document.getElementById("shockBtn");

const baseRateVal = document.getElementById("baseRateVal");
const liftVal = document.getElementById("liftVal");
const trafficVal = document.getElementById("trafficVal");
const priorVal = document.getElementById("priorVal");

const postLiftText = document.getElementById("postLift");
const pwinText = document.getElementById("pwin");
const regretText = document.getElementById("regret");
const decisionText = document.getElementById("decision");

const crCanvas = document.getElementById("crCanvas");
const probCanvas = document.getElementById("probCanvas");
const cctx = crCanvas.getContext("2d");
const pctx = probCanvas.getContext("2d");

let series = [];

function randn() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function sampleBinomial(n, p) {
  const mean = n * p;
  const std = Math.sqrt(Math.max(1e-6, n * p * (1 - p)));
  return Math.max(0, Math.min(n, Math.round(mean + std * randn())));
}

function gammaSample(shape) {
  if (shape < 1) {
    return gammaSample(shape + 1) * Math.pow(Math.random(), 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  while (true) {
    let x = randn();
    let v = 1 + c * x;
    if (v <= 0) continue;
    v = v * v * v;
    const u = Math.random();
    if (u < 1 - 0.331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

function betaSample(a, b) {
  const x = gammaSample(a);
  const y = gammaSample(b);
  return x / (x + y);
}

function posteriorWinProb(a1, b1, a0, b0, draws = 700) {
  let wins = 0;
  let regret = 0;
  for (let i = 0; i < draws; i += 1) {
    const p1 = betaSample(a1, b1);
    const p0 = betaSample(a0, b0);
    if (p1 > p0) wins += 1;
    regret += Math.max(0, p0 - p1);
  }
  return { pwin: wins / draws, regret: regret / draws };
}

function runSimulation(volatility = false) {
  const base = Number(baseRateInput.value) / 100;
  const lift = Number(liftInput.value) / 100;
  const traffic = Number(trafficInput.value);
  const prior = Number(priorInput.value);

  let a0 = 1 + prior * base;
  let b0 = 1 + prior * (1 - base);
  let a1 = 1 + prior * (base * (1 + lift));
  let b1 = 1 + prior * (1 - base * (1 + lift));

  let conv0 = 0;
  let conv1 = 0;
  let n0 = 0;
  let n1 = 0;

  series = [];

  for (let day = 1; day <= 90; day += 1) {
    const daily = Math.round(traffic * (0.9 + Math.sin(day / 7) * 0.08));
    const each = Math.max(10, Math.floor(daily / 2));

    const noise = volatility ? (1 + randn() * 0.15) : 1;
    const p0 = Math.max(0.0001, Math.min(0.8, base * noise));
    const p1 = Math.max(0.0001, Math.min(0.8, base * (1 + lift) * noise));

    const c0 = sampleBinomial(each, p0);
    const c1 = sampleBinomial(each, p1);

    conv0 += c0;
    conv1 += c1;
    n0 += each;
    n1 += each;

    a0 += c0;
    b0 += each - c0;
    a1 += c1;
    b1 += each - c1;

    const mean0 = conv0 / Math.max(1, n0);
    const mean1 = conv1 / Math.max(1, n1);
    const inf = posteriorWinProb(a1, b1, a0, b0, 350);

    series.push({ day, mean0, mean1, pwin: inf.pwin, regret: inf.regret });
  }

  const last = series[series.length - 1];
  postLiftText.textContent = `${(((last.mean1 - last.mean0) / Math.max(1e-8, last.mean0)) * 100).toFixed(2)}%`;
  pwinText.textContent = `${(last.pwin * 100).toFixed(1)}%`;
  regretText.textContent = `${(last.regret * 100).toFixed(2)}%`;
  decisionText.textContent = last.pwin > 0.95 ? "Ship Variant" : last.pwin < 0.2 ? "Stop Test" : "Hold";

  render();
}

function drawLine(ctx, canvas, values, color, maxY, minY = 0) {
  const w = canvas.width;
  const h = canvas.height;
  const sx = (i) => 20 + (i / (values.length - 1)) * (w - 40);
  const sy = (v) => h - 20 - ((v - minY) / Math.max(1e-9, maxY - minY)) * (h - 40);

  ctx.beginPath();
  values.forEach((v, i) => {
    const x = sx(i);
    const y = sy(v);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function render() {
  cctx.clearRect(0, 0, crCanvas.width, crCanvas.height);
  cctx.fillStyle = "#060f18";
  cctx.fillRect(0, 0, crCanvas.width, crCanvas.height);

  pctx.clearRect(0, 0, probCanvas.width, probCanvas.height);
  pctx.fillStyle = "#060f18";
  pctx.fillRect(0, 0, probCanvas.width, probCanvas.height);

  if (!series.length) return;

  const a = series.map((d) => d.mean0 * 100);
  const b = series.map((d) => d.mean1 * 100);
  const maxCR = Math.max(...a, ...b) * 1.15;
  const minCR = Math.min(...a, ...b) * 0.85;

  drawLine(cctx, crCanvas, a, "#8ec4ff", maxCR, minCR);
  drawLine(cctx, crCanvas, b, "#ffc18f", maxCR, minCR);

  const prob = series.map((d) => d.pwin * 100);
  drawLine(pctx, probCanvas, prob, "#95f0cc", 100, 0);

  const y = probCanvas.height - 20 - (95 / 100) * (probCanvas.height - 40);
  pctx.strokeStyle = "rgba(255,150,150,0.8)";
  pctx.setLineDash([8, 6]);
  pctx.beginPath();
  pctx.moveTo(20, y);
  pctx.lineTo(probCanvas.width - 20, y);
  pctx.stroke();
  pctx.setLineDash([]);
}

function syncLabels() {
  baseRateVal.textContent = Number(baseRateInput.value).toFixed(1);
  liftVal.textContent = Number(liftInput.value).toFixed(1);
  trafficVal.textContent = trafficInput.value;
  priorVal.textContent = priorInput.value;
}

[baseRateInput, liftInput, trafficInput, priorInput].forEach((el) => el.addEventListener("input", syncLabels));
runBtn.addEventListener("click", () => runSimulation(false));
shockBtn.addEventListener("click", () => runSimulation(true));

syncLabels();
runSimulation(false);

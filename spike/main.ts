// P1 Technical Spike: throw-away prototype for validating camera, torch,
// multi-lens selection, requestVideoFrameCallback timing, live mean-R plotting,
// and 30 s CSV recording on real phones (T1.1 - T1.6).

interface RecordedRow {
  t: number;
  r: number;
  g: number;
  b: number;
  rStd: number;
  clipRatio: number;
}

interface TorchCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
}

interface TorchConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
}

const ROI_FRACTION = 0.5;
const ROI_SIZE = 64;
const CLIP_LEVEL = 250;
const RECORD_DURATION_MS = 30_000;
const PLOT_WINDOW_SAMPLES = 300; // ~10 s at 30 fps

const video = document.getElementById('preview') as HTMLVideoElement;
const plotCanvas = document.getElementById('plot') as HTMLCanvasElement;
const plotCtx = plotCanvas.getContext('2d');
const btnStart = document.getElementById('btn-start') as HTMLButtonElement;
const btnStop = document.getElementById('btn-stop') as HTMLButtonElement;
const btnTorch = document.getElementById('btn-torch') as HTMLButtonElement;
const btnFindTorch = document.getElementById('btn-find-torch') as HTMLButtonElement;
const btnRecord = document.getElementById('btn-record') as HTMLButtonElement;
const cameraSelect = document.getElementById('camera-select') as HTMLSelectElement;
const statusMsg = document.getElementById('status-msg') as HTMLParagraphElement;
const recordStatus = document.getElementById('record-status') as HTMLParagraphElement;
const capsJson = document.getElementById('caps-json') as HTMLPreElement;

const statFps = document.getElementById('stat-fps') as HTMLDivElement;
const statR = document.getElementById('stat-r') as HTMLDivElement;
const statGb = document.getElementById('stat-gb') as HTMLDivElement;
const statStd = document.getElementById('stat-std') as HTMLDivElement;
const statClip = document.getElementById('stat-clip') as HTMLDivElement;
const statLoop = document.getElementById('stat-loop') as HTMLDivElement;

const roiCanvas = document.createElement('canvas');
roiCanvas.width = ROI_SIZE;
roiCanvas.height = ROI_SIZE;
const roiCtx = roiCanvas.getContext('2d', { willReadFrequently: true });

let activeStream: MediaStream | null = null;
let activeTrack: MediaStreamTrack | null = null;
let torchOn = false;
let running = false;
let frameHandle: number | null = null;
let usingRvfc = false;
let lastMediaTime = -1;

const recentTimes: number[] = [];
const plotValues: number[] = [];

let recording = false;
let recordStartMs = 0;
let recordedRows: RecordedRow[] = [];

function setStatus(text: string, level: '' | 'ok' | 'warn' | 'err' = ''): void {
  statusMsg.textContent = text;
  statusMsg.className = level ? `status ${level}` : 'status';
}

function getTrackCapabilities(track: MediaStreamTrack): TorchCapabilities {
  return (track.getCapabilities?.() ?? {}) as TorchCapabilities;
}

function hasTorchCapability(track: MediaStreamTrack): boolean {
  return Boolean(getTrackCapabilities(track).torch);
}

function updateCapabilitiesView(track: MediaStreamTrack | null): void {
  if (!track) {
    capsJson.textContent = '{}';
    return;
  }
  const info = {
    label: track.label,
    capabilities: track.getCapabilities?.() ?? 'unsupported',
    settings: track.getSettings?.() ?? 'unsupported',
  };
  capsJson.textContent = JSON.stringify(info, null, 2);
}

async function applyTorch(track: MediaStreamTrack, on: boolean): Promise<boolean> {
  if (!hasTorchCapability(track)) {
    return false;
  }
  try {
    const constraint: TorchConstraintSet = { torch: on };
    await track.applyConstraints({ advanced: [constraint] });
    torchOn = on;
    btnTorch.textContent = `Torch: ${torchOn ? 'On' : 'Off'}`;
    updateCapabilitiesView(track);
    return true;
  } catch (err) {
    setStatus(`Torch constraint failed: ${String(err)}`, 'warn');
    return false;
  }
}

async function openCameraStream(deviceId?: string): Promise<MediaStream> {
  if (!window.isSecureContext) {
    throw new Error('Camera requires a secure context (HTTPS or localhost).');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('getUserMedia is not supported in this browser.');
  }
  const videoConstraints: MediaTrackConstraints = {
    width: { ideal: 320 },
    height: { ideal: 240 },
    frameRate: { ideal: 30 },
    ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }),
  };
  return navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
}

function isLikelyRearCamera(device: MediaDeviceInfo): boolean {
  const label = device.label.toLowerCase();
  if (!label) return true;
  if (label.includes('front') || label.includes('user') || label.includes('selfie')) return false;
  return (
    label.includes('back') ||
    label.includes('rear') ||
    label.includes('environment') ||
    label.includes('facing back') ||
    !label.includes('front')
  );
}

async function populateCameraList(selectedDeviceId?: string): Promise<MediaDeviceInfo[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const videoInputs = devices.filter((d) => d.kind === 'videoinput');
  const rearFirst = [
    ...videoInputs.filter(isLikelyRearCamera),
    ...videoInputs.filter((d) => !isLikelyRearCamera(d)),
  ];

  cameraSelect.innerHTML = '';
  for (let i = 0; i < rearFirst.length; i++) {
    const dev = rearFirst[i];
    if (!dev) continue;
    const opt = document.createElement('option');
    opt.value = dev.deviceId;
    opt.textContent = dev.label || `Camera ${i + 1}`;
    if (dev.deviceId === selectedDeviceId) {
      opt.selected = true;
    }
    cameraSelect.appendChild(opt);
  }
  cameraSelect.disabled = rearFirst.length <= 1;
  return rearFirst;
}

async function stopActiveStream(): Promise<void> {
  running = false;
  if (frameHandle !== null) {
    if (usingRvfc && typeof video.cancelVideoFrameCallback === 'function') {
      video.cancelVideoFrameCallback(frameHandle);
    } else {
      cancelAnimationFrame(frameHandle);
    }
    frameHandle = null;
  }

  if (activeTrack) {
    if (torchOn) {
      try {
        const off: TorchConstraintSet = { torch: false };
        await activeTrack.applyConstraints({ advanced: [off] });
      } catch {
        // Ignore teardown torch errors
      }
    }
    torchOn = false;
  }

  if (activeStream) {
    for (const track of activeStream.getTracks()) {
      track.stop();
    }
    activeStream = null;
  }

  activeTrack = null;
  video.srcObject = null;
  lastMediaTime = -1;
  recentTimes.length = 0;
  plotValues.length = 0;

  btnStart.disabled = false;
  btnStop.disabled = true;
  btnTorch.disabled = true;
  btnTorch.textContent = 'Torch: Off';
  btnFindTorch.disabled = true;
  btnRecord.disabled = true;
  cameraSelect.disabled = true;
  updateCapabilitiesView(null);
}

function reduceCentreRoi(): Omit<RecordedRow, 't'> | null {
  if (!roiCtx || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const sw = Math.max(1, Math.floor(vw * ROI_FRACTION));
  const sh = Math.max(1, Math.floor(vh * ROI_FRACTION));
  const sx = Math.floor((vw - sw) / 2);
  const sy = Math.floor((vh - sh) / 2);

  roiCtx.drawImage(video, sx, sy, sw, sh, 0, 0, ROI_SIZE, ROI_SIZE);
  const { data } = roiCtx.getImageData(0, 0, ROI_SIZE, ROI_SIZE);
  const n = ROI_SIZE * ROI_SIZE;

  let sumR = 0;
  let sumR2 = 0;
  let sumG = 0;
  let sumB = 0;
  let clipped = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    sumR += r;
    sumR2 += r * r;
    sumG += g;
    sumB += b;
    if (r >= CLIP_LEVEL) clipped++;
  }

  const meanR = sumR / n;
  const meanG = sumG / n;
  const meanB = sumB / n;
  const varianceR = Math.max(0, sumR2 / n - meanR * meanR);

  return {
    r: meanR,
    g: meanG,
    b: meanB,
    rStd: Math.sqrt(varianceR),
    clipRatio: clipped / n,
  };
}

function drawPlot(): void {
  if (!plotCtx) return;
  const dpr = window.devicePixelRatio || 1;
  const cssW = plotCanvas.clientWidth || 600;
  const cssH = plotCanvas.clientHeight || 150;
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (plotCanvas.width !== targetW || plotCanvas.height !== targetH) {
    plotCanvas.width = targetW;
    plotCanvas.height = targetH;
  }

  plotCtx.save();
  plotCtx.scale(dpr, dpr);
  plotCtx.clearRect(0, 0, cssW, cssH);

  // Subtle horizontal midline
  plotCtx.strokeStyle = '#252b36';
  plotCtx.lineWidth = 1;
  plotCtx.beginPath();
  plotCtx.moveTo(0, cssH / 2);
  plotCtx.lineTo(cssW, cssH / 2);
  plotCtx.stroke();

  if (plotValues.length < 2) {
    plotCtx.restore();
    return;
  }

  let minV = Infinity;
  let maxV = -Infinity;
  for (const v of plotValues) {
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const span = Math.max(maxV - minV, 0.5);
  const pad = 12;

  plotCtx.strokeStyle = '#ef4444';
  plotCtx.lineWidth = 2;
  plotCtx.beginPath();
  for (let i = 0; i < plotValues.length; i++) {
    const v = plotValues[i] ?? minV;
    const x = (i / (PLOT_WINDOW_SAMPLES - 1)) * cssW;
    const norm = (v - minV) / span;
    const y = cssH - pad - norm * (cssH - 2 * pad);
    if (i === 0) plotCtx.moveTo(x, y);
    else plotCtx.lineTo(x, y);
  }
  plotCtx.stroke();

  // Min / max overlay labels
  plotCtx.fillStyle = '#9aa0aa';
  plotCtx.font = '11px monospace';
  plotCtx.fillText(`max ${maxV.toFixed(2)}`, 8, 14);
  plotCtx.fillText(`min ${minV.toFixed(2)}`, 8, cssH - 6);
  plotCtx.restore();
}

function downloadCsv(rows: RecordedRow[]): void {
  const header = 't,r,g,b,rStd,clipRatio';
  const lines = rows.map(
    (row) =>
      `${row.t.toFixed(3)},${row.r.toFixed(4)},${row.g.toFixed(4)},${row.b.toFixed(4)},${row.rStd.toFixed(4)},${row.clipRatio.toFixed(5)}`,
  );
  const csv = [header, ...lines].join('\n') + '\n';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  a.href = url;
  a.download = `ppg_spike_${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function finishRecording(): void {
  recording = false;
  btnRecord.textContent = 'Record 30 s CSV';
  if (recordedRows.length > 0) {
    downloadCsv(recordedRows);
    recordStatus.textContent = `Downloaded ${recordedRows.length} samples.`;
  } else {
    recordStatus.textContent = 'Recording cancelled (no samples).';
  }
  recordedRows = [];
}

function processFrame(timestampMs: number): void {
  const metrics = reduceCentreRoi();
  if (!metrics) return;

  recentTimes.push(timestampMs);
  while (recentTimes.length > 60) {
    recentTimes.shift();
  }
  let fps = 0;
  if (recentTimes.length >= 2) {
    const first = recentTimes[0] ?? 0;
    const last = recentTimes[recentTimes.length - 1] ?? 0;
    const dtSec = (last - first) / 1000;
    if (dtSec > 0) {
      fps = (recentTimes.length - 1) / dtSec;
    }
  }

  statFps.textContent = fps > 0 ? fps.toFixed(1) : '--';
  statR.textContent = metrics.r.toFixed(2);
  statGb.textContent = `${metrics.g.toFixed(1)} / ${metrics.b.toFixed(1)}`;
  statStd.textContent = metrics.rStd.toFixed(2);
  statClip.textContent = `${(metrics.clipRatio * 100).toFixed(1)}%`;
  statLoop.textContent = usingRvfc ? 'rVFC' : 'rAF';

  plotValues.push(metrics.r);
  while (plotValues.length > PLOT_WINDOW_SAMPLES) {
    plotValues.shift();
  }
  drawPlot();

  if (recording) {
    const elapsed = timestampMs - recordStartMs;
    recordedRows.push({ t: elapsed, ...metrics });
    const remainingSec = Math.max(0, (RECORD_DURATION_MS - elapsed) / 1000);
    recordStatus.textContent = `Recording: ${remainingSec.toFixed(1)} s left (${recordedRows.length} frames)`;
    if (elapsed >= RECORD_DURATION_MS) {
      finishRecording();
    }
  }
}

function scheduleNextFrame(): void {
  if (!running) return;
  if (typeof video.requestVideoFrameCallback === 'function') {
    usingRvfc = true;
    frameHandle = video.requestVideoFrameCallback((now, metadata) => {
      if (!running) return;
      // WebKit (every iPhone browser) leaves mediaTime at 0 for camera streams.
      const mediaMs = metadata.mediaTime * 1000 || (metadata.captureTime ?? now);
      if (mediaMs !== lastMediaTime) {
        lastMediaTime = mediaMs;
        processFrame(mediaMs);
      }
      scheduleNextFrame();
    });
  } else {
    usingRvfc = false;
    frameHandle = requestAnimationFrame((now) => {
      if (!running) return;
      processFrame(now);
      scheduleNextFrame();
    });
  }
}

async function startWithDevice(deviceId?: string): Promise<void> {
  await stopActiveStream();
  setStatus('Opening camera...');

  try {
    const stream = await openCameraStream(deviceId);
    const track = stream.getVideoTracks()[0];
    if (!track) {
      throw new Error('No video track returned.');
    }

    activeStream = stream;
    activeTrack = track;
    video.srcObject = stream;
    await video.play();

    const currentId = track.getSettings?.().deviceId;
    await populateCameraList(currentId);
    updateCapabilitiesView(track);

    const torchSupported = hasTorchCapability(track);
    btnStart.disabled = true;
    btnStop.disabled = false;
    btnTorch.disabled = !torchSupported;
    btnFindTorch.disabled = false;
    btnRecord.disabled = false;

    if (torchSupported) {
      setStatus(`Camera active (${track.label || 'rear'}). Torch is supported.`, 'ok');
    } else {
      setStatus(
        `Camera active (${track.label || 'rear'}), but torch is NOT reported on this lens. Try "Auto-Select Torch Lens".`,
        'warn',
      );
    }

    running = true;
    scheduleNextFrame();
  } catch (err) {
    await stopActiveStream();
    setStatus(`Camera error: ${err instanceof Error ? err.message : String(err)}`, 'err');
  }
}

async function autoSelectTorchCapableLens(): Promise<void> {
  if (activeTrack && hasTorchCapability(activeTrack)) {
    setStatus('Current lens already supports torch.', 'ok');
    return;
  }
  setStatus('Scanning rear cameras for torch capability...');
  const candidates = await populateCameraList();
  const rearCandidates = candidates.filter(isLikelyRearCamera);

  for (const dev of rearCandidates) {
    if (!dev.deviceId) continue;
    try {
      await stopActiveStream();
      const stream = await openCameraStream(dev.deviceId);
      const track = stream.getVideoTracks()[0];
      if (track && hasTorchCapability(track)) {
        activeStream = stream;
        activeTrack = track;
        video.srcObject = stream;
        await video.play();
        await populateCameraList(dev.deviceId);
        updateCapabilitiesView(track);
        btnStart.disabled = true;
        btnStop.disabled = false;
        btnTorch.disabled = false;
        btnFindTorch.disabled = false;
        btnRecord.disabled = false;
        running = true;
        scheduleNextFrame();
        setStatus(`Found torch-capable rear lens: ${track.label || dev.deviceId}`, 'ok');
        return;
      }
      for (const t of stream.getTracks()) t.stop();
    } catch {
      // Try next rear camera
    }
  }

  setStatus(
    'No torch-capable rear lens found on this browser/device. Re-opening default rear camera.',
    'warn',
  );
  await startWithDevice();
}

btnStart.addEventListener('click', () => {
  void startWithDevice();
});

btnStop.addEventListener('click', () => {
  if (recording) finishRecording();
  void stopActiveStream();
  setStatus('Stopped. Torch off and tracks released.');
});

btnTorch.addEventListener('click', () => {
  if (!activeTrack) return;
  void applyTorch(activeTrack, !torchOn);
});

btnFindTorch.addEventListener('click', () => {
  void autoSelectTorchCapableLens();
});

cameraSelect.addEventListener('change', () => {
  const chosen = cameraSelect.value;
  if (chosen) {
    void startWithDevice(chosen);
  }
});

btnRecord.addEventListener('click', () => {
  if (recording) {
    finishRecording();
    return;
  }
  recording = true;
  recordedRows = [];
  recordStartMs = recentTimes[recentTimes.length - 1] ?? performance.now();
  btnRecord.textContent = 'Stop & Save CSV';
  recordStatus.textContent = 'Recording 30 s...';
});

// Always turn off torch and release camera on tab hide / page exit
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && activeStream) {
    if (recording) finishRecording();
    void stopActiveStream();
    setStatus('Stopped automatically because tab was hidden.');
  }
});

window.addEventListener('pagehide', () => {
  if (activeStream) {
    void stopActiveStream();
  }
});

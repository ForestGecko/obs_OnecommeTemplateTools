'use strict';
const $ = id => document.getElementById(id);
const settingsKeys = ['threshold', 'gain', 'motion', 'size', 'side', 'bottom', 'inset', 'yaw', 'tilt', 'upAxis', 'tint'];
let stream, context, source, meter, token, demoTimer, demoUntil = 0, heartbeat;
let running = false, starting = false, pendingLevel = false, latestLevel = 0;
let settingsTimer;
const status = (text, error = false) => { $('status').textContent = text; $('status').classList.toggle('error', error); };
async function api(route, data) {
  const response = await fetch(`/api/${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}
function settings() { return Object.fromEntries(settingsKeys.map(key => [key, ['side','upAxis','tint'].includes(key) ? $(key).value : Number($(key).value)])); }
function labels() {
  for (const key of settingsKeys) if ($(`${key}-output`)) $(`${key}-output`).textContent = `${$(key).value}${['size','bottom','inset'].includes(key) ? 'px' : ''}`;
  $('threshold-line').style.left = `${Math.min(100, Number($('threshold').value) * 400)}%`;
}
function inputLevel(level) {
  latestLevel = Math.max(0, Math.min(1, level));
  const percent = Math.min(100, Math.round(latestLevel * 400));
  $('meter-fill').style.width = `${percent}%`; $('level-value').textContent = `${percent}%`;
  void publish();
}
async function publish() {
  if (!running || pendingLevel || !token) return;
  pendingLevel = true;
  try { await api('level', { token, level: latestLevel }); }
  catch (error) { await stop(); status(`接続が切れました：${error.message}`, true); }
  finally { pendingLevel = false; }
}
async function devices() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  const selected = $('device').value;
  const list = await navigator.mediaDevices.enumerateDevices();
  $('device').replaceChildren(new Option('既定のマイク', ''));
  list.filter(d => d.kind === 'audioinput' && d.deviceId !== 'default').forEach((d, i) => $('device').add(new Option(d.label || `マイク ${i + 1}`, d.deviceId)));
  if ([...$('device').options].some(o => o.value === selected)) $('device').value = selected;
}
function buttons() {
  $('start').disabled = running || starting; $('stop').disabled = !running;
  $('demo').disabled = running || starting; $('device').disabled = running || starting;
}
async function stop() {
  const oldToken = token; token = null; running = false;
  clearInterval(demoTimer); clearInterval(heartbeat); demoUntil = 0;
  if (meter) { meter.port.onmessage = null; meter.disconnect(); meter = null; }
  if (source) { source.disconnect(); source = null; }
  if (stream) { stream.getTracks().forEach(track => { track.onended = null; track.stop(); }); stream = null; }
  if (context) { const old = context; context = null; await old.close().catch(() => {}); }
  if (oldToken) await api('stop', { token: oldToken }).catch(() => {});
  inputLevel(0); buttons(); status('停止しました。マイクは解放されています。');
}
async function start(demo = false) {
  if (running || starting) return;
  starting = true; buttons();
  try {
    if (!demo) {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Chrome / Edgeで localhost の操作画面を開いてください。');
      status('マイクの許可を確認しています…');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: $('device').value ? { exact: $('device').value } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
      context = new AudioContext();
      await context.audioWorklet.addModule('/meter-worklet.js');
      await context.resume();
      if (context.state !== 'running') throw new Error('音声処理を開始できませんでした。再度接続してください。');
      source = context.createMediaStreamSource(stream);
      meter = new AudioWorkletNode(context, 'rms-meter');
      source.connect(meter); meter.connect(context.destination);
    }
    token = (await api('start', {})).token;
    running = true;
    if (demo) {
      demoUntil = performance.now() + 6000;
      demoTimer = setInterval(() => {
        const t = performance.now();
        if (t > demoUntil) { void stop(); return; }
        inputLevel(Math.sin(t / 500) > -.3 ? .04 + Math.abs(Math.sin(t / 120)) * .12 : 0);
      }, 45);
      status('デモ中：6秒間、話すときの動きを再現します。マイクは使いません。');
    } else {
      meter.port.onmessage = event => inputLevel(event.data);
      // 無音時も処理を継続。AudioWorkletのRMS計算は画面描画から独立。
      heartbeat = setInterval(() => {
        if (context?.state !== 'running') { void stop(); status('音声処理が中断されました。マイクを再接続してください。', true); }
      }, 500);
      for (const track of stream.getTracks()) track.onended = () => { void stop(); };
      await devices();
      status('接続中。この画面を開いたまま配信してください。音声は配信先へ送信されません。');
    }
  } catch (error) {
    await stop();
    const errors = { NotAllowedError: 'マイクが許可されていません。アドレスバーのサイト設定で許可し、再接続してください。', NotFoundError: 'マイクが見つかりません。接続を確認してください。', NotReadableError: 'マイクを開けません。ほかのアプリの占有設定を確認してください。' };
    status(errors[error.name] || error.message, true);
  } finally { starting = false; buttons(); }
}
$('start').onclick = () => void start(); $('stop').onclick = () => void stop(); $('demo').onclick = () => void start(true);
$('refresh').onclick = () => devices().catch(error => status(error.message, true));
const events = new EventSource('/events');
events.addEventListener('state', () => { $('connection').textContent = '● ツール接続中'; });
events.onerror = () => { $('connection').textContent = '再接続中…'; };
$('overlay-url').value = `${location.origin}/overlay.html`;
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('overlay-url').value); $('copy').textContent = 'コピー済み'; }
  catch { $('overlay-url').select(); status('URL欄を選択しました。Ctrl+Cでコピーしてください。'); }
};
for (const key of settingsKeys) $(key).addEventListener('input', () => {
  labels(); clearTimeout(settingsTimer);
  settingsTimer = setTimeout(async () => {
    try { const data = settings(); await api('settings', data); localStorage.setItem('stl-settings-v1', JSON.stringify(data)); }
    catch (error) { status(`設定を保存できませんでした：${error.message}`, true); }
  }, 100);
});
try {
  const saved = JSON.parse(localStorage.getItem('stl-settings-v1') || '{}');
  for (const key of settingsKeys) if (Object.hasOwn(saved, key)) $(key).value = saved[key];
} catch { /* ストレージが無効な場合も既定値で動作する */ }
labels(); api('settings', settings()).catch(error => status(error.message, true));
void devices().catch(() => {});
navigator.mediaDevices?.addEventListener('devicechange', () => void devices().catch(() => {}));
window.addEventListener('pagehide', () => {
  if (token) navigator.sendBeacon('/api/stop', new Blob([JSON.stringify({ token })], { type: 'application/json' }));
  stream?.getTracks().forEach(track => track.stop());
});

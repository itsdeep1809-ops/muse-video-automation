'use strict';
const $ = (id) => document.getElementById(id);
const COST_PER_SECOND = 0.08; // Meta Model API Muse Video 2, checked 2026-12-31. Verify in docs before spending.
let scenes = [];
let running = false;
let paused = false;
let history = JSON.parse(localStorage.getItem('mva-history') || '[]');

function logHistory(text) {
  history.unshift(`${new Date().toLocaleString()} — ${text}`);
  history = history.slice(0, 100);
  localStorage.setItem('mva-history', JSON.stringify(history));
  renderHistory();
}
function renderHistory() {
  $('history').innerHTML = history.length
    ? history.map((h) => `<li>${escapeHtml(h)}</li>`).join('')
    : '<li>No generation history yet.</li>';
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function splitScript(text, maxSeconds) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  // Sentence-aware split for Hindi (।) and English punctuation.
  const sentences = clean.match(/[^।.!?]+[।.!?]+|[^।.!?]+$/g) || [clean];
  const maxWords = Math.max(8, Math.round(maxSeconds * 2.2)); // ~132 narration words/min
  const chunks = [];
  let current = [];
  let words = 0;
  for (const raw of sentences) {
    const sentence = raw.trim();
    const count = sentence.split(/\s+/).filter(Boolean).length;
    if (count > maxWords) {
      if (current.length) { chunks.push(current.join(' ')); current = []; words = 0; }
      const parts = sentence.split(/\s+/);
      for (let i = 0; i < parts.length; i += maxWords) chunks.push(parts.slice(i, i + maxWords).join(' '));
      continue;
    }
    if (words + count > maxWords && current.length) {
      chunks.push(current.join(' ')); current = []; words = 0;
    }
    current.push(sentence); words += count;
  }
  if (current.length) chunks.push(current.join(' '));
  return chunks;
}
function makePrompt(narration, index, total) {
  const ratio = $('preset').value;
  const seconds = Number($('sceneSeconds').value);
  return [
    `Scene ${index + 1} of ${total}. Create one continuous ${seconds}-second ${ratio} cinematic video clip with natural sound.`,
    `Story moment to show visually (do not render this text on screen): ${narration}`,
    `Character consistency: ${$('character').value.trim()}`,
    `Style and camera: ${$('style').value.trim()}`,
    'Natural human movement, believable facial expressions, smooth camera animation, consistent location, clothes, lighting and colour grade with the other scenes.',
    'No subtitles, no captions, no watermark, no logo, no extra fingers, no morphing faces.'
  ].join('\n');
}
function buildScenes() {
  const seconds = Math.min(30, Math.max(4, Number($('sceneSeconds').value) || 8));
  $('sceneSeconds').value = seconds;
  const chunks = splitScript($('script').value, seconds);
  scenes = chunks.map((narration, i) => ({
    id: `scene-${Date.now()}-${i + 1}`,
    narration,
    prompt: makePrompt(narration, i, chunks.length),
    duration: seconds,
    ratio: $('preset').value,
    status: 'queued',
    retries: 0,
    videoId: '',
    clipUrl: '',
    clipName: '',
    error: ''
  }));
  $('scriptHint').textContent = chunks.length
    ? `${chunks.length} scene(s), about ${chunks.length * seconds}s total. API estimate $${(chunks.length * seconds * COST_PER_SECOND).toFixed(2)}.`
    : 'Paste a script first.';
  logHistory(`Split script into ${chunks.length} scene(s) for “${$('title').value}”.`);
  renderScenes();
}
function totals() {
  const seconds = scenes.reduce((a, s) => a + Number(s.duration || 0), 0);
  return { seconds, cost: seconds * COST_PER_SECOND, done: scenes.filter((s) => s.status === 'completed').length };
}
function renderStats() {
  const t = totals();
  const api = $('mode').value === 'api';
  $('statLimitLabel').textContent = api ? 'Budget left (est.)' : 'Credits left';
  $('statLimit').textContent = api
    ? `$${Math.max(0, Number($('apiBudget').value || 0) - historyCost()).toFixed(2)}`
    : String(Number($('appCredits').value || 0));
  $('statScenes').textContent = String(scenes.length);
  $('statCost').textContent = `$${t.cost.toFixed(2)}`;
  $('statDone').textContent = String(t.done);
}
function historyCost() {
  return Number(localStorage.getItem('mva-api-spent-estimate') || 0);
}
function addSpent(amount) {
  localStorage.setItem('mva-api-spent-estimate', String(historyCost() + amount));
}
function renderScenes() {
  renderStats();
  if (!scenes.length) {
    $('scenes').innerHTML = '<p class="empty">No scenes yet. Split a script above.</p>';
    return;
  }
  $('scenes').innerHTML = scenes.map((s, i) => `
    <article class="scene" data-i="${i}">
      <header><strong>Scene ${i + 1} · ${s.duration}s · ${s.ratio}</strong>
      <span class="status ${s.status}">${s.status}${s.retries ? ` · retries ${s.retries}` : ''}</span></header>
      <label>Narration / story moment<textarea data-field="narration" rows="2">${escapeHtml(s.narration)}</textarea></label>
      <label>Generation prompt<textarea data-field="prompt" rows="6">${escapeHtml(s.prompt)}</textarea></label>
      ${s.error ? `<p class="hint">⚠ ${escapeHtml(s.error)}</p>` : ''}
      ${s.clipUrl ? `<video src="${s.clipUrl}" controls playsinline></video>` : ''}
      <div class="row">
        <button data-action="copy">Copy prompt</button>
        <button data-action="generate">Generate this scene</button>
        <label style="margin:0">Import clip <input data-action="import" type="file" accept="video/*" style="width:auto"></label>
        ${s.clipUrl ? `<a href="${s.clipUrl}" download="${escapeHtml(s.clipName || `scene-${i + 1}.mp4`)}">Download clip</a>` : ''}
        <button data-action="done">Mark generated in Muse app</button>
      </div>
    </article>`).join('');
  document.querySelectorAll('.scene').forEach((el) => {
    const i = Number(el.dataset.i);
    el.querySelectorAll('textarea').forEach((ta) => ta.addEventListener('input', () => { scenes[i][ta.dataset.field] = ta.value; }));
    el.querySelector('[data-action="copy"]').onclick = async () => {
      await navigator.clipboard.writeText(scenes[i].prompt);
      logHistory(`Copied prompt for scene ${i + 1}.`);
      alert('Prompt copied. Paste it into Muse and generate one clip.');
    };
    el.querySelector('[data-action="generate"]').onclick = () => generateScene(i);
    el.querySelector('[data-action="done"]').onclick = () => markAppGenerated(i);
    el.querySelector('[data-action="import"]').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      scenes[i].clipUrl = URL.createObjectURL(file);
      scenes[i].clipName = file.name;
      scenes[i].status = 'completed';
      scenes[i].error = '';
      logHistory(`Imported clip for scene ${i + 1}: ${file.name}.`);
      renderScenes();
    };
  });
}
function markAppGenerated(i) {
  if (scenes[i].status === 'completed') return;
  const credits = Number($('appCredits').value || 0);
  if (credits <= 0) { alert('No Muse app credits left in your tracker. Update the number only if Muse shows more.'); return; }
  $('appCredits').value = credits - 1;
  scenes[i].status = 'completed';
  logHistory(`Scene ${i + 1} marked generated in Muse app. Credits left: ${credits - 1}.`);
  renderScenes();
}
async function apiFetch(path, options = {}) {
  const key = $('apiKey').value.trim();
  const proxy = $('proxyUrl').value.trim().replace(/\/$/, '');
  const useProxy = !key && proxy;
  const url = useProxy ? `${proxy}${path}` : `https://api.meta.ai${path}`;
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (key) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res;
}
async function generateScene(i) {
  const s = scenes[i];
  if ($('mode').value === 'app') {
    await navigator.clipboard.writeText(s.prompt).catch(() => {});
    alert('App mode: prompt copied. Generate this one clip in Muse, download it, then import it into this scene. This tool cannot spend your app credits for you.');
    return;
  }
  const estimate = s.duration * COST_PER_SECOND;
  const budget = Number($('apiBudget').value || 0);
  if (historyCost() + estimate > budget) {
    s.status = 'failed'; s.error = `Budget stop: this scene is about $${estimate.toFixed(2)} and would exceed your $${budget.toFixed(2)} cap.`;
    renderScenes(); return;
  }
  s.status = 'generating'; s.error = ''; renderScenes();
  try {
    const createRes = await apiFetch('/v1/videos', {
      method: 'POST',
      body: JSON.stringify({ model: 'muse-video-2.0', prompt: s.prompt, duration: Number(s.duration), ratio: s.ratio, resolution: '720p' })
    });
    const job = await createRes.json();
    s.videoId = job.id || job.video_id || '';
    if (!s.videoId) throw new Error('API did not return a video id.');
    logHistory(`Scene ${i + 1} API job created: ${s.videoId} (est. $${estimate.toFixed(2)}).`);
    let status = job.status || 'queued';
    while (!['completed', 'failed'].includes(status)) {
      await new Promise((r) => setTimeout(r, 15000));
      const poll = await (await apiFetch(`/v1/videos/${encodeURIComponent(s.videoId)}`)).json();
      status = poll.status;
      s.error = `API status: ${status}. Renders usually take 1–4 minutes.`;
      renderScenes();
    }
    if (status === 'failed') throw new Error('API job failed. Check the prompt and your Model API dashboard.');
    const blob = await (await apiFetch(`/v1/videos/${encodeURIComponent(s.videoId)}/content`)).blob();
    s.clipUrl = URL.createObjectURL(blob);
    s.clipName = `scene-${i + 1}-${s.videoId}.mp4`;
    s.status = 'completed'; s.error = '';
    addSpent(estimate);
    logHistory(`Scene ${i + 1} completed and downloaded. Estimated API cost $${estimate.toFixed(2)}.`);
  } catch (err) {
    s.status = 'failed';
    s.error = `${err.message} If this is a CORS/network error, run the included local proxy and remove the pasted key.`;
    logHistory(`Scene ${i + 1} failed: ${err.message}`);
    if (s.retries < 2 && running && !paused) {
      s.retries += 1;
      logHistory(`Retrying scene ${i + 1} (${s.retries}/2).`);
      renderScenes();
      await new Promise((r) => setTimeout(r, 3000));
      return generateScene(i);
    }
  }
  renderScenes();
}
async function runQueue() {
  if (running) return;
  if (!scenes.length) { alert('Split a script first.'); return; }
  running = true; paused = false;
  for (let i = 0; i < scenes.length; i++) {
    if (paused) break;
    if (scenes[i].status === 'completed') continue;
    if ($('mode').value === 'app') {
      await navigator.clipboard.writeText(scenes[i].prompt).catch(() => {});
      alert(`Scene ${i + 1} prompt copied. Generate it in Muse, import the clip here, then run the queue again for the next scene.`);
      break;
    }
    await generateScene(i);
  }
  running = false;
  renderScenes();
}
function srtTime(sec) {
  const ms = Math.round((sec % 1) * 1000);
  const s = Math.floor(sec) % 60, m = Math.floor(sec / 60) % 60, h = Math.floor(sec / 3600);
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')},${String(ms).padStart(3,'0')}`;
}
function makeSrt() {
  let t = 0;
  return scenes.map((s, i) => {
    const block = `${i + 1}\n${srtTime(t)} --> ${srtTime(t + Number(s.duration))}\n${s.narration}\n`;
    t += Number(s.duration);
    return block;
  }).join('\n');
}
function download(name, content, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function speakHindi() {
  const text = scenes.length ? scenes.map((s) => s.narration).join(' ') : $('script').value;
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'hi-IN'; utter.rate = 0.95;
  const voice = speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith('hi'));
  if (voice) utter.voice = voice;
  speechSynthesis.cancel(); speechSynthesis.speak(utter);
  logHistory('Started Hindi voiceover preview in browser.');
}
async function mergeExport() {
  const ready = scenes.filter((s) => s.clipUrl);
  if (!ready.length) { alert('Import or generate at least one clip first.'); return; }
  if (!window.MediaRecorder) { alert('This browser cannot record merged video. Use tools/merge_ffmpeg.py from the repo.'); return; }
  const ratio = $('preset').value;
  const base = Number($('exportSize').value);
  const sizes = { '9:16': [Math.round(base * 9 / 16), base], '16:9': [base, Math.round(base * 9 / 16)], '1:1': [base, base], '4:3': [base, Math.round(base * 3 / 4)], '3:4': [Math.round(base * 3 / 4), base], '21:9': [base, Math.round(base * 9 / 21)] };
  const [w, h] = sizes[ratio] || sizes['9:16'];
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const stream = canvas.captureStream(30);
  // Optional music track.
  const musicFile = $('music').files[0];
  let audioCtx, musicEl;
  if (musicFile) {
    audioCtx = new AudioContext();
    musicEl = new Audio(URL.createObjectURL(musicFile));
    musicEl.loop = true;
    const src = audioCtx.createMediaElementSource(musicEl);
    const dest = audioCtx.createMediaStreamDestination();
    src.connect(dest); src.connect(audioCtx.destination);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  }
  const recorder = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm' });
  const parts = [];
  recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise((resolve) => { recorder.onstop = resolve; });
  recorder.start();
  if (musicEl) await musicEl.play().catch(() => {});
  for (const scene of ready) {
    $('exportHint').textContent = `Exporting scene: ${scene.narration.slice(0, 60)}… keep this tab open.`;
    await playSceneToCanvas(scene, canvas, ctx);
  }
  if (musicEl) musicEl.pause();
  recorder.stop(); await done;
  const blob = new Blob(parts, { type: 'video/webm' });
  const url = URL.createObjectURL(blob);
  $('finalPreview').src = url; $('finalPreview').hidden = false;
  $('finalDownload').href = url; $('finalDownload').hidden = false;
  $('exportHint').textContent = `Merged ${ready.length} clip(s) at ${w}×${h}. ${base > 720 ? 'This is an upscale of 720p source clips.' : ''}`;
  logHistory(`Exported merged WebM (${w}×${h}, ${ready.length} clips).`);
}
function playSceneToCanvas(scene, canvas, ctx) {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.src = scene.clipUrl; video.playsInline = true; video.muted = true;
    let raf;
    const draw = () => {
      const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
      const dw = video.videoWidth * scale, dh = video.videoHeight * scale;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(video, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
      if ($('burnCaptions').checked) drawCaption(ctx, canvas, scene.narration);
      if (!video.ended) raf = requestAnimationFrame(draw);
    };
    video.onended = () => { cancelAnimationFrame(raf); resolve(); };
    video.onerror = () => resolve();
    video.onloadedmetadata = () => { video.play().then(draw).catch(resolve); };
  });
}
function drawCaption(ctx, canvas, text) {
  const words = text.split(/\s+/); const lines = []; let line = '';
  ctx.font = `700 ${Math.max(24, canvas.width / 18)}px system-ui`;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > canvas.width * 0.86 && line) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  const shown = lines.slice(-3);
  const lh = Math.max(32, canvas.width / 14);
  ctx.textAlign = 'center';
  shown.forEach((l, i) => {
    const y = canvas.height - (shown.length - i) * lh - 24;
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(l, canvas.width / 2, y);
    ctx.fillStyle = '#fff'; ctx.fillText(l, canvas.width / 2, y);
  });
}

$('mode').onchange = () => {
  const api = $('mode').value === 'api';
  $('appLimit').hidden = api; $('apiLimit').hidden = !api; renderStats();
};
['appCredits','apiBudget','preset'].forEach((id) => $(id).addEventListener('input', renderStats));
$('splitBtn').onclick = buildScenes;
$('clearBtn').onclick = () => { $('script').value = ''; scenes = []; renderScenes(); };
$('runBtn').onclick = runQueue;
$('pauseBtn').onclick = () => { paused = true; logHistory('Queue paused by user.'); };
$('ttsBtn').onclick = speakHindi;
$('srtBtn').onclick = () => scenes.length ? download('captions.srt', makeSrt()) : alert('Split a script first.');
$('voBtn').onclick = () => download('voiceover-script.txt', scenes.map((s, i) => `Scene ${i + 1}: ${s.narration}`).join('\n\n') || $('script').value);
$('mergeBtn').onclick = () => mergeExport().catch((e) => alert(e.message));
$('projectBtn').onclick = () => download('muse-video-project.json', JSON.stringify({
  title: $('title').value, preset: $('preset').value, mode: $('mode').value,
  character: $('character').value, style: $('style').value,
  scenes: scenes.map(({clipUrl, ...s}) => s)
}, null, 2), 'application/json');
$('clearHistoryBtn').onclick = () => { history = []; localStorage.removeItem('mva-history'); renderHistory(); };
renderHistory(); renderScenes();

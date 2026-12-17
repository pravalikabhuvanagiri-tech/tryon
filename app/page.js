'use client';
import { useEffect, useRef, useState } from 'react';
import { PRODUCTS } from '@/lib/catalog';

const POSE_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const SDK_URL = 'https://api.ikawn.com/sdk/mirror.js';
const MAX_LIVE_MS = 5 * 60 * 1000; // auto-stop so a forgotten tab never burns credits
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';

export default function Page() {
  const videoRef = useRef(null);
  const poseRef = useRef(null);
  const streamRef = useRef(null);
  const bodyRef = useRef(null);
  const [bodyVisible, setBodyVisible] = useState(true);

  const [gender, setGender] = useState('men');
  const [selected, setSelected] = useState(null);
  const [on, setOn] = useState(false);
  const [error, setError] = useState('');
  const [tracking, setTracking] = useState('off');
  const [phase, setPhase] = useState('idle'); // idle | countdown | working | done
  const [count, setCount] = useState(0);
  const [result, setResult] = useState(null);
  const [applyError, setApplyError] = useState('');
  const outRef = useRef(null);
  const liveRef = useRef(null);      // the connected live session
  const abortRef = useRef(null);
  const timerRef = useRef(null);
  const liveOnRef = useRef(false);   // true while live try-on owns the screen
  const switchChain = useRef(Promise.resolve());
  const [liveState, setLiveState] = useState('off'); // off | starting | queued | live | stopping
  const [queuePos, setQueuePos] = useState(null);
  const [liveError, setLiveError] = useState('');
  const statsRef = useRef(null);            // latest network numbers from ikawn
  const [stuck, setStuck] = useState('');   // why the live video froze, '' when fine

  const items = PRODUCTS.filter((p) => p.gender === gender);

  useEffect(() => () => { stopLive(); streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);

  // Freeze detector: if the live video stops advancing for 4s, say why.
  useEffect(() => {
    if (liveState !== 'live') { setStuck(''); return; }
    let last = -1, since = Date.now();
    const id = setInterval(() => {
      const t = outRef.current?.currentTime ?? 0;
      if (t !== last) { last = t; since = Date.now(); setStuck(''); return; }
      if (Date.now() - since < 4000) return;
      const st = statsRef.current;
      const loss = st?.packet_loss_ratio, rtt = st?.rtt_ms;
      const numbers = st ? ` (delay ${Math.round(rtt ?? 0)} ms, loss ${Math.round((loss ?? 0) * 100)}%, ${Math.round(st.frames_per_second ?? 0)} fps)` : '';
      const why = !navigator.onLine ? 'Your internet disconnected.'
        : document.hidden ? 'The page was in the background.'
        : loss > 0.05 || rtt > 400 ? 'Your internet connection is weak or unstable.'
        : 'No new video is arriving. It may be the try-on service or your network.';
      console.warn('live video stalled', why, st);
      setStuck(why + numbers);
    }, 1000);
    return () => clearInterval(id);
  }, [liveState]);

  async function reconnect() { await stopLive(); await startLive(); }

  // Switching garments while live changes the outfit without reconnecting.
  useEffect(() => {
    if (!liveRef.current || !selected?.file) return;
    switchChain.current = switchChain.current.then(async () => {
      try { await liveRef.current?.set({ referenceImage: await garmentBlob(selected) }); }
      catch (e) { setLiveError(e.message || 'Could not switch the outfit.'); }
    });
  }, [selected]);

  async function enableCamera() {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 24 } }, audio: false });
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setOn(true);
      loadPose();
      watchBody();
    } catch (e) {
      setError(e.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser and try again.' : 'Could not start the camera: ' + e.message);
    }
  }

  function stopCamera() {
    stopLive();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setOn(false);
    setTracking('off');
  }

  async function loadPose() {
    setTracking('loading');
    try {
      const { PoseLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks(WASM);
      poseRef.current = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: POSE_MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO', numPoses: 1,
      });
      setTracking('auto');
    } catch {
      setTracking('manual');
    }
  }

  // Checks ~5 times a second that shoulders and hips are in view (no drawing on the video)
  function watchBody() {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;
    if (poseRef.current && !liveOnRef.current && video.videoWidth) {
      const lm = poseRef.current.detectForVideo(video, performance.now())?.landmarks?.[0];
      const seen = !!lm && [11, 12, 23, 24].every((i) => (lm[i].visibility ?? 0) > 0.5 && lm[i].y > 0 && lm[i].y < 1);
      if (seen !== bodyRef.current) { bodyRef.current = seen; setBodyVisible(seen); }
    }
    setTimeout(watchBody, 200);
  }

  const garmentBlob = async (p) => (await fetch('/products/' + p.file)).blob();

  async function startLive() {
    if (!selected?.file || !streamRef.current) return;
    setLiveError(''); setQueuePos(null); setLiveState('starting');
    liveOnRef.current = true;
    const abort = (abortRef.current = new AbortController());
    try {
      const sdk = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ SDK_URL);
      await sdk.prepareMirrorRuntime();
      const idem = crypto.randomUUID().replace(/-/g, '_');
      const client = sdk.createMirrorClient({
        appId: 'tryon-store',
        onError: (e) => setLiveError(e?.message || 'Live try-on error.'),
        sessionProvider: async ({ capability, queue }) => {
          const r = await fetch('/api/live/session', {
            method: 'POST', cache: 'no-store', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idem },
            body: JSON.stringify({ capability, queue }),
          });
          const j = await r.json();
          if (!r.ok) throw new Error(j?.error?.message || 'Could not start live try-on.');
          return j;
        },
      });
      const live = await client.connect(streamRef.current, {
        capability: 'tryon',
        referenceImage: await garmentBlob(selected),
        signal: abort.signal,
        onStats: (st) => { statsRef.current = st; },
        onQueue: (q) => { setQueuePos(q?.position ?? null); if (q?.status !== 'admitted') setLiveState('queued'); },
        onRemoteStream: (stream) => {
          const out = outRef.current;
          out.srcObject = stream;
          out.play().catch(() => {});
          setLiveState('live');
        },
      });
      liveRef.current = live;
      timerRef.current = setTimeout(() => { setLiveError('Live try-on stopped after 5 minutes to save credits.'); stopLive(); }, MAX_LIVE_MS);
    } catch (e) {
      if (!abort.signal.aborted) setLiveError(e?.message || 'Could not start live try-on.');
      await stopLive();
    }
  }

  async function stopLive() {
    clearTimeout(timerRef.current);
    abortRef.current?.abort(); abortRef.current = null;
    const live = liveRef.current; liveRef.current = null;
    if (live) { setLiveState('stopping'); try { await live.disconnect(); } catch {} }
    if (outRef.current) outRef.current.srcObject = null;
    liveOnRef.current = false;
    setLiveState('off'); setQueuePos(null);
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function captureFrame() {
    const v = videoRef.current;
    const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1]; // raw base64, no prefix
  }

  async function apply() {
    if (!selected?.file) return;
    setApplyError('');
    setPhase('countdown');
    // face the camera, whole body in view, and a well-lit face give the best result
    for (let n = 3; n >= 1; n--) { setCount(n); await wait(1000); }
    setPhase('working');
    try {
      const personImage = captureFrame();
      const start = await fetch('/api/tryon', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ personImage, productId: selected.id }) });
      const started = await start.json();
      if (!start.ok) throw new Error(started.error);
      const deadline = Date.now() + 150000;
      for (;;) {
        if (Date.now() > deadline) throw new Error('This is taking too long. Please try again.');
        await wait(1500);
        const poll = await (await fetch('/api/tryon?id=' + encodeURIComponent(started.id))).json();
        if (poll.error && !poll.status) throw new Error(poll.error);
        if (poll.status === 'failed') throw new Error(poll.error || 'The try-on could not be created. Please try a clearer photo.');
        if (poll.status === 'succeeded') break;
      }
      const img = await fetch('/api/tryon?image=1&id=' + encodeURIComponent(started.id));
      if (!img.ok) throw new Error((await img.json()).error);
      setResult(URL.createObjectURL(await img.blob()));
      setPhase('done');
    } catch (e) {
      setApplyError(e.message || 'Something went wrong. Please try again.');
      setPhase('idle');
    }
  }

  function backToLive() {
    if (result) URL.revokeObjectURL(result);
    setResult(null); setPhase('idle');
  }

  const canApply = on && selected?.file && phase === 'idle' && liveState === 'off' && (tracking !== 'auto' || bodyVisible);

  return (
    <main className="wrap">
      <h1>Live Try-On</h1>

      <div className="stage">
        <video ref={videoRef} playsInline muted />
        <video ref={outRef} autoPlay playsInline muted style={{ display: liveState === 'live' ? 'block' : 'none' }} />
        {phase === 'countdown' && <div className="placeholder" style={{ background: 'rgba(0,0,0,.35)', color: '#fff', fontSize: '5rem' }} aria-live="assertive">{count}<small style={{ fontSize: '1rem', display: 'block' }}>Stand still…</small></div>}
        {phase === 'working' && <div className="placeholder" style={{ background: 'rgba(0,0,0,.6)', color: '#fff' }} role="status">Creating your try-on… this takes 10–30 seconds.</div>}
        {phase === 'done' && result && <img src={result} alt="You wearing the selected outfit" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#000' }} />}
        {!on && (
          <div className="placeholder">
            <div>
              <p>Enable your camera to try clothes on live.<br />Your video stays in your browser.</p>
              <button onClick={enableCamera}>Enable camera</button>
            </div>
          </div>
        )}
      </div>

      {error && <p className="err" role="alert">{error}</p>}
      {applyError && <p className="err" role="alert">{applyError}</p>}
      {liveError && <p className="err" role="alert">{liveError}</p>}
      {stuck && liveState === 'live' && (
        <div className="bar" role="alert">
          <span className="err">Video stuck: {stuck}</span>
          <button onClick={reconnect}>Reconnect</button>
        </div>
      )}
      {on && phase === 'idle' && (
        <div className="bar">
          {liveState === 'off'
            ? <button disabled={!selected?.file || (tracking === 'auto' && !bodyVisible)} onClick={startLive}>Start live try-on</button>
            : <button className="secondary" onClick={stopLive} disabled={liveState === 'stopping'}>End live try-on</button>}
          <span className="hint" role="status">
            {liveState === 'off' && !selected && 'Pick an outfit below, then start. Live try-on is billed per second.'}
            {liveState === 'off' && selected && !selected.file && 'This item has no try-on photo yet.'}
            {liveState === 'off' && selected?.file && tracking === 'auto' && !bodyVisible && 'Step back until your whole body is visible.'}
            {liveState === 'starting' && 'Connecting… stay in front of the camera.'}
            {liveState === 'queued' && `Waiting in line${queuePos != null ? ` (position ${queuePos})` : ''}. You are not billed while waiting.`}
            {liveState === 'live' && 'Live. Pick another outfit to switch. Ends automatically after 5 minutes.'}
            {liveState === 'stopping' && 'Ending…'}
          </span>
        </div>
      )}
      {on && liveState === 'off' && (
        <div className="bar">
          {phase !== 'done'
            ? <button disabled={!canApply} onClick={apply}>Apply outfit</button>
            : <button onClick={backToLive}>Back to live</button>}
          {phase !== 'done' && !selected && <span className="hint">Pick an outfit below first.</span>}
          {phase !== 'done' && selected && !selected.file && <span className="hint">This item has no try-on photo yet.</span>}
          {phase !== 'done' && selected?.file && tracking === 'auto' && !bodyVisible && <span className="hint">Step back until your whole body is visible.</span>}
        </div>
      )}

      <div className="bar">
        {on && <button className="secondary" onClick={stopCamera}>Stop camera</button>}
        {on && <span style={{ color: '#9ca3af', fontSize: '.85rem' }}>
          {tracking === 'loading' && 'Loading body tracking…'}
          {tracking === 'auto' && (bodyVisible ? 'Whole body in view. Ready.' : 'Step back 1–2 metres so your shoulders and hips are in the frame.')}
          {tracking === 'manual' && 'Body check unavailable (offline?). Stand back so your whole body is in view.'}
        </span>}
      </div>


      <div className="bar tabs" role="group" aria-label="Catalogue">
        {['women', 'men'].map((g) => (
          <button key={g} aria-pressed={gender === g} onClick={() => { setGender(g); setSelected(null); }}>
            {g === 'women' ? "Women's dresses" : "Men's shirts & kurtas"}
          </button>
        ))}
      </div>

      <div className="grid">
        {items.map((p) => (
          <button key={p.id} className="card" aria-pressed={selected?.id === p.id} onClick={() => setSelected(selected?.id === p.id ? null : p)}>
            <img src={p.src} alt={p.name} />
            <b>{p.name}</b>
            <span>${p.price}</span>
          </button>
        ))}
      </div>
    </main>
  );
}

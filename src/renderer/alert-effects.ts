/**
 * Alert effects: a synthesized sound and the dragon's fire breath.
 * Both are generated in code (Web Audio + canvas), so there are no media files
 * and they behave the same on every OS.
 */

const FIRE_EMIT_MS = 700;
const FIRE_MAX_PARTICLES = 400;

let audioContext: AudioContext | null = null;

/**
 * Plays a short fire whoosh followed by a two-note chime.
 */
export function playAlertSound(): void {
  try {
    audioContext ??= new AudioContext();
    const ctx = audioContext;
    void ctx.resume();
    const t0 = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);

    // Whoosh: white noise through a band-pass filter sweeping upwards
    const noise = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.7), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buffer;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.8;
    band.frequency.setValueAtTime(300, t0);
    band.frequency.exponentialRampToValueAtTime(1800, t0 + 0.5);
    const whoosh = ctx.createGain();
    whoosh.gain.setValueAtTime(0.0001, t0);
    whoosh.gain.exponentialRampToValueAtTime(0.8, t0 + 0.12);
    whoosh.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
    noise.connect(band).connect(whoosh).connect(master);
    noise.start(t0);

    // Chime: E5 then B5, soft sine bells
    for (const [freq, start] of [
      [659.25, 0.35],
      [987.77, 0.5],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0 + start);
      env.gain.exponentialRampToValueAtTime(0.5, t0 + start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + start + 1.2);
      osc.connect(env).connect(master);
      osc.start(t0 + start);
      osc.stop(t0 + start + 1.25);
    }
  } catch (error) {
    // Sound is a nicety: never let it break the alert
    console.warn('Alert sound failed:', error);
  }
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

/**
 * Flame colour for a particle at `t` (0 = born, 1 = dead): white-hot core,
 * logo yellow, orange, red, fading out.
 */
export function flameColor(t: number): string {
  const stops: [number, number, number, number, number][] = [
    // [t, r, g, b, alpha]
    [0, 255, 246, 214, 0.95],
    [0.2, 254, 211, 59, 0.9],
    [0.5, 255, 138, 61, 0.7],
    [0.8, 232, 69, 60, 0.35],
    [1, 120, 30, 40, 0],
  ];
  const k = Math.min(Math.max(t, 0), 1);
  let i = 0;
  while (i < stops.length - 2 && k > stops[i + 1][0]) i++;
  const [t1, r1, g1, b1, a1] = stops[i];
  const [t2, r2, g2, b2, a2] = stops[i + 1];
  const f = (k - t1) / (t2 - t1);
  const mix = (a: number, b: number) => a + (b - a) * f;
  return `rgba(${Math.round(mix(r1, r2))}, ${Math.round(mix(g1, g2))}, ${Math.round(mix(b1, b2))}, ${mix(a1, a2).toFixed(3)})`;
}

/**
 * Draws the dragon's fire breath on `canvas`, from the `source` element (the logo) towards the alert card.
 * Resolves when the last flame has faded. Skipped when the OS asks for reduced motion.
 */
export function playFireAnimation(canvas: HTMLCanvasElement, source: HTMLElement): Promise<void> {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();

  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve();

  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Mouth: a little left of and below the logo's centre. On the left anchors the canvas and
  // the logo are mirrored by CSS, so measure from their right edges instead.
  const canvasRect = canvas.getBoundingClientRect();
  const sourceRect = source.getBoundingClientRect();
  const originX = document.body.dataset.anchor?.endsWith('-left')
    ? canvasRect.right - sourceRect.right + sourceRect.width * 0.35
    : sourceRect.left + sourceRect.width * 0.35 - canvasRect.left;
  const originY = sourceRect.top + sourceRect.height * 0.6 - canvasRect.top;
  const particles: Particle[] = [];
  const start = performance.now();
  let last = start;

  return new Promise((resolve) => {
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const elapsed = now - start;

      if (elapsed < FIRE_EMIT_MS) {
        // Strongest at the start, tapering off
        const rate = 520 * (1 - elapsed / FIRE_EMIT_MS) + 80;
        for (let n = Math.round(rate * dt); n > 0 && particles.length < FIRE_MAX_PARTICLES; n--) {
          particles.push({
            x: originX,
            y: originY + (Math.random() - 0.5) * 6,
            vx: -(260 + Math.random() * 220),
            vy: (Math.random() - 0.5) * 70,
            age: 0,
            life: 0.45 + Math.random() * 0.35,
            size: 3 + Math.random() * 3,
          });
        }
      }

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }
        p.vx *= 1 - 1.6 * dt; // air drag
        p.vy -= 90 * dt; // flames rise
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const t = p.age / p.life;
        const radius = p.size * (1 + t * 2.5);
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
        glow.addColorStop(0, flameColor(t));
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (elapsed < FIRE_EMIT_MS || particles.length > 0) {
        requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

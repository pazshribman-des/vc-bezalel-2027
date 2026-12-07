const REINFLATE_AFTER = 2000; // milliseconds before a popped bubble comes back
const GOLDEN_CHANCE = 0.01; // 1% of reinflated bubbles come back golden
const CONFETTI_COLOURS = ["#e5383b", "#2fb457", "#ffd60a", "#f2c14e", "#fbe6a2", "#b0d7e8", "#d5f1f4"];

const sheet = document.querySelector(".sheet");
const counter = document.querySelector(".total");
let total = 0; // starts again at 0 on every page load
let dragging = false;
let audio;

const between = (min, max) => min + Math.random() * (max - min);

function pop(bubble) {
  if (!bubble || bubble.classList.contains("popped")) return;

  const wasGolden = bubble.classList.contains("golden");
  bubble.classList.remove("reinflating", "golden"); // popped film is always blue
  bubble.classList.add("popped");
  bubble.insertAdjacentHTML("beforeend", wrinkles());
  bubble.setAttribute("aria-label", bubble.getAttribute("aria-label").replace("Pop bubble", "Popped bubble"));
  snap();
  score(bubble, wasGolden);
  if (wasGolden) {
    chime();
    confetti(bubble);
  }

  setTimeout(() => reinflate(bubble), REINFLATE_AFTER);
}

// Add to the counter and float the points up from the bubble for half a second.
function score(bubble, golden) {
  const value = golden ? 10 : 1;
  total += value;
  counter.textContent = total;

  const box = bubble.getBoundingClientRect();
  const points = document.createElement("span");
  points.className = golden ? "points gold" : "points";
  points.setAttribute("aria-hidden", "true");
  points.textContent = value;
  points.style.left = `${box.x + box.width / 2}px`;
  points.style.top = `${box.y + box.height / 2}px`;
  document.body.append(points);
  setTimeout(() => points.remove(), 500);
}

function reinflate(bubble) {
  bubble.querySelector("svg").remove();
  bubble.classList.replace("popped", "reinflating");
  bubble.classList.toggle("golden", Math.random() < GOLDEN_CHANCE);
  bubble.setAttribute("aria-label", bubble.getAttribute("aria-label").replace("Popped bubble", "Pop bubble"));
}

// A different set of creases every time, so no two popped bubbles match.
function wrinkles() {
  // where the highlight collapsed (it sits up and to the left)
  const cx = 56;
  const cy = 60;
  const point = (angle, radius) =>
    `${(cx + Math.cos(angle) * radius).toFixed(1)} ${(cy + Math.sin(angle) * radius).toFixed(1)}`;

  const corners = 9;
  const crumple = Array.from({ length: corners }, (_, i) =>
    point((i / corners) * Math.PI * 2, i % 2 ? between(9, 17) : between(22, 33))
  );

  const turn = between(0, Math.PI * 2);
  const creases = Array.from({ length: 6 }, (_, i) => {
    const angle = turn + (i / 6) * Math.PI * 2 + between(-0.3, 0.3);
    return `M${point(angle, between(10, 20))} L${point(angle + between(-0.25, 0.25), between(30, 38))} L${point(angle + between(-0.15, 0.15), between(44, 54))}`;
  });

  return `<svg viewBox="0 0 140 140" aria-hidden="true">
    <path d="M${crumple.join(" L")} Z" fill="#d5f1f4" opacity="0.75"/>
    <path d="${creases.join(" ")}" fill="none" stroke="#d5f1f4" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

// A short snap made in the browser: a burst of noise plus a quick falling tone.
function snap() {
  audio ??= new AudioContext();
  audio.resume();
  const now = audio.currentTime;

  const length = Math.floor(audio.sampleRate * 0.06);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    samples[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 6);
  }

  const noise = audio.createBufferSource();
  noise.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = between(1500, 2600);
  filter.Q.value = 0.8;
  const noiseVolume = audio.createGain();
  noiseVolume.gain.value = 0.9;
  noise.connect(filter).connect(noiseVolume).connect(audio.destination);
  noise.start(now);

  const tone = audio.createOscillator();
  tone.frequency.setValueAtTime(between(380, 520), now);
  tone.frequency.exponentialRampToValueAtTime(90, now + 0.05);
  const toneVolume = audio.createGain();
  toneVolume.gain.setValueAtTime(0.35, now);
  toneVolume.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
  tone.connect(toneVolume).connect(audio.destination);
  tone.start(now);
  tone.stop(now + 0.07);
}

// Celebration for the golden bubble: four rising notes and a final chord.
function chime() {
  const now = audio.currentTime;
  const notes = [
    [523, 0], [659, 0.09], [784, 0.18], [1047, 0.27], // C E G C
    [659, 0.45], [784, 0.45], [1047, 0.45], // chord
  ];

  for (const [pitch, delay] of notes) {
    const start = now + delay;
    const tone = audio.createOscillator();
    tone.type = "triangle";
    tone.frequency.value = pitch;
    const volume = audio.createGain();
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.exponentialRampToValueAtTime(0.2, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.55);
  }
}

// Confetti shoots out of the bubble, then falls and fades.
let canvas;
let pieces = [];

function confetti(bubble) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const box = bubble.getBoundingClientRect();
  for (let i = 0; i < 140; i++) {
    const angle = between(0, Math.PI * 2);
    const speed = between(120, 620); // pixels per second
    pieces.push({
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 260, // aim a little upwards
      width: between(6, 12),
      height: between(4, 8),
      turn: between(0, Math.PI * 2),
      spin: between(-12, 12),
      life: between(1.2, 2.2), // seconds
      colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
    });
  }

  if (canvas) return; // already animating
  canvas = document.createElement("canvas");
  canvas.className = "confetti";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);

  let last = performance.now();
  requestAnimationFrame(function frame(time) {
    const step = Math.min(Math.max((time - last) / 1000, 0), 0.05);
    last = time;

    const ratio = window.devicePixelRatio || 1;
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    const draw = canvas.getContext("2d");
    draw.scale(ratio, ratio);

    pieces = pieces.filter((piece) => (piece.life -= step) > 0);
    for (const piece of pieces) {
      piece.vx *= 1 - 1.8 * step; // air drag
      piece.vy = piece.vy * (1 - 1.8 * step) + 900 * step; // drag and gravity
      piece.x += piece.vx * step;
      piece.y += piece.vy * step;
      piece.turn += piece.spin * step;

      draw.save();
      draw.translate(piece.x, piece.y);
      draw.rotate(piece.turn);
      draw.globalAlpha = Math.min(piece.life * 2, 1);
      draw.fillStyle = piece.colour;
      draw.fillRect(-piece.width / 2, -piece.height / 2, piece.width, piece.height);
      draw.restore();
    }

    if (pieces.length) {
      requestAnimationFrame(frame);
    } else {
      canvas.remove();
      canvas = null;
    }
  });
}

const bubbleAt = (event) =>
  document.elementFromPoint(event.clientX, event.clientY)?.closest(".bubble");

sheet.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  dragging = true;
  pop(bubbleAt(event));
});

// Drag to pop several in a row (works for mouse and finger).
window.addEventListener("pointermove", (event) => {
  if (dragging) pop(bubbleAt(event));
});

window.addEventListener("pointerup", () => {
  dragging = false;
  audio?.resume(); // phones only allow sound once the finger lifts
});
window.addEventListener("pointercancel", () => (dragging = false));

// Keyboard (Enter / Space). Mouse clicks are already handled above.
sheet.addEventListener("click", (event) => {
  if (event.detail === 0) pop(event.target.closest(".bubble"));
});

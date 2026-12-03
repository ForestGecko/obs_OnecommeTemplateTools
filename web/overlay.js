(async function () {
  const mascot = document.getElementById('mascot');
  // 固定ローカル素材。外部SVG・ユーザー入力を挿入しない。
  document.getElementById('art').innerHTML = await (await fetch('/mascot.svg')).text();
  const head = document.getElementById('head');
  const body = document.getElementById('body');
  const tail = document.getElementById('tail');
  const motion = new VoiceMotion();
  let state = { level: 0, active: false, settings: { threshold: .025, gain: 2.5, motion: .7 } };
  let received = 0;
  let previous = performance.now();
  const events = new EventSource('/events');
  events.addEventListener('state', event => {
    state = JSON.parse(event.data); received = performance.now();
    const s = state.settings;
    mascot.style.width = `${s.size}px`;
    mascot.style.bottom = `${s.bottom}px`;
    mascot.style.left = s.side === 'left' ? `${s.inset}px` : 'auto';
    mascot.style.right = s.side === 'right' ? `${s.inset}px` : 'auto';
  });
  events.onerror = () => { state.level = 0; state.active = false; };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function frame(now) {
    const level = state.active && now - received < 1000 ? state.level : 0;
    const pose = motion.update(level, state.settings, (now - previous) / 1000);
    previous = now;
    mascot.classList.toggle('speaking', pose.open);
    // 口を持たない結晶体。声はコアの発光と精密な装甲の動きで表現。
    const amount = reduced.matches ? 0 : state.settings.motion;
    const bounce = Math.sin(now / 100) * pose.amount * 2.5 * amount;
    const idle = Math.sin(now / 1600) * .35 * amount;
    mascot.style.transform = `translateY(${-Math.abs(bounce)}px)`;
    head.style.transform = `rotate(${idle + pose.amount * Math.sin(now / 260) * .8 * amount}deg)`;
    body.style.transform = `scale(1,${1 + Math.sin(now / 900) * .007 * amount})`;
    tail.style.transform = `rotate(${Math.sin(now / (pose.open ? 150 : 750)) * (2 + pose.amount * 3) * amount}deg)`;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

(() => {
  const track = document.getElementById('logos-clientes');
  if (!track) return;
  const cards = Array.from(track.children);
  if (cards.length < 2) return;
  const section = track.closest('#clientes');
  const controls = section?.querySelector('.carousel-controls');
  const previous = controls?.querySelector('[data-clientes-prev]');
  const next = controls?.querySelector('[data-clientes-next]');
  const positionLabel = controls?.querySelector('.carousel-position');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const speed = 36; // Pixels per second, independent of the screen refresh rate.
  let copies = [];
  let cycle = 0;
  let position = 0;
  let frame = 0;
  let lastTime = 0;
  let visible = !document.hidden;
  let hovering = false;
  let dragging = false;
  let resumeTimer = 0;
  let holdUntil = 0;

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  };
  const mayRun = () => !reducedMotion.matches && cycle > 0 && visible && !document.hidden
    && !hovering && !dragging && !track.contains(document.activeElement) && Date.now() >= holdUntil;
  const normalize = (value) => cycle + ((value - cycle) % cycle + cycle) % cycle;
  const paint = (time) => {
    frame = 0;
    if (!mayRun()) { lastTime = 0; return; }
    if (lastTime) position += Math.min(time - lastTime, 64) * speed / 1000;
    lastTime = time;
    position = normalize(position);
    track.scrollLeft = position;
    frame = requestAnimationFrame(paint);
  };
  const start = () => {
    if (frame || !mayRun()) return;
    position = normalize(track.scrollLeft);
    track.scrollLeft = position;
    lastTime = 0;
    frame = requestAnimationFrame(paint);
  };
  const updateControls = () => {
    const overflow = track.scrollWidth > track.clientWidth + 2;
    if (controls) controls.hidden = !reducedMotion.matches || !overflow;
    if (previous) previous.disabled = track.scrollLeft <= 2;
    if (next) next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
    if (positionLabel) positionLabel.textContent = `${cards.length} marcas`;
  };
  const measure = () => {
    stop();
    const fraction = cycle ? (normalize(track.scrollLeft) - cycle) / cycle : 0;
    cycle = copies.length ? cards[0].getBoundingClientRect().left - copies[0].getBoundingClientRect().left : 0;
    position = cycle ? cycle * (1 + fraction) : track.scrollLeft;
    track.scrollLeft = position;
    updateControls();
    start();
  };
  const configure = () => {
    stop();
    for (const copy of copies) copy.remove();
    copies = [];
    cycle = 0;
    track.classList.toggle('is-looping', !reducedMotion.matches);
    if (!reducedMotion.matches) {
      const clone = (card) => {
        const copy = card.cloneNode(true);
        copy.setAttribute('aria-hidden', 'true');
        copy.setAttribute('inert', '');
        copy.removeAttribute('id');
        copy.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
        copy.querySelectorAll('img').forEach((image) => { image.alt = ''; });
        return copy;
      };
      const before = cards.map(clone);
      const after = cards.map(clone);
      track.prepend(...before);
      track.append(...after);
      copies = [...before, ...after];
    }
    track.scrollLeft = 0;
    measure();
  };
  const hold = (duration = 2200) => {
    stop();
    holdUntil = Date.now() + duration;
    clearTimeout(resumeTimer);
    resumeTimer = window.setTimeout(start, duration + 20);
  };
  const move = (direction) => {
    hold();
    const step = cards[1].offsetLeft - cards[0].offsetLeft;
    track.scrollBy({left: direction * step, behavior: reducedMotion.matches ? 'auto' : 'smooth'});
  };
  previous?.addEventListener('click', () => move(-1));
  next?.addEventListener('click', () => move(1));
  track.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1);
  });
  track.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovering = true;
    stop();
  });
  track.addEventListener('pointerleave', () => { hovering = false; start(); });
  track.addEventListener('pointerdown', () => { dragging = true; stop(); });
  const releasePointer = () => {
    if (!dragging) return;
    dragging = false;
    hold();
  };
  window.addEventListener('pointerup', releasePointer);
  window.addEventListener('pointercancel', releasePointer);
  track.addEventListener('wheel', () => hold(), {passive: true});
  track.addEventListener('focusin', stop);
  track.addEventListener('focusout', () => requestAnimationFrame(start));
  track.addEventListener('scroll', () => { if (!frame) updateControls(); }, {passive: true});
  document.addEventListener('visibilitychange', () => { stop(); start(); });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start(); else stop();
    }, {threshold: 0});
    observer.observe(track);
  }
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(track);
  else window.addEventListener('resize', measure);
  reducedMotion.addEventListener('change', configure);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', start);
  configure();
})();

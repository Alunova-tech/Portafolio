(() => {
  const hero = document.getElementById('hero');
  if (!hero) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const entries = new Map();
  let introStarted = false;
  let equipmentStarted = false;
  let heroVisible = hero.getBoundingClientRect().bottom > 0
    && hero.getBoundingClientRect().top < window.innerHeight;
  let waitingTimer = 0;

  const stopEntry = (element) => {
    const entry = entries.get(element);
    if (!entry) return;
    clearTimeout(entry.timer);
    element.removeEventListener('animationend', entry.finish);
    element.classList.remove('animate__animated', entry.name);
    element.style.removeProperty('--animate-duration');
    element.style.removeProperty('animation-delay');
    entries.delete(element);
  };

  const updateMotion = () => {
    const active = heroVisible && !document.hidden && !reducedMotion.matches;
    hero.classList.toggle('is-motion-active', active);
    for (const element of entries.keys()) {
      element.style.animationPlayState = active ? 'running' : 'paused';
    }
  };

  const animateEntry = (element, name, delay, duration = 720) => {
    if (!element || reducedMotion.matches || document.hidden || !heroVisible) return;
    const finish = (event) => {
      if (event && event.target !== element) return;
      stopEntry(element);
      element.style.removeProperty('animation-play-state');
    };
    const entry = {name, finish, timer: 0};
    entries.set(element, entry);
    element.style.setProperty('--animate-duration', `${duration}ms`);
    element.style.animationDelay = `${delay}ms`;
    element.addEventListener('animationend', finish);
    element.classList.add('animate__animated', name);
    // Content remains usable if the downloaded stylesheet cannot load.
    entry.timer = window.setTimeout(finish, delay + duration + 200);
  };

  const startIntro = () => {
    if (introStarted) return;
    introStarted = true;
    if (reducedMotion.matches || document.hidden || !heroVisible) return;

    hero.querySelectorAll('.hero-title-line > span').forEach((line, index) => {
      animateEntry(line, 'animate__fadeInUp', index * 90, 780);
    });
    animateEntry(hero.querySelector('.hero-actions'), 'animate__fadeInUp', 180, 620);
    hero.querySelectorAll('.hero-solutions a').forEach((link, index) => {
      animateEntry(link, 'animate__fadeInUp', 260 + index * 65, 620);
    });
    updateMotion();
  };

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      heroVisible = entry.isIntersecting;
      updateMotion();
    }, {threshold: 0});
    observer.observe(hero);
  }

  // Text and controls enter immediately; image loading never hides them later.
  startIntro();
  const equipment = hero.querySelector('.hero-equipment');
  const image = equipment?.matches('img') ? equipment : equipment?.querySelector('img');
  const startEquipment = () => {
    if (equipmentStarted) return;
    equipmentStarted = true;
    clearTimeout(waitingTimer);
    animateEntry(equipment, 'animate__fadeIn', 0, 860);
    updateMotion();
  };
  if (!image || image.complete) {
    startEquipment();
  } else {
    image.addEventListener('load', startEquipment, {once: true});
    image.addEventListener('error', startEquipment, {once: true});
    waitingTimer = window.setTimeout(startEquipment, 1200);
  }

  hero.addEventListener('focusin', (event) => {
    for (const element of entries.keys()) {
      if (element === event.target || element.contains(event.target)) {
        stopEntry(element);
        element.style.removeProperty('animation-play-state');
      }
    }
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      for (const element of Array.from(entries.keys())) {
        stopEntry(element);
        element.style.removeProperty('animation-play-state');
      }
    }
    updateMotion();
  });
  document.addEventListener('visibilitychange', updateMotion);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      for (const element of Array.from(entries.keys())) {
        stopEntry(element);
        element.style.removeProperty('animation-play-state');
      }
    }
    const bounds = hero.getBoundingClientRect();
    heroVisible = bounds.bottom > 0 && bounds.top < window.innerHeight;
    updateMotion();
  });
  updateMotion();
})();

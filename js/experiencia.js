(() => {
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const entryAnimations = new Map();
  const entriesSelector = '.service-card, .catalog-editorial-copy, .contact-channels';
  const nativeScrollEntry = CSS.supports(
    '(timeline-trigger: --studio-reveal view() entry 12% exit 0%) and ' +
    '(animation-trigger: --studio-reveal play-forwards) and (trigger-scope: --studio-reveal)',
  );

  function stopEntry(element) {
    entryAnimations.get(element)?.cancel();
    entryAnimations.delete(element);
  }

  if (!nativeScrollEntry && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      let delay = 0;
      for (const {target, isIntersecting} of entries) {
        if (!isIntersecting || target.closest('[hidden]')) continue;
        observer.unobserve(target);
        if (motionPreference.matches || document.hidden ||
            target.contains(document.activeElement) || !target.animate) continue;
        const animation = target.animate(
          [{opacity: .2, translate: '0 34px'}, {opacity: 1, translate: '0 0'}],
          {duration: 610, delay: Math.min(delay, 180), easing: 'cubic-bezier(.2,.76,.25,1)', fill: 'backwards'},
        );
        entryAnimations.set(target, animation);
        animation.addEventListener('finish', () => stopEntry(target), {once: true});
        delay += 90;
      }
    }, {threshold: .08});
    document.querySelectorAll(entriesSelector).forEach((element) => observer.observe(element));
  }

  document.addEventListener('focusin', (event) => {
    const entry = event.target instanceof Element && event.target.closest(entriesSelector);
    if (entry) stopEntry(entry);
  });
  motionPreference.addEventListener('change', () => {
    if (motionPreference.matches) entryAnimations.forEach((_, element) => stopEntry(element));
  });

  // Observe the picture and copy separately. On a phone they can be a full screen apart.
  if ('IntersectionObserver' in window) {
    const scenes = document.querySelectorAll([
      '#portafolio .installation-photo', '#portafolio .case-gallery', '#portafolio .case-identity',
      '#portafolio .mobile-project-heading', '#portafolio .case-copy h3', '#portafolio .installation-copy h3',
      '#servicios .solutions-heading', '#portafolio .projects-intro', '#como-trabajamos .process-steps li',
      '#brochure .catalog-art', '#contacto .contact-copy',
    ].join(', '));
    const observer = new IntersectionObserver((records) => {
      let delay = 0;
      for (const {target: anchor, isIntersecting, boundingClientRect} of records) {
        if (!isIntersecting || !boundingClientRect.height || anchor.closest('[hidden]')) continue;
        observer.unobserve(anchor);
        const target = anchor.closest('.installation-copy, .case-copy') || anchor;
        if (motionPreference.matches || document.hidden || target.matches(':focus-within')) continue;
        target.style.setProperty('--scene-delay', `${delay}ms`);
        target.classList.add('scene-enter');
        delay = Math.min(delay + 135, 270);
        // Remove temporary clipping and stacking contexts even if the layout changes mid-entry.
        window.setTimeout(() => {
          target.classList.remove('scene-enter');
          target.style.removeProperty('--scene-delay');
        }, 1500);
      }
    });
    scenes.forEach((scene) => observer.observe(scene));
    const finishScene = (event) => {
      if (event.type === 'pointerdown' && !event.target.closest('button, a')) return;
      const project = event.target.closest('.case-study, .installation-case');
      if (project) project.querySelectorAll('.scene-enter').forEach((part) => part.classList.remove('scene-enter'));
    };
    document.addEventListener('focusin', finishScene);
    document.addEventListener('pointerdown', finishScene, {passive: true});
  }

  const header = document.querySelector('.mega-header');
  const sections = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'), (link) => ({
    link,
    section: document.getElementById(link.hash.slice(1)),
  })).filter(({section}) => section);
  const root = document.documentElement;
  let frame = 0;

  function updateNavigation() {
    frame = 0;
    if (!header || document.hidden) return;
    const line = header.getBoundingClientRect().bottom + 24;
    const travel = Math.max(1, root.scrollHeight - window.innerHeight);
    const atEnd = window.scrollY >= travel - 1;
    for (const {link, section} of sections) {
      const {top, bottom} = section.getBoundingClientRect();
      const active = atEnd ? section.id === 'contacto' : top <= line && bottom > line;
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    header.style.setProperty('--reading-progress', String(Math.min(1, Math.max(0, window.scrollY / travel))));
  }

  function scheduleNavigation() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(updateNavigation);
  }

  window.addEventListener('scroll', scheduleNavigation, {passive: true});
  window.addEventListener('resize', scheduleNavigation, {passive: true});
  window.addEventListener('pageshow', scheduleNavigation);
  window.addEventListener('hashchange', scheduleNavigation);
  if ('ResizeObserver' in window) new ResizeObserver(scheduleNavigation).observe(document.body);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) entryAnimations.forEach((_, element) => stopEntry(element));
    else scheduleNavigation();
  });
  scheduleNavigation();
})();

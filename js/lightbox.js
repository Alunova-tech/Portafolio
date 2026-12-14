(() => {
  if (!('HTMLDialogElement' in window) || !HTMLDialogElement.prototype.showModal) return;

  function createIcon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('alunova-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '24');
    svg.setAttribute('height', '24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `img/icons/alunova.svg#${name}`);
    svg.append(use);
    return svg;
  }

  const dialog = document.createElement('dialog');
  dialog.id = 'image-lightbox';
  dialog.className = 'image-lightbox';
  dialog.setAttribute('aria-labelledby', 'image-lightbox-title');
  const header = document.createElement('div');
  header.className = 'image-lightbox-header';
  const title = document.createElement('h2');
  title.id = 'image-lightbox-title';
  const heading = document.createElement('div');
  heading.className = 'image-lightbox-heading';
  const kind = document.createElement('p');
  kind.className = 'image-lightbox-kind';
  kind.hidden = true;
  heading.append(title, kind);
  const position = document.createElement('span');
  position.className = 'image-lightbox-position';
  position.setAttribute('aria-live', 'polite');
  position.setAttribute('aria-atomic', 'true');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'image-lightbox-close';
  close.append(createIcon('close'));
  close.setAttribute('aria-label', 'Cerrar vista ampliada');
  header.append(heading, position, close);

  const stage = document.createElement('div');
  stage.className = 'image-lightbox-stage';
  stage.tabIndex = 0;
  stage.setAttribute('aria-label', 'Imagen ampliada. Usa las flechas del teclado para navegar.');
  const image = document.createElement('img');
  image.className = 'image-lightbox-image';
  image.decoding = 'async';
  image.draggable = false;
  const error = document.createElement('p');
  error.className = 'image-lightbox-error';
  error.hidden = true;
  error.setAttribute('role', 'status');
  error.textContent = 'No se pudo cargar esta imagen. Puedes cambiar de imagen o cerrar la vista.';

  function navigationButton(direction, label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `image-lightbox-nav image-lightbox-${direction}`;
    button.setAttribute('aria-label', label);
    button.append(createIcon(direction === 'previous' ? 'chevron-left' : 'chevron-right'));
    return button;
  }
  const previous = navigationButton('previous', 'Imagen anterior');
  const next = navigationButton('next', 'Imagen siguiente');
  stage.append(image, error, previous, next);
  dialog.append(header, stage);
  document.body.append(dialog);

  let activeGroup = null;
  let current = 0;
  let opener = null;
  let gesture = null;
  const serviceDialog = document.querySelector('#service-dialog');
  const serviceImage = serviceDialog?.querySelector('#service-dialog-image');

  function sourceKind(source) {
    if (source.label) return source.label;
    const caption = source.closest?.('figure')?.querySelector('figcaption')?.textContent.trim() || '';
    if (/catálogo|conceptual|fotografía real/i.test(caption)) return caption;
    if (/imagen de catálogo/i.test(source.alt || '')) return 'Imagen de catálogo';
    if (/conceptual/i.test(source.alt || '')) return 'Visualización conceptual';
    return '';
  }

  function render() {
    if (!activeGroup) return;
    const source = activeGroup.images[current];
    activeGroup.onSelect?.(current);
    error.hidden = true;
    stage.setAttribute('aria-busy', 'true');
    image.alt = source.alt || '';
    kind.textContent = sourceKind(source);
    kind.hidden = !kind.textContent;
    // Only the requested source is loaded; the other images stay in their page groups.
    image.src = source.currentSrc || source.src;
    position.textContent = `${current + 1} / ${activeGroup.images.length}`;
    position.hidden = activeGroup.images.length < 2;
    previous.hidden = activeGroup.images.length < 2;
    next.hidden = activeGroup.images.length < 2;
  }

  function show(group, trigger, index) {
    if (!group.images.length || dialog.open) return;
    const openDialog = document.querySelector('dialog[open]');
    if (openDialog && (openDialog !== serviceDialog || trigger !== serviceImage)) return;
    activeGroup = group;
    opener = trigger;
    current = group.selectedIndex ?? index;
    title.textContent = group.title;
    dialog.showModal();
    document.body.classList.add('image-lightbox-open');
    render();
    close.focus({preventScroll: true});
  }

  function changeImage(index) {
    if (!activeGroup || activeGroup.images.length < 2) return;
    current = (index % activeGroup.images.length + activeGroup.images.length) % activeGroup.images.length;
    render();
  }

  function canFocus(element) {
    return element?.isConnected && typeof element.focus === 'function' &&
      element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
  }

  close.addEventListener('click', () => dialog.close());
  previous.addEventListener('click', () => changeImage(current - 1));
  next.addEventListener('click', () => changeImage(current + 1));
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !activeGroup) return;
    const destinations = {ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: activeGroup.images.length - 1};
    if (!(event.key in destinations)) return;
    event.preventDefault();
    changeImage(destinations[event.key]);
  });
  stage.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' || !event.isPrimary || event.target.closest('button')) {
      gesture = null;
      return;
    }
    gesture = {id: event.pointerId, x: event.clientX, y: event.clientY};
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointerup', (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    gesture = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) changeImage(current + (dx < 0 ? 1 : -1));
  });
  stage.addEventListener('pointercancel', () => { gesture = null; });
  image.addEventListener('load', () => { stage.removeAttribute('aria-busy'); });
  image.addEventListener('error', () => {
    if (!activeGroup) return;
    stage.removeAttribute('aria-busy');
    error.hidden = false;
  });
  dialog.addEventListener('close', () => {
    document.body.classList.remove('image-lightbox-open');
    stage.removeAttribute('aria-busy');
    gesture = null;
    const fallback = opener?.closest('.mobile-project-card')?.querySelector('.mobile-project-toggle');
    const target = [opener, fallback].find(canFocus);
    const activeDialog = document.querySelector('dialog[open]');
    if (target && (!activeDialog || activeDialog.contains(target))) target.focus({preventScroll: true});
    activeGroup = null;
    opener = null;
    image.removeAttribute('src');
  });

  function attachImage(source, group, index = 0) {
    if (!source || !group.images.length || source.hasAttribute('data-image-preview') || source.closest('button, a')) return;
    source.dataset.imagePreview = 'true';
    source.classList.add('can-preview-image');
    source.setAttribute('role', 'button');
    source.setAttribute('aria-haspopup', 'dialog');
    source.setAttribute('aria-controls', dialog.id);
    source.setAttribute('aria-label', `Ampliar: ${source.alt || group.title}`);
    const track = source.closest('[data-case-track]');
    const selected = track?.closest('[data-case-gallery]')?.querySelector('[data-case-dot][aria-pressed="true"]');
    source.tabIndex = index === Number(selected?.dataset.caseDot ?? 0) ? 0 : -1;
    source.draggable = false;
    let activation = null;
    let dragged = false;

    // Do not turn the end of a swipe, pan or native drag into a photo click.
    source.addEventListener('pointerdown', (event) => {
      dragged = !event.isPrimary || event.button !== 0;
      if (dragged) {
        activation = null;
        return;
      }
      activation = {id: event.pointerId, x: event.clientX, y: event.clientY, scroll: track?.scrollLeft || 0};
    });
    function checkDrag(event) {
      if (activation?.id !== event.pointerId) return;
      if (Math.hypot(event.clientX - activation.x, event.clientY - activation.y) > 8 ||
          (track && Math.abs(track.scrollLeft - activation.scroll) > 4)) dragged = true;
    }
    source.addEventListener('pointermove', checkDrag);
    source.addEventListener('pointerup', (event) => {
      checkDrag(event);
      activation = null;
    });
    source.addEventListener('pointercancel', () => {
      activation = null;
      dragged = true;
    });
    source.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.detail && dragged) return;
      show(group, source, index);
    });
    source.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) show(group, source, index);
    });
  }

  const heroImage = document.querySelector('.hero-equipment > img, .hero-media > img');
  if (heroImage) attachImage(heroImage, {title: 'Equipos ALUNOVA', images: [heroImage]});
  const installationImage = document.querySelector('.installation-photo > img');
  if (installationImage) attachImage(installationImage, {title: 'Montaje audiovisual del OEP · Fotografía real', images: [installationImage]});
  const identity = document.querySelector('#biblioteca-cdd .case-identity');
  const identityImage = identity?.querySelector('img');
  if (identityImage) attachImage(identityImage, {title: 'Biblioteca CDD · Identidad del proyecto', images: [identityImage]});
  for (const gallery of document.querySelectorAll('[data-case-gallery]')) {
    const images = Array.from(gallery.querySelectorAll('[data-case-track] .case-slide img'));
    const group = {
      title: gallery.getAttribute('aria-label') || 'Imágenes del proyecto',
      images,
    };
    images.forEach((source, index) => attachImage(source, group, index));
  }

  // The cover and studio view precede the original material in both viewers.
  const oep = {src: 'img/servicios/alquiler.webp', alt: 'Pantallas y laptops instaladas para una actividad del OEP', label: 'Fotografía real'};
  const eventDisplays = {src: 'img/servicios/eventos.webp', alt: 'Pantallas sobre pedestales en un evento', label: 'Fotografía real'};
  const installation = {src: 'img/servicios/montaje.webp', alt: 'Tótem táctil y pantalla LED de ALUNOVA en un montaje', label: 'Fotografía real'};
  const laptop = {src: 'img/servicios/laptops.webp', alt: 'Una modelo sostiene una laptop', label: 'Imagen de catálogo'};
  const relatedServiceImages = {
    pantallas: [oep, eventDisplays, installation],
    totems: [
      {src: 'img/servicios/venta.webp', alt: 'Dos tótems táctiles con la identidad de ALUNOVA', label: 'Imagen de catálogo'},
      installation,
    ],
    laptops: [laptop, oep],
    interaccion: [
      {src: 'img/servicios/aplicaciones.webp', alt: 'Interfaces de ruleta y trivia para pantallas táctiles', label: 'Imagen de catálogo'},
      {src: 'img/aplicaciones/mallasa-mapa.webp', alt: 'Mapa táctil con los siete sectores ilustrados de Mallasa', label: 'Captura de la aplicación'},
      {src: 'img/aplicaciones/alunova-play.webp', alt: 'Una visitante utiliza un tótem de ALUNOVA Play', label: 'Visualización conceptual'},
    ],
    stands: [
      {src: 'img/servicios/stands.webp', alt: 'Propuesta de stand con pantallas y mobiliario', label: 'Diseño conceptual'},
    ],
    venta: [eventDisplays, laptop],
  };

  // Las fichas y las tarjetas móviles comparten el orden de las imágenes.
  // El desplazamiento nativo permite pasar de foto sin bloquear el scroll vertical.
  const compactServices = window.matchMedia('(max-width: 767px)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function enableSwipe(cover, group) {
    const figure = cover.closest('.service-figure');
    if (!figure || group.images.length < 2) return;
    const caption = figure.querySelector('figcaption');
    const track = document.createElement('div');
    track.className = 'service-strip';
    track.setAttribute('role', 'group');
    track.setAttribute('aria-label', 'Galería de ' + group.title);
    const controls = document.createElement('div');
    controls.className = 'service-positions';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Elegir imagen de ' + group.title);
    cover.before(track);
    const slides = group.images.map((source, index) => {
      const slide = index === 0 ? cover : document.createElement('img');
      if (index > 0) {
        slide.alt = source.alt;
        slide.decoding = 'async';
        slide.className = 'service-extra-photo';
      }
      track.append(slide);
      if (index > 0) attachImage(slide, group, index);
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', 'Imagen ' + (index + 1) + ' de ' + group.images.length + '. ' + source.alt);
      dot.addEventListener('click', () => goTo(index));
      controls.append(dot);
      return slide;
    });
    figure.append(controls);

    function loadSlide(index) {
      const slide = slides[index];
      if (slide && !slide.hasAttribute('src')) slide.src = group.images[index].src;
    }
    function select(index) {
      group.previewIndex = index;
      if (caption) caption.textContent = group.images[index].label || '';
      slides.forEach((slide, i) => {
        slide.tabIndex = i === index ? 0 : -1;
        slide.setAttribute('aria-hidden', String(i !== index));
        controls.children[i].setAttribute('aria-pressed', String(i === index));
      });
    }
    function goTo(index) {
      loadSlide(index);
      track.scrollTo({left: index * track.clientWidth, behavior: reduceMotion.matches ? 'instant' : 'smooth'});
    }
    function loadNeighbors() {
      loadSlide(group.previewIndex - 1);
      loadSlide(group.previewIndex + 1);
    }

    select(0);
    track.addEventListener('pointerdown', loadNeighbors, {passive: true});
    track.addEventListener('scroll', () => {
      if (!track.clientWidth) return;
      const index = Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / track.clientWidth)));
      if (index !== group.previewIndex) {
        const focused = track.contains(document.activeElement);
        loadSlide(index);
        select(index);
        if (focused) slides[index].focus({preventScroll: true});
      }
      loadNeighbors();
    }, {passive: true});
    track.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const targets = {ArrowLeft: group.previewIndex - 1, ArrowRight: group.previewIndex + 1, Home: 0, End: slides.length - 1};
      if (!(event.key in targets)) return;
      event.preventDefault();
      goTo((targets[event.key] + slides.length) % slides.length);
    });
    return () => {
      const focused = track.contains(document.activeElement) || controls.contains(document.activeElement);
      track.replaceWith(cover);
      controls.remove();
      cover.tabIndex = 0;
      cover.removeAttribute('aria-hidden');
      group.previewIndex = 0;
      if (caption) caption.textContent = group.images[0].label || '';
      if (focused) cover.focus({preventScroll: true});
    };
  }

  const serviceGroups = new Map();
  for (const card of document.querySelectorAll('.service-card[data-service-id]')) {
    const cover = card.querySelector('img.service-media');
    if (!cover) continue;
    const id = card.dataset.serviceId;
    const name = card.querySelector('h3')?.textContent.trim() || 'Servicio de ALUNOVA';
    const related = relatedServiceImages[id] || [];
    const sameCover = (source) => new URL(source.src, document.baseURI).pathname === new URL(cover.src).pathname;
    const label = sourceKind(cover) || related.find(sameCover)?.label;
    const images = [{src: cover.src, alt: cover.alt, label}];
    if (related.length) {
      const studio = {
        src: `img/servicios/estudio/${id}.webp`,
        alt: `${name} en estudio`,
        label: id === 'stands' ? 'Diseño conceptual' : 'Visualización de estudio',
      };
      images.push(...[studio, ...related].filter((source) => !sameCover(source)));
    }
    const group = {title: name, images};
    serviceGroups.set(id, group);
    attachImage(cover, group);
    let removeSwipe;
    function syncCard() {
      if (compactServices.matches) removeSwipe ??= enableSwipe(cover, group);
      else {
        removeSwipe?.();
        removeSwipe = null;
      }
    }
    compactServices.addEventListener('change', syncCard);
    syncCard();
  }

  const thumbnails = serviceDialog?.querySelector('#service-thumbnails');
  const serviceKind = serviceDialog?.querySelector('#service-image-kind');
  if (!serviceImage || !thumbnails) return;

  // Keep the same trigger and listeners when another service opens in the shared dialog.
  const detailGroup = {title: '', images: [], selectedIndex: 0, onSelect: selectServiceImage};

  function selectServiceImage(index) {
    const source = detailGroup.images[index];
    if (!source) return;
    detailGroup.selectedIndex = index;
    if (serviceImage.src !== new URL(source.src, document.baseURI).href) serviceImage.src = source.src;
    serviceImage.alt = source.alt;
    serviceImage.setAttribute('aria-label', `Ampliar: ${source.alt || detailGroup.title}`);
    if (serviceKind) {
      serviceKind.textContent = sourceKind(source);
      serviceKind.hidden = !serviceKind.textContent;
    }
    Array.from(thumbnails.children).forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  }

  function thumbnail(source, index) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'service-thumbnail';
    button.setAttribute('aria-label', `Ver imagen ${index + 1} de ${detailGroup.images.length}: ${source.alt}`);
    button.setAttribute('aria-controls', serviceImage.id);
    button.addEventListener('click', () => selectServiceImage(index));
    const preview = document.createElement('img');
    preview.alt = '';
    preview.loading = 'lazy';
    preview.decoding = 'async';
    preview.src = source.src;
    button.append(preview);
    return button;
  }

  serviceDialog.addEventListener('serviceopen', (event) => {
    const group = serviceGroups.get(event.detail?.id);
    detailGroup.images = group?.images || [];
    detailGroup.title = group?.title || '';
    thumbnails.hidden = detailGroup.images.length < 2;
    thumbnails.replaceChildren(...(thumbnails.hidden ? [] : detailGroup.images.map(thumbnail)));
    if (!group) {
      if (serviceKind) serviceKind.hidden = true;
      return;
    }
    selectServiceImage(group.previewIndex ?? 0);
    attachImage(serviceImage, detailGroup);
  });
})();

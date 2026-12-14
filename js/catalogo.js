(() => {
  const dialog = document.querySelector('#catalog-reader');
  const viewport = dialog?.querySelector('.catalog-page-viewport');
  const image = dialog?.querySelector('#catalog-page-image');
  const previous = dialog?.querySelector('[data-catalog-prev]');
  const next = dialog?.querySelector('[data-catalog-next]');
  const position = dialog?.querySelector('[data-catalog-position]');
  const zoom = dialog?.querySelector('[data-catalog-zoom]');
  const pageSelect = dialog?.querySelector('#catalog-page-select');
  if (!dialog?.showModal || !viewport || !image || !previous || !next ||
      !position || !zoom || !pageSelect) return;

  const pageCount = 11;
  let currentPage = 1;
  let opener = null;
  const mobile = window.matchMedia('(max-width: 767px), (pointer: coarse) and (max-height: 540px) and (max-width: 960px)');
  let swipe = null;

  function setZoom(enlarged) {
    swipe = null;
    viewport.classList.toggle('is-zoomed', enlarged);
    zoom.setAttribute('aria-pressed', String(enlarged));
    zoom.textContent = enlarged ? 'Ajustar' : 'Ampliar';
    zoom.setAttribute('aria-label', enlarged ? 'Ajustar la página al lector' : 'Ampliar la página');
    if (!enlarged) {
      viewport.scrollTop = 0;
      viewport.scrollLeft = 0;
    }
  }

  function renderPage() {
    setZoom(false);
    viewport.classList.remove('is-failed');
    viewport.setAttribute('aria-busy', 'true');
    image.alt = `Página ${currentPage} de ${pageCount} del catálogo audiovisual de ALUNOVA`;
    image.src = `img/catalogo/pagina-${String(currentPage).padStart(2, '0')}.webp`;
    position.textContent = `Página ${currentPage} de ${pageCount}`;
    pageSelect.value = String(currentPage);
    previous.disabled = currentPage === 1;
    next.disabled = currentPage === pageCount;
  }

  function changePage(page) {
    if (!Number.isInteger(page) || page < 1 || page > pageCount || page === currentPage) return;
    currentPage = page;
    renderPage();
  }

  function canRestoreFocus(element) {
    return element?.isConnected && typeof element.focus === 'function' &&
      element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
  }

  const options = Array.from({length: pageCount}, (_, index) => {
    const option = document.createElement('option');
    option.value = String(index + 1);
    option.textContent = `Página ${index + 1}`;
    return option;
  });
  pageSelect.replaceChildren(...options);
  viewport.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight Home End');

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const trigger = event.target.closest('[data-open-catalog-reader]');
    if (!trigger) return;
    event.preventDefault();
    if (dialog.open) return;
    opener = trigger;
    currentPage = 1;
    renderPage();
    dialog.showModal();
    document.body.classList.add('catalog-reader-open');
    viewport.focus({preventScroll: true});
  });

  dialog.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest('[data-close-catalog-reader]')) {
      dialog.close();
      return;
    }
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });

  // Escape conserva el cierre nativo del diálogo y pasa por la misma limpieza.
  dialog.addEventListener('close', () => {
    document.body.classList.remove('catalog-reader-open');
    setZoom(false);
    const candidates = [opener, ...document.querySelectorAll('[data-open-catalog-reader]')];
    const target = candidates.find(canRestoreFocus);
    const activeDialog = document.querySelector('dialog[open]');
    if (target && (!activeDialog || activeDialog.contains(target))) target.focus({preventScroll: true});
    opener = null;
  });

  previous.addEventListener('click', () => changePage(currentPage - 1));
  next.addEventListener('click', () => changePage(currentPage + 1));
  pageSelect.addEventListener('change', () => changePage(Number(pageSelect.value)));
  zoom.addEventListener('click', () => setZoom(!viewport.classList.contains('is-zoomed')));

  // Use one finger to turn a page, leaving zoomed images free to pan in both directions.
  viewport.addEventListener('touchstart', (event) => {
    swipe = mobile.matches && event.touches.length === 1 && !viewport.classList.contains('is-zoomed')
      ? event.touches[0] : null;
  }, {passive: true});
  viewport.addEventListener('touchcancel', () => { swipe = null; }, {passive: true});
  viewport.addEventListener('touchend', (event) => {
    const start = swipe;
    swipe = null;
    if (!start || event.touches.length || !mobile.matches || viewport.classList.contains('is-zoomed')) return;
    const end = event.changedTouches[0];
    if (!end || end.identifier !== start.identifier) return;
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      changePage(currentPage + (dx < 0 ? 1 : -1));
    }
  }, {passive: true});

  viewport.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const pages = {ArrowLeft: currentPage - 1, ArrowRight: currentPage + 1, Home: 1, End: pageCount};
    if (!(event.key in pages)) return;
    event.preventDefault();
    changePage(pages[event.key]);
  });

  image.addEventListener('load', () => viewport.removeAttribute('aria-busy'));
  image.addEventListener('error', () => {
    viewport.removeAttribute('aria-busy');
    viewport.classList.add('is-failed');
    position.textContent = `No se pudo cargar la página ${currentPage}. Prueba otra página o abre el PDF.`;
  });

  renderPage();
})();

const viewer = document.querySelector('#totem-viewer');
const openButton = document.querySelector('[data-open-totem-viewer]');

if (viewer?.showModal && openButton) {
  const closeButton = viewer.querySelector('[data-close-totem-viewer]');
  const surface = viewer.querySelector('.totem-viewer-canvas');
  const photo = viewer.querySelector('.totem-viewer-fallback');
  const controls = viewer.querySelector('.totem-viewer-controls');
  const status = viewer.querySelector('.totem-viewer-status');
  let scene;
  let opening = 0;
  let drag;

  function showPhoto(message) {
    viewer.classList.remove('is-ready');
    controls.hidden = true;
    photo.hidden = false;
    status.textContent = message;
    drag = undefined;
  }

  function showScene() {
    viewer.classList.add('is-ready');
    controls.hidden = false;
    photo.hidden = true;
    status.textContent = 'Arrastra o usa los botones para girar el tótem.';
  }

  openButton.hidden = false;
  openButton.addEventListener('click', async () => {
    if (viewer.open) return;
    const request = ++opening;
    scene?.dispose();
    scene = undefined;
    showPhoto('Cargando vista 3D…');
    viewer.showModal();
    closeButton.focus({ preventScroll: true });
    try {
      const { mountTotemScene } = await import('./totem-scene.js?v=20261210');
      if (!viewer.open || request !== opening) return;
      scene = mountTotemScene(surface);
      showScene();
    } catch (error) {
      if (!viewer.open || request !== opening) return;
      console.warn('No se pudo abrir la vista del tótem en 3D.', error);
      showPhoto('El visor 3D no está disponible en este navegador. Puedes ver la imagen de catálogo.');
    }
  });

  closeButton.addEventListener('click', () => viewer.close());
  viewer.addEventListener('close', () => {
    if (viewer.open) return;
    ++opening;
    scene?.dispose();
    scene = undefined;
    showPhoto('');
    openButton.focus({ preventScroll: true });
  });
  viewer.addEventListener('click', (event) => {
    if (event.target !== viewer) return;
    const {left, right, top, bottom} = viewer.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right ||
        event.clientY < top || event.clientY > bottom) viewer.close();
  });

  for (const button of controls.querySelectorAll('[data-totem-turn]')) {
    button.addEventListener('click', () => scene?.rotate(Number(button.dataset.totemTurn)));
  }
  controls.querySelector('[data-totem-reset]').addEventListener('click', () => scene?.reset());
  surface.addEventListener('totem-scene-error', () => {
    if (!viewer.open) return;
    if (controls.contains(document.activeElement)) closeButton.focus();
    showPhoto('Se interrumpió el visor 3D. La imagen de catálogo sigue disponible.');
  });
  surface.addEventListener('totem-scene-ready', () => { if (viewer.open && scene) showScene(); });

  surface.addEventListener('pointerdown', (event) => {
    if (!scene || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX };
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    scene?.rotate((event.clientX - drag.x) * .65);
    drag.x = event.clientX;
  });
  surface.addEventListener('lostpointercapture', (event) => {
    if (drag?.id === event.pointerId) drag = undefined;
  });
}

import * as THREE from './vendor/three.module.js';

/** A lightweight illustrative model; the caller owns gestures and dialog controls. */
export function mountTotemScene(container) {
  if (!(container instanceof HTMLElement) || !container.isConnected) {
    throw new Error('El visor necesita un contenedor visible en la página.');
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({alpha: true, antialias: true, powerPreference: 'low-power'});
  } catch {
    throw new Error('La vista 3D no está disponible en este navegador.');
  }

  const canvas = renderer.domElement;
  canvas.className = 'totem-scene-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Modelo 3D ilustrativo de un tótem touch de ALUNOVA');
  canvas.style.cssText = 'display:block;width:100%;height:100%;';
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-2, 2, 2.2, -2.2, .1, 30);
  camera.position.set(0, 2.15, 7);
  camera.lookAt(0, 1.82, 0);
  const equipment = new THREE.Group();
  const initialAngle = -Math.PI / 7;
  equipment.rotation.y = initialAngle;
  scene.add(equipment);

  const resources = new Set();
  const remember = (resource) => { resources.add(resource); return resource; };
  let disposed = false;
  let contextLost = false;
  let renderFrame = 0;
  let resizeObserver;
  const logo = new Image();

  function render() {
    renderFrame = 0;
    if (!disposed && !contextLost) renderer.render(scene, camera);
  }
  function requestRender() {
    if (!disposed && !contextLost && !renderFrame) renderFrame = requestAnimationFrame(render);
  }
  function resize() {
    if (disposed || contextLost) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width < 2 || height < 2) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const halfHeight = Math.max(2.14, 1 / aspect);
    const halfWidth = halfHeight * aspect;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    requestRender();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(renderFrame);
    renderFrame = 0;
    resizeObserver?.disconnect();
    window.removeEventListener('resize', resize);
    canvas.removeEventListener('webglcontextlost', loseContext);
    canvas.removeEventListener('webglcontextrestored', restoreContext);
    logo.onload = null;
    logo.onerror = null;
    for (const resource of resources) resource.dispose?.();
    resources.clear();
    scene.clear();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }
  function loseContext(event) {
    event.preventDefault();
    if (disposed) return;
    contextLost = true;
    cancelAnimationFrame(renderFrame);
    renderFrame = 0;
    container.dispatchEvent(new CustomEvent('totem-scene-error', {
      bubbles: true,
      detail: {message: 'La vista 3D se interrumpió. Puedes seguir viendo las fotografías.'},
    }));
  }
  function restoreContext() {
    if (disposed) return;
    contextLost = false;
    resize();
    container.dispatchEvent(new CustomEvent('totem-scene-ready', {bubbles: true}));
  }

  try {
    const bodyMaterial = remember(new THREE.MeshStandardMaterial({color: 0x202027, metalness: .25, roughness: .58}));
    const trimMaterial = remember(new THREE.MeshStandardMaterial({color: 0x101016, metalness: .18, roughness: .48}));
    const baseMaterial = remember(new THREE.MeshStandardMaterial({color: 0x18181f, metalness: .3, roughness: .64}));
    const backMaterial = remember(new THREE.MeshStandardMaterial({color: 0x292932, metalness: .16, roughness: .7}));

    function roundedBox(width, height, depth, radius, material, x, y, z) {
      const shape = new THREE.Shape();
      const left = -width / 2, right = width / 2, bottom = -height / 2, top = height / 2;
      shape.moveTo(left + radius, bottom);
      shape.lineTo(right - radius, bottom);
      shape.quadraticCurveTo(right, bottom, right, bottom + radius);
      shape.lineTo(right, top - radius);
      shape.quadraticCurveTo(right, top, right - radius, top);
      shape.lineTo(left + radius, top);
      shape.quadraticCurveTo(left, top, left, top - radius);
      shape.lineTo(left, bottom + radius);
      shape.quadraticCurveTo(left, bottom, left + radius, bottom);
      const geometry = remember(new THREE.ExtrudeGeometry(shape, {
        depth, bevelEnabled: true, bevelSegments: 2, steps: 1,
        bevelSize: .008, bevelThickness: .008, curveSegments: 8,
      }));
      geometry.translate(0, 0, -depth / 2);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      equipment.add(mesh);
      return mesh;
    }

    roundedBox(1.42, .12, .76, .05, baseMaterial, 0, .07, 0);
    roundedBox(1.04, .16, .42, .025, trimMaterial, 0, .19, -.015);
    roundedBox(1.02, 3.34, .25, .055, bodyMaterial, 0, 1.93, 0);
    roundedBox(.97, 3.25, .015, .045, trimMaterial, 0, 1.94, .139);
    roundedBox(.83, 1.89, .018, .018, trimMaterial, 0, 2.57, .158);
    roundedBox(.79, 2.85, .012, .025, backMaterial, 0, 1.93, -.139);

    // Screen graphics are illustrative branding, without product specifications.
    const screen = document.createElement('canvas');
    screen.width = 768;
    screen.height = 1792;
    const context = screen.getContext('2d');
    if (!context) throw new Error('No se pudo preparar la pantalla del modelo.');
    const screenTexture = remember(new THREE.CanvasTexture(screen));
    screenTexture.colorSpace = THREE.SRGBColorSpace;
    screenTexture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const screenMaterial = remember(new THREE.MeshBasicMaterial({map: screenTexture, toneMapped: false}));
    const screenMesh = new THREE.Mesh(remember(new THREE.PlaneGeometry(.785, 1.835)), screenMaterial);
    screenMesh.position.set(0, 2.57, .177);
    equipment.add(screenMesh);

    function paintScreen() {
      if (disposed) return;
      const gradient = context.createLinearGradient(0, 0, screen.width * .6, screen.height);
      gradient.addColorStop(0, '#342067');
      gradient.addColorStop(.4, '#7d21bc');
      gradient.addColorStop(.76, '#db278e');
      gradient.addColorStop(1, '#ff802c');
      context.fillStyle = gradient;
      context.fillRect(0, 0, screen.width, screen.height);
      context.strokeStyle = '#ffffff23';
      context.lineWidth = 2;
      for (const radius of [310, 410, 510]) {
        context.beginPath();
        context.arc(700, 300, radius, 0, Math.PI * 2);
        context.stroke();
      }
      if (logo.complete && logo.naturalWidth) context.drawImage(logo, 254, 490, 260, 260);
      context.textAlign = 'center';
      context.fillStyle = '#ffffff';
      context.font = '600 67px Arial, sans-serif';
      context.fillText('ALUNOVA', 384, 855);
      context.font = '30px Arial, sans-serif';
      context.fillStyle = '#ffffffda';
      context.fillText('EXPERIENCIAS INTERACTIVAS', 384, 923);
      context.strokeStyle = '#ffffff8c';
      context.lineWidth = 3;
      for (let index = 0; index < 4; index++) {
        const x = 105 + index * 185;
        context.beginPath();
        context.arc(x, 1435, 40, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = '#ffffffc9';
        context.beginPath();
        context.arc(x, 1435, index % 2 ? 10 : 15, 0, Math.PI * 2);
        context.fill();
      }
      screenTexture.needsUpdate = true;
      requestRender();
    }
    paintScreen();
    logo.onload = paintScreen;
    logo.onerror = () => requestRender();
    logo.src = new URL('../img/logo.png', import.meta.url).href;

    const lowerLabel = document.createElement('canvas');
    lowerLabel.width = 512;
    lowerLabel.height = 128;
    const labelContext = lowerLabel.getContext('2d');
    if (labelContext) {
      labelContext.fillStyle = '#dedee7';
      labelContext.font = '500 65px Arial, sans-serif';
      labelContext.textAlign = 'center';
      labelContext.textBaseline = 'middle';
      labelContext.fillText('ALUNOVA', 256, 67);
      const labelTexture = remember(new THREE.CanvasTexture(lowerLabel));
      labelTexture.colorSpace = THREE.SRGBColorSpace;
      const labelMaterial = remember(new THREE.MeshBasicMaterial({map: labelTexture, transparent: true, toneMapped: false, depthWrite: false}));
      const label = new THREE.Mesh(remember(new THREE.PlaneGeometry(.57, .1425)), labelMaterial);
      label.position.set(0, .78, .163);
      equipment.add(label);
    }

    // Subtle rear vents add depth when turned without suggesting technical specs.
    for (let index = 0; index < 6; index++) {
      const vent = new THREE.Mesh(remember(new THREE.BoxGeometry(.39, .013, .005)), trimMaterial);
      vent.position.set(0, 1.15 + index * .047, -.153);
      equipment.add(vent);
    }
    scene.add(new THREE.HemisphereLight(0xf4edff, 0x34273d, 2.1));
    const key = new THREE.DirectionalLight(0xfff0df, 3.5);
    key.position.set(3, 5, 5);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xb8a2f1, 2.2);
    fill.position.set(-4, 3, 2);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xe4dcff, 3);
    rim.position.set(2, 4, -4);
    scene.add(rim);

    canvas.addEventListener('webglcontextlost', loseContext, false);
    canvas.addEventListener('webglcontextrestored', restoreContext, false);
    container.append(canvas);
    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(container);
    }
    window.addEventListener('resize', resize, {passive: true});
    resize();

    return {
      rotate(deltaDegrees) {
        if (disposed || contextLost || !Number.isFinite(deltaDegrees)) return;
        equipment.rotation.y = (equipment.rotation.y + THREE.MathUtils.degToRad(deltaDegrees)) % (Math.PI * 2);
        requestRender();
      },
      reset() {
        if (disposed || contextLost) return;
        equipment.rotation.y = initialAngle;
        requestRender();
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

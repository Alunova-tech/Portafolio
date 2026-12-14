(() => {
  const cards = Array.from(document.querySelectorAll('.service-card[data-service-id]'));
  const form = document.querySelector('#inquiry-form');
  const itemList = document.querySelector('#inquiry-items');
  const referenceList = document.querySelector('#inquiry-references');
  const serviceDialog = document.querySelector('#service-dialog');
  const inquiryDialog = document.querySelector('#inquiry-dialog');
  if (!cards.length || !form || !itemList || !referenceList ||
      !serviceDialog?.showModal || !inquiryDialog?.showModal) return;
  // Expand a hidden selection before reporting errors in its quantity inputs.
  form.noValidate = true;

  const services = new Map(cards.map((card) => [card.dataset.serviceId, {
    card,
    title: card.querySelector('h3')?.textContent.trim() || card.dataset.serviceId,
    category: card.dataset.category,
    hasQuantity: card.dataset.quantity === 'true',
  }]));
  const filters = ['todos', 'alquilar', 'crear', 'comprar'];
  const allowedReferences = new Set(Array.from(
    document.querySelectorAll('[data-project-request]'),
    (button) => button.dataset.projectRequest,
  ));
  const referenceServices = new Map(Array.from(document.querySelectorAll('[data-project-request]'), (button) => [
    button.dataset.projectRequest,
    (button.dataset.projectServices || 'interaccion').split(',').map((id) => id.trim()).filter((id) => services.has(id)),
  ]));
  const fieldLimits = {
    nombre: 120, email: 180, lugar: 200, notas: 2000, alquiler_uso: 400,
    crear_objetivo: 800, crear_publico: 200, crear_funcionamiento: 1000, crear_contenidos: 800,
    compra_equipos: 400, compra_caracteristicas: 1000, compra_entrega: 400,
  };
  const dateFields = ['fecha_inicio', 'fecha_fin', 'instalacion_fecha'];
  const fieldNames = [...Object.keys(fieldLimits), ...dateFields, 'montaje'];
  const fields = Object.fromEntries(fieldNames.map((name) => [name, form.elements.namedItem(name)]));
  const storageKey = 'alunova-consulta-v1';
  const dialogs = [serviceDialog, inquiryDialog];
  const dialogOpeners = new WeakMap();
  const status = document.querySelector('#inquiry-status');
  const selectionStatus = document.querySelector('#selection-status');
  const preview = document.querySelector('#inquiry-preview');
  const selectionBody = document.querySelector('#inquiry-selection-body');
  const selectionToggle = document.querySelector('#selection-toggle');
  const selectionAction = document.createElement('span');
  selectionToggle?.prepend(selectionAction);
  const selectionSummary = document.createElement('p');
  selectionSummary.className = 'selection-intro';
  selectionSummary.hidden = true;
  selectionBody?.before(selectionSummary);
  const compactSelection = window.matchMedia('(max-width: 599px)');
  const bar = document.querySelector('#inquiry-bar');
  const mobileHeader = window.matchMedia('(max-width: 767px)');
  const hero = document.querySelector('#hero');
  const contact = document.querySelector('#contacto');
  const header = document.querySelector('.mega-header');
  const undoNotice = document.querySelector('#selection-undo');
  const undoMessage = document.querySelector('#selection-undo-message');
  const undoButton = document.querySelector('#selection-undo-button');
  let undoRecord = null;
  let undoTimer = null;
  let selectionExpanded = false;
  const state = {version: 1, items: [], references: [], fields: {}};
  let storageAvailable = true;
  let barUpdateScheduled = false;

  function updateBarVisibility() {
    if (!bar) return;
    const heroVisible = hero && hero.getBoundingClientRect().bottom > (header?.offsetHeight || 0);
    const contactReached = contact && contact.getBoundingClientRect().top < window.innerHeight;
    // The sticky header keeps the inquiry accessible without covering mobile cards.
    const visible = state.items.length > 0 && !mobileHeader.matches && !heroVisible && !contactReached;
    bar.hidden = !visible;
    document.body.classList.toggle('has-inquiry-bar', visible);
    barUpdateScheduled = false;
  }

  function scheduleBarUpdate() {
    if (barUpdateScheduled) return;
    barUpdateScheduled = true;
    requestAnimationFrame(updateBarVisibility);
  }
  window.addEventListener('scroll', scheduleBarUpdate, {passive: true});
  window.addEventListener('resize', scheduleBarUpdate);

  // Mobile keyboards can reduce the visible area without changing 100dvh.
  const viewport = window.visualViewport;
  const inquiryContent = inquiryDialog.querySelector('.inquiry-content');
  let viewportFrame = 0;
  function fitInquiryToScreen() {
    viewportFrame = 0;
    if (!viewport || !inquiryDialog.open || !compactSelection.matches || viewport.scale !== 1) {
      inquiryDialog.style.removeProperty('--visible-height');
      inquiryDialog.style.removeProperty('--visible-top');
      inquiryDialog.removeAttribute('data-short');
      return;
    }
    inquiryDialog.style.setProperty('--visible-height', `${viewport.height}px`);
    inquiryDialog.style.setProperty('--visible-top', `${viewport.offsetTop}px`);
    inquiryDialog.toggleAttribute('data-short', viewport.height < 495);
    const field = document.activeElement;
    if (!inquiryContent?.contains(field) || !field.matches('input, textarea, select')) return;
    const bounds = inquiryContent.getBoundingClientRect();
    const rect = field.getBoundingClientRect();
    if (rect.top < bounds.top + 8) inquiryContent.scrollTop += rect.top - bounds.top - 8;
    else if (rect.bottom > bounds.bottom - 8 && rect.height + 16 <= bounds.height) {
      inquiryContent.scrollTop += rect.bottom - bounds.bottom + 8;
    }
  }
  function queueInquiryResize() {
    if (inquiryDialog.open && !viewportFrame) viewportFrame = requestAnimationFrame(fitInquiryToScreen);
  }
  viewport?.addEventListener('resize', queueInquiryResize);
  viewport?.addEventListener('scroll', queueInquiryResize);
  inquiryDialog.addEventListener('close', fitInquiryToScreen);

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function isDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function normalizeFields(values) {
    const result = {};
    for (const name of Object.keys(fieldLimits)) {
      result[name] = typeof values?.[name] === 'string' ? values[name].slice(0, fieldLimits[name]) : '';
    }
    for (const name of dateFields) {
      result[name] = typeof values?.[name] === 'string' && isDate(values[name]) ? values[name] : '';
    }
    result.montaje = ['por-definir', 'si', 'no'].includes(values?.montaje) ? values.montaje : 'por-definir';
    return result;
  }

  function restoreState() {
    let savedText;
    try {
      savedText = localStorage.getItem(storageKey);
    } catch {
      storageAvailable = false;
      return;
    }
    if (!savedText || savedText.length > 50000) return;
    try {
      const saved = JSON.parse(savedText);
      if (saved?.version !== 1 || !Array.isArray(saved.items)) return;
      for (const item of saved.items.slice(0, 30)) {
        const service = services.get(item?.id);
        if (!service || state.items.some((current) => current.id === item.id)) continue;
        const quantity = service.hasQuantity ? item.quantity : 1;
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) continue;
        state.items.push({id: item.id, quantity});
      }
      if (Array.isArray(saved.references)) {
        state.references = [...new Set(saved.references.filter((value) => (
          typeof value === 'string' && value.length <= 120 && allowedReferences.has(value)
        )))].slice(0, 12);
      }
      state.fields = normalizeFields(saved.fields);
    } catch {
      // Un registro incompleto se reemplaza al guardar la siguiente edición.
    }
  }

  function readFields() {
    state.fields = normalizeFields(Object.fromEntries(fieldNames.map((name) => [name, fields[name]?.value || ''])));
  }

  function persist() {
    if (!storageAvailable) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      storageAvailable = false;
      setStatus('Tu navegador no permitió guardar la consulta. Puedes continuar en esta ventana.');
    }
  }

  function formatDate(value) {
    return value ? value.split('-').reverse().join('/') : '';
  }

  function selectedCategories() {
    return new Set(state.items.map((item) => services.get(item.id).category));
  }

  function needsInstallation() {
    return selectedCategories().has('alquilar') || state.items.some((item) => item.id === 'stands');
  }

  function dateLabels(categories) {
    const only = categories.size === 1 ? [...categories][0] : null;
    const startLabels = {alquilar: 'Primer día de uso', comprar: 'Entrega deseada', crear: 'Fecha requerida'};
    return {
      start: startLabels[only] || 'Inicio o fecha requerida',
      end: only === 'alquilar' ? 'Último día de uso' : 'Fecha de fin',
    };
  }

  function updateAdaptiveFields() {
    const categories = selectedCategories();
    const installation = needsInstallation();
    for (const group of form.querySelectorAll('[data-inquiry-category]')) {
      const active = group.dataset.inquiryCategory === 'montaje' ? installation : categories.has(group.dataset.inquiryCategory);
      group.hidden = !active;
      group.disabled = !active;
    }
    const installationDetails = document.querySelector('#consulta-instalacion-detalles');
    const showInstallationDate = installation && fields.montaje?.value !== 'no';
    if (installationDetails) installationDetails.hidden = !showInstallationDate;
    if (fields.instalacion_fecha) fields.instalacion_fecha.disabled = !showInstallationDate;
    const names = [...categories].map((category) => ({alquilar: 'alquiler', crear: 'diseño y desarrollo', comprar: 'compra de equipos'}[category]));
    const context = document.querySelector('#inquiry-context');
    const message = names.length ? `Detalles para ${names.join(' + ')}.` : 'Elige servicios o cuéntanos tu idea en las notas.';
    if (context && context.textContent !== message) context.textContent = message;
    const labels = dateLabels(categories);
    const startLabel = document.querySelector('#consulta-inicio-etiqueta');
    const endLabel = document.querySelector('#consulta-fin-etiqueta');
    if (startLabel) startLabel.textContent = labels.start;
    if (endLabel) endLabel.textContent = labels.end;
  }

  function buildMessage() {
    const values = state.fields;
    const categories = selectedCategories();
    const lines = ['Hola ALUNOVA, quisiera solicitar una cotización.'];
    function addAnswers(heading, entries) {
      const answers = entries.filter(([, value]) => value?.trim())
        .map(([label, value]) => `${label}: ${value.trim()}`);
      if (!answers.length) return;
      lines.push('');
      if (heading) lines.push(heading);
      lines.push(...answers);
    }
    if (state.items.length) lines.push('', 'Servicios');
    for (const item of state.items) {
      const service = services.get(item.id);
      const quantity = service.hasQuantity ? ` · Cantidad: ${item.quantity}` : '';
      const category = {alquilar: 'Alquiler', crear: 'Diseño y desarrollo', comprar: 'Venta'}[service.category];
      lines.push(`- ${service.title} (${category})${quantity}`);
    }
    if (state.references.length) lines.push('', 'Proyectos de referencia', ...state.references.map((value) => `- ${value}`));
    const labels = dateLabels(categories);
    addAnswers('', [
      ['Nombre', values.nombre],
      ['Correo', values.email],
      [labels.start, formatDate(values.fecha_inicio)],
      [labels.end, formatDate(values.fecha_fin)],
      ['Lugar', values.lugar],
      ['Uso o actividad', categories.has('alquilar') ? values.alquiler_uso : ''],
    ]);
    if (categories.has('crear')) {
      addAnswers('Diseño y desarrollo', [
        ['Objetivo', values.crear_objetivo],
        ['Público', values.crear_publico],
        ['Funcionamiento o espacio esperado', values.crear_funcionamiento],
        ['Materiales disponibles', values.crear_contenidos],
      ]);
    }
    if (categories.has('comprar')) {
      addAnswers('Compra de equipos', [
        ['Equipos solicitados', values.compra_equipos],
        ['Características y uso', values.compra_caracteristicas],
        ['Condiciones de entrega', values.compra_entrega],
      ]);
    }
    if (needsInstallation()) {
      lines.push('');
      if (values.montaje === 'no') lines.push('Solo equipos o servicio, sin montaje.');
      if (values.montaje === 'si') lines.push('Necesito montaje.');
      if (values.montaje !== 'no') {
        if (values.instalacion_fecha) lines.push(`Fecha tentativa de instalación: ${formatDate(values.instalacion_fecha)}`);
        lines.push('Instalación pendiente de coordinación y disponibilidad del equipo.');
      }
    }
    if (values.notas?.trim()) lines.push('', 'Notas', values.notas.trim());
    return lines.join('\n');
  }

  function updatePreview() {
    if (preview) preview.textContent = buildMessage();
  }

  function shouldExpandSelection() {
    return state.items.length <= 1 || dialogOpeners.get(inquiryDialog)?.hasAttribute('data-project-request') ||
      itemList.querySelector('input:invalid') !== null || selectionBody?.contains(document.activeElement);
  }

  function updateSelectionLayout() {
    if (!selectionBody || !selectionToggle) return;
    const canCollapse = compactSelection.matches && state.items.length > 0;
    const expanded = !canCollapse || selectionExpanded;
    selectionBody.hidden = !expanded;
    selectionSummary.hidden = expanded;
    if (!expanded) {
      const summary = state.items.slice(0, 2).map(({id, quantity}) => {
        const service = services.get(id);
        return service.hasQuantity ? `${quantity} × ${service.title}` : service.title;
      });
      if (state.items.length > 2) summary.push(`+${state.items.length - 2} más`);
      if (state.references.length) summary.push(state.references.length === 1
        ? '1 referencia' : `${state.references.length} referencias`);
      selectionSummary.textContent = summary.join(' · ');
    }
    selectionToggle.hidden = !canCollapse;
    selectionAction.textContent = expanded ? 'Listo' : 'Editar';
    selectionToggle.setAttribute('aria-expanded', String(expanded));
    selectionToggle.setAttribute('aria-label', expanded ? 'Listo, ocultar selección' : 'Editar servicios seleccionados');
  }

  selectionToggle?.addEventListener('click', () => {
    if (selectionExpanded) {
      const invalid = itemList.querySelector('input:invalid');
      if (invalid) {
        invalid.reportValidity();
        return;
      }
    }
    selectionExpanded = !selectionExpanded;
    updateSelectionLayout();
  });
  compactSelection.addEventListener('change', () => {
    selectionExpanded = shouldExpandSelection();
    updateSelectionLayout();
    if (serviceDialog.open) updateButtons();
    queueInquiryResize();
  });

  function createIcon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(ns, 'svg');
    icon.setAttribute('class', 'alunova-icon');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('focusable', 'false');
    const shape = document.createElementNS(ns, 'use');
    shape.setAttribute('href', `img/icons/alunova.svg#${name}`);
    icon.append(shape);
    return icon;
  }

  function createQuantityStepper(item, onCard) {
    const service = services.get(item.id);
    const stepper = document.createElement('div');
    stepper.className = onCard ? 'service-quantity' : 'quantity-stepper';
    stepper.setAttribute('role', 'group');
    stepper.setAttribute('aria-label', `Cantidad de ${service.title}`);
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '1';
    input.max = '999';
    input.step = '1';
    input.required = true;
    input.inputMode = 'numeric';
    input.value = String(item.quantity);
    input.dataset.quantityService = item.id;
    input.setAttribute('aria-label', `Cantidad de ${service.title}`);

    function stepButton(direction, icon, action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.quantityStep = String(direction);
      button.setAttribute('aria-label', `${action} de ${service.title}`);
      button.append(createIcon(icon));
      return button;
    }
    const decrease = stepButton(-1, 'minus', 'Reducir cantidad');
    const increase = stepButton(1, 'plus', 'Aumentar cantidad');
    stepper.append(decrease, input, increase);
    updateQuantityControls(input);
    input.addEventListener('input', () => {
      if (!updateQuantityControls(input)) return;
      item.quantity = input.valueAsNumber;
      const other = onCard
        ? itemList.querySelector(`[data-quantity-service="${item.id}"]`)
        : service.card.querySelector('[data-quantity-service]');
      if (other) {
        other.value = String(item.quantity);
        updateQuantityControls(other);
      }
      updateSelectionLayout();
      updatePreview();
      persist();
    });
    if (onCard) {
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') input.reportValidity();
      });
      input.addEventListener('blur', () => {
        if (!input.validity.valid && selectionStatus) {
          selectionStatus.textContent = `Cantidad no válida para ${service.title}. Se conserva ${item.quantity}.`;
        }
        input.value = String(item.quantity);
        updateQuantityControls(input);
      });
    }
    stepper.addEventListener('click', (event) => {
      const button = event.target.closest('[data-quantity-step]');
      if (!button || button.disabled || !updateQuantityControls(input)) return;
      if (onCard && button === decrease && item.quantity === 1) {
        changeService(item.id);
        service.card.querySelector('[data-add-service]')?.focus({preventScroll: true});
        return;
      }
      input.value = String(item.quantity + Number(button.dataset.quantityStep));
      input.dispatchEvent(new Event('input', {bubbles: true}));
      if (button.disabled) (button === increase ? decrease : increase).focus({preventScroll: true});
      if (onCard && selectionStatus) selectionStatus.textContent = `${service.title}, cantidad ${item.quantity}.`;
    });
    return stepper;
  }

  function updateButtons() {
    document.querySelectorAll('[data-add-service]').forEach((button) => {
      const item = state.items.find((entry) => entry.id === button.dataset.addService);
      const selected = Boolean(item);
      const service = services.get(button.dataset.addService);
      button.setAttribute('aria-pressed', String(selected));
      const isCardAction = Boolean(button.closest('.service-card'));
      if (isCardAction && service) {
        service.card.classList.toggle('is-selected', selected);
        if (service.hasQuantity) {
          const stepper = service.card.querySelector('.service-quantity');
          button.hidden = selected;
          if (selected && !stepper) button.after(createQuantityStepper(item, true));
          if (!selected) stepper?.remove();
        }
      }
      const label = selected ? 'Quitar' : (isCardAction || compactSelection.matches) ? 'Añadir' : 'Añadir a mi consulta';
      if (isCardAction) button.textContent = label;
      else button.replaceChildren(createIcon(selected ? 'minus' : 'plus'), label);
      if (service) button.setAttribute('aria-label', `${selected ? 'Quitar' : 'Añadir'} ${service.title} ${selected ? 'de' : 'a'} mi consulta`);
    });
    document.querySelectorAll('[data-inquiry-count]').forEach((counter) => {
      counter.textContent = String(state.items.length);
      const headerAction = counter.closest('.header-contact[data-open-inquiry]');
      if (headerAction) {
        const actionLabel = headerAction.querySelector('[data-inquiry-label]');
        if (actionLabel) actionLabel.textContent = state.items.length ? 'Mi consulta' : 'Hablemos';
        counter.hidden = state.items.length === 0;
        headerAction.setAttribute('aria-label', state.items.length
          ? `Mi consulta, ${state.items.length} ${state.items.length === 1 ? 'servicio' : 'servicios'}`
          : 'Hablemos, preparar una consulta');
      }
    });
    const summary = document.querySelector('#inquiry-bar-summary');
    if (summary) {
      const count = state.items.length;
      summary.textContent = count ? `${count} ${count === 1 ? 'servicio' : 'servicios'} en tu consulta` : 'Elige los servicios que necesitas';
    }
    updateBarVisibility();
  }

  function renderItems() {
    const items = state.items.map((item) => {
      const service = services.get(item.id);
      const row = document.createElement('li');
      row.className = 'inquiry-item';
      const source = service.card.querySelector('img.service-media');
      if (source) {
        const image = document.createElement('img');
        image.className = 'inquiry-item-image';
        image.src = source.src;
        image.alt = '';
        image.width = 48;
        image.height = 48;
        row.append(image);
      }
      const info = document.createElement('div');
      info.className = 'inquiry-item-info';
      const title = document.createElement('strong');
      title.className = 'inquiry-item-title';
      title.textContent = service.title;
      const category = document.createElement('span');
      category.className = 'inquiry-item-category';
      category.textContent = {alquilar: 'Alquiler', crear: 'Diseño y desarrollo', comprar: 'Venta'}[service.category];
      info.append(title, category);
      row.append(info);
      if (service.hasQuantity) {
        const quantity = document.createElement('div');
        quantity.className = 'inquiry-quantity';
        const text = document.createElement('span');
        text.textContent = 'Cantidad';
        quantity.append(text, createQuantityStepper(item, false));
        row.append(quantity);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'inquiry-remove';
      remove.dataset.removeService = item.id;
      remove.append(createIcon('close'));
      remove.setAttribute('aria-label', `Quitar ${service.title} de la consulta`);
      row.append(remove);
      return row;
    });
    itemList.replaceChildren(...items);
    const empty = document.querySelector('#inquiry-empty');
    if (empty) empty.hidden = state.items.length > 0;
    const references = state.references.map((value) => {
      const row = document.createElement('li');
      row.className = 'inquiry-reference';
      const title = document.createElement('span');
      title.textContent = value;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'inquiry-remove';
      remove.dataset.removeReference = value;
      remove.append(createIcon('close'));
      remove.setAttribute('aria-label', `Quitar referencia ${value}`);
      row.append(title, remove);
      return row;
    });
    referenceList.replaceChildren(...references);
    referenceList.hidden = !references.length;
    updateButtons();
    updateAdaptiveFields();
    validateFields();
    updatePreview();
    updateSelectionLayout();
  }

  function changeService(id, forceAdd = false) {
    if (!services.has(id)) return;
    const index = state.items.findIndex((item) => item.id === id);
    const selected = index !== -1;
    let removed = null;
    if (selected && !forceAdd) {
      removed = {type: 'service', item: {...state.items[index]}, index, references: [...state.references]};
      state.items.splice(index, 1);
      state.references = state.references.filter((reference) => (
        !referenceServices.get(reference)?.includes(id) || referenceServices.get(reference).some((relatedId) => state.items.some((item) => item.id === relatedId))
      ));
      removed.references = removed.references.map((reference, position) => ({reference, position})).filter(({reference}) => !state.references.includes(reference));
    } else if (!selected) {
      if (undoRecord?.type === 'service' && undoRecord.item.id === id) clearUndo();
      state.items.push({id, quantity: 1});
    }
    renderItems();
    persist();
    if (removed) showUndo(removed, `Servicio retirado · ${services.get(id).title}`);
    document.dispatchEvent(new CustomEvent('servicechanged', {detail: {id, selected: !selected || forceAdd}}));
    if (selectionStatus) {
      const action = selected && !forceAdd ? 'quitado de' : 'añadido a';
      selectionStatus.textContent = `${services.get(id).title}, ${action} tu consulta.`;
    }
  }

  function mountUndo() {
    if (!undoNotice || !undoRecord) return;
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
    const container = dialog?.querySelector('.inquiry-selection') || dialog || document.body;
    if (undoNotice.parentElement !== container) container.append(undoNotice);
  }

  function clearUndo() {
    clearTimeout(undoTimer);
    undoTimer = null;
    undoRecord = null;
    if (undoNotice) undoNotice.hidden = true;
  }

  function scheduleUndoExpiry() {
    clearTimeout(undoTimer);
    if (!undoRecord || undoNotice?.matches(':focus-within, :hover')) return;
    undoTimer = setTimeout(clearUndo, 10000);
  }

  function showUndo(record, message) {
    if (!undoNotice || !undoMessage || !undoButton) return;
    clearTimeout(undoTimer);
    undoRecord = record;
    undoMessage.textContent = message;
    undoNotice.hidden = false;
    mountUndo();
    scheduleUndoExpiry();
  }

  undoNotice?.addEventListener('pointerenter', () => clearTimeout(undoTimer));
  undoNotice?.addEventListener('pointerleave', scheduleUndoExpiry);
  undoNotice?.addEventListener('focusin', () => clearTimeout(undoTimer));
  undoNotice?.addEventListener('focusout', () => requestAnimationFrame(scheduleUndoExpiry));
  undoButton?.addEventListener('click', () => {
    const record = undoRecord;
    if (!record) return;
    if (record.type === 'service' && !state.items.some((item) => item.id === record.item.id)) {
      state.items.splice(Math.min(record.index, state.items.length), 0, record.item);
      for (const {reference, position} of record.references) {
        if (!state.references.includes(reference)) state.references.splice(Math.min(position, state.references.length), 0, reference);
      }
    } else if (record.type === 'reference' && !state.references.includes(record.reference)) {
      state.references.splice(Math.min(record.index, state.references.length), 0, record.reference);
    }
    clearUndo();
    selectionExpanded = true;
    renderItems();
    persist();
    if (selectionStatus) selectionStatus.textContent = 'Selección recuperada.';
    const target = record.type === 'service' ? itemList.querySelector(`[data-remove-service="${record.item.id}"]`) : referenceList.querySelectorAll('[data-remove-reference]')[record.index];
    const heading = document.querySelector('#selection-title');
    heading?.setAttribute('tabindex', '-1');
    const card = services.get(record.item?.id)?.card;
    const candidates = inquiryDialog.open ? [target, heading] : serviceDialog.open ? [document.querySelector('#service-dialog-add')] : [
      card?.querySelector('.service-quantity button:enabled'),
      card?.querySelector('[data-add-service]'),
      document.querySelector('.header-contact[data-open-inquiry]'),
    ];
    const focusTarget = candidates.find((element) => element?.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
    focusTarget?.focus({preventScroll: true});
  });

  function applyFilter(filter) {
    if (!filters.includes(filter)) return;
    let visible = 0;
    for (const service of services.values()) {
      service.card.hidden = filter !== 'todos' && service.category !== filter;
      if (!service.card.hidden) visible++;
    }
    document.querySelectorAll('[data-filter]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    });
    const results = document.querySelector('#service-results');
    const labels = {todos: 'en total', alquilar: 'de alquiler', crear: 'de diseño y desarrollo', comprar: 'de venta'};
    if (results) results.textContent = `${visible} ${visible === 1 ? 'servicio' : 'servicios'} ${labels[filter]}`;
    document.querySelector('.service-grid')?.dispatchEvent(new CustomEvent('servicesfiltered'));
  }

  function filterFromHash() {
    const service = services.get(window.location.hash.slice(1));
    if (!service) return;
    applyFilter(service.category);
    service.card.scrollIntoView({block: 'start'});
  }

  function updateDialogState() {
    document.body.classList.toggle('dialog-open', dialogs.some((dialog) => dialog.open));
    mountUndo();
  }

  function openDialog(dialog, opener) {
    if (dialog.open) return;
    const sourceDialog = opener?.closest('dialog');
    dialogOpeners.set(dialog, sourceDialog ? dialogOpeners.get(sourceDialog) : opener);
    for (const current of dialogs) {
      if (current !== dialog && current.open) current.close();
    }
    dialog.showModal();
    dialog.scrollTop = 0;
    const content = dialog.querySelector('.inquiry-content, .service-dialog-content');
    if (content) content.scrollTop = 0;
    if (dialog === inquiryDialog) {
      selectionExpanded = shouldExpandSelection();
      updateSelectionLayout();
      fitInquiryToScreen();
    }
    updateDialogState();
  }

  function openServiceDetails(id, opener) {
    const service = services.get(id);
    const title = document.querySelector('#service-dialog-title');
    const image = document.querySelector('#service-dialog-image');
    const body = document.querySelector('#service-dialog-body');
    const add = document.querySelector('#service-dialog-add');
    if (!service || !title || !body || !add) return;
    title.textContent = service.title;
    const source = service.card.querySelector('img.service-media');
    if (image) {
      image.hidden = !source;
      if (source) {
        image.src = source.src;
        image.alt = source.alt;
      }
    }
    const template = service.card.querySelector('template.service-details');
    body.replaceChildren();
    if (template) {
      body.append(template.content.cloneNode(true));
    } else {
      const description = document.createElement('p');
      description.textContent = service.card.querySelector('.service-description')?.textContent || '';
      body.append(description);
    }
    add.dataset.addService = id;
    updateButtons();
    serviceDialog.dispatchEvent(new CustomEvent('serviceopen', {detail: {id}}));
    openDialog(serviceDialog, opener);
  }

  function validateFields() {
    const start = fields.fecha_inicio?.value;
    const end = fields.fecha_fin?.value;
    if (fields.fecha_fin) fields.fecha_fin.min = start || '';
    fields.fecha_fin?.setCustomValidity(start && end && end < start ? 'La fecha de fin debe ser igual o posterior a la fecha de inicio.' : '');
    const installation = fields.instalacion_fecha;
    if (installation) {
      const lastDay = selectedCategories().has('alquilar') && !installation.disabled ? end : '';
      installation.max = lastDay || '';
      installation.setCustomValidity(lastDay && installation.value > lastDay
        ? 'La instalación debe ser el último día de uso o antes.' : '');
    }
    fields.nombre?.setCustomValidity(fields.nombre.value.trim() ? '' : 'Escribe tu nombre para preparar la consulta.');
  }

  function validateInquiry() {
    validateFields();
    for (const input of itemList.querySelectorAll('input[type="number"]')) {
      if (!input.validity.valid) {
        selectionExpanded = true;
        updateSelectionLayout();
      }
      if (!input.reportValidity()) return false;
    }
    if (!form.reportValidity()) return false;
    readFields();
    updatePreview();
    persist();
    return true;
  }

  function focusAfterRemoval(list, index) {
    const neighbor = list.children[Math.min(index, list.children.length - 1)];
    const heading = document.querySelector('#selection-title');
    const target = neighbor?.querySelector('[data-remove-service], [data-remove-reference]') || heading;
    if (target === heading) heading?.setAttribute('tabindex', '-1');
    target?.focus({preventScroll: true});
  }

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const target = event.target.closest('[data-filter], [data-filter-link], [data-service-details], [data-add-service], [data-open-inquiry], [data-project-request], [data-close-dialog], [data-browse-services], [data-service-case-link]');
    if (!target) return;
    if (target.hasAttribute('data-service-case-link')) {
      dialogOpeners.delete(serviceDialog);
      target.closest('dialog')?.close();
      updateDialogState();
      return;
    }
    if (target.hasAttribute('data-filter-link')) {
      applyFilter(target.dataset.filterLink);
      return;
    }
    event.preventDefault();
    if (target.hasAttribute('data-filter')) {
      const grid = document.querySelector('#service-grid');
      const rail = target.closest('.service-filters');
      const returnToStart = mobileHeader.matches && grid && rail &&
        grid.getBoundingClientRect().top < rail.getBoundingClientRect().bottom;
      applyFilter(target.dataset.filter);
      if (returnToStart) grid.scrollIntoView({block: 'start', behavior: 'instant'});
    } else if (target.hasAttribute('data-service-details')) {
      openServiceDetails(target.dataset.serviceDetails, target);
    } else if (target.hasAttribute('data-add-service')) {
      changeService(target.dataset.addService);
      if (target.hidden) target.closest('.service-card')?.querySelector('[data-quantity-step="1"]')?.focus({preventScroll: true});
    } else if (target.hasAttribute('data-project-request')) {
      const reference = target.dataset.projectRequest;
      const related = referenceServices.get(reference) || ['interaccion'];
      for (const id of related) changeService(id, true);
      if (allowedReferences.has(reference) && !state.references.includes(reference) && state.references.length < 12) {
        state.references.push(reference);
        renderItems();
        persist();
      }
      openDialog(inquiryDialog, target);
    } else if (target.hasAttribute('data-open-inquiry')) {
      if (!storageAvailable) setStatus('Tu navegador no permitió guardar la consulta. Puedes continuar en esta ventana.');
      openDialog(inquiryDialog, target);
    } else if (target.hasAttribute('data-close-dialog')) {
      target.closest('dialog')?.close();
      updateDialogState();
    } else if (target.hasAttribute('data-browse-services')) {
      const project = dialogOpeners.get(inquiryDialog)?.dataset.projectRequest;
      const firstRelated = referenceServices.get(project)?.[0];
      if (firstRelated) applyFilter(services.get(firstRelated).category);
      dialogOpeners.delete(inquiryDialog);
      inquiryDialog.close();
      updateDialogState();
      window.location.hash = 'servicios';
      document.querySelector('#servicios')?.scrollIntoView({block: 'start'});
      document.querySelector('[data-filter][aria-pressed="true"]')?.focus({preventScroll: true});
    }
  });

  function updateQuantityControls(input) {
    const quantity = input.valueAsNumber;
    const valid = Number.isInteger(quantity) && quantity >= 1 && quantity <= 999;
    input.setCustomValidity(valid ? '' : 'Introduce una cantidad entera entre 1 y 999.');
    const stepper = input.parentElement;
    const onCard = stepper.classList.contains('service-quantity');
    const decrease = stepper.querySelector('[data-quantity-step="-1"]');
    decrease.disabled = !valid || (!onCard && quantity === 1);
    stepper.querySelector('[data-quantity-step="1"]').disabled = !valid || quantity === 999;
    if (onCard) {
      const title = services.get(input.dataset.quantityService).title;
      decrease.setAttribute('aria-label', quantity === 1 ? `Quitar ${title} de mi consulta` : `Reducir cantidad de ${title}`);
    }
    return valid;
  }

  itemList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-service]');
    if (!button) return;
    const index = Array.from(itemList.children).indexOf(button.closest('li'));
    changeService(button.dataset.removeService);
    focusAfterRemoval(itemList, index);
  });

  referenceList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-reference]');
    if (!button) return;
    const index = Array.from(referenceList.children).indexOf(button.closest('li'));
    const reference = button.dataset.removeReference;
    state.references = state.references.filter((value) => value !== reference);
    renderItems();
    persist();
    showUndo({type: 'reference', reference, index}, 'Referencia retirada de tu consulta.');
    focusAfterRemoval(referenceList, index);
  });

  for (const dialog of dialogs) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      updateDialogState();
      if (dialogs.some((current) => current.open)) return;
      const opener = dialogOpeners.get(dialog);
      if (opener?.isConnected && opener.getClientRects().length && getComputedStyle(opener).visibility !== 'hidden') opener.focus({preventScroll: true});
    });
  }

  function handleFieldChange(event) {
    // Quantity controls update both views and save their own changes.
    if (event.target.matches('[data-quantity-service]')) return;
    readFields();
    updateAdaptiveFields();
    validateFields();
    updatePreview();
    persist();
  }
  form.addEventListener('input', handleFieldChange);
  form.addEventListener('change', handleFieldChange);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateInquiry()) return;
    setStatus('Revisa tu solicitud en WhatsApp y envíala cuando esté lista.');
    window.location.href = `https://wa.me/59179532669?text=${encodeURIComponent(buildMessage())}`;
  });
  document.querySelector('#inquiry-email')?.addEventListener('click', (event) => {
    event.preventDefault();
    if (!validateInquiry()) return;
    setStatus('Revisa el borrador en tu aplicación de correo y envíalo desde allí.');
    window.location.href = `mailto:alunova.ventas@outlook.com?subject=${encodeURIComponent('Solicitud de cotización · ALUNOVA')}&body=${encodeURIComponent(buildMessage())}`;
  });
  window.addEventListener('hashchange', filterFromHash);

  restoreState();
  for (const name of fieldNames) {
    if (fields[name] && state.fields[name] !== undefined) fields[name].value = state.fields[name];
  }
  for (const name of Object.keys(fieldLimits)) {
    if (fields[name]) fields[name].maxLength = fieldLimits[name];
  }
  readFields();
  renderItems();
  applyFilter(document.querySelector('[data-filter][aria-pressed="true"]')?.dataset.filter || 'alquilar');
  filterFromHash();
  updateBarVisibility();
})();

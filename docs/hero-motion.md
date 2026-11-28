# Animaciones del hero de ALUNOVA

Se incluye **Animate.css 4.1.1** descargado y servido desde este repositorio.
No se necesita una conexión a un CDN para reproducir los movimientos.

- Archivo: `css/vendor/animate.min.css`.
- Licencia MIT original: `css/vendor/animate.LICENSE` (Daniel Eden, 2020).
- Fuente: <https://github.com/animate-css/animate.css/tree/v4.1.1>.
- CSS descargado: <https://raw.githubusercontent.com/animate-css/animate.css/v4.1.1/animate.min.css>.
- Documentación oficial: <https://animate.style/>.

`js/hero-motion.js` aplica `fadeInUp` a las líneas del título, las acciones y los
accesos a servicios; aplica `fadeIn` al conjunto de equipos. Las entradas se
ejecutan una sola vez, con intervalos breves. El contenido es visible y utilizable
sin JavaScript, con una imagen que no carga o con movimiento reducido activado.

La clase `is-motion-active` de `#hero` permite pausar las animaciones decorativas
del CSS cuando el hero sale de la vista, se oculta la pestaña o el usuario prefiere
movimiento reducido. Al volver desde la caché del navegador no se repite la
entrada. El foco del teclado cancela la animación del control que se está usando.

No se ejecutaron pruebas automáticas ni de navegación, según lo solicitado.

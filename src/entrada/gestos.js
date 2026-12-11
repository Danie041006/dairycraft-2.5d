import { Emisor } from '../sed/emisor.js';
import { ReconocerGestos } from './reconocerGestos.js';
import './gestos.css';

const MODELOS = new URL(`${import.meta.env.BASE_URL}modelos/manos/`, document.baseURI).href;
const PREFERENCIA = 'dairycraft.gestos';
const FUERA_DEL_CANVAS = { x: -1, y: -1 };
const INTERVALO_BUSQUEDA = 1000 / 12;
const INTERVALO_RESPALDO = 1000 / 30;
const PRIORIDAD_CLASICA = 300;
const EDAD_NORMAL = 180;
const EDAD_MAXIMA = 500;
const AVISO_ATRASO = 'Gestos · el equipo tarda en procesar la cámara.';
const AVISO_PRIMERA_MANO = 'Mueve la mano con el índice levantado. Junta pulgar e índice para pulsar. Esc apaga.';
const HUESOS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]
];
const NOMBRES_POSE = {
  apuntar: 'índice', pinza: 'pinza', pausa: 'puño', cupo: 'pulgar',
  camara: 'palma', barrido: '2 dedos', buscando: 'buscando…'
};

const detenerPistas = (stream) => stream?.getTracks().forEach((pista) => pista.stop());
const cambiarTexto = (elemento, texto) => {
  if (elemento.textContent !== texto) elemento.textContent = texto;
};

class EntradaGestual {
  constructor(juego) {
    this.juego = juego;
    this.emisor = new Emisor();
    this.reconocedor = new ReconocerGestos();
    this.estado = 'apagado';
    this.generacion = 0;
    this.listo = false;
    this.flujoDirecto = false;
    this.flujoSuspendido = false;
    this.mouseHasta = 0;
    this.punterosActivos = new Set();
    this.cuadroEnCurso = null;
    this.practicaVisible = false;
    this.practicaTimer = null;
    this.primeraMano = false;
    this.coordenadas = null;
    this.presionado = false;
    this.abort = new AbortController();
    this.preferido = new URLSearchParams(location.search).get('gestos') === '1';
    try {
      this.preferido ||= localStorage.getItem(PREFERENCIA) === 'sí';
    } catch {
      // La preferencia no es necesaria para activar la cámara.
    }
    this.crearInterfaz();
    this.conectarEventos();
  }

  crearInterfaz() {
    this.cursor = document.createElement('div');
    this.cursor.className = 'gestos-cursor';
    this.cursor.hidden = true;
    this.cursor.setAttribute('aria-hidden', 'true');
    this.progreso = document.createElement('span');
    this.progreso.className = 'gestos-progreso';
    this.cursor.append(this.progreso);
    this.aviso = document.createElement('div');
    this.aviso.className = 'gestos-aviso';
    this.aviso.setAttribute('role', 'status');
    this.retro = document.createElement('div');
    this.retro.className = 'gestos-retro';
    this.retro.setAttribute('aria-hidden', 'true');
    this.retro.innerHTML = '<canvas width="112" height="84"></canvas>'
      + '<div><b>sin mano</b><i>PINZA = CLIC</i></div>';
    this.practica = document.createElement('div');
    this.practica.className = 'gestos-practica';
    this.practica.innerHTML = '<svg class="gestos-practica-icono" viewBox="0 0 88 66" aria-hidden="true">'
      + '<path d="M20 58 C28 44 36 33 43 22" />'
      + '<path class="indice" d="M68 58 C60 44 52 33 45 22" />'
      + '<circle class="contacto" cx="44" cy="21" r="5" />'
      + '<circle class="aro" cx="44" cy="21" r="14" />'
      + '</svg>'
      + '<span>Haz una pinza</span>'
      + '<b>pulgar + índice</b>'
      + '<i>Apunta a un botón, junta las yemas y suelta.</i>';
    document.body.append(this.cursor, this.aviso, this.retro, this.practica);
    this.esqueleto = this.retro.querySelector('canvas').getContext('2d');
    this.retroPose = this.retro.querySelector('b');
    this.retroPista = this.retro.querySelector('i');
  }

  conectarEventos() {
    const signal = this.abort.signal;
    window.addEventListener('keydown', (event) => this.tecla(event), { capture: true, signal });
    for (const evento of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
      window.addEventListener(evento, (event) => {
        if (evento === 'pointerdown') this.punterosActivos.add(event.pointerId);
        else if (!event.buttons || evento === 'pointercancel') this.punterosActivos.delete(event.pointerId);
        this.cederControl();
      }, { capture: true, signal });
    }
    window.addEventListener('wheel', () => this.cederControl(), { capture: true, passive: true, signal });
    window.addEventListener('blur', () => {
      this.punterosActivos.clear();
      this.programarReanudacion();
    }, { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.intento) this.detener();
    }, { signal });
    window.addEventListener('pagehide', () => {
      this.cerrarWorker();
      this.detener();
    }, { signal });
    this.juego.events.once('destroy', () => {
      this.cerrarWorker();
      this.detener();
      this.abort.abort();
      this.cursor.remove();
      this.aviso.remove();
      this.retro.remove();
      this.practica.remove();
    });
  }

  cederControl() {
    if (this.estado !== 'activo') return;
    const ahora = performance.now();
    if (ahora >= this.mouseHasta) {
      this.ocultarPractica();
      this.limpiarPuntero();
      this.reconocedor.limpiarSeguimiento();
      this.dibujarRetro(null);
    }
    this.mouseHasta = ahora + PRIORIDAD_CLASICA;
    if (this.flujoDirecto && !this.flujoSuspendido) {
      this.flujoSuspendido = true;
      this.worker.postMessage({ tipo: 'suspender', sesion: this.intento, suspendido: true });
    }
    this.programarReanudacion();
  }

  programarReanudacion() {
    if (!this.flujoSuspendido) return;
    clearTimeout(this.reanudarEn);
    this.reanudarEn = setTimeout(() => {
      if (this.punterosActivos.size || !this.flujoDirecto) return;
      this.flujoSuspendido = false;
      this.worker.postMessage({ tipo: 'suspender', sesion: this.intento, suspendido: false });
    }, Math.max(0, this.mouseHasta - performance.now()));
  }

  tecla(event) {
    const tecla = event.key.toLowerCase();
    if (tecla === 'g' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (!event.repeat) this.alternar();
    } else if (tecla === 'escape' && this.intento) {
      event.stopImmediatePropagation();
      if (!event.repeat) this.alternar();
    } else {
      this.cederControl();
    }
  }

  alternar() {
    if (!this.intento) return this.iniciar();
    this.guardarPreferencia(false);
    this.detener();
    this.notificar('Cámara apagada', 2200);
  }

  async iniciar() {
    const intento = ++this.generacion;
    this.intento = intento;
    this.cambiarEstado('cargando');
    this.notificar('Gestos · Permite el acceso a la cámara.', 0);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('contexto');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 320 }, height: { ideal: 240 },
          frameRate: { ideal: 30, max: 30 }, facingMode: 'user'
        }
      });
      if (this.intento !== intento) {
        detenerPistas(stream);
        return;
      }
      this.stream = stream;
      const pista = stream.getVideoTracks()[0];
      pista.addEventListener('ended', () => {
        if (this.intento === intento) this.detener('Se desconectó la cámara. Pulsa G para intentar de nuevo.');
      }, { once: true });
      pista.addEventListener('mute', () => {
        if (this.intento !== intento) return;
        this.limpiarPuntero();
        this.reconocedor.limpiarSeguimiento();
      });
      this.notificar('Gestos · Cargando el detector de manos…', 0);
      if (!this.listo) await this.prepararWorker();
      if (this.intento !== intento) return;
      this.ultimoVideo = -1;
      this.ultimoEnvio = -Infinity;
      this.ultimaMano = -Infinity;
      this.costeCuadro = 0;
      this.ultimaRetro = 0;
      if (!this.iniciarFlujo(pista, intento)) await this.prepararVideo();
      if (this.intento !== intento) return;
      this.guardarPreferencia(true);
      this.cambiarEstado('activo');
      this.primeraMano = false;
      this.notificar('Gestos activos. Acerca la mano a la cámara…', 0);
      this.mostrarPractica();
      if (this.video) this.programarMuestra(this.video);
    } catch (error) {
      if (this.intento !== intento) return;
      console.warn('Gestos:', error);
      const mensaje = error.message === 'contexto' ? 'Abre el juego en HTTPS o localhost para usar la cámara.'
        : error.name === 'NotAllowedError' ? 'Permiso de cámara denegado. El juego sigue con sus controles clásicos.'
          : ['NotFoundError', 'NotReadableError'].includes(error.name) ? 'No hay una cámara disponible para gestos.'
            : 'No se pudo iniciar el detector de manos. Pulsa G para reintentar.';
      this.detener(mensaje);
    }
  }

  iniciarFlujo(pista, sesion) {
    if (typeof MediaStreamTrackProcessor !== 'function') return false;
    try {
      const { readable: cuadros } = new MediaStreamTrackProcessor({ track: pista, maxBufferSize: 1 });
      this.worker.postMessage({ tipo: 'flujo', cuadros, sesion, origen: performance.timeOrigin }, [cuadros]);
      this.flujoDirecto = true;
      return true;
    } catch (error) {
      console.warn('Captura directa de gestos no disponible; se usa el video compatible.', error);
      return false;
    }
  }

  async prepararVideo() {
    this.transferirVideo = typeof VideoFrame === 'function' && typeof OffscreenCanvas === 'function';
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.srcObject = this.stream;
    await this.video.play();
  }

  async recuperarVideo(sesion) {
    this.flujoDirecto = false;
    this.flujoSuspendido = false;
    clearTimeout(this.reanudarEn);
    try {
      await this.prepararVideo();
      if (this.intento === sesion) this.programarMuestra(this.video);
    } catch (error) {
      if (this.intento !== sesion) return;
      console.warn('Video de gestos:', error);
      this.detener('No se pudo leer la cámara para gestos. Pulsa G para reintentar.');
    }
  }

  prepararWorker() {
    this.cerrarWorker();
    const worker = new Worker(new URL('./gestos.worker.js', import.meta.url), { type: 'module' });
    this.worker = worker;
    worker.onmessage = ({ data }) => {
      if (this.worker === worker) this.recibir(data);
    };
    worker.onerror = (event) => {
      if (this.worker !== worker) return;
      console.warn('Gestos worker:', event.message, event.filename, event.lineno);
      this.cerrarWorker();
      this.detener('El detector de gestos no pudo arrancar. Pulsa G para reintentar.');
    };
    worker.postMessage({ tipo: 'iniciar', modelos: MODELOS });
    return new Promise((resolve, reject) => {
      this.esperaWorker = { resolve, reject };
      this.tiempoWorker = setTimeout(() => {
        this.esperaWorker = null;
        reject(new Error('tiempo'));
      }, 90000);
    });
  }

  cerrarWorker() {
    clearTimeout(this.tiempoWorker);
    this.esperaWorker?.reject(new Error('detenido'));
    this.esperaWorker = null;
    this.worker?.terminate();
    this.worker = null;
    this.listo = false;
    this.liberarCuadro();
  }

  recibir(mensaje) {
    if (mensaje.tipo === 'progreso') {
      const pasos = {
        wasm: 'preparando el detector',
        modelo: 'cargando el modelo de manos'
      };
      this.notificar(`Gestos · ${pasos[mensaje.paso]}…`, 0);
      return;
    }
    if (mensaje.tipo === 'listo') {
      clearTimeout(this.tiempoWorker);
      this.listo = true;
      this.esperaWorker?.resolve();
      this.esperaWorker = null;
      return;
    }
    if (mensaje.tipo === 'error') {
      if (mensaje.sesion != null && mensaje.sesion !== this.intento) return;
      console.warn('Gestos worker:', mensaje.mensaje);
      clearTimeout(this.tiempoWorker);
      if (this.esperaWorker) {
        this.esperaWorker.reject(new Error(mensaje.mensaje));
        this.esperaWorker = null;
      } else {
        this.cerrarWorker();
        if (this.intento) this.detener('Se interrumpió el seguimiento. Pulsa G para volver a activarlo.');
      }
      return;
    }
    if (mensaje.tipo === 'finFlujo' && mensaje.sesion === this.intento && this.flujoDirecto) {
      this.recuperarVideo(mensaje.sesion);
    }
    if (mensaje.tipo === 'omitido' && this.cuadroEnCurso?.tiempo === mensaje.tiempo
      && this.cuadroEnCurso.intento === mensaje.sesion) this.liberarCuadro();
    if (mensaje.tipo === 'manos') this.recibirManos(mensaje);
  }

  recibirManos(deteccion) {
    const { sesion, tiempo, aspecto, landmarks, mundo, lado } = deteccion;
    if (this.cuadroEnCurso?.tiempo === tiempo && this.cuadroEnCurso.intento === sesion) this.liberarCuadro();
    const ahora = performance.now();
    if (this.intento !== sesion || tiempo < this.mouseHasta || this.controlClasico(ahora)) return;
    const edad = ahora - tiempo;
    // El margen sigue al coste sostenido; un pico aislado no amplía su propio límite.
    const limite = Math.max(EDAD_NORMAL, Math.min(EDAD_MAXIMA, this.costeCuadro * 1.6));
    const costeMedido = Math.min(edad, EDAD_MAXIMA);
    this.costeCuadro += (costeMedido - this.costeCuadro) * 0.25;
    if (edad > limite) {
      this.descartarMuestra();
      return;
    }
    if (this.costeCuadro < EDAD_NORMAL * 0.8 && this.aviso.textContent === AVISO_ATRASO) this.notificar('');
    if (landmarks.length) {
      this.ultimaMano = tiempo;
      if (!this.primeraMano) {
        this.primeraMano = true;
        this.notificar(AVISO_PRIMERA_MANO, 9000);
      }
    }
    const lectura = this.reconocedor.actualizar(landmarks, tiempo, aspecto, {
      mundo, lado, pausaMaxima: limite + 160
    });
    this.aplicar(lectura, landmarks[0]);
  }

  descartarMuestra() {
    this.reconocedor.descartarCuadro();
    const atrasoSostenido = this.costeCuadro > EDAD_NORMAL;
    if (this.presionado || atrasoSostenido) {
      this.limpiarPuntero();
      this.dibujarRetro(null);
    }
    if (atrasoSostenido && this.aviso.textContent !== AVISO_ATRASO) this.notificar(AVISO_ATRASO, 0);
  }

  detener(mensaje = '') {
    if (this.flujoDirecto) this.worker?.postMessage({ tipo: 'detener', sesion: this.intento });
    this.intento = null;
    this.flujoDirecto = false;
    this.flujoSuspendido = false;
    clearTimeout(this.reanudarEn);
    if (this.video?.requestVideoFrameCallback) this.video.cancelVideoFrameCallback(this.muestreo);
    else clearTimeout(this.muestreo);
    this.limpiarPuntero();
    this.reconocedor.reiniciar();
    detenerPistas(this.stream);
    this.stream = null;
    if (this.video) this.video.srcObject = null;
    this.video = null;
    this.captura2d = null;
    if (!this.listo) this.cerrarWorker();
    this.dibujarRetro(null);
    this.retro.classList.remove('visible');
    this.ocultarPractica();
    this.cambiarEstado('apagado');
    this.notificar(mensaje);
  }

  guardarPreferencia(preferido) {
    this.preferido = preferido;
    try {
      localStorage.setItem(PREFERENCIA, preferido ? 'sí' : 'no');
    } catch {
      // También se puede jugar si el navegador bloquea el almacenamiento.
    }
  }

  cambiarEstado(estado) {
    if (estado === this.estado) return;
    this.estado = estado;
    this.emisor.emitir('estado', estado);
  }

  notificar(mensaje, duracion = 7800) {
    clearTimeout(this.avisoHasta);
    this.aviso.textContent = mensaje;
    if (mensaje && duracion) this.avisoHasta = setTimeout(() => { this.aviso.textContent = ''; }, duracion);
  }

  controlClasico(ahora) {
    return ahora < this.mouseHasta || this.punterosActivos.size > 0;
  }

  programarMuestra(video) {
    this.muestreo = video.requestVideoFrameCallback
      ? video.requestVideoFrameCallback((ahora, cuadro) => this.muestrear(video, ahora, cuadro.mediaTime))
      : setTimeout(() => this.muestrear(video, performance.now(), video.currentTime), INTERVALO_RESPALDO);
  }

  muestrear(video, tiempo, marcaVideo) {
    if (video !== this.video) return;
    this.programarMuestra(video);
    const buscando = tiempo - this.ultimaMano > 200;
    if (this.cuadroEnCurso || this.controlClasico(tiempo) || (buscando && tiempo - this.ultimoEnvio < INTERVALO_BUSQUEDA)
      || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || marcaVideo === this.ultimoVideo) return;
    this.ultimoVideo = marcaVideo;
    this.ultimoEnvio = tiempo;
    this.capturar(video, tiempo);
  }

  capturar(video, tiempo) {
    const captura = { intento: this.intento, tiempo };
    this.cuadroEnCurso = captura;
    this.tiempoCuadro = setTimeout(() => {
      this.cerrarWorker();
      if (this.intento) this.detener('El seguimiento tardó demasiado. Pulsa G para reiniciarlo.');
    }, 8000);
    try {
      this.enviarCuadro(video, captura);
    } catch (error) {
      this.liberarCuadro();
      if (error.name === 'InvalidStateError' && video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      console.warn('Captura de gestos:', error);
      this.detener('No se pudo leer la cámara para gestos. Pulsa G para reintentar.');
    }
  }

  enviarCuadro(video, { intento: sesion, tiempo }) {
    if (this.transferirVideo) {
      let cuadro;
      try {
        cuadro = new VideoFrame(video);
        this.worker.postMessage({ tipo: 'cuadro', cuadro, tiempo, sesion }, [cuadro]);
        return;
      } catch (error) {
        cuadro?.close();
        if (!(error instanceof TypeError || error instanceof DOMException)) throw error;
        this.transferirVideo = false;
      }
    }
    // Si el navegador no transfiere cuadros, conserva la copia compatible.
    const cuadro = this.leerPixelesVideo(video);
    this.worker.postMessage({ tipo: 'cuadro', cuadro, tiempo, sesion }, [cuadro.data.buffer]);
  }

  leerPixelesVideo(video) {
    this.captura2d ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const { canvas } = this.captura2d;
    const escala = Math.min(1, 320 / video.videoWidth, 240 / video.videoHeight);
    const width = Math.max(1, Math.round(video.videoWidth * escala));
    const height = Math.max(1, Math.round(video.videoHeight * escala));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    this.captura2d.drawImage(video, 0, 0, width, height);
    const { data } = this.captura2d.getImageData(0, 0, width, height);
    return { width, height, data };
  }

  liberarCuadro() {
    clearTimeout(this.tiempoCuadro);
    this.cuadroEnCurso = null;
  }

  aplicar(lectura, puntos) {
    if (!lectura?.puntero) {
      this.limpiarPuntero();
      this.dibujarRetro(null);
      return;
    }
    const rect = this.juego.canvas.getBoundingClientRect();
    const x = Math.round(rect.left + lectura.puntero.x * Math.max(0, rect.width - 1));
    const y = Math.round(rect.top + lectura.puntero.y * Math.max(0, rect.height - 1));
    if (this.coordenadas?.x !== x || this.coordenadas.y !== y) {
      this.coordenadas = { x, y };
      this.cursor.style.translate = `${x}px ${y}px`;
      this.enviarMouse('mousemove', this.presionado);
    }
    this.cursor.style.setProperty('--carga', `${lectura.progreso * 360}deg`);
    this.cursor.classList.toggle('tomando', lectura.presionado);
    this.cursor.classList.toggle('listo', lectura.forma === 'pinza');
    cambiarTexto(this.progreso, lectura.presionado ? 'suelta' : '');
    this.cursor.hidden = false;
    this.dibujarRetro(lectura, puntos);
    if (lectura.presionado && !this.presionado) {
      if (this.practicaVisible) this.completarPractica();
      if (this.aviso.textContent === AVISO_PRIMERA_MANO) this.notificar('');
      this.presionado = true;
      this.enviarMouse('mousedown', true);
    } else if (!lectura.presionado) {
      this.soltar();
    }
    if (lectura.accion && this.juego.scene.isActive('Planta')) {
      this.juego.scene.getScene('Planta').ejecutarGesto(lectura.accion);
    }
  }

  mostrarPractica() {
    try {
      if (localStorage.getItem('dairycraft.gestos.practica') === 'sí') return;
    } catch {
      // Sin almacenamiento, la práctica se muestra una vez por sesión.
    }
    this.practicaVisible = true;
    this.practica.classList.add('visible');
    clearTimeout(this.practicaTimer);
    this.practicaTimer = setTimeout(() => this.ocultarPractica(), 25000);
  }

  ocultarPractica() {
    this.practicaVisible = false;
    this.practica.classList.remove('visible');
    clearTimeout(this.practicaTimer);
  }

  completarPractica() {
    this.ocultarPractica();
    try {
      localStorage.setItem('dairycraft.gestos.practica', 'sí');
    } catch {
      // La práctica ya se completó en esta sesión.
    }
  }

  dibujarRetro(lectura, mano) {
    this.retro.classList.add('visible');
    this.retro.classList.toggle('sin-mano', !mano);
    const ctx = this.esqueleto;
    if (!mano) {
      if (this.ultimaRetro) ctx.clearRect(0, 0, 112, 84);
      this.ultimaRetro = 0;
      cambiarTexto(this.retroPose, 'sin mano');
      cambiarTexto(this.retroPista, 'PINZA = CLIC');
      return;
    }
    cambiarTexto(this.retroPose, NOMBRES_POSE[lectura.forma] ?? '');
    const pista = lectura.presionado ? 'suelta para soltar'
      : !lectura.pinzaLista ? 'separa pulgar e índice'
        : lectura.forma === 'pinza' ? 'casi: junta las yemas'
          : 'listo: junta pulgar e índice';
    cambiarTexto(this.retroPista, pista);
    const ahora = performance.now();
    if (ahora - this.ultimaRetro < 75) return;
    this.ultimaRetro = ahora;
    ctx.clearRect(0, 0, 112, 84);
    const puntos = mano.map(({ x, y }) => [(1 - x) * 112, y * 84]);
    ctx.strokeStyle = lectura.presionado ? '#f2c14e' : '#7fd1e8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const [a, b] of HUESOS) {
      ctx.moveTo(puntos[a][0], puntos[a][1]);
      ctx.lineTo(puntos[b][0], puntos[b][1]);
    }
    ctx.stroke();
    ctx.fillStyle = '#eaf2f5';
    ctx.beginPath();
    for (const [x, y] of puntos) {
      ctx.moveTo(x + 1.4, y);
      ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    }
    ctx.fill();
    const pulgar = puntos[4];
    const indice = puntos[8];
    ctx.strokeStyle = lectura.forma === 'pinza' ? '#f2c14e' : '#9fb3bf';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(pulgar[0], pulgar[1]);
    ctx.lineTo(indice[0], indice[1]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  enviarMouse(tipo, presionado, { x, y } = this.coordenadas) {
    this.juego.canvas?.dispatchEvent(new MouseEvent(tipo, {
      clientX: x, clientY: y, button: 0, buttons: presionado ? 1 : 0,
      view: window, bubbles: true, cancelable: true
    }));
  }

  soltar(punto) {
    if (!this.presionado) return;
    this.presionado = false;
    this.enviarMouse('mouseup', false, punto);
  }

  limpiarPuntero() {
    this.soltar(FUERA_DEL_CANVAS);
    if (this.coordenadas) this.enviarMouse('mousemove', false, FUERA_DEL_CANVAS);
    this.coordenadas = null;
    this.cursor.hidden = true;
  }
}

export function obtenerGestos(juego) {
  return juego.gestos ??= new EntradaGestual(juego);
}

export function vincularBotonGestos(escena, boton) {
  const gestos = obtenerGestos(escena.game);
  const actualizar = (estado) => {
    boton.setLabel(estado === 'activo' ? 'Gestos: sí' : estado === 'cargando' ? 'Gestos: …' : 'Gestos: no');
    boton.setColor(estado === 'activo' ? 0x2a7081 : gestos.preferido ? 0x38505e : 0x263641);
  };
  actualizar(gestos.estado);
  escena.events.once('shutdown', gestos.emisor.on('estado', actualizar));
}

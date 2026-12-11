import { CONFIG } from '../config.js';
import { PALETA, hex } from '../arte/paleta.js';
import { texto, boton, panel, puntosBisel, formatoTiempo, separar, FUENTE_TECNICA, MONO } from './estilos.js';
import { dibujarToken } from '../arte/dibujos.js';
import { configurarCamara } from './camara.js';
import { obtenerGestos, vincularBotonGestos } from '../entrada/gestos.js';
import { PanelHilo } from './PanelHilo.js';
import { PanelRadio } from './PanelRadio.js';
import { PanelRobots } from './PanelRobots.js';
import { DEMANDA } from '../juego/demandaLeche.js';

const NOMBRES_CORTOS = {
  leche: 'Leche_cruda',
  tanque: 'Tanque_libre',
  vapor: 'Vapor_disp',
  frio: 'Frio_disp',
  lote_past: 'Lote_past',
  lote_enfr: 'Lote_enfr',
  cuarto: 'Cuarto_frio',
  emb_lista: 'Emb_lista',
  emb_parada: 'Emb_parada',
  botellas: 'Botellas',
  cupo: 'Cupo_frio'
};

const COLOR_ALERTA = {
  fallo: PALETA.fallo,
  desborde: PALETA.fallo,
  deadlock: PALETA.fallo,
  bloqueo: 0xf08a3c,
  espera: PALETA.espera,
  ok: PALETA.operacion,
  logro: PALETA.acento,
  info: PALETA.textoSuave,
  modelo: PALETA.fallo
};

const COLORES_RADAR = {
  verde: PALETA.operacion,
  amarillo: PALETA.espera,
  rojo: PALETA.fallo
};

function conSombra(t, blur = 4) {
  t.setShadow?.(0, 1, '#000000', blur, false, true);
  return t;
}

export class HUDJuego extends Phaser.Scene {
  constructor() {
    super('HUDJuego');
  }

  init(data) {
    this.sim = data.simulador;
    this.suscripciones = [];
    this.radarClave = null;
    this.radarColor = null;
    this.radarActualPos = null;
    this.radarLedColor = null;
    this.radarPulse = 0;
    this.alertasClave = null;
    this.lotesPintados = null;
    this.tiempoPintado = null;
    this.segundoReloj = null;
    this.colorReloj = null;
    this.colorEstado = null;
    this.colorLotes = null;
    this.radarEstadoColor = null;
    this.radarDetalleColor = null;
    this.tokensColores = [];
  }

  create() {
    configurarCamara(this);
    this.scene.setVisible(true);
    this.crearPaneles();
    this.crearBotones();
    this.tarjetaDemanda = this.sim.demanda ? this.crearTarjetaDemanda() : null;
    this.crearTextos();
    this.crearRadar();
    this.crearAlertas();
    this.hilo = new PanelHilo(this);
    this.radio = new PanelRadio(this);
    this.robots = new PanelRobots(this);
    this.crearToast();
    this.conectarEventos();
    this.actualizar(true);
    this.events.once('shutdown', () => {
      for (const off of this.suscripciones) off();
      this.suscripciones = [];
    });
  }

  crearPaneles() {
    panel(this, 8, 8, 230, 66);
    panel(this, 248, 8, 280, 58);
    panel(this, 760, 8, 192, 124);
    panel(this, 8, 376, 258, 156);
    panel(this, 694, 376, 258, 156);

    this.detallesHUD = this.add.graphics();
    this.dibujarDetallesHUD();

    this.barraLotes = this.add.graphics();
    this.barraTiempo = this.add.graphics();
  }

  dibujarDetallesHUD() {
    const g = this.detallesHUD;
    g.clear();

    // Ticks dorados 3×10 junto a los títulos de sección (sin mover ningún texto).
    g.fillStyle(PALETA.acento, 0.9);
    for (const [x, y] of [[253, 14], [765, 16], [11, 382], [696, 382]]) {
      g.fillRect(x, y, 3, 10);
    }

    g.lineStyle(1, PALETA.panelBorde, 0.35);
    g.lineBetween(344, 20, 344, 56);

    g.lineStyle(1, PALETA.panelBorde, 0.28);
    g.lineBetween(16, 394, 258, 394);
    g.lineBetween(702, 394, 944, 394);

    g.lineStyle(1, PALETA.panelBorde, 0.14);
    g.lineBetween(134, 398, 134, 506);
  }

  crearTextos() {
    this.turnoTexto = texto(this, 20, 14, 'TURNO 1 / 1', {
      fontSize: '10px',
      color: hex(PALETA.acento)
    });
    this.relojTexto = conSombra(texto(this, 20, 28, '03:00', {
      fontSize: '24px',
      color: hex(PALETA.leche),
      fontFamily: MONO,
      fontStyle: 'bold'
    }), 5);
    this.estadoTexto = texto(this, 20, 58, 'x1 · en marcha', {
      fontSize: '10px',
      color: hex(PALETA.textoSuave)
    });

    texto(this, 260, 14, 'PUNTAJE', {
      fontSize: '11px', fontFamily: FUENTE_TECNICA, fontStyle: 'bold',
      color: hex(PALETA.acento)
    });
    this.puntajeTexto = conSombra(texto(this, 260, 24, '0', {
      fontSize: '22px',
      color: hex(PALETA.acento),
      fontFamily: MONO,
      fontStyle: 'bold'
    }), 5);
    this.lotesTexto = texto(this, 356, 30, 'Lotes 0/6', {
      fontSize: '12px',
      color: hex(PALETA.texto)
    });
    this.metaTexto = texto(this, 356, 46, 'meta: 6 lotes', {
      fontSize: '9px',
      color: hex(PALETA.textoSuave)
    });

    texto(this, 19, 387, 'TOKENS POR LUGAR', {
      fontSize: '11px', fontFamily: FUENTE_TECNICA, fontStyle: 'bold',
      color: hex(PALETA.acento), letterSpacing: 1.2
    }).setOrigin(0, 0.5);
    this.tokensTextos = [];
    this.sim.red.lugares.forEach((lugar, i) => {
      const col = i < 6 ? 0 : 1;
      const fila = i < 6 ? i : i - 6;
      const t = texto(this, 16 + col * 124, 400 + fila * 18, '', {
        fontSize: '9px',
        color: hex(PALETA.textoSuave),
        fontFamily: MONO
      });
      this.tokensTextos.push(t);
    });

    texto(this, 704, 387, 'ALERTAS', {
      fontSize: '11px', fontFamily: FUENTE_TECNICA, fontStyle: 'bold',
      color: hex(PALETA.acento), letterSpacing: 1.2
    }).setOrigin(0, 0.5);
  }

  crearBotones() {
    const planta = this.scene.get('Planta');
    this.botonRedPetri = boton(this, 82, 92, 148, 30, 'Red de Petri', () => planta.alternarRedPetri(), {
      color: PALETA.panel,
      hover: PALETA.panelBorde,
      borde: PALETA.acento,
      fontSize: '14px'
    });
    this.botonPausa = boton(this, 274, 82, 50, 24, 'Pausa', () => this.sim.pausar(), {
      color: PALETA.metalOscuro,
      hover: PALETA.panelBorde,
      fontSize: '10px'
    });
    this.botonesVelocidad = CONFIG.VELOCIDADES.map((v, i) =>
      boton(this, 330 + i * 36, 82, 30, 24, `${v}×`, () => this.sim.setVelocidad(v), {
        color: PALETA.metalOscuro,
        hover: PALETA.panelBorde,
        fontSize: '10px'
      })
    );
    this.botonInspector = boton(this, 476, 82, 78, 24, 'Inspector', () => planta.abrirInspector(), {
      color: PALETA.metalOscuro,
      hover: PALETA.panelBorde,
      fontSize: '10px'
    });
    this.botonVista = boton(this, 644, 40, 104, 26, 'Vista 3D', () => {
      planta.alternarVista3D();
      this.actualizarBotonVista();
    }, {
      color: PALETA.panel,
      hover: PALETA.panelBorde,
      borde: PALETA.acento,
      fontSize: '10px'
    });
    this.ultimoModo3d = null;
    this.actualizarBotonVista();
    this.botonRadio = boton(this, 584, 75, 86, 25, 'Radio', () => {
      const visible = !this.radio.visible;
      this.radio.mostrar(visible);
      this.botonRadio.setColor(visible ? 0x296779 : PALETA.panel);
    }, { color: PALETA.panel, borde: PALETA.frio, fontSize: '11px' });
    const gestos = obtenerGestos(this.game);
    vincularBotonGestos(this, boton(this, 687, 75, 104, 25, 'Gestos: no', () => gestos.alternar(), {
      color: PALETA.panel, borde: PALETA.frio, fontSize: '11px'
    }));
    this.botonMonitor = boton(this, 806, 146, 92, 24, 'Cupo: OFF', () => this.sim.alternarMonitor(), {
      color: PALETA.metalOscuro,
      hover: PALETA.panelBorde,
      fontSize: '9px'
    });
    this.botonEmbotelladora = boton(this, 900, 146, 92, 24, 'Embot: ON', () => this.sim.alternarEmbotelladora(), {
      color: PALETA.metalOscuro,
      hover: PALETA.panelBorde,
      fontSize: '9px'
    });
    this.botonCerrarResultados = null;
  }

  crearRadar() {
    this.radarTitulo = conSombra(texto(this, 772, 16, 'RADAR DEL ÁRBOL', {
      fontSize: '11px', fontFamily: FUENTE_TECNICA, fontStyle: 'bold',
      color: hex(PALETA.acento)
    })).setDepth(13);
    this.radarEstado = conSombra(texto(this, 936, 16, 'VERDE', {
      fontSize: '10px',
      color: hex(PALETA.operacion),
      fontFamily: MONO,
      fontStyle: 'bold'
    }).setOrigin(1, 0)).setDepth(13);
    this.radarDetalle = texto(this, 772, 30, 'sin deadlock en 3 disparos', {
      fontSize: '8px',
      color: hex(PALETA.textoSuave)
    }).setDepth(13);

    // Interior hundido del radar: marco técnico angular con rejilla fina y
    // esquineros dorados pequeños (nada de redondeos ni glow).
    this.radarFondo = this.add.graphics().setDepth(10);
    const f = this.radarFondo;
    f.fillStyle(PALETA.fondo, 0.55);
    f.fillRect(766, 42, 180, 86);
    f.lineStyle(1, PALETA.panelBorde, 0.55);
    f.strokeRect(766.5, 42.5, 179, 85);
    f.lineStyle(1, PALETA.panelBorde, 0.15);
    for (let gx = 790; gx < 946; gx += 24) f.lineBetween(gx, 44, gx, 126);
    for (let gy = 60; gy < 126; gy += 20) f.lineBetween(768, gy, 944, gy);
    f.lineStyle(1.5, PALETA.acento, 0.85);
    f.lineBetween(766.5, 50, 766.5, 42.5);
    f.lineBetween(766.5, 42.5, 774, 42.5);
    f.lineBetween(938, 42.5, 945.5, 42.5);
    f.lineBetween(945.5, 42.5, 945.5, 50);
    f.lineBetween(766.5, 120, 766.5, 127.5);
    f.lineBetween(766.5, 127.5, 774, 127.5);
    f.lineBetween(938, 127.5, 945.5, 127.5);
    f.lineBetween(945.5, 127.5, 945.5, 120);

    // LED de estado: refuerza el color del texto sin tocarlo.
    this.radarLed = this.add.graphics().setDepth(13);
    this.radarBorde = this.add.graphics().setDepth(11);
    this.radarHalo = this.add.graphics().setDepth(11.5);
    this.radarGrafico = this.add.graphics().setDepth(12);
    this.radarPulse = 0;
    this.radarClave = null;
    this.radarActualPos = null;
  }

  crearTarjetaDemanda() {
    boton(this, 137, 345, 258, 49, '', () => this.scene.get('Planta').abrirMarkov(), {
      color: 0x283759, hover: 0x4a497a, borde: PALETA.demanda[2]
    });
    const titulo = texto(this, 20, 325, 'Demanda del silo', { color: hex(PALETA.textoSuave), fontSize: '11px' });
    const estado = texto(this, 20, 341, '', { fontFamily: FUENTE_TECNICA, fontSize: '17px', fontStyle: 'bold' });
    texto(this, 252, 325, 'Abrir · M', { color: hex(PALETA.textoSuave), fontSize: '10px' }).setOrigin(1, 0);
    return { titulo, estado, gotas: this.add.graphics(), paso: null };
  }

  actualizarDemanda() {
    const tarjeta = this.tarjetaDemanda;
    if (!tarjeta) return;
    const { estado, pasos } = this.sim.demanda;
    const paso = pasos.at(-1);
    if (tarjeta.paso === paso) return;
    tarjeta.paso = paso;
    const lotes = paso?.lotes ?? 0;
    const color = PALETA.demanda[estado];
    tarjeta.estado.setColor(hex(color)).setText(
      paso ? `${DEMANDA.estados[estado]}  ·  +${lotes} ${lotes === 1 ? 'lote' : 'lotes'}` : `${DEMANDA.estados[estado]}  ·  inicio`
    );
    tarjeta.titulo.setText(paso ? 'Demanda del silo' : `Demanda del silo · paso cada ${DEMANDA.periodo} s`);
    const g = tarjeta.gotas;
    this.tweens.killTweensOf(g);
    g.clear().setAlpha(1);
    for (let i = 0; i < 2; i++) {
      const x = 225 + i * 19;
      g.fillStyle(i < lotes ? color : PALETA.panelBorde);
      g.fillTriangle(x, 342, x - 5, 350, x + 5, 350);
      g.fillCircle(x, 350, 5);
    }
    if (lotes && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      g.setAlpha(0.35);
      this.tweens.add({ targets: g, alpha: 1, duration: 360 });
    }
  }

  crearAlertas() {
    this.alertasGrafico = this.add.graphics();
    this.alertasTextos = [];
    for (let i = 0; i < 3; i++) {
      const t = texto(this, 702, 400 + i * 42, '', {
        fontSize: '9px',
        color: hex(PALETA.textoSuave),
        fontFamily: MONO,
        wordWrap: { width: 240 }
      });
      this.alertasTextos.push(t);
    }
  }

  crearToast() {
    // Panel angular HMI reutilizando `panel()`: se dibuja en coordenadas
    // relativas y se cuelga del contenedor del toast (mismo tamaño y centro).
    const ancho = 300;
    const alto = 40;
    const fondo = panel(this, -ancho / 2, -alto / 2, ancho, alto, 0.98);
    this.toastTexto = conSombra(texto(this, 0, 0, '', {
      fontSize: '12px',
      color: hex(PALETA.acento),
      align: 'center'
    }).setOrigin(0.5), 3);
    this.toastFondo = fondo;
    this.toast = this.add.container(480, 104, [fondo, this.toastTexto])
      .setDepth(20)
      .setAlpha(0);
  }

  conectarEventos() {
    this.suscripciones.push(this.sim.emisor.on('cambio', () => this.actualizar(false)));
    this.suscripciones.push(this.sim.emisor.on('logro', (logro) => {
      this.actualizar(false);
      this.mostrarToast(logro.nombre);
    }));
    this.suscripciones.push(this.sim.emisor.on('alerta', () => this.actualizarAlertas()));
    this.suscripciones.push(this.sim.emisor.on('fin', () => this.actualizar(false)));
  }

  mostrarToast(nombre) {
    this.tweens.killTweensOf(this.toast);
    this.toastTexto.setText(`Logro: ${nombre}`);
    this.toast.setAlpha(1);
    this.toast.y = 96;
    this.tweens.add({
      targets: this.toast,
      y: 112,
      duration: 350,
      ease: 'Back.easeOut'
    });
    this.tweens.add({
      targets: this.toast,
      alpha: 0,
      delay: 1900,
      duration: 500
    });
  }

  actualizar(inicial = false) {
    const { estadisticas, velocidad, pausado, red, puntuacion } = this.sim;
    this.turnoTexto.setText(`TURNO 1 / 1  ·  x${velocidad}`);
    this.actualizarReloj();
    this.estadoTexto.setText(
      `${pausado ? 'PAUSA' : 'en marcha'}  ·  ${estadisticas.botellas} lotes  ·  ${estadisticas.fallos} fallos`
    );
    const colorEstado = pausado ? PALETA.acento : PALETA.textoSuave;
    if (this.colorEstado !== colorEstado) {
      this.colorEstado = colorEstado;
      this.estadoTexto.setColor(hex(colorEstado));
    }
    this.puntajeTexto.setText(separar(puntuacion));
    this.lotesTexto.setText(`Lotes ${estadisticas.botellas}/${CONFIG.VICTORIA.botellasMinimas}`);
    const colorLotes = estadisticas.botellas >= CONFIG.VICTORIA.botellasMinimas ? PALETA.operacion : PALETA.texto;
    if (this.colorLotes !== colorLotes) {
      this.colorLotes = colorLotes;
      this.lotesTexto.setColor(hex(colorLotes));
    }

    if (this.lotesPintados !== estadisticas.botellas) {
      this.lotesPintados = estadisticas.botellas;
      this.dibujarBarraLotes(this.lotesPintados);
    }

    this.botonPausa.setLabel(pausado ? 'Seguir' : 'Pausa');
    this.botonesVelocidad.forEach((b, i) => {
      b.setColor(velocidad === CONFIG.VELOCIDADES[i] ? PALETA.metal : PALETA.metalOscuro);
    });
    this.botonMonitor.setLabel(`Cupo: ${red.monitorActivo ? 'ON' : 'OFF'}`);
    this.botonMonitor.setColor(red.monitorActivo ? PALETA.operacion : PALETA.metalOscuro);
    const enMarcha = red.M[red.idxLugar.get('emb_lista')] > 0;
    this.botonEmbotelladora.setLabel(`Embot: ${enMarcha ? 'ON' : 'OFF'}`);
    this.botonEmbotelladora.setColor(enMarcha ? PALETA.operacion : PALETA.fallo);

    // tokens: nombre en campo fijo mono para que los valores queden alineados
    red.lugares.forEach((lugar, i) => {
      const m = red.M[i];
      const t = this.tokensTextos[i];
      const nombre = (NOMBRES_CORTOS[lugar.id] ?? lugar.nombre).padEnd(13, ' ');
      t.setText(`${nombre}${m}/${lugar.k}`);
      let color = PALETA.texto;
      if (m === 0) color = PALETA.textoSuave;
      if (m > lugar.k && lugar.capacidad === 'desborde') color = PALETA.fallo;
      else if (m >= lugar.k && lugar.capacidad === 'estricta') color = PALETA.espera;
      if (this.tokensColores[i] !== color) {
        this.tokensColores[i] = color;
        t.setColor(hex(color));
      }
    });

    this.actualizarRadar(inicial);
    this.actualizarAlertas();
    this.actualizarDemanda();
  }

  actualizarReloj() {
    const restante = this.sim.tiempoRestante();
    const visible = Math.floor(restante);
    if (visible !== this.segundoReloj) {
      this.segundoReloj = visible;
      this.relojTexto.setText(formatoTiempo(visible));
    }
    const segundos = Math.ceil(restante);
    if (segundos !== this.tiempoPintado) {
      this.tiempoPintado = segundos;
      this.dibujarBarraTiempo(segundos);
    }
    const colorReloj = restante <= 30 ? PALETA.fallo : PALETA.leche;
    if (this.colorReloj !== colorReloj) {
      this.colorReloj = colorReloj;
      this.relojTexto.setColor(hex(colorReloj));
    }
  }

  dibujarBarraLotes(valor) {
    const g = this.barraLotes;
    if (!g) return;
    const x = 356;
    const y = 59.5;
    const ancho = 64;
    const alto = 4;
    const objetivo = CONFIG.VICTORIA.botellasMinimas;
    const frac = Math.max(0, Math.min(1, valor / objetivo));

    g.clear();
    g.fillStyle(PALETA.metalOscuro, 0.35);
    g.fillRect(x, y, ancho, alto);
    g.lineStyle(1, PALETA.panelBorde, 0.35);
    g.strokeRect(x + 0.5, y + 0.5, ancho - 1, alto - 1);
    if (frac > 0) {
      const color = valor >= objetivo ? PALETA.operacion : PALETA.acento;
      const relleno = Math.max(2, (ancho - 2) * frac);
      g.fillStyle(color, 0.95);
      g.fillRect(x + 1, y + 1, relleno, alto - 2);
      g.fillStyle(PALETA.leche, 0.28);
      g.fillRect(x + 2, y + 1, Math.max(1, (ancho - 4) * frac), 1);
    }
  }

  dibujarBarraTiempo(segundos) {
    const g = this.barraTiempo;
    const alto = 40 * segundos / CONFIG.DURACION_TURNO;
    g.clear();
    g.fillStyle(PALETA.panelBorde);
    g.fillRect(222, 16, 3, 40);
    g.fillStyle(segundos <= 30 ? PALETA.fallo : PALETA.acento);
    g.fillRect(222, 56 - alto, 3, alto);
  }

  actualizarRadar(inicial = false) {
    const radio = this.sim.radar();
    this.hilo.actualizar(radio);
    const color = radio.color;
    const c = COLORES_RADAR[color] ?? PALETA.textoSuave;
    this.radarEstado.setText(color.toUpperCase());
    if (this.radarEstadoColor !== c) {
      this.radarEstadoColor = c;
      this.radarEstado.setColor(hex(c));
    }
    if (this.radarLedColor !== c) {
      this.radarLedColor = c;
      this.radarLed.clear();
      this.radarLed.fillStyle(c, 0.16);
      this.radarLed.fillCircle(944, 22, 5.5);
      this.radarLed.fillStyle(c, 0.95);
      this.radarLed.fillCircle(944, 22, 2.3);
      this.radarBorde.clear();
      this.radarBorde.lineStyle(1, c, 0.25);
      this.radarBorde.strokePoints(puntosBisel(758, 6, 196, 128, 14), true);
      this.radarBorde.lineStyle(1.5, c);
      this.radarBorde.strokePoints(puntosBisel(760, 8, 192, 124, 12), true);
      this.radarHalo.clear().fillStyle(c, 0.36).fillCircle(0, 0, 7.5);
      this.radarHalo.lineStyle(1, c).strokeCircle(0, 0, 7.5);
    }
    this.radarDetalle.setText(
      color === 'rojo'
        ? 'marcado muerto: sin transiciones'
        : color === 'amarillo'
          ? `${radio.muertosCirc.length} marcado(s) muerto(s) en ≤3`
          : 'sin deadlock en 3 disparos'
    );
    const colorDetalle = color === 'verde' ? PALETA.textoSuave : c;
    if (this.radarDetalleColor !== colorDetalle) {
      this.radarDetalleColor = colorDetalle;
      this.radarDetalle.setColor(hex(colorDetalle));
    }

    const clave = `${radio.clave}|${radio.monitor}`;
    if (inicial || this.radarClave !== clave) {
      this.radarClave = clave;
      this.radarGrafico.clear();
      const nodos = radio.nodos;
      const posiciones = new Map();
      nodos.forEach((n, i) => {
        const x = 776 + (i % 12) * 14;
        const y = 48 + Math.floor(i / 12) * 13;
        posiciones.set(n.id, { x, y, n });
      });
      this.radarActualPos = posiciones.get('M0') ?? null;
      this.radarHalo.setVisible(Boolean(this.radarActualPos));
      if (this.radarActualPos) this.radarHalo.setPosition(this.radarActualPos.x, this.radarActualPos.y);
      for (const e of radio.aristas) {
        const a = posiciones.get(e.de);
        const b = posiciones.get(e.a);
        if (!a || !b) continue;
        this.radarGrafico.lineStyle(1, PALETA.panelBorde, 0.55);
        this.radarGrafico.lineBetween(a.x, a.y, b.x, b.y);
      }
      for (const [id, p] of posiciones) {
        const muerto = radio.muertosCirc.some((m) => m.id === id);
        const actual = id === 'M0';
        const base = muerto ? PALETA.fallo : actual ? PALETA.acento : PALETA.metal;
        if (muerto || actual) {
          this.radarGrafico.fillStyle(base, actual ? 0.16 : 0.12);
          this.radarGrafico.fillCircle(p.x, p.y, actual ? 7.5 : 6);
        }
        this.radarGrafico.fillStyle(PALETA.fondo, 0.85);
        this.radarGrafico.fillCircle(p.x, p.y, actual ? 4.8 : 3.4);
        this.radarGrafico.fillStyle(base, 0.95);
        this.radarGrafico.fillCircle(p.x, p.y, actual ? 3.4 : 2.2);
        if (muerto) {
          this.radarGrafico.lineStyle(1, PALETA.fallo, 0.9);
          this.radarGrafico.strokeCircle(p.x, p.y, 5);
        }
        if (actual) {
          this.radarGrafico.fillStyle(PALETA.leche, 0.9);
          this.radarGrafico.fillCircle(p.x - 0.9, p.y - 0.9, 1);
        }
      }
    }
    this.radarColor = color;
  }

  actualizarAlertas() {
    const ultimas = this.sim.alertas.slice(-3);
    const clave = ultimas.map((a) => `${a.tiempo}|${a.tipo}|${a.texto}`).join('::');
    if (clave === this.alertasClave) return;
    this.alertasClave = clave;

    const g = this.alertasGrafico;
    g.clear();
    for (let i = 0; i < 3; i++) {
      const a = ultimas[i];
      const t = this.alertasTextos[i];
      if (!a) {
        t.setText('');
        continue;
      }
      const color = COLOR_ALERTA[a.tipo] ?? PALETA.textoSuave;
      const y = 400 + i * 42;
      const esUltima = i === ultimas.length - 1;
      if (esUltima) {
        // Resalte angular (esquinas biseladas) para la alerta más reciente.
        g.fillStyle(color, 0.05);
        g.fillPoints(puntosBisel(696, y - 4, 252, 36, 5), true);
        g.lineStyle(1, color, 0.16);
        g.strokePoints(puntosBisel(696.5, y - 3.5, 251, 35, 5), true);
      }
      // Acento lateral angular de 2px con el color de severidad.
      g.fillStyle(color, esUltima ? 0.95 : 0.55);
      if (esUltima) g.fillRect(697, y - 2, 2, 30);
      else g.fillRect(697, y, 2, 10);
      t.setText(`${formatoTiempo(a.tiempo)}  ${a.texto}`);
      t.setColor(hex(color));
      t.setAlpha(esUltima ? 1 : 0.85);
      t.setFontStyle(esUltima ? 'bold' : 'normal');
    }
  }

  actualizarBotonVista() {
    const planta = this.scene.get('Planta');
    const modo = Boolean(planta?.modo3d);
    if (modo === this.ultimoModo3d) return;
    this.ultimoModo3d = modo;
    this.botonVista?.setLabel(modo ? 'Vista 2D' : 'Vista 3D');
  }

  update(time, delta) {
    if (!this.sim) return;
    this.actualizarReloj();
    this.botonRedPetri.setColor(this.scene.isActive('VistaPetri') ? PALETA.panelBorde : PALETA.panel);
    this.actualizarBotonVista();
    this.radio.actualizar(time);
    this.robots.actualizar();
    this.radarPulse += delta;
    const alpha = this.radarColor === 'amarillo'
      ? 0.45 + 0.45 * Math.abs(Math.sin(this.radarPulse / 360))
      : 0.85;

    this.radarBorde.setAlpha(alpha);

    if (this.radarActualPos) {
      const fase = 0.5 + 0.5 * Math.sin(this.radarPulse / 520);
      this.radarHalo.setAlpha(0.1 + 0.18 * fase).setScale(0.8 + 0.4 * fase);
    }
  }
}

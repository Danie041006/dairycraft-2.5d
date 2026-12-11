import { PALETA, hex } from '../arte/paleta.js';
import { dibujarTrayectoConFlecha } from '../arte/dibujos.js';
import {
  RADIO_LUGAR, ALTO_TRANSICION, POSICIONES_LUGARES, POSICIONES_TRANSICIONES,
  arcosDelDiagrama
} from '../arte/diagramaPetri.js';
import { texto, boton, panel, pintarChip, puntosBisel, FUENTE_TECNICA, MONO } from './estilos.js';
import { configurarCamara } from './camara.js';

const PANEL = { x: 8, y: 165, ancho: 944, alto: 367 };
const COLOR_LUGAR = {
  vapor: PALETA.vapor,
  frio: PALETA.frio,
  emb_lista: PALETA.botella,
  emb_parada: PALETA.botella,
  cupo: PALETA.espera
};

export class VistaPetri extends Phaser.Scene {
  constructor() {
    super('VistaPetri');
  }

  init({ simulador, restaurarHUD = false }) {
    this.sim = simulador;
    this.red = simulador.red;
    this.restaurarHUD = restaurarHUD;
    this.seleccion = null;
  }

  create() {
    configurarCamara(this);
    this.scene.bringToTop('VistaPetri');
    this.crearMarco();
    this.grafo = this.add.graphics();
    this.lugares = this.red.lugares.map((lugar) => this.crearLugar(lugar));
    this.transiciones = this.red.transiciones.map((transicion) => this.crearTransicion(transicion));
    this.crearAvisoTanques();
    this.crearLeyenda();
    this.detalle = texto(this, 26, 514, '', {
      wordWrap: { width: 900 }, fontSize: '10px', fontFamily: MONO
    });

    const cancelar = this.sim.emisor.on('cambio', () => this.actualizar());
    this.events.once('shutdown', () => {
      cancelar();
      if (this.restaurarHUD && this.sim.activo && this.scene.isSleeping('HUDMaquina')) {
        this.scene.wake('HUDMaquina');
      }
    });
    this.actualizar();
  }

  crearMarco() {
    const yBloqueo = this.sim.activo ? PANEL.y : 0;
    this.add.rectangle(0, yBloqueo, 960, 540 - yBloqueo, 0x000000, 0.65)
      .setOrigin(0)
      .setInteractive();
    panel(this, PANEL.x, PANEL.y, PANEL.ancho, PANEL.alto, 1);

    this.add.rectangle(26, 182, 3, 10, PALETA.acento).setOrigin(0);
    texto(this, 37, 176, 'RED DE PETRI', {
      fontFamily: FUENTE_TECNICA, fontSize: '20px', fontStyle: 'bold', letterSpacing: 2
    });
    // Indicadores de estado como chips (el gráfico va antes, detrás del texto).
    this.chipTurno = this.add.graphics();
    this.estadoTurno = texto(this, 214, 183, '', { fontSize: '11px', fontFamily: MONO });
    this.chipRed = this.add.graphics();
    this.estadoRed = texto(this, 338, 183, '', { fontSize: '11px', fontFamily: MONO });
    this.chipCupo = this.add.graphics();
    this.estadoCupo = texto(this, 627, 183, '', { fontSize: '11px', fontFamily: MONO });
    const cerrar = () => this.scene.stop();
    boton(this, 921, 187, 36, 30, '×', cerrar, {
      color: PALETA.metalOscuro, hover: PALETA.fallo, fontSize: '17px'
    });
    // Al soltar Esc, el HUD restaurado no recibe la misma pulsación.
    this.input.keyboard.on('keyup-ESC', (event) => {
      event.stopPropagation();
      cerrar();
    });
  }

  crearLugar(lugar) {
    const { x, y, etiqueta = { x, y: y + RADIO_LUGAR + 4 } } = POSICIONES_LUGARES[lugar.id];
    texto(this, etiqueta.x, etiqueta.y, lugar.nombre, {
      color: hex(PALETA.textoSuave), fontSize: '12px'
    }).setOrigin(etiqueta.anclaje ?? 0.5, 0);
    const marcado = texto(this, x, y, '', {
      fontFamily: MONO, fontSize: '14px', fontStyle: 'bold'
    }).setOrigin(0.5);
    return { ...lugar, x, y, marcado };
  }

  crearTransicion(transicion) {
    const { x, y, ancho, etiqueta } = POSICIONES_TRANSICIONES[transicion.id];
    this.add.zone(x, y, ancho, ALTO_TRANSICION)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.seleccion = this.seleccion === transicion.id ? null : transicion.id;
        this.actualizar();
      });
    texto(this, x, y, etiqueta, { fontSize: '12px', align: 'center' }).setOrigin(0.5);
    return { ...transicion, x, y, ancho };
  }

  crearAvisoTanques() {
    const fondo = this.add.rectangle(26, 434, 365, 51, PALETA.muro).setOrigin(0);
    const chip = this.add.graphics();
    const titulo = texto(this, 38, 439, 'ESTADO DE LOS TANQUES · AUTÓMATA', {
      fontSize: '8px', color: hex(PALETA.textoSuave), fontFamily: MONO
    });
    const mensaje = texto(this, 38, 453, '', { fontSize: '13px' });
    this.avisoTanques = { fondo, chip, titulo, mensaje };
  }

  actualizarAvisoTanques() {
    const tanquesEn = (estado) => this.sim.tanques
      .filter((tanque) => tanque.automata.estado === estado)
      .map((tanque) => tanque.id);
    const enFallo = tanquesEn('Fallo');
    const enLavado = tanquesEn('Lavado_CIP');
    const avisos = [];
    if (enFallo.length) {
      const requiere = enFallo.length === 1 ? 'requiere' : 'requieren';
      avisos.push(`${enFallo.join(', ')} en fallo: ${requiere} lavado CIP`);
    }
    if (enLavado.length) avisos.push(`${enLavado.join(', ')}: lavado CIP en curso`);

    const visible = avisos.length > 0;
    const { fondo, chip, titulo, mensaje } = this.avisoTanques;
    const color = enFallo.length ? PALETA.fallo : PALETA.frio;
    fondo.setVisible(visible).setStrokeStyle(1.2, color, 0.8);
    titulo.setVisible(visible);
    chip.setVisible(visible);
    pintarChip(chip, titulo, color);
    mensaje.setText(avisos.join('\n')).setVisible(visible);
  }

  crearLeyenda() {
    const g = this.add.graphics();
    g.lineStyle(1, PALETA.panelBorde).lineBetween(24, 494, 936, 494);
    // Cada entrada es un chip técnico: caja oscura con borde del color del
    // elemento y etiqueta mono; el glifo se dibuja dentro de la caja.
    const entradas = [
      [24, 44, 'Lugar: tokens / capacidad', PALETA.metal],
      [241, 268, 'Transición habilitada', PALETA.operacion],
      [413, 440, 'No habilitada', PALETA.metalOscuro],
      [559, 586, 'Último disparo', PALETA.acento]
    ].map(([caja, x, etiqueta, color]) => ({
      caja,
      color,
      t: texto(this, x, 498, etiqueta, {
        fontSize: '9px', color: hex(PALETA.textoSuave), fontFamily: MONO
      })
    }));
    for (const { caja, color, t } of entradas) {
      const ancho = t.x - caja + t.width + 6;
      g.fillStyle(PALETA.fondo, 0.85);
      g.fillRect(caja, 495, ancho, 16);
      g.lineStyle(1, color, 0.85);
      g.strokeRect(caja + 0.5, 495.5, ancho - 1, 15);
    }
    // Glifos encima de las cajas.
    g.lineStyle(1.5, PALETA.metal).strokeCircle(32, 504, 5);
    g.fillStyle(PALETA.operacion).fillRect(249, 500, 12, 8);
    g.fillStyle(PALETA.metalOscuro).fillRect(421, 500, 12, 8);
    g.lineStyle(1.5, PALETA.acento).strokeRect(567, 500, 12, 8);
  }

  actualizar() {
    const habilitadas = new Set(this.red.habilitadas());
    const ultimo = this.red.ultimoDisparo()?.transicion;
    this.estadoTurno.setText(!this.sim.activo ? 'Marcado final' : this.sim.pausado ? 'Turno en pausa' : 'Marcado en vivo');
    pintarChip(this.chipTurno, this.estadoTurno, PALETA.metalOscuro);
    const colorRed = habilitadas.size ? PALETA.textoSuave : PALETA.fallo;
    this.estadoRed.setText(`${habilitadas.size}/${this.red.nT} habilitadas por el marcado`)
      .setColor(hex(colorRed));
    pintarChip(this.chipRed, this.estadoRed, colorRed);
    const colorCupo = this.red.monitorActivo ? PALETA.espera : PALETA.textoSuave;
    this.estadoCupo.setText(`Cupo_frio: ${this.red.monitorActivo ? 'ON' : 'OFF'}`)
      .setColor(hex(colorCupo));
    pintarChip(this.chipCupo, this.estadoCupo, colorCupo);

    this.grafo.clear();
    this.dibujarArcos(this.seleccion ?? ultimo);
    this.lugares.forEach((lugar, i) => this.dibujarLugar(lugar, this.red.M[i]));
    for (const t of this.transiciones) {
      this.dibujarTransicion(t, habilitadas.has(t.id), t.id === ultimo);
    }
    this.actualizarDetalle(habilitadas, ultimo);
    this.actualizarAvisoTanques();
  }

  dibujarArcos(enfoque) {
    const resaltado = (arco) => arco.transicion === enfoque;
    const arcos = arcosDelDiagrama(this.red).sort((a, b) => Number(resaltado(a)) - Number(resaltado(b)));
    for (const arco of arcos) {
      const destacar = resaltado(arco);
      const color = destacar
        ? (this.seleccion ? PALETA.frio : PALETA.acento)
        : (COLOR_LUGAR[arco.lugar] ?? PALETA.metal);
      dibujarTrayectoConFlecha(this.grafo, arco.puntos, {
        color, grosor: destacar ? 2 : 1.3, alpha: destacar ? 1 : 0.65
      });
    }
  }

  dibujarLugar(lugar, tokens) {
    const { id, x, y, k, marcado } = lugar;
    const color = tokens > k ? PALETA.fallo : COLOR_LUGAR[id] ?? PALETA.metal;
    const inactivo = id === this.red.monitor?.lugar && !this.red.monitorActivo;
    this.grafo.fillStyle(PALETA.fondo).fillCircle(x, y, RADIO_LUGAR);
    this.grafo.lineStyle(1.5, inactivo ? PALETA.metalOscuro : color).strokeCircle(x, y, RADIO_LUGAR);
    marcado.setText(`${tokens}/${k}`).setColor(hex(tokens > k ? PALETA.fallo : tokens ? PALETA.texto : PALETA.textoSuave));
  }

  dibujarTransicion(t, habilitada, reciente) {
    const { x, y, ancho } = t;
    const izquierda = x - ancho / 2;
    const arriba = y - ALTO_TRANSICION / 2;
    const g = this.grafo;
    const forma = puntosBisel(izquierda, arriba, ancho, ALTO_TRANSICION, 4);
    g.fillStyle(PALETA.fondo).fillPoints(forma, true);
    if (habilitada) {
      g.fillStyle(PALETA.operacion, 0.32).fillPoints(forma, true);
    }
    g.lineStyle(1.5, habilitada ? PALETA.operacion : PALETA.metalOscuro)
      .strokePoints(forma, true);
    if (reciente) {
      g.lineStyle(1.5, PALETA.acento)
        .strokePoints(puntosBisel(izquierda - 3, arriba - 3, ancho + 6, ALTO_TRANSICION + 6, 6), true);
    }
    if (t.id === this.seleccion) {
      g.lineStyle(1.5, PALETA.frio)
        .strokePoints(puntosBisel(izquierda + 3, arriba + 3, ancho - 6, ALTO_TRANSICION - 6, 3), true);
    }
  }

  actualizarDetalle(habilitadas, ultimo) {
    if (!this.seleccion) {
      this.detalle.setText(`Último disparo: ${ultimo ?? 'ninguno'}  ·  Toca una transición para ver su estado.`);
      return;
    }
    const id = this.seleccion;
    const estado = habilitadas.has(id) ? 'habilitada por el marcado' : this.red.razonNoHabilitada(id).texto;
    this.detalle.setText(`${id}: ${estado}`);
  }
}

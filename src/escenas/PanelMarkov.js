import { PALETA, hex } from '../arte/paleta.js';
import { CADENA_DEMANDA, DEMANDA, PASOS_POR_TURNO, simularTurnosDemanda } from '../juego/demandaLeche.js';
import { configurarCamara } from './camara.js';
import { boton, FUENTE_TECNICA, MONO, panel, texto } from './estilos.js';

const ESTADOS = DEMANDA.estados;
const COLORES = PALETA.demanda;
const MATRIZ = CADENA_DEMANDA.matriz;
const ESTACIONARIA = CADENA_DEMANDA.estacionaria();
const REPETICIONES = 500;
const MAX_HORIZONTE = 3;
const FONDO = 0x151e30;
const BORDE = 0x4c4d71;
const NODOS = [{ x: 147, y: 301 }, { x: 262, y: 213 }, { x: 377, y: 301 }];
const FORMATO = new Intl.NumberFormat('es-CO', { style: 'percent', maximumFractionDigits: 1 });
const vector = (x, y) => new Phaser.Math.Vector2(x, y);

function flecha(g, curva, color, resaltar) {
  const puntos = curva.getPoints(24);
  const punta = puntos.at(-1);
  const anterior = puntos.at(-2);
  const angulo = Math.atan2(punta.y - anterior.y, punta.x - anterior.x);
  g.lineStyle(resaltar ? 2.3 : 1.4, color, resaltar ? 0.95 : 0.65);
  g.strokePoints(puntos);
  g.fillStyle(color, resaltar ? 1 : 0.75);
  g.fillTriangle(punta.x, punta.y,
    punta.x - 8 * Math.cos(angulo - 0.46), punta.y - 8 * Math.sin(angulo - 0.46),
    punta.x - 8 * Math.cos(angulo + 0.46), punta.y - 8 * Math.sin(angulo + 0.46));
}

function arcoEntre(desde, hacia) {
  const { x, y } = NODOS[desde];
  const destino = NODOS[hacia];
  const rumbo = vector(destino.x - x, destino.y - y).normalize();
  const normal = vector(-rumbo.y, rumbo.x);
  if (y === destino.y) {
    // Los dos arcos de la base pasan por debajo para dejar libres las flechas diagonales.
    const alto = desde < hacia ? 0 : 24;
    const inicio = vector(x + rumbo.x * 29, y + 8 + alto / 2);
    const fin = vector(destino.x - rumbo.x * 32, y + 8 + alto / 2);
    const medio = vector((x + destino.x) / 2, y + 22 + alto);
    const curva = new Phaser.Curves.QuadraticBezier(inicio, medio, fin);
    return { curva, etiqueta: vector(medio.x, curva.getPoint(0.5).y + 10) };
  }
  const inicio = vector(x + rumbo.x * 28 + normal.x * 10, y + rumbo.y * 28 + normal.y * 10);
  const fin = vector(destino.x - rumbo.x * 32 + normal.x * 10, destino.y - rumbo.y * 32 + normal.y * 10);
  const medio = vector((inicio.x + fin.x) / 2 + normal.x * 15, (inicio.y + fin.y) / 2 + normal.y * 15);
  return {
    curva: new Phaser.Curves.QuadraticBezier(inicio, medio, fin),
    etiqueta: vector(medio.x + normal.x * 6, medio.y + normal.y * 6)
  };
}

export class PanelMarkov extends Phaser.Scene {
  constructor() {
    super('PanelMarkov');
  }

  init({ simulador, escenas, resultado = false }) {
    this.sim = simulador;
    this.escenas = escenas;
    this.resultado = resultado;
    this.tab = resultado ? 'laboratorio' : 'pronostico';
    this.horizonte = 2;
    this.origen = simulador.demanda.estado;
    this.experimento = null;
  }

  create() {
    configurarCamara(this);
    this.scene.bringToTop();
    const pausadas = this.escenas.filter((id) => this.scene.isActive(id));
    for (const id of pausadas) this.scene.pause(id);
    this.events.once('shutdown', () => {
      for (const id of pausadas) {
        if (this.scene.isPaused(id)) this.scene.resume(id);
      }
    });

    this.add.rectangle(0, 0, 960, 540, 0x050812, 0.68)
      .setOrigin(0).setInteractive().on('pointerdown', (_p, _x, _y, evento) => evento.stopPropagation());
    panel(this, 32, 16, 896, 508, 0.99, BORDE);
    this.add.rectangle(56, 35, 4, 28, COLORES[2]).setOrigin(0);
    texto(this, 70, 26, 'Demanda del silo', {
      fontFamily: FUENTE_TECNICA, fontSize: '30px', fontStyle: 'bold'
    });
    texto(this, 72, 65, `Cadena de Markov  ·  1 paso = ${DEMANDA.periodo} s de simulación`, {
      color: hex(PALETA.textoSuave), fontSize: '13px'
    });
    boton(this, 856, 46, 100, 34, 'Cerrar · Esc', () => this.scene.stop(), { borde: BORDE });
    this.tabs = [
      boton(this, 121, 110, 130, 34, 'Pronóstico', () => this.cambiarTab('pronostico'), { borde: BORDE, fontSize: '15px' }),
      boton(this, 267, 110, 148, 34, 'Laboratorio', () => this.cambiarTab('laboratorio'), { borde: BORDE, fontSize: '15px' })
    ];
    texto(this, 898, 110, this.resultado ? 'Turno finalizado' : 'Turno en pausa mientras consultas', {
      color: hex(PALETA.textoSuave), fontSize: '12px'
    }).setOrigin(1, 0.5);
    this.add.rectangle(56, 133, 848, 1, BORDE).setOrigin(0);
    this.contenido = this.add.container(0, 0);
    this.botonesContenido = [];
    this.input.keyboard?.on('keydown', (evento) => this.teclado(evento));
    this.dibujar();
  }

  teclado(evento) {
    if (evento.repeat || evento.ctrlKey || evento.altKey || evento.metaKey) return;
    const tecla = evento.key.toLowerCase();
    if (tecla === 'escape' || tecla === 'm') {
      evento.stopPropagation();
      this.scene.stop();
    } else if (tecla === 't') {
      this.cambiarTab(this.tab === 'pronostico' ? 'laboratorio' : 'pronostico');
    } else if (this.tab === 'pronostico' && ['1', '2', '3'].includes(tecla)) {
      this.cambiarHorizonte(Number(tecla));
    } else if (this.tab === 'pronostico' && (tecla === 'arrowleft' || tecla === 'arrowright')) {
      evento.preventDefault();
      const direccion = tecla === 'arrowleft' ? -1 : 1;
      this.elegirOrigen((this.origen + direccion + ESTADOS.length) % ESTADOS.length);
    } else if (this.tab === 'laboratorio' && tecla === 'enter' && !this.experimento) {
      this.simular();
    }
  }

  cambiarTab(tab) {
    if (this.tab === tab) return;
    this.tab = tab;
    this.dibujar();
  }

  cambiarHorizonte(horizonte) {
    if (this.horizonte === horizonte) return;
    this.horizonte = horizonte;
    this.dibujar();
  }

  elegirOrigen(origen) {
    if (this.origen === origen) return;
    this.origen = origen;
    this.dibujar();
  }

  escribir(x, y, contenido, opciones) {
    const objeto = texto(this, x, y, contenido, opciones);
    this.contenido.add(objeto);
    return objeto;
  }

  botonContenido({ x, y, ancho, etiqueta }, accion, opciones) {
    const control = boton(this, x, y, ancho, 32, etiqueta, accion, opciones);
    this.botonesContenido.push(control);
    return control;
  }

  dibujar() {
    for (const control of this.botonesContenido) control.destruir();
    this.botonesContenido.length = 0;
    this.contenido.removeAll(true);
    const pronostico = this.tab === 'pronostico';
    this.tabs[0].setColor(pronostico ? 0x59457d : FONDO);
    this.tabs[1].setColor(pronostico ? FONDO : 0x59457d);
    const g = this.add.graphics();
    this.contenido.add(g);
    if (pronostico) this.dibujarPronostico(g);
    else this.dibujarLaboratorio(g);
  }

  dibujarPronostico(g) {
    const matriz = CADENA_DEMANDA.potencia(this.horizonte);
    const real = this.sim.demanda.estado;
    this.dibujarGrafo(g, real);
    this.dibujarMatriz(g, matriz);
    this.escribir(58, 385, `Estado ${this.resultado ? 'final' : 'del turno'}: ${ESTADOS[real]}   ·   Elige un nodo para predecir desde él.`, {
      color: hex(PALETA.textoSuave), fontSize: '12px'
    });

    g.fillStyle(FONDO);
    g.fillRect(56, 417, 848, 85);
    g.fillStyle(COLORES[2]);
    g.fillRect(56, 417, 3, 85);
    const alta = ESTADOS.indexOf('Alta');
    this.escribir(75, 430, `Probabilidad de demanda alta en ${this.horizonte * DEMANDA.periodo} s`, {
      fontFamily: FUENTE_TECNICA, fontSize: '21px', fontStyle: 'bold'
    });
    this.escribir(76, 467, `Desde ${ESTADOS[this.origen]} · Fila ${ESTADOS[this.origen]}, columna Alta`, {
      color: hex(PALETA.textoSuave), fontSize: '14px'
    });
    this.escribir(875, 460, FORMATO.format(matriz[this.origen][alta]), {
      color: hex(COLORES[2]), fontFamily: FUENTE_TECNICA, fontSize: '52px', fontStyle: 'bold'
    }).setOrigin(1, 0.5);
  }

  dibujarGrafo(g, real) {
    this.escribir(58, 145, 'Grafo de un paso', {
      fontFamily: FUENTE_TECNICA, fontSize: '19px', fontStyle: 'bold'
    });
    // Los lazos de Baja y Alta quedan debajo; el de Media deja libre el interior.
    NODOS.forEach(({ x, y }, i) => {
      const color = COLORES[i];
      const signo = i === 1 ? -1 : 1;
      const curva = new Phaser.Curves.CubicBezier(
        vector(x - 18, y + 22 * signo), vector(x - 47, y + 62 * signo),
        vector(x + 47, y + 62 * signo), vector(x + 18, y + 22 * signo)
      );
      flecha(g, curva, color, i === this.origen);
      this.escribir(x, y + 62 * signo, FORMATO.format(MATRIZ[i][i]), {
        color: hex(color), fontFamily: MONO, fontSize: '12px'
      }).setOrigin(0.5);
      NODOS.forEach((_, j) => {
        if (i === j) return;
        const arco = arcoEntre(i, j);
        flecha(g, arco.curva, color, i === this.origen);
        this.escribir(arco.etiqueta.x, arco.etiqueta.y, FORMATO.format(MATRIZ[i][j]), {
          color: hex(color), fontFamily: MONO, fontSize: '12px', backgroundColor: hex(PALETA.panel)
        }).setOrigin(0.5);
      });
    });
    NODOS.forEach(({ x, y }, i) => {
      if (i === this.origen) {
        g.fillStyle(COLORES[i], 0.15);
        g.fillCircle(x, y, 36);
      }
      g.fillStyle(FONDO);
      g.fillCircle(x, y, 29);
      g.lineStyle(i === this.origen ? 2.6 : 1.4, COLORES[i], 0.92);
      g.strokeCircle(x, y, 29);
      if (i === real) {
        g.fillStyle(COLORES[i]);
        g.fillCircle(x, y - 23, 3);
      }
      this.escribir(x, y - 4, ESTADOS[i], {
        fontSize: '14px', color: hex(COLORES[i]), fontStyle: 'bold'
      }).setOrigin(0.5);
      this.escribir(x, y + 12, `+${DEMANDA.lotes[i]}`, {
        fontFamily: MONO, fontSize: '11px'
      }).setOrigin(0.5);
      const hit = this.add.circle(x, y, 32, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', (_p, _x, _y, evento) => {
        evento.stopPropagation();
        this.elegirOrigen(i);
      });
      this.contenido.add(hit);
    });
  }

  dibujarMatriz(g, matriz) {
    this.escribir(489, 145, 'Matriz de transición', {
      fontFamily: FUENTE_TECNICA, fontSize: '19px', fontStyle: 'bold'
    });
    for (let n = 1; n <= MAX_HORIZONTE; n++) {
      this.botonContenido({ x: 525 + (n - 1) * 85, y: 194, ancho: 75, etiqueta: `${n} ${n === 1 ? 'paso' : 'pasos'}` },
        () => this.cambiarHorizonte(n), { color: n === this.horizonte ? 0x59457d : FONDO, borde: BORDE });
    }
    const columnas = [625, 700, 775, 859];
    ['Desde → Hacia', ...ESTADOS, 'Suma'].forEach((nombre, i) => {
      this.escribir(i === 0 ? 489 : columnas[i - 1], 226, nombre, {
        fontSize: '12px', color: hex(PALETA.textoSuave)
      }).setOrigin(i === 0 ? 0 : 0.5, 0.5);
    });
    matriz.forEach((fila, i) => {
      const y = 252 + 36 * i;
      const seleccion = i === this.origen;
      g.fillStyle(seleccion ? 0x29334d : FONDO);
      g.fillRect(489, y - 14, 414, 31);
      if (seleccion) {
        g.fillStyle(COLORES[2], 0.23);
        g.fillRect(columnas[2] - 32, y - 14, 64, 31);
      }
      this.escribir(499, y + 1, ESTADOS[i], {
        color: hex(COLORES[i]), fontSize: '14px'
      }).setOrigin(0, 0.5);
      [...fila, fila.reduce((suma, p) => suma + p, 0)].forEach((p, j) => {
        this.escribir(columnas[j], y + 1, FORMATO.format(p), {
          fontFamily: MONO, fontSize: '14px', color: hex(seleccion && j === 2 ? COLORES[2] : PALETA.texto)
        }).setOrigin(0.5);
      });
    });
    const conteos = DEMANDA.conteosIlustrativos[this.origen];
    const total = conteos.reduce((suma, n) => suma + n, 0);
    this.escribir(489, 352, `Fila ${ESTADOS[this.origen]} de P: (${conteos.join(', ')}) ÷ ${total}`, {
      color: hex(PALETA.textoSuave), fontFamily: MONO, fontSize: '12px'
    });
    this.escribir(489, 375, 'Conteos ilustrativos. Para varios pasos se usa Pⁿ.', {
      color: hex(PALETA.textoSuave), fontSize: '12px'
    });
  }

  dibujarLaboratorio(g) {
    const pasos = this.sim.demanda.pasos;
    this.escribir(58, 146, `Trayectoria ${this.resultado ? 'del turno' : 'hasta ahora'}`, {
      fontFamily: FUENTE_TECNICA, fontSize: '20px', fontStyle: 'bold'
    });
    [DEMANDA.inicial, ...pasos.map((paso) => paso.hacia)].forEach((estado, i) => {
      const x = 58 + 69 * i;
      g.fillStyle(COLORES[estado], 0.16);
      g.fillRect(x, 182, 62, 42);
      g.fillStyle(COLORES[estado]);
      g.fillRect(x, 182, 62, 2);
      this.escribir(x + 31, 198, ESTADOS[estado], {
        fontSize: '12px', color: hex(COLORES[estado]), fontStyle: 'bold'
      }).setOrigin(0.5);
      this.escribir(x + 31, 214, i === 0 ? 'Inicio' : `${pasos[i - 1].tiempo} s`, {
        fontSize: '10px', fontFamily: MONO
      }).setOrigin(0.5);
    });
    const ultimo = pasos.at(-1);
    let detalle = this.resultado
      ? 'El turno terminó antes del primer sorteo.'
      : `El primer sorteo ocurre a los ${DEMANDA.periodo} s de simulación.`;
    if (ultimo) {
      const unidad = ultimo.lotes === 1 ? 'lote' : 'lotes';
      detalle = `Último sorteo: U = ${ultimo.u.toFixed(4)} · ${ESTADOS[ultimo.desde]} → ${ESTADOS[ultimo.hacia]} · +${ultimo.lotes} ${unidad}`;
    }
    this.escribir(58, 235, detalle, { fontSize: '13px', color: hex(PALETA.textoSuave) });
    g.lineStyle(1, BORDE);
    g.lineBetween(56, 263, 904, 263);
    g.lineBetween(463, 280, 463, 502);

    const observadas = pasos.length
      ? ESTADOS.map((_, i) => pasos.filter((paso) => paso.hacia === i).length / pasos.length)
      : null;
    this.escribir(58, 280, 'Frecuencia del turno y largo plazo', { fontFamily: FUENTE_TECNICA, fontSize: '19px', fontStyle: 'bold' });
    this.escribir(58, 307, 'La frecuencia usa los pasos jugados; π cumple π = πP.', {
      fontSize: '12px', color: hex(PALETA.textoSuave)
    });
    this.dibujarComparacion(g, 58, 'Turno', 'Estacionaria π', observadas, ESTACIONARIA);

    this.escribir(489, 280, 'Monte Carlo', { fontFamily: FUENTE_TECNICA, fontSize: '19px', fontStyle: 'bold' });
    this.escribir(489, 307, `Estado final tras ${PASOS_POR_TURNO} pasos desde Media.`, {
      fontSize: '12px', color: hex(PALETA.textoSuave)
    });
    const teorica = CADENA_DEMANDA.potencia(PASOS_POR_TURNO)[DEMANDA.inicial];
    this.dibujarComparacion(g, 489, 'Simulación', 'Teórica', this.experimento, teorica);
    const etiqueta = this.experimento ? `${REPETICIONES} turnos simulados` : `Simular ${REPETICIONES} turnos`;
    const control = this.botonContenido({ x: 611, y: 486, ancho: 244, etiqueta }, () => this.simular(),
      { color: 0x59457d, borde: COLORES[2], fontSize: '15px' });
    if (this.experimento) control.setEnabled(false);
  }

  dibujarComparacion(g, x, etiquetaA, etiquetaB, observada, teorica) {
    this.escribir(x + 155, 335, etiquetaA, {
      fontSize: '12px', color: hex(PALETA.textoSuave)
    }).setOrigin(0.5);
    this.escribir(x + 302, 335, etiquetaB, {
      fontSize: '12px', color: hex(PALETA.textoSuave)
    }).setOrigin(0.5);
    ESTADOS.forEach((estado, i) => {
      const y = 365 + i * 33;
      this.escribir(x, y, estado, { fontSize: '14px', color: hex(COLORES[i]) }).setOrigin(0, 0.5);
      [observada?.[i], teorica[i]].forEach((valor, j) => {
        const inicio = x + 99 + j * 147;
        g.fillStyle(FONDO);
        g.fillRect(inicio, y + 8, 112, 4);
        g.fillStyle(COLORES[i], j === 0 ? 1 : 0.55);
        g.fillRect(inicio, y + 8, 112 * (valor ?? 0), 4);
        this.escribir(inicio + 56, y - 1, valor == null ? '—' : FORMATO.format(valor), {
          fontSize: '14px', fontFamily: MONO
        }).setOrigin(0.5);
      });
    });
  }

  simular() {
    this.experimento = simularTurnosDemanda(REPETICIONES, this.sim.semilla ^ 0x85ebca6b);
    this.dibujar();
  }
}

import { CONFIG } from '../config.js';
import { PALETA, hex } from '../arte/paleta.js';
import { sonido } from '../audio/sonido.js';
import { ALTO_BASE, ANCHO_BASE, CALIDAD } from '../vista/calidad.js';
import { configurarCamara } from './camara.js';
import { obtenerGestos, vincularBotonGestos } from '../entrada/gestos.js';
import { boton, FUENTE_TECNICA, MONO, panel, puntosBisel, texto } from './estilos.js';

const MARGEN = 42;
const DERECHA = ANCHO_BASE - MARGEN;
const Y_PANELES = 220;
const ALTO_PANELES = 228;
const ORO = 0xedc884;
const TEXTURA_LOGO = 'logo-dorado';

const PASOS = [
  'Selecciona un tanque para abrir su autómata.',
  'Abre la válvula, pasteuriza y descarga cuando haya frío.',
  'Consulta la Red de Petri para seguir los tokens y las transiciones.',
  'Si un tanque falla, introduce la secuencia CIP con P, S, E, A, Z.',
  'Vigila el radar y activa Cupo_frio antes de llenar el cuarto frío.',
  `Embotella ${CONFIG.VICTORIA.botellasMinimas} lotes en ${CONFIG.DURACION_TURNO / 60} minutos de simulación.`
];

const CONTROLES = [
  [['Clic / toque'], 'Abrir el autómata de un tanque'],
  [['P'], 'Pausar o reanudar'],
  [['R'], 'Ver la red de Petri en vivo'],
  [['I', 'M'], 'Inspector / Demanda Markov'],
  [['1', '2', '4'], 'Cambiar la velocidad'],
  [['V'], 'Alternar vista 3D / 2D'],
  [['Esc'], 'Cerrar panel'],
  [['F1'], 'Mostrar FPS y tiempo'],
  [['Arrastre', 'Rueda'], 'Mover la cámara y ajustar el zoom']
];

function logoDorado(escena, x, y) {
  if (!escena.textures.exists(TEXTURA_LOGO)) {
    const textura = escena.textures.createCanvas(TEXTURA_LOGO, 1, 1);
    const ctx = textura.getContext();
    const marca = 'DairyCraft';
    const fuente = `bold 86px ${FUENTE_TECNICA}`;
    ctx.font = fuente;
    const ancho = Math.ceil(ctx.measureText(marca).width) + 22;
    textura.setSize(Math.ceil(ancho * CALIDAD), Math.ceil(100 * CALIDAD));

    ctx.scale(CALIDAD, CALIDAD);
    ctx.transform(1, 0, -0.10, 1, 0, 0);
    ctx.font = fuente;
    ctx.lineJoin = 'round';

    const oro = ctx.createLinearGradient(0, 11, 0, 80);
    oro.addColorStop(0, '#fff1c9');
    oro.addColorStop(0.42, '#efc67c');
    oro.addColorStop(0.59, '#ba742f');
    oro.addColorStop(0.84, '#dba457');
    oro.addColorStop(1, '#f9d68e');

    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 8 * CALIDAD;
    ctx.shadowOffsetY = 3 * CALIDAD;
    ctx.fillStyle = '#59391f';
    ctx.fillText(marca, 13, 81);
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = '#dbae6c';
    ctx.strokeText(marca, 13, 76);
    ctx.fillStyle = oro;
    ctx.fillText(marca, 13, 76);
    textura.refresh();
  }

  return escena.add.image(x, y, TEXTURA_LOGO).setOrigin(0).setScale(1 / CALIDAD);
}

function tecla(escena, grafico, x, y, etiqueta) {
  const t = texto(escena, 0, y, etiqueta, {
    fontFamily: MONO, fontSize: '9px', fontStyle: 'bold', color: hex(PALETA.texto)
  }).setOrigin(0.5);
  const ancho = Math.max(19, t.width + 10);
  t.setX(x + ancho / 2);
  grafico.fillStyle(0x030609, 0.9);
  grafico.fillPoints(puntosBisel(x, y - 6, ancho, 15, 2), true);
  const cara = puntosBisel(x, y - 7, ancho, 14, 2);
  grafico.fillStyle(0x202c36);
  grafico.fillPoints(cara, true);
  grafico.lineStyle(0.8, PALETA.metal, 0.64);
  grafico.strokePoints(cara, true);
  grafico.lineStyle(0.7, PALETA.metalClaro, 0.28);
  grafico.lineBetween(x + 3, y - 5.5, x + ancho - 2, y - 5.5);
  return ancho;
}

export class Titulo extends Phaser.Scene {
  constructor() {
    super('Titulo');
  }

  create() {
    configurarCamara(this).setBackgroundColor('#070d12');
    if (this.textures.exists('diorama-portada')) {
      this.add.image(0, 0, 'diorama-portada').setOrigin(0).setDisplaySize(ANCHO_BASE, ALTO_BASE);
    }
    this.crearMarca();
    this.crearInstrucciones();
    this.crearControles();
    this.crearPie();
  }

  crearMarca() {
    const g = this.add.graphics();
    const yChip = 34;
    const etiqueta = texto(this, MARGEN + 23, yChip + 11, 'AUTÓMATAS · PETRI · MARKOV', {
      color: hex(PALETA.frio), fontFamily: MONO, fontSize: '9px', fontStyle: 'bold', letterSpacing: 0.8
    }).setOrigin(0, 0.5);
    const chip = puntosBisel(MARGEN, yChip, etiqueta.width + 35, 22, 6);
    g.fillStyle(0x0d252c, 0.86);
    g.fillPoints(chip, true);
    g.lineStyle(1, PALETA.frio, 0.64);
    g.strokePoints(chip, true);
    g.fillStyle(PALETA.frio, 0.20);
    g.fillCircle(MARGEN + 12, yChip + 11, 4.6);
    g.fillStyle(PALETA.frio, 0.95);
    g.fillCircle(MARGEN + 12, yChip + 11, 2.1);

    const logo = logoDorado(this, MARGEN - 6, 64);
    const xPlaca = logo.x + logo.displayWidth + 2;
    const yPlaca = 102;
    const placa = puntosBisel(xPlaca, yPlaca, 88, 42, 10);
    g.fillStyle(0x100f11, 0.94);
    g.fillPoints(placa, true);
    g.lineStyle(1.4, ORO, 0.94);
    g.strokePoints(placa, true);
    g.lineStyle(1, ORO, 0.24);
    g.strokePoints(puntosBisel(xPlaca + 3, yPlaca + 3, 82, 36, 8), true);
    texto(this, xPlaca + 44, yPlaca + 20, '2.5D', {
      fontFamily: FUENTE_TECNICA, color: hex(ORO), fontStyle: 'bold', fontSize: '31px'
    }).setOrigin(0.5);

    g.lineStyle(1, ORO, 0.46);
    g.lineBetween(MARGEN, 156, 466, 156);
    g.fillStyle(ORO);
    g.fillRect(MARGEN, 155, 37, 2);
    texto(this, MARGEN, 165, 'Planta pasteurizadora y láctea · simulador isométrico', {
      fontSize: '17px', fontStyle: 'bold'
    });
    texto(this, MARGEN, 192, 'MODELADO Y SIMULACIÓN DE SISTEMAS DE EVENTOS DISCRETOS · FASE 1', {
      color: hex(ORO), fontFamily: MONO, fontSize: '9px', letterSpacing: 0.5
    });
  }

  encabezadoPanel(x, ancho, titulo) {
    const g = panel(this, x, Y_PANELES, ancho, ALTO_PANELES, 0.80, 0x647481);
    g.fillStyle(PALETA.acento, 0.9);
    g.fillRect(x + 17, Y_PANELES + 20, 3, 10);
    texto(this, x + 28, Y_PANELES + 13, titulo, {
      fontFamily: FUENTE_TECNICA, fontSize: '20px', fontStyle: 'bold',
      color: hex(ORO), letterSpacing: 1.2
    });
    g.lineStyle(1, PALETA.metal, 0.26);
    g.lineBetween(x + 17, Y_PANELES + 42, x + ancho - 17, Y_PANELES + 42);
    return g;
  }

  crearInstrucciones() {
    const g = this.encabezadoPanel(MARGEN, 524, 'CÓMO JUGAR');
    const x = MARGEN + 27;
    PASOS.forEach((paso, i) => {
      const y = Y_PANELES + 60 + i * 28;
      const objetivo = i === PASOS.length - 1;
      const hexagono = [
        { x: x - 5, y: y - 8 }, { x: x + 5, y: y - 8 }, { x: x + 10, y },
        { x: x + 5, y: y + 8 }, { x: x - 5, y: y + 8 }, { x: x - 10, y }
      ];
      g.fillStyle(ORO, objetivo ? 0.26 : 0.10);
      g.fillPoints(hexagono, true);
      g.lineStyle(1, ORO, objetivo ? 0.9 : 0.62);
      g.strokePoints(hexagono, true);
      texto(this, x, y, String(i + 1), {
        fontFamily: MONO, fontSize: '10px', fontStyle: 'bold', color: hex(ORO)
      }).setOrigin(0.5);
      texto(this, x + 22, y, paso, {
        fontSize: '13px', color: hex(objetivo ? ORO : PALETA.texto), fontStyle: objetivo ? 'bold' : 'normal'
      }).setOrigin(0, 0.5);
      if (!objetivo) {
        g.lineStyle(1, PALETA.metal, 0.12);
        g.lineBetween(x + 22, y + 14, MARGEN + 507, y + 14);
      }
    });
  }

  crearControles() {
    const ancho = 332;
    const x = DERECHA - ancho;
    const g = this.encabezadoPanel(x, ancho, 'CONTROLES');
    CONTROLES.forEach(([teclas, accion], i) => {
      const y = Y_PANELES + 57 + i * 18.5;
      let inicio = x + 17;
      for (const etiqueta of teclas) inicio += tecla(this, g, inicio, y, etiqueta) + 4;
      texto(this, x + 123, y, accion, {
        fontSize: '11.5px', color: hex(PALETA.texto)
      }).setOrigin(0, 0.5);
    });
  }

  crearPie() {
    const iniciarMarkov = () => this.scene.start('Planta', { modoMarkov: true });
    boton(this, MARGEN + 118, 478, 236, 42, '▶  Turno Markov', iniciarMarkov, {
      color: 0x5d4199, hover: 0x8664c6, borde: PALETA.demanda[2],
      textoColor: 0xf3eaff, fontSize: '21px', principal: true
    });
    boton(this, 428, 478, 128, 34, 'Turno clásico', () => this.scene.start('Planta'), {
      color: PALETA.panel, borde: PALETA.metal, fontSize: '14px'
    });
    this.input.keyboard?.once('keydown-ENTER', () => {
      sonido.asegurar();
      sonido.clic();
      iniciarMarkov();
    });

    const g = this.add.graphics();
    tecla(this, g, MARGEN + 253, 478, 'Enter');
    boton(this, 694, 478, 156, 34, 'Mesa de Tokens', () => this.scene.start('MesaTokens'), {
      color: PALETA.panel, hover: PALETA.panelBorde, borde: ORO, fontSize: '15px'
    });
    const gestos = obtenerGestos(this.game);
    vincularBotonGestos(this, boton(this, 854, 478, 128, 34, 'Gestos: no', () => gestos.alternar(), {
      color: PALETA.panel, hover: PALETA.panelBorde, borde: PALETA.frio, fontSize: '14px'
    }));
    texto(this, DERECHA, 498, 'G alterna · Esc apaga', {
      color: hex(PALETA.textoSuave), fontSize: '10px'
    }).setOrigin(1, 0);
    g.lineStyle(1, PALETA.metal, 0.29);
    g.lineBetween(MARGEN, 512, DERECHA, 512);
    g.fillStyle(ORO, 0.74);
    g.fillRect(MARGEN, 511, 30, 2);
    texto(this, MARGEN, 526, 'EQUIPO', {
      color: hex(ORO), fontFamily: MONO, fontSize: '9px', letterSpacing: 0.9
    }).setOrigin(0, 0.5);
    texto(this, MARGEN + 53, 526, 'Deivid Peñaloza · Paula Mendoza · Fabian Garcia · Daniel Castellanos', {
      fontSize: '10px', color: hex(PALETA.textoSuave)
    }).setOrigin(0, 0.5);
    texto(this, DERECHA, 526, 'PHASER 4.2.1 · THREE.JS · VITE', {
      color: hex(PALETA.textoSuave), fontFamily: MONO, fontSize: '9px'
    }).setOrigin(1, 0.5);
  }
}

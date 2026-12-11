import tanqueJson from '../sed/modelos/tanque.json' with { type: 'json' };
import reparacionJson from '../sed/modelos/reparacion.json' with { type: 'json' };
import { Lenguaje } from '../sed/lenguaje.js';
import { PALETA, hex, colorEstado } from '../arte/paleta.js';
import { dibujarArista, dibujarNodo } from '../arte/dibujos.js';
import { texto, boton, panel, puntosBisel, FUENTE_TECNICA, MONO } from './estilos.js';
import { GESTOS_TANQUE } from '../entrada/reconocerGestos.js';
import { nivelTanque } from '../juego/simulador.js';
import { configurarCamara } from './camara.js';

const FLECHAS_GESTOS = Object.fromEntries(Object.values(GESTOS_TANQUE).map(({ evento, flecha }) => [evento, flecha]));

const ORIGEN = { x: 552, y: 62 };
const R = 21;
const CARACTERES_CIP_VISIBLES = 26;
const PUNTOS = tanqueJson.posiciones;
const nodoPos = (estado) => ({
  x: ORIGEN.x + (PUNTOS[estado]?.[0] ?? 180),
  y: ORIGEN.y + (PUNTOS[estado]?.[1] ?? 180)
});

const CURVAS = {
  'Enfriando>Vacio': 78,
  'Llenando>Fallo': -28,
  'Pasteurizando>Fallo': 0,
  'Enfriando>Fallo': 55,
  'Fallo>Lavado_CIP': 0,
  'Lavado_CIP>Vacio': 92,
  'Vacio>Llenando': 0,
  'Llenando>Pasteurizando': 0,
  'Pasteurizando>Enfriando': 0
};

function construirAristas() {
  const mapa = new Map();
  const lista = [];
  for (const [origen, eventoId, destino] of tanqueJson.transiciones) {
    const clave = `${origen}>${destino}`;
    if (!mapa.has(clave)) {
      const item = { origen, destino, codigos: [], clave };
      mapa.set(clave, item);
      lista.push(item);
    }
    const ev = tanqueJson.eventos.find((e) => e.id === eventoId);
    if (ev && !mapa.get(clave).codigos.includes(ev.codigo)) mapa.get(clave).codigos.push(ev.codigo);
  }
  return lista;
}

const ARISTAS = construirAristas();

// Color del botón (y del LED) según la clase del evento: forzado ámbar,
// disponible verde, bloqueado rojo, no controlable gris metálico.
const colorEvento = (ev) =>
  ev.id === 'perdida_temp' ? 0xf08a3c :
  ev.color === 'verde' ? PALETA.operacion :
  ev.color === 'rojo' ? PALETA.fallo :
  PALETA.metalOscuro;

export class HUDMaquina extends Phaser.Scene {
  constructor() {
    super('HUDMaquina');
  }

  init(data) {
    this.sim = data.simulador;
    this.tanqueId = data.tanqueId;
    this.suscripciones = [];
    this.lenguaje = new Lenguaje(reparacionJson);
    this.palabra = '';
    this.error = '';
    this.opcionCIP = 0;
    this.consolaActiva = false;
    this.estadoAnterior = null;
    this.chipEstado = null;
    this.firmaGrafo = null;
    this.firmaLED = null;
    this.eventosActuales = [];
    this.eventoResaltado = null;
    this.siguienteRevision = 0;
    this.botonesEventos = [];
    this.consolaObjetos = [];
  }

  create() {
    configurarCamara(this);
    // El lanzamiento puede quedar en cola detrás de HUDJuego; al crear la
    // escena nos aseguramos de quedar por encima del HUD de partida.
    this.scene.bringToTop('HUDMaquina');
    // Fondo interactivo del panel: aísla los clics de la planta.
    this.add.rectangle(742, 266, 428, 524, 0x000000, 0.001)
      .setDepth(0)
      .setInteractive();

    panel(this, 528, 4, 428, 524);
    this.tanque = this.sim.tanque(this.tanqueId);
    this.crearEncabezado();
    this.cerrarBoton = boton(this, 928, 32, 24, 24, '×', () => this.cerrar(), {
      color: PALETA.metalOscuro,
      hover: PALETA.fallo,
      fontSize: '14px'
    });

    this.graficosGrafo = this.add.graphics().setDepth(10);
    this.graficosFlash = this.add.graphics().setDepth(12);
    this.graficosLED = this.add.graphics().setDepth(13);
    this.crearGrafoEstatico();
    this.crearConsola();
    this.crearTextosInferiores();
    this.conectarEventos();
    this.actualizar(true);

    this.input.keyboard.on('keydown', (event) => this.tecla(event));
    this.events.once('shutdown', () => {
      for (const off of this.suscripciones) off();
      this.suscripciones = [];
    });
  }

  crearEncabezado() {
    // Franja técnica del encabezado: biselada como el panel, con muesca dorada
    // al extremo izquierdo y filos superior/inferior.
    const e = this.add.graphics();
    const pts = puntosBisel(548, 14, 358, 22, 5);
    e.fillStyle(PALETA.fondo, 0.5);
    e.fillPoints(pts, true);
    e.lineStyle(1, PALETA.panelBorde, 0.5);
    e.strokePoints(pts, true);
    e.lineStyle(1, PALETA.leche, 0.07);
    e.lineBetween(555, 15.5, 903, 15.5);
    e.lineStyle(1, 0x000000, 0.3);
    e.lineBetween(555, 34.5, 901, 34.5);
    e.fillStyle(PALETA.acento, 0.95);
    e.fillRect(549, 20, 2.5, 10);

    this.nombreTexto = texto(this, 559, 25, this.tanque.nombre.toUpperCase(), {
      fontFamily: FUENTE_TECNICA,
      fontSize: '16px',
      color: hex(PALETA.leche),
      fontStyle: 'bold',
      letterSpacing: 2
    }).setOrigin(0, 0.5);

    // Chip de estado: rectangulito oscuro con borde del color del estado y el
    // nombre del estado dentro, en mono. El ancho se ajusta al texto.
    this.estadoChip = this.add.rectangle(898, 25, 40, 16, PALETA.fondo, 0.92)
      .setOrigin(1, 0.5);
    this.estadoChipTexto = texto(this, 890, 25, '', {
      fontSize: '10px',
      color: hex(PALETA.texto),
      fontFamily: MONO,
      fontStyle: 'bold'
    }).setOrigin(1, 0.5);

    this.pistaNivel = this.add.rectangle(680, 25, 84, 6, PALETA.panelBorde).setOrigin(0, 0.5);
    this.barraNivel = this.add.rectangle(680, 25, 84, 6, PALETA.leche).setOrigin(0, 0.5);
    this.textoNivel = texto(this, 772, 25, '', { fontSize: '10px', fontFamily: MONO }).setOrigin(0, 0.5);
  }

  crearGrafoEstatico() {
    const marco = this.add.graphics();
    const area = puntosBisel(540, 48, 404, 357, 8);
    marco.fillStyle(PALETA.fondo, 0.66);
    marco.fillPoints(area, true);
    marco.lineStyle(1, PALETA.panelBorde, 0.8);
    marco.strokePoints(area, true);
    texto(this, 552, 57, 'AUTÓMATA DEL TANQUE', {
      fontSize: '9px', fontFamily: MONO, color: hex(PALETA.frio)
    });

    // Etiquetas de los estados
    for (const estado of tanqueJson.estados) {
      const p = nodoPos(estado);
      texto(this, p.x, p.y + R + 5, estado, {
        fontSize: '9px',
        color: hex(PALETA.textoSuave),
        align: 'center'
      }).setOrigin(0.5, 0).setDepth(11);
    }

    // Etiquetas de las aristas (se dibujan aparte del grafo dinámico)
    this.etiquetasAristas = [];
    for (const arista of ARISTAS) {
      const a = nodoPos(arista.origen);
      const b = nodoPos(arista.destino);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const largo = Math.hypot(dx, dy) || 1;
      const x1 = a.x + (dx / largo) * (R + 3);
      const y1 = a.y + (dy / largo) * (R + 3);
      const x2 = b.x - (dx / largo) * (R + 5);
      const y2 = b.y - (dy / largo) * (R + 5);
      const g = this.add.graphics().setDepth(9);
      const punto = dibujarArista(g, x1, y1, x2, y2, PALETA.panelBorde, CURVAS[arista.clave] ?? 0, 1.5, 0.9);
      const t = texto(this, punto.x, punto.y, arista.codigos.join(','), {
        fontSize: '8px',
        color: hex(PALETA.acento),
        fontFamily: MONO,
        align: 'center'
      }).setOrigin(0.5).setDepth(13);
      t.setShadow(0, 0, '#000000', 3);
      this.etiquetasAristas.push(t);
    }

    // Flecha de estado inicial
    const v = nodoPos('Vacio');
    const g = this.add.graphics().setDepth(13);
    g.lineStyle(1.5, PALETA.textoSuave, 0.9);
    g.lineBetween(v.x, v.y - R - 22, v.x, v.y - R - 4);
    g.fillStyle(PALETA.textoSuave, 0.9);
    g.fillTriangle(v.x, v.y - R - 2, v.x - 4, v.y - R - 9, v.x + 4, v.y - R - 9);
    texto(this, v.x + 6, v.y - R - 28, 'inicio', {
      fontSize: '8px',
      color: hex(PALETA.textoSuave)
    });
  }

  crearTextosInferiores() {
    this.historialTexto = texto(this, 552, 490, '', {
      fontSize: '9px',
      color: hex(PALETA.textoSuave),
      fontFamily: MONO,
      wordWrap: { width: 380 }
    });
    this.razonTexto = texto(this, 552, 508, '', {
      fontSize: '8px',
      color: hex(PALETA.textoSuave),
      wordWrap: { width: 380 }
    });
  }

  crearConsola() {
    const visible = false;

    // Marco de terminal hundido: cuerpo PALETA.fondo con borde de 1px, sombra
    // interior arriba y filo claro abajo (se dibuja una sola vez).
    this.consolaMarco = this.add.graphics().setVisible(visible);
    const m = this.consolaMarco;
    const x = 538;
    const y = 416;
    const w = 408;
    const h = 102;
    const corte = 5;
    const pts = puntosBisel(x, y, w, h, corte);
    m.fillStyle(0x000000, 0.3);
    m.fillPoints(puntosBisel(x + 1, y + 2, w, h, corte), true);
    m.fillStyle(PALETA.fondo, 0.92);
    m.fillPoints(pts, true);
    m.lineStyle(1, PALETA.panelBorde, 0.75);
    m.strokePoints(pts, true);
    m.lineStyle(1, 0x000000, 0.45);
    m.lineBetween(x + corte, y + 1.5, x + w - 3, y + 1.5);
    m.lineStyle(1, PALETA.leche, 0.06);
    m.lineBetween(x + 3, y + h - 1.5, x + w - corte, y + h - 1.5);
    m.fillStyle(PALETA.acento, 0.9);
    m.fillRect(x + 7, y + 0.5, 3, 3);

    this.consolaTitulo = texto(this, 552, 424, 'CONSOLA CIP · P(SE)+AEZ', {
      fontSize: '10px',
      color: hex(PALETA.acento),
      fontFamily: MONO,
      fontStyle: 'bold',
      letterSpacing: 1
    }).setVisible(visible);
    this.consolaPrompt = texto(this, 552, 438, '>', {
      fontSize: '18px',
      color: hex(PALETA.acento),
      fontFamily: MONO,
      fontStyle: 'bold'
    }).setVisible(visible);
    this.consolaPalabra = texto(this, 568, 438, '', {
      fontSize: '18px',
      color: hex(PALETA.leche),
      fontFamily: MONO,
      fontStyle: 'bold'
    }).setVisible(visible);
    this.consolaDFA = texto(this, 938, 440, '', {
      fontSize: '10px',
      color: hex(PALETA.textoSuave),
      fontFamily: MONO
    }).setOrigin(1, 0).setVisible(visible);
    this.consolaError = texto(this, 552, 506, '', {
      fontSize: '9px',
      color: hex(PALETA.fallo),
      fontStyle: 'bold',
      wordWrap: { width: 380 }
    }).setVisible(visible);

    this.consolaGestos = texto(this, 552, 486,
      '2 dedos: ↑ añade · → elige · ← borra · ↓ valida · Baja el dedo medio', {
        fontSize: '8px',
        color: hex(PALETA.acento),
        fontFamily: MONO
      }).setVisible(visible);
    this.consolaObjetos.push(
      this.consolaMarco, this.consolaTitulo, this.consolaPrompt,
      this.consolaPalabra, this.consolaDFA, this.consolaError
    );
    this.botonesCIP = this.lenguaje.simbolos.map((s, i) => {
      const b = boton(this, 568 + i * 38, 468, 36, 28, s, () => this.agregarSimbolo(s), {
        color: PALETA.metalOscuro,
        hover: PALETA.mantenimiento,
        fontSize: '12px',
        textoColor: PALETA.leche
      });
      b.fondo.setVisible(visible);
      b.label.setVisible(visible);
      this.consolaObjetos.push(b);
      return b;
    });
    const validar = boton(this, 783, 468, 66, 24, 'Validar', () => this.validar(), {
      color: PALETA.operacion,
      hover: 0x38b86c,
      fontSize: '10px',
      textoColor: PALETA.leche
    });
    const borrar = boton(this, 850, 468, 56, 24, 'Borrar', () => this.borrar(), {
      color: PALETA.metalOscuro,
      hover: PALETA.panelBorde,
      fontSize: '9px'
    });
    const ayuda = boton(this, 912, 468, 56, 24, 'Ayuda', () => this.ayuda(), {
      color: PALETA.metalOscuro,
      hover: PALETA.acento,
      fontSize: '9px'
    });
    for (const b of [validar, borrar, ayuda]) {
      b.fondo.setVisible(visible);
      b.label.setVisible(visible);
      this.consolaObjetos.push(b);
    }
    this.consolaAyuda = texto(this, 552, 490, '', {
      fontSize: '8px',
      color: hex(PALETA.acento),
      wordWrap: { width: 380 }
    }).setVisible(visible);
    this.consolaObjetos.push(this.consolaAyuda);
  }

  conectarEventos() {
    this.suscripciones.push(this.sim.emisor.on('cambio', () => this.actualizar(false)));
    this.suscripciones.push(this.sim.emisor.on('fin', () => this.actualizar(false)));
    if (this.game.gestos) {
      this.suscripciones.push(this.game.gestos.emisor.on('estado', () => this.actualizar(false)));
    }
  }

  tecla(event) {
    if (!this.consolaActiva) {
      if (event.key === 'Escape') this.cerrar();
      return;
    }
    const k = event.key.toUpperCase();
    if ('PSEAZ'.includes(k) && k.length === 1) {
      event.stopPropagation?.();
      this.agregarSimbolo(k);
    } else if (k === 'ENTER') {
      event.preventDefault?.();
      this.validar();
    } else if (k === 'BACKSPACE') {
      event.preventDefault?.();
      this.borrar();
    } else if (k === 'ESCAPE') {
      this.cerrar();
    }
  }

  agregarSimbolo(s) {
    const r = this.lenguaje.avanzar(s);
    if (!r.ok) {
      const esperado = r.esperado?.length ? ` Esperado: ${r.esperado.join(' / ')}.` : '';
      this.error = `${r.motivo}${esperado}`;
    } else {
      this.error = '';
      this.palabra = this.lenguaje.palabra;
      this.opcionCIP = 0;
    }
    this.actualizarConsola();
  }

  borrar() {
    this.palabra = this.palabra.slice(0, -1);
    this.lenguaje.reiniciar();
    for (const ch of this.palabra) this.lenguaje.avanzar(ch);
    this.error = '';
    this.opcionCIP = 0;
    this.actualizarConsola();
  }

  barridoCIP(direccion) {
    const opciones = this.lenguaje.siguientes();
    switch (direccion) {
      case 'arriba':
        if (opciones.length) this.agregarSimbolo(opciones[this.opcionCIP]);
        break;
      case 'derecha':
        if (!opciones.length) break;
        this.opcionCIP = (this.opcionCIP + 1) % opciones.length;
        this.actualizarConsola();
        break;
      case 'izquierda':
        this.borrar();
        break;
      case 'abajo':
        this.validar();
        break;
    }
  }

  validar() {
    if (!this.palabra) {
      this.error = 'Escribe al menos la palabra P antes de validar.';
      this.actualizarConsola();
      return;
    }
    const r = this.sim.reparar(this.tanqueId, this.palabra);
    if (r.ok) {
      this.palabra = '';
      this.error = '';
      this.lenguaje.reiniciar();
    } else {
      this.error = 'La palabra no pertenece a L; la máquina sigue en Lavado_CIP.';
    }
    this.actualizarConsola();
    this.actualizar(false);
  }

  ayuda() {
    this.sim.pedirAyuda(this.tanqueId);
    this.actualizar(false);
  }

  cerrar() {
    this.scene.stop();
  }

  actualizar(inicial = false) {
    const t = this.sim.tanque(this.tanqueId);
    if (!t) return;
    const estado = t.automata.estado;
    const firma = `${estado}|${t.automata.historial.length}`;
    const cambioEstado = estado !== this.estadoAnterior;
    this.estadoAnterior = estado;
    this.consolaActiva = estado === 'Lavado_CIP';

    this.nombreTexto.setText(t.nombre.toUpperCase());
    if (estado !== this.chipEstado) {
      this.chipEstado = estado;
      const c = colorEstado(estado);
      this.estadoChipTexto.setText(estado);
      this.estadoChip.setSize(this.estadoChipTexto.width + 16, 16);
      this.estadoChip.setStrokeStyle(1, c, 0.95);
      this.estadoChipTexto.setColor(hex(c));
    }

    if (inicial || cambioEstado) {
      this.lenguaje = new Lenguaje(reparacionJson);
      this.palabra = '';
      this.error = '';
      this.opcionCIP = 0;
    }
    if (firma !== this.firmaGrafo) {
      this.firmaGrafo = firma;
      this.dibujarGrafo(estado, t.automata.historial[t.automata.historial.length - 1]);
    }
    this.actualizarEventos();
    if (this.consolaActiva) this.actualizarConsola();
    this.actualizarVisibilidad();
    this.historialTexto.setText(`Historial (10): ${t.automata.historialCodigos(10).join(' ')}`);
  }

  actualizarEventos() {
    this.actualizarNivel();
    this.eventosActuales = this.sim.eventosHUD(this.tanqueId);
    this.crearBotonesEventos(this.eventosActuales);
    this.actualizarRazon();
  }

  actualizarNivel() {
    const llenando = this.tanque.automata.estado === 'Llenando';
    this.pistaNivel.setVisible(llenando);
    this.barraNivel.setVisible(llenando);
    this.textoNivel.setVisible(llenando);
    if (!llenando) return;
    const nivel = nivelTanque(this.tanque, this.sim.reloj.tiempo);
    this.barraNivel.setScale(nivel, 1);
    this.textoNivel.setText(`${Math.floor(nivel * 100)} %`);
  }

  actualizarRazon() {
    const resaltado = this.eventosActuales.find((e) => e.id === this.eventoResaltado);
    const rojo = this.eventosActuales.find((e) => e.color === 'rojo');
    this.razonTexto.setText(resaltado?.razon ?? rojo?.razon ?? 'Todos los eventos del estado actual están disponibles.');
    const color = hex(resaltado && !resaltado.habilitado ? PALETA.fallo : PALETA.textoSuave);
    if (this.razonTexto.style.color !== color) this.razonTexto.setColor(color);
  }

  actualizarVisibilidad() {
    const visible = this.consolaActiva;
    const gestos = this.game.gestos?.estado === 'activo';
    this.consolaGestos.setVisible(visible && gestos);
    for (const obj of this.consolaObjetos) {
      if (obj.fondo) {
        obj.fondo.setVisible(visible);
        obj.label.setVisible(visible);
      } else {
        obj.setVisible(visible);
      }
    }
    this.historialTexto.setVisible(!visible);
    this.razonTexto.setVisible(!visible);
    this.graficosLED.setVisible(!visible);
    for (const b of this.botonesEventos) {
      b.fondo.setVisible(!visible);
      b.label.setVisible(!visible);
    }
    if (visible) {
      const t = this.sim.tanque(this.tanqueId);
      this.consolaAyuda.setY(gestos ? 495 : 490);
      this.consolaAyuda.setText(t.ayuda
        ? `L = ${reparacionJson.regex}  ·  ayuda mostrada (−5 pts)`
        : 'P preenjuague · S soda · E enjuague · A ácido · Z sanitizar');
    }
  }

  actualizarConsola() {
    // La receta admite ciclos: solo se desplaza su vista, se valida completa.
    const visible = this.palabra.length > CARACTERES_CIP_VISIBLES
      ? `…${this.palabra.slice(1 - CARACTERES_CIP_VISIBLES)}`
      : this.palabra;
    this.consolaPalabra.setText(visible || '· · ·');
    this.consolaDFA.setText(`DFA: ${this.lenguaje.estado}${this.lenguaje.esValida() ? ' ✓' : ''}`);
    this.consolaDFA.setColor(hex(this.lenguaje.esValida() ? PALETA.operacion : PALETA.textoSuave));
    const opciones = this.lenguaje.siguientes();
    const seleccion = this.game.gestos?.estado === 'activo' ? opciones[this.opcionCIP] : undefined;
    const indice = this.lenguaje.simbolos.indexOf(seleccion);
    this.botonesCIP.forEach((b, i) => b.setColor(i === indice ? PALETA.mantenimiento : PALETA.metalOscuro));
    if (this.error) {
      this.consolaError.setText(this.error);
      this.consolaError.setColor(hex(PALETA.fallo));
    } else {
      this.consolaError.setText(`Esperado: ${opciones.join(' / ') || '—'}${seleccion ? ` · Selección: ${seleccion}` : ''}`);
      this.consolaError.setColor(hex(PALETA.acento));
      this.consolaError.setColor(hex(PALETA.textoSuave));
    }
  }

  dibujarGrafo(estado, ultimoEvento) {
    this.graficosGrafo.clear();
    // nodos
    for (const q of tanqueJson.estados) {
      const p = nodoPos(q);
      dibujarNodo(this.graficosGrafo, p.x, p.y, {
        actual: q === estado,
        marcado: tanqueJson.marcados.includes(q),
        color: colorEstado(q),
        r: R
      });
    }

    // flash de la última transición
    this.graficosFlash.clear();
    if (ultimoEvento) {
      for (const [origen, eventoId, destino] of tanqueJson.transiciones) {
        if (eventoId !== ultimoEvento) continue;
        const a = nodoPos(origen);
        const b = nodoPos(destino);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const largo = Math.hypot(dx, dy) || 1;
        const x1 = a.x + (dx / largo) * (R + 2);
        const y1 = a.y + (dy / largo) * (R + 2);
        const x2 = b.x - (dx / largo) * (R + 4);
        const y2 = b.y - (dy / largo) * (R + 4);
        const valor = { alpha: 1 };
        const curva = CURVAS[`${origen}>${destino}`] ?? 0;
        this.tweens.add({
          targets: valor,
          alpha: 0,
          duration: 500,
          onUpdate: () => {
            this.graficosFlash.clear();
            dibujarArista(this.graficosFlash, x1, y1, x2, y2, PALETA.acento, curva, 3, valor.alpha * 0.8);
          },
          onComplete: () => this.graficosFlash.clear()
        });
        break;
      }
    }
  }

  dibujarLEDs(eventos) {
    const firma = eventos.map((e) => colorEvento(e)).join(',');
    if (firma === this.firmaLED) return;
    this.firmaLED = firma;
    const g = this.graficosLED;
    g.clear();
    eventos.forEach((ev, i) => {
      const x = 543;
      const y = 426 + i * 26;
      const c = colorEvento(ev);
      // LED circular: halo tenue, base oscura y punto brillante con brillo.
      g.fillStyle(c, 0.13);
      g.fillCircle(x, y, 6.2);
      g.fillStyle(PALETA.fondo, 0.9);
      g.fillCircle(x, y, 4.4);
      g.fillStyle(c, 0.95);
      g.fillCircle(x, y, 3.1);
      g.fillStyle(PALETA.leche, 0.45);
      g.fillCircle(x - 1, y - 1, 1);
    });
  }

  crearBotonesEventos(eventos) {
    const gestos = this.game.gestos?.estado === 'activo' && !this.sim.pausado;
    const ids = `${eventos.map((e) => e.id).join(',')}|${gestos}`;
    const etiqueta = (ev) => {
      if (ev.id === 'perdida_temp') return `${ev.codigo} · Forzar pérdida de temperatura`;
      const flecha = gestos && ev.habilitado && FLECHAS_GESTOS[ev.id];
      return `${ev.codigo} · ${ev.nombre}${flecha ? `   /   desliza 2 dedos ${flecha}` : ''}`;
    };
    this.dibujarLEDs(eventos);
    if (this.idsEventos === ids && this.botonesEventos.length === eventos.length) {
      eventos.forEach((ev, i) => {
        this.botonesEventos[i].setColor(colorEvento(ev));
        this.botonesEventos[i].setLabel(etiqueta(ev));
      });
      return;
    }
    for (const b of this.botonesEventos) b.destruir();
    this.botonesEventos = [];
    this.idsEventos = ids;
    eventos.forEach((ev, i) => {
      const esForzar = ev.id === 'perdida_temp';
      const b = boton(this, 742, 426 + i * 26, 380, 23, etiqueta(ev), () => {
        if (esForzar) {
          this.sim.solicitarEvento(this.tanqueId, ev.id);
          this.actualizar(false);
          return;
        }
        if (!ev.controlable) {
          this.eventoResaltado = ev.id;
          this.actualizarRazon();
          return;
        }
        this.sim.solicitarEvento(this.tanqueId, ev.id);
        this.actualizar(false);
      }, {
        color: colorEvento(ev),
        hover: esForzar ? 0xd4772a : ev.color === 'rojo' ? 0xa83232 : PALETA.panelBorde,
        fontSize: '10px',
        textoColor: PALETA.texto
      });
      b.fondo.on('pointerover', () => {
        this.eventoResaltado = ev.id;
        this.actualizarRazon();
      });
      b.fondo.on('pointerout', () => {
        this.eventoResaltado = null;
        this.actualizarRazon();
      });
      b.fondo.setDepth(14);
      b.label.setDepth(15);
      this.botonesEventos.push(b);
    });
  }

  update(tiempo) {
    if (this.sim.pausado || tiempo < this.siguienteRevision) return;
    if (this.estadoAnterior === 'Llenando' || this.estadoAnterior === 'Enfriando') {
      this.siguienteRevision = tiempo + 100;
      this.actualizarEventos();
    }
  }
}

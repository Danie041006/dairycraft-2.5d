import { CONFIG } from '../config.js';
import { Simulador, NIVELES, nivelTanque } from '../juego/simulador.js';
import { Logistica, ESTACION_ROBOTS, MUELLES } from '../juego/logistica.js';
import { GestorEntrada } from '../entrada/gestorEntrada.js';
import { GESTOS_TANQUE } from '../entrada/reconocerGestos.js';
import { aPantallaConOffset, profundidad } from '../iso/proyeccion.js';
import {
  dibujarSuelo,
  dibujarMuros,
  dibujarSilo,
  dibujarTanque,
  dibujarCaldera,
  dibujarChiller,
  dibujarEmbotelladora,
  dibujarCuartoFrio,
  dibujarToken
} from '../arte/dibujos.js';
import { PALETA, hex, colorEstado } from '../arte/paleta.js';
import { Logistica2D } from '../arte/logistica2d.js';
import { dibujarHilo2D, MAQUINAS_HILO } from '../arte/hiloRojo.js';
import { CELDAS } from '../juego/layoutPlanta.js';
import { texto } from './estilos.js';
import { sonido } from '../audio/sonido.js';
import { configurarCamara } from './camara.js';
import { CALIDAD, MODO_3D } from '../vista/calidad.js';
import { Planta3D } from '../vista3d/planta3d.js';

const OX = 480;
const OY = 100;
const TEXTURA_PLANTA_2D = 'decorado-planta-2d';

const pos = (c) => aPantallaConOffset(c.x + 0.5, c.y + 0.5, 0, OX, OY);
const prof = (c, z = 0) => profundidad(c.x + 0.5, c.y + 0.5, z);

export class Planta extends Phaser.Scene {
  constructor() {
    super('Planta');
  }

  create({ modoMarkov = false } = {}) {
    configurarCamara(this);
    this.zoomBase = CALIDAD;
    this.modo3d = false;
    this.cameras.main.setBackgroundColor(hex(PALETA.fondo));
    this.cameras.main.setBounds(-60, -50, 1080, 660);
    this.sim = new Simulador({ monitorActivo: false, modoMarkov });
    this.logistica = new Logistica(this.sim.red.marcadoObj());
    this.niveles = { T1: 0, T2: 0, T3: 0 };
    this.nivelesPintados = {};
    this.cajasFrioPintadas = null;
    this.siguienteDibujo2d = 0;
    this.tanqueSeleccionado = null;
    this.fpsVisible = false;
    this.siguienteFPS = 0;
    this.efectos2d = new Set();
    this.hiloEstado = 'verde';
    this.hiloMonitor = this.sim.red.monitorActivo;
    this.hiloRotoHasta = 0;
    this.hiloMostrado = null;
    this.animarEfectos = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.camaraGrabada = null;

    this.crearTexturas();
    this.crearSuelo();
    this.crearMaquinas();
    this.logistica2d = new Logistica2D(this, { x: OX, y: OY });
    this.hilo2d = this.add.graphics().setDepth(290);
    this.anclasHilo2d = MAQUINAS_HILO.map((clave) => {
      const p = pos(CELDAS[clave]);
      return { x: p.x, y: p.y - 78 };
    });
    this.crearZonas();
    this.crearControlesRobots();
    this.crearParticulas();
    this.crearHUDJuego();
    this.conectarEventos();
    this.crearEntrada();
    this.crearVista3D();
    this.actualizarVista();
    this.crearTextoFPS();

    this.events.on('resume', () => {
      if (this.modo3d) this.vista3d?.mostrar();
      this.mostrarControlesRobots();
    });
    this.events.once('shutdown', () => {
      for (const off of this.suscripciones) off();
      this.gestor?.destruir();
      this.vista3d?.destruir();
      this.vista3d = null;
    });
  }

  // ---------- mundo ----------
  crearTexturas() {
    if (this.textures.exists('vapor')) return;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xffffff, 1);
    g.fillCircle(8, 8, 8);
    g.generateTexture('vapor', 16, 16);
    g.clear();
    g.fillStyle(0xffffff, 1);
    g.fillCircle(10, 10, 10);
    g.generateTexture('brillo', 20, 20);
    g.destroy();
  }

  crearSuelo() {
    if (!this.textures.exists(TEXTURA_PLANTA_2D)) {
      const dibujo = this.make.graphics({ x: 0, y: 0, add: false });
      dibujarSuelo(dibujo, 14, OX, OY);
      dibujarMuros(dibujo, 14, OX, OY, 62);
      this.dibujarConductos(dibujo);
      dibujo.generateTexture(TEXTURA_PLANTA_2D, 960, 550);
      dibujo.destroy();
    }
    this.decorado2d = this.add.image(0, 0, TEXTURA_PLANTA_2D).setOrigin(0).setDepth(-100);
  }

  dibujarConductos(p) {
    const silo = pos(CELDAS.silo);
    const t1 = pos(CELDAS.t1);
    const t2 = pos(CELDAS.t2);
    const t3 = pos(CELDAS.t3);
    const caldera = pos(CELDAS.caldera);
    const chiller = pos(CELDAS.chiller);
    const emb = pos(CELDAS.embotelladora);
    const cuarto = pos(CELDAS.cuarto);

    p.lineStyle(7, PALETA.metalClaro, 0.55);
    p.lineBetween(silo.x + 28, silo.y - 30, t1.x - 30, t1.y - 20);
    p.lineBetween(silo.x + 18, silo.y - 22, t2.x - 10, t2.y - 24);
    p.lineBetween(silo.x + 36, silo.y - 34, t3.x - 20, t3.y - 20);
    p.lineBetween(caldera.x + 40, caldera.y - 30, t2.x + 20, t2.y - 10);
    p.lineBetween(caldera.x + 42, caldera.y - 24, t3.x - 34, t3.y - 4);
    p.lineStyle(5, PALETA.frio, 0.45);
    p.lineBetween(chiller.x + 44, chiller.y - 40, t1.x - 10, t1.y - 8);
    p.lineBetween(chiller.x + 48, chiller.y - 34, t2.x + 30, t2.y - 6);
    p.lineStyle(5, PALETA.metalClaro, 0.45);
    p.lineBetween(t1.x + 20, t1.y + 2, emb.x - 60, emb.y - 8);
    p.lineBetween(t2.x + 20, t2.y + 2, emb.x - 50, emb.y - 4);
    p.lineBetween(t3.x + 10, t3.y + 2, emb.x - 70, emb.y);
    p.lineBetween(emb.x + 30, emb.y + 6, cuarto.x - 60, cuarto.y - 8);
    p.lineStyle(3, PALETA.metal, 0.35);
    p.lineBetween(silo.x, silo.y - 150, silo.x + 30, silo.y - 170);
  }

  crearMaquinas() {
    this.graficos = {};
    this.textos = {};

    const crear = (clave, celda, anchoZona = 100, altoZona = 110, zonaY = -50) => {
      const p = pos(celda);
      const g = this.add.graphics().setDepth(prof(celda, 2));
      const eta = texto(this, p.x, p.y + 14, '', {
        fontSize: '11px',
        color: hex(PALETA.texto),
        align: 'center'
      }).setOrigin(0.5, 0).setDepth(prof(celda, 3));
      eta.setShadow(0, 1, '#000000', 3);
      this.graficos[clave] = g;
      this.textos[clave] = eta;
      return { p, g, eta };
    };

    crear('silo', CELDAS.silo, 110, 170, -70);
    crear('t1', CELDAS.t1, 96, 110, -54);
    crear('t2', CELDAS.t2, 96, 110, -54);
    crear('t3', CELDAS.t3, 96, 110, -54);
    crear('caldera', CELDAS.caldera, 120, 100, -46);
    crear('chiller', CELDAS.chiller, 110, 100, -46);
    crear('embotelladora', CELDAS.embotelladora, 160, 100, -42);
    crear('cuarto', CELDAS.cuarto, 170, 120, -56);

    const pEmb = pos(CELDAS.embotelladora);
    this.textos.embotelladora.setPosition(pEmb.x - 96, pEmb.y - 46).setOrigin(0.5, 0);
    const pCuarto = pos(CELDAS.cuarto);
    this.textos.cuarto.setPosition(pCuarto.x + 84, pCuarto.y - 10).setOrigin(0, 0.5);

    this.etiquetasBase = {};
    for (const [clave, etiqueta] of Object.entries(this.textos)) {
      this.etiquetasBase[clave] = {
        x: etiqueta.x,
        y: etiqueta.y,
        originX: etiqueta.originX,
        originY: etiqueta.originY
      };
    }

    this.tokens = this.add.graphics().setDepth(260);
    this.zonas = {};
    this.zonasBase = {};
  }

  crearZonas() {
    const crearZona = (clave, celda, ancho, alto, y, onClick) => {
      const p = pos(celda);
      const zona = this.add.zone(p.x, p.y + y, ancho, alto)
        .setDepth(prof(celda, 8))
        .setInteractive({ useHandCursor: true });
      zona.on('pointerdown', onClick);
      const clave3d = {
        T1: 't1',
        T2: 't2',
        T3: 't3',
        embotelladora: 'embotelladora',
        cuarto: 'cuarto'
      }[clave];
      if (clave3d) {
        zona.on('pointerover', () => this.vista3d?.resaltar(clave3d, true));
        zona.on('pointerout', () => this.vista3d?.resaltar(clave3d, false));
      }
      this.zonas[clave] = zona;
      this.zonasBase[clave] = { x: zona.x, y: zona.y };
      return zona;
    };

    crearZona('T1', CELDAS.t1, 96, 108, -52, () => this.abrirHUD('T1'));
    crearZona('T2', CELDAS.t2, 96, 108, -52, () => this.abrirHUD('T2'));
    crearZona('T3', CELDAS.t3, 96, 108, -52, () => this.abrirHUD('T3'));
    crearZona('embotelladora', CELDAS.embotelladora, 170, 90, -40, () => this.sim.alternarEmbotelladora());
    crearZona('cuarto', CELDAS.cuarto, 160, 90, -50, () => this.abrirInspector());

    // Fondo interactivo para arrastrar la cámara y cerrar el HUD.
    this.zonaFondo = this.add.rectangle(0, 0, 2000, 1200, 0x000000, 0)
      .setOrigin(0)
      .setDepth(-95)
      .setInteractive();
  }

  crearControlesRobots() {
    this.controlesRobots = Object.fromEntries(Object.entries(ESTACION_ROBOTS).map(([id, robot]) => {
      const nombre = this.rotuloLogistica(robot.codigo, PALETA[robot.color]);
      const zona = this.add.zone(0, 0, 42, 40).setInteractive({ useHandCursor: true });
      zona.on('pointerdown', () => this.abrirRobot(id));
      return [id, { nombre, zona }];
    }));
    this.rotuloDeposito = this.rotuloLogistica('Depósito', PALETA.textoSuave);
  }

  rotuloLogistica(nombre, color) {
    return texto(this, 0, 0, nombre, {
      fontSize: '10px', color: hex(color), fontStyle: 'bold'
    }).setPadding(3, 1).setOrigin(0.5, 1).setDepth(294).setBackgroundColor('#15232d');
  }

  posicionarRobots() {
    for (const [id, { zona, nombre }] of Object.entries(this.controlesRobots)) {
      const robot = this.logistica.robots[id];
      const centro = this.proyectarLogistica(robot, 0.35);
      const rotulo = this.proyectarLogistica(robot, robot.carga ? 1.1 : 0.8);
      zona.setPosition(centro.x, centro.y - 5)
        .setDepth(this.modo3d ? 400 : Math.floor(profundidad(robot.x, robot.y, 7)));
      nombre.setPosition(rotulo.x, rotulo.y);
    }
    const deposito = this.proyectarLogistica(MUELLES.deposito, 0.79);
    this.rotuloDeposito.setPosition(deposito.x, deposito.y);
  }

  proyectarLogistica({ x, y }, altura) {
    return this.modo3d ? this.vista3d.proyectar(x, altura, y) : aPantallaConOffset(x, y, altura, OX, OY);
  }

  seleccionarRobot(id) {
    for (const [clave, { nombre }] of Object.entries(this.controlesRobots)) {
      const color = PALETA[ESTACION_ROBOTS[clave].color];
      nombre.setColor(hex(clave === id ? PALETA.fondo : color));
      nombre.setBackgroundColor(clave === id ? hex(color) : '#15232d');
    }
  }

  abrirRobot(id) {
    if (!this.sim.activo || this.scene.isActive('Inspector')) return;
    this.scene.get('HUDJuego').robots.seleccionar(id);
  }

  mostrarControlesRobots() {
    for (const { zona, nombre } of Object.values(this.controlesRobots)) {
      zona.setVisible(true).setInteractive({ useHandCursor: true });
      nombre.setVisible(true);
    }
    this.rotuloDeposito.setVisible(true);
    this.posicionarRobots();
  }

  ocultarControlesRobots() {
    for (const { zona, nombre } of Object.values(this.controlesRobots)) {
      zona.setVisible(false).disableInteractive();
      nombre.setVisible(false);
    }
    this.rotuloDeposito.setVisible(false);
  }

  crearParticulas() {
    try {
      const caldera = pos(CELDAS.caldera);
      this.emisorVapor = this.add.particles(caldera.x, caldera.y - 92, 'vapor', {
        speedY: { min: -34, max: -12 },
        speedX: { min: -8, max: 8 },
        lifespan: 1400,
        scale: { start: 0.75, end: 0 },
        alpha: { start: 0.35, end: 0 },
        frequency: 520,
        quantity: 1,
        blendMode: 'ADD'
      });
      this.emisorVapor.setDepth(prof(CELDAS.caldera, 6));
    } catch {
      this.emisorVapor = null;
    }
  }

  crearHUDJuego() {
    if (this.scene.isActive('HUDJuego')) this.scene.stop('HUDJuego');
    this.scene.launch('HUDJuego', { simulador: this.sim });
    this.scene.bringToTop('HUDJuego');
  }

  crearTextoFPS() {
    this.fpsTexto = texto(this, 12, 78, '', {
      fontSize: '10px',
      color: hex(PALETA.textoSuave),
      fontFamily: 'Consolas, monospace'
    }).setDepth(3000).setVisible(false);
  }

  // ---------- eventos del simulador ----------
  conectarEventos() {
    const sim = this.sim;
    this.suscripciones = [];
    const on = (evento, fn) => this.suscripciones.push(sim.emisor.on(evento, fn));
    on('cambio', () => this.actualizarVista());
    on('reintento', () => {
      this.logistica.reiniciar(sim.red.marcadoObj());
      for (const tanque of sim.tanques) this.niveles[tanque.id] = nivelTanque(tanque, sim.reloj.tiempo);
    });
    on('transicion', (data) => {
      this.logistica.transicion(data);
      if (this.modo3d) this.vista3d?.transicion(data);
      else this.animarTransicion(data);
      if (data.tipo === 'embotellar') sonido.botella();
      else if (data.tipo === 'fallo') sonido.fallo();
      else sonido.transicion();
    });
    on('bloqueado', () => {
      if (!this.modo3d) this.cameras.main.shake(180, 0.006);
      else this.vista3d?.sacudir(0.3);
      this.destelloPantalla(PALETA.fallo, 0.16);
      sonido.bloqueado();
    });
    on('logro', () => {
      this.destelloPantalla(PALETA.acento, 0.12);
      sonido.logro();
    });
    on('alerta', (a) => {
      if (a.tipo === 'fallo' || a.tipo === 'desborde') {
        if (!this.modo3d) this.cameras.main.shake(140, 0.004);
        else this.vista3d?.sacudir(0.18);
      }
    });
    on('fin', (data) => {
      if (data.motivo === 'deadlock') sonido.deadlock();
      else if (data.exito) sonido.victoria();
      else sonido.transicion();
      this.terminar(data);
    });
    on('abrir_consola', (id) => this.abrirHUD(id));
    on('pausa', (pausado) => {
      if (pausado) this.cameras.main.flash(120, 20, 30, 40);
    });
  }

  // ---------- vista ----------
  actualizarVista(sim = this.sim, niveles = this.niveles) {
    if (!sim) return;
    this.vista3d?.invalidar();
    const M = sim.red.M;
    const idx = (id) => sim.red.idxLugar.get(id);
    // En 3D el dibujo 2.5D está oculto: se actualizan etiquetas y estado, pero
    // no se repinta el Graphics (ahorra GPU a resolución 3×).
    const dibujar2d = !this.modo3d;
    const logistica = sim === this.sim ? this.logistica : null;

    // Silo
    const silo = pos(CELDAS.silo);
    if (dibujar2d) {
      this.graficos.silo.clear();
      dibujarSilo(this.graficos.silo, silo.x, silo.y, M[idx('leche')], sim.red.lugares[idx('leche')].k);
    }
    const kLeche = sim.red.lugares[idx('leche')].k;
    this.etiqueta(
      'silo',
      `Silo de leche\n${M[idx('leche')]}/${kLeche}`,
      `Silo ${M[idx('leche')]}/${kLeche}`
    );
    this.textos.silo.setColor(hex(M[idx('leche')] > kLeche ? PALETA.fallo : PALETA.leche));

    // Tanques
    for (let i = 1; i <= 3; i++) {
      const id = `T${i}`;
      const clave = `t${i}`;
      const t = sim.tanque(id);
      const estado = t.automata.estado;
      if (dibujar2d) this.dibujarTanque2d(t, niveles[id]);
      this.etiqueta(clave, `${t.nombre}\n${estado}`, `T${i} · ${estado}`);
      this.textos[clave].setColor(hex(colorEstado(estado)));
    }

    // Caldera y frío
    const caldera = pos(CELDAS.caldera);
    if (dibujar2d) {
      this.graficos.caldera.clear();
      dibujarCaldera(this.graficos.caldera, caldera.x, caldera.y, M[idx('vapor')] > 0);
    }
    this.etiqueta(
      'caldera',
      `Caldera\nVapor: ${M[idx('vapor')]}/1`,
      `Caldera · Vapor ${M[idx('vapor')]}/1`
    );
    this.textos.caldera.setColor(hex(M[idx('vapor')] > 0 ? PALETA.espera : PALETA.textoSuave));

    const chiller = pos(CELDAS.chiller);
    if (dibujar2d) {
      this.graficos.chiller.clear();
      dibujarChiller(this.graficos.chiller, chiller.x, chiller.y, M[idx('frio')] > 0);
    }
    this.etiqueta(
      'chiller',
      `Bomba de frío\nFrio: ${M[idx('frio')]}/1`,
      `Frío · ${M[idx('frio')]}/1`
    );
    this.textos.chiller.setColor(hex(M[idx('frio')] > 0 ? PALETA.frio : PALETA.textoSuave));

    // Embotelladora
    const emb = pos(CELDAS.embotelladora);
    const enMarcha = M[idx('emb_lista')] > 0;
    if (dibujar2d) {
      this.graficos.embotelladora.clear();
      dibujarEmbotelladora(this.graficos.embotelladora, emb.x, emb.y, enMarcha ? 'Emb_lista' : 'Emb_parada');
    }
    this.etiqueta(
      'embotelladora',
      `Embotelladora\n${enMarcha ? 'En marcha' : 'Detenida'}`,
      `Embot. · ${enMarcha ? 'ON' : 'OFF'}`
    );
    this.textos.embotelladora.setColor(hex(enMarcha ? PALETA.operacion : PALETA.fallo));

    // Cuarto frío
    const kCuarto = sim.red.lugares[idx('cuarto')].k;
    if (dibujar2d) {
      this.dibujarCuarto2d(logistica?.cajasFrio ?? M[idx('cuarto')], kCuarto);
      this.logistica2d.actualizar(logistica, logistica?.botellas ?? M[idx('botellas')]);
    }
    this.etiqueta(
      'cuarto',
      `Cuarto frío\n${M[idx('cuarto')]}/${kCuarto}`,
      `Cuarto · ${M[idx('cuarto')]}/${kCuarto}`
    );
    this.textos.cuarto.setColor(hex(M[idx('cuarto')] >= kCuarto ? PALETA.fallo : PALETA.frio));

    // Tokens físicos (solo 2.5D; en 3D los tokens son objetos 3D)
    if (dibujar2d) {
      const cuarto = pos(CELDAS.cuarto);
      this.tokens.clear();
      const t1 = pos(CELDAS.t1);
      const t2 = pos(CELDAS.t2);
      const t3 = pos(CELDAS.t3);
      const posT = { T1: t1, T2: t2, T3: t3 };
      for (const t of sim.tanques) {
        const p = posT[t.id];
        if (t.automata.estado === 'Pasteurizando') dibujarToken(this.tokens, 'lote', p.x + 30, p.y - 30, 1);
        if (t.automata.estado === 'Enfriando') dibujarToken(this.tokens, 'lote', p.x + 30, p.y - 30, 1);
      }
      if (M[idx('vapor')] > 0) dibujarToken(this.tokens, 'vapor', caldera.x, caldera.y - 100, 1.2);
      if (M[idx('frio')] > 0) dibujarToken(this.tokens, 'frio', chiller.x + 30, chiller.y - 88, 1);
      const cupo = M[idx('cupo')];
      for (let i = 0; i < cupo; i++) {
        dibujarToken(this.tokens, 'cupo', cuarto.x - 96 + i * 16, cuarto.y - 18, 0.75);
      }
    }
  }

  dibujarCuarto2d(cajas, capacidad) {
    if (this.cajasFrioPintadas === cajas) return;
    this.cajasFrioPintadas = cajas;
    const { x, y } = pos(CELDAS.cuarto);
    this.graficos.cuarto.clear();
    dibujarCuartoFrio(this.graficos.cuarto, x, y, cajas, capacidad);
  }

  dibujarTanque2d(tanque, nivel) {
    const clave = tanque.id.toLowerCase();
    const p = pos(CELDAS[clave]);
    const seleccionado = tanque.id === this.tanqueSeleccionado && this.scene.isActive('HUDMaquina');
    this.graficos[clave].clear();
    dibujarTanque(this.graficos[clave], p.x, p.y, tanque.automata.estado, nivel, seleccionado);
    this.nivelesPintados[tanque.id] = nivel;
  }

  // ---------- animaciones ----------
  registrarEfecto(objeto) {
    this.efectos2d.add(objeto);
    objeto.once('destroy', () => this.efectos2d.delete(objeto));
  }

  crearTokenViajero(tipo, x1, y1, x2, y2, duracion = 850, escala = 1) {
    const g = this.add.graphics().setDepth(280);
    this.registrarEfecto(g);
    dibujarToken(g, tipo, 0, 0, escala);
    g.setPosition(x1, y1);
    this.tweens.add({
      targets: g,
      x: x2,
      y: y2,
      alpha: 0,
      duration: duracion,
      ease: 'Sine.easeInOut',
      onComplete: () => g.destroy()
    });
    return g;
  }

  animarTransicion(data) {
    if (!data) return;
    const tankPos = { T1: pos(CELDAS.t1), T2: pos(CELDAS.t2), T3: pos(CELDAS.t3) };
    const silo = pos(CELDAS.silo);
    const caldera = pos(CELDAS.caldera);
    const chiller = pos(CELDAS.chiller);
    const emb = pos(CELDAS.embotelladora);
    const tp = tankPos[data.tanque] ?? pos(CELDAS.t1);

    switch (data.tipo) {
      case 'llegada_leche':
        if (data.pasoDemanda && !this.animarEfectos) break;
        for (let i = 0; i < data.cantidad; i++) {
          const x = silo.x - 30 + i * 16;
          this.crearTokenViajero('leche', x, silo.y - 132, x, silo.y - 30, 700 + i * 90, 0.9);
        }
        break;
      case 'llenar':
        this.crearTokenViajero('leche', silo.x + 20, silo.y - 40, tp.x - 10, tp.y - 30, 700, 0.8);
        break;
      case 'iniciar_past':
        this.crearTokenViajero('leche', silo.x + 22, silo.y - 40, tp.x - 8, tp.y - 40, 700, 0.8);
        this.crearTokenViajero('vapor', caldera.x + 30, caldera.y - 60, tp.x + 10, tp.y - 60, 900, 0.9);
        this.explosionVapor(tp.x, tp.y - 70, 5);
        break;
      case 'fin_past':
        this.crearTokenViajero('vapor', tp.x, tp.y - 80, caldera.x, caldera.y - 70, 900, 0.8);
        this.explosionVapor(tp.x, tp.y - 80, 4);
        break;
      case 'descargar':
        this.crearTokenViajero('frio', chiller.x + 20, chiller.y - 50, tp.x, tp.y - 30, 900, 0.7);
        break;
      case 'embotellar':
        this.puntosFlotantes(emb.x + 40, emb.y - 70, `+${CONFIG.PUNTOS.botella}`, PALETA.botella);
        break;
      case 't_parar_emb':
      case 't_arrancar_emb':
        this.destello(emb.x + 66, emb.y - 54, 24, data.tipo === 't_parar_emb' ? PALETA.fallo : PALETA.operacion);
        break;
      case 'fallo':
        this.destello(tp.x, tp.y - 50, 42, PALETA.fallo);
        this.puntosFlotantes(tp.x, tp.y - 90, `−${Math.abs(CONFIG.PUNTOS.fallo)}`, PALETA.fallo);
        break;
      case 'iniciar_CIP':
        this.destello(tp.x, tp.y - 50, 42, PALETA.mantenimiento);
        this.burbujas(tp.x, tp.y - 60);
        break;
      case 'CIP_ok':
        this.destello(tp.x, tp.y - 50, 50, PALETA.operacion);
        this.burbujas(tp.x, tp.y - 70);
        break;
      default:
        break;
    }
  }

  explosionVapor(x, y, cantidad = 4) {
    if (!this.emisorVapor) return;
    try {
      this.emisorVapor.explode(cantidad, x, y);
    } catch {
      // La versión de Phaser puede no exponer explode; las partículas continuas siguen.
    }
  }

  burbujas(x, y) {
    for (let i = 0; i < 6; i++) {
      const b = this.add.circle(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 30, 3 + Math.random() * 3, PALETA.frio, 0.7).setDepth(270);
      this.registrarEfecto(b);
      this.tweens.add({
        targets: b,
        y: b.y - 35 - Math.random() * 25,
        alpha: 0,
        duration: 700 + Math.random() * 400,
        onComplete: () => b.destroy()
      });
    }
  }

  destello(x, y, radio, color) {
    const c = this.add.circle(x, y, radio, color, 0.25).setDepth(265);
    this.registrarEfecto(c);
    this.tweens.add({
      targets: c,
      scale: 1.8,
      alpha: 0,
      duration: 500,
      onComplete: () => c.destroy()
    });
  }

  puntosFlotantes(x, y, textoPunto, color) {
    const t = texto(this, x, y, textoPunto, {
      fontSize: '14px',
      color: hex(color),
      fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(290);
    this.registrarEfecto(t);
    this.tweens.add({
      targets: t,
      y: y - 34,
      alpha: 0,
      duration: 900,
      onComplete: () => t.destroy()
    });
  }

  destelloPantalla(color, alpha = 0.12) {
    const r = this.add.rectangle(0, 0, 960, 540, color, alpha).setOrigin(0).setDepth(2959);
    this.registrarEfecto(r);
    this.tweens.add({ targets: r, alpha: 0, duration: 450, onComplete: () => r.destroy() });
  }

  // ---------- paneles ----------
  abrirHUD(id) {
    if (this.scene.isActive('Inspector') || this.scene.isActive('VistaPetri')) return;
    if (this.scene.isActive('HUDMaquina')) this.scene.stop('HUDMaquina');
    this.tanqueSeleccionado = id;
    const clave3d = { T1: 't1', T2: 't2', T3: 't3' }[id];
    if (clave3d) {
      this.vista3d?.resaltar(clave3d, true);
      if (this.vista3d) this.vista3d.pulsos[clave3d] = 1;
    }
    this.actualizarVista();
    this.scene.launch('HUDMaquina', { simulador: this.sim, tanqueId: id });
    this.scene.bringToTop('HUDMaquina');
  }

  abrirInspector() {
    if (this.scene.isActive('Inspector')) return;
    if (this.scene.isActive('VistaPetri')) this.scene.stop('VistaPetri');
    this.scene.launch('Inspector', { simulador: this.sim });
    this.scene.bringToTop('Inspector');
  }

  abrirMarkov() {
    if (!this.sim.activo || !this.sim.demanda || this.consolaAbierta()
      || ['Inspector', 'VistaPetri', 'PanelMarkov'].some((id) => this.scene.isActive(id))) return;
    this.scene.launch('PanelMarkov', {
      simulador: this.sim,
      escenas: ['Planta', 'HUDJuego', 'HUDMaquina']
    });
  }

  alternarRedPetri() {
    if (this.scene.isActive('VistaPetri')) {
      this.scene.stop('VistaPetri');
      return;
    }
    if (!this.sim.activo || this.scene.isActive('Inspector')) return;
    this.scene.get('HUDJuego').robots.cerrar();
    const restaurarHUD = this.scene.isActive('HUDMaquina');
    if (restaurarHUD) this.scene.sleep('HUDMaquina');
    this.scene.launch('VistaPetri', { simulador: this.sim, restaurarHUD });
    this.scene.bringToTop('VistaPetri');
  }

  cerrarHUD() {
    if (this.scene.isActive('HUDMaquina')) this.scene.stop('HUDMaquina');
    this.tanqueSeleccionado = null;
    this.vista3d?.limpiarResaltados();
    this.actualizarVista();
  }

  terminar(data) {
    this.scene.get('HUDJuego').robots.cerrar();
    this.ocultarControlesRobots();
    this.vista3d?.ocultar();
    this.scene.launch('Resultados', { simulador: this.sim, data });
    this.scene.bringToTop('Resultados');
    this.scene.pause();
  }

  prepararRepeticion() {
    for (const objeto of this.efectos2d) {
      this.tweens.killTweensOf(objeto);
      objeto.destroy();
    }
    if (this.modo3d) {
      this.vista3d.configurarRepeticion(true);
      return;
    }
    const camara = this.cameras.main;
    this.camaraGrabada = { zoom: camara.zoom, x: camara.scrollX, y: camara.scrollY };
    camara.removeBounds();
    camara.setZoom(CALIDAD * 0.64).centerOn(742, 335);
    this.emisorVapor?.setVisible(false);
  }

  mostrarFotograma(vista, color) {
    const niveles = Object.fromEntries(vista.tanques.map((t, i) => [
      t.id, vista.niveles?.[i] ?? NIVELES[t.automata.estado]
    ]));
    this.actualizarVista(vista, niveles);
    this.dibujarHilo(color, 0);
    if (!this.modo3d) return;
    this.vista3d.mostrar();
    this.vista3d.actualizar(0, vista, niveles);
    this.posicionarEtiquetasYZonas();
  }

  cerrarRepeticion() {
    this.vista3d?.configurarRepeticion(false);
    this.vista3d?.ocultar();
    if (this.camaraGrabada) {
      const { zoom, x, y } = this.camaraGrabada;
      this.cameras.main.setBounds(-60, -50, 1080, 660).setZoom(zoom).setScroll(x, y);
      this.camaraGrabada = null;
      this.emisorVapor?.setVisible(true);
    }
    this.actualizarVista();
    this.dibujarHilo(this.sim.radar().color, 0);
    this.posicionarEtiquetasYZonas();
  }

  dibujarHilo(estado, tiempo, ruptura = 0) {
    if (this.modo3d) {
      this.vista3d.hiloRojo.actualizar(estado, tiempo, ruptura);
      this.vista3d.invalidar();
    } else {
      dibujarHilo2D(this.hilo2d, this.anclasHilo2d, { estado, tiempo, ruptura });
    }
  }

  actualizarHilo(tiempo) {
    const radar = this.sim.radar();
    if (this.animarEfectos && this.hiloEstado === 'amarillo' && radar.color === 'verde' && !this.hiloMonitor && radar.monitor) {
      this.hiloRotoHasta = tiempo + 800;
    }
    this.hiloEstado = radar.color;
    this.hiloMonitor = radar.monitor;
    const romper = radar.color === 'verde' && tiempo < this.hiloRotoHasta;
    const estado = romper ? 'ruptura' : radar.color;
    const hiloLigero = this.modo3d && this.vista3d.ligera;
    const animado = this.animarEfectos && (romper || (estado === 'amarillo' && !hiloLigero));
    const fase = animado ? Math.floor(tiempo / 33) : 0;
    const firma = `${estado}|${fase}`;
    if (firma === this.hiloMostrado) return;
    this.hiloMostrado = firma;
    this.dibujarHilo(estado, animado ? tiempo / 1000 : 0, romper ? 1 - (this.hiloRotoHasta - tiempo) / 800 : 0);
  }

  // ---------- entrada ----------
  crearEntrada() {
    this.gestor = new GestorEntrada(this);
    this.gestor.on((accion) => this.ejecutarAccion(accion));
    this.input.on('pointerdown', () => sonido.asegurar());
    this.input.keyboard.on('keydown', () => sonido.asegurar());
  }

  crearVista3D() {
    if (!MODO_3D) {
      this.aplicarModo3D(false);
      return;
    }
    try {
      this.vista3d = new Planta3D(this);
      this.aplicarModo3D(true);
    } catch (error) {
      console.warn('No se pudo iniciar la vista 3D; se usa la vista 2.5D.', error);
      this.vista3d = null;
      const contenedor = document.getElementById('three-container');
      if (contenedor) contenedor.style.display = 'none';
      this.aplicarModo3D(false);
    }
  }

  alternarVista3D() {
    if (!this.vista3d) {
      try {
        this.vista3d = new Planta3D(this);
      } catch (error) {
        console.warn('No se pudo iniciar la vista 3D.', error);
        const contenedor = document.getElementById('three-container');
        if (contenedor) contenedor.style.display = 'none';
        return;
      }
    }
    this.aplicarModo3D(!this.modo3d);
    this.actualizarVista();
  }

  aplicarModo3D(activo) {
    const usar3d = Boolean(activo && this.vista3d);
    this.modo3d = usar3d;
    this.hiloMostrado = null;
    const camara = this.cameras.main;
    if (usar3d) {
      configurarCamara(this);
      camara.setBackgroundColor('rgba(0,0,0,0)');
      for (const etiqueta of Object.values(this.textos ?? {})) {
        etiqueta.setOrigin(0.5, 1);
        etiqueta.setPadding(4, 2, 4, 2);
        etiqueta.setBackgroundColor('rgba(11, 18, 24, 0.72)');
      }
      this.vista3d.mostrar();
      this.ocultar2D();
      this.posicionarEtiquetasYZonas();
    } else {
      camara.setBackgroundColor(hex(PALETA.fondo));
      this.vista3d?.limpiarResaltados();
      this.vista3d?.ocultar();
      this.mostrar2D();
      this.restaurarEtiquetasYZonas();
      // En 3D el Graphics 2.5D no se repinta: al volver, se redibuja la planta.
      this.actualizarVista();
    }
    this.posicionarRobots();
  }

  ocultar2D() {
    this.decorado2d.setVisible(false);
    for (const grafico of Object.values(this.graficos ?? {})) grafico.setVisible(false);
    this.tokens?.setVisible(false);
    this.logistica2d.ocultar();
    this.hilo2d.setVisible(false);
    if (this.emisorVapor) this.emisorVapor.visible = false;
  }

  mostrar2D() {
    this.decorado2d.setVisible(true);
    for (const grafico of Object.values(this.graficos ?? {})) grafico.setVisible(true);
    this.tokens?.setVisible(true);
    this.hilo2d.setVisible(true);
    if (this.emisorVapor) this.emisorVapor.visible = true;
  }

  etiqueta(clave, texto2d, texto3d) {
    this.textos[clave].setText(this.modo3d ? texto3d : texto2d);
  }

  posicionarEtiquetasYZonas() {
    if (!this.modo3d || !this.vista3d) return;
    for (const [clave, etiqueta] of Object.entries(this.textos)) {
      const p = this.vista3d.anclaEtiqueta(clave);
      etiqueta.setPosition(p.x, p.y - 4);
    }
    const mapaZonas = {
      T1: 't1',
      T2: 't2',
      T3: 't3',
      embotelladora: 'embotelladora',
      cuarto: 'cuarto'
    };
    for (const [claveZona, clave] of Object.entries(mapaZonas)) {
      const zona = this.zonas[claveZona];
      if (!zona) continue;
      const p = this.vista3d.anclaZona(clave);
      zona.setPosition(p.x, p.y);
      zona.setScale(this.vista3d.escalaZona());
    }
  }

  restaurarEtiquetasYZonas() {
    for (const [clave, etiqueta] of Object.entries(this.textos ?? {})) {
      const base = this.etiquetasBase?.[clave];
      if (base) {
        etiqueta.setOrigin(base.originX, base.originY);
        etiqueta.setPadding(0, 0, 0, 0);
        etiqueta.setBackgroundColor(null);
        etiqueta.setPosition(base.x, base.y);
      }
    }
    for (const [clave, zona] of Object.entries(this.zonas ?? {})) {
      const base = this.zonasBase?.[clave];
      if (base) {
        zona.setPosition(base.x, base.y);
        zona.setScale(1);
      }
    }
  }

  consolaAbierta() {
    const hud = this.scene.get('HUDMaquina');
    return this.scene.isActive('HUDMaquina') && hud?.consolaActiva;
  }

  ejecutarGesto(accion) {
    if (!this.sim.activo || this.scene.isActive('Inspector')) return;
    if (accion.tipo === 'pausa') {
      this.sim.pausar();
      return;
    }
    if (this.scene.isActive('VistaPetri')) return;
    if (accion.tipo === 'barrido') {
      if (!this.scene.isActive('HUDMaquina')) return;
      const hud = this.scene.get('HUDMaquina');
      if (hud.consolaActiva) {
        hud.barridoCIP(accion.direccion);
        return;
      }
      if (this.sim.pausado) return;
      const id = this.tanqueSeleccionado;
      const evento = GESTOS_TANQUE[accion.direccion].evento;
      if (!this.sim.eventosHUD(id).some((ev) => ev.id === evento && ev.habilitado)) return;
      this.ejecutarAccion({ tipo: 'eventoTanque', evento, id });
      return;
    }
    this.ejecutarAccion(accion);
  }

  ejecutarAccion(accion) {
    switch (accion.tipo) {
      case 'vista3d':
        this.alternarVista3D();
        break;
      case 'pausa':
        if (this.consolaAbierta()) return;
        this.sim.pausar();
        break;
      case 'inspector':
        this.abrirInspector();
        break;
      case 'redPetri':
        this.alternarRedPetri();
        break;
      case 'markov':
        this.abrirMarkov();
        break;
      case 'velocidad':
        this.sim.setVelocidad(accion.valor);
        break;
      case 'cupo':
        this.sim.alternarMonitor();
        break;
      case 'eventoTanque':
        this.sim.solicitarEvento(accion.id, accion.evento);
        break;
      case 'robots':
        this.scene.get('HUDJuego').robots.alternar();
        break;
      case 'cerrar':
        if (this.scene.get('HUDJuego').robots.visible) this.scene.get('HUDJuego').robots.cerrar();
        else if (!this.scene.isActive('VistaPetri') && this.scene.isActive('HUDMaquina')) this.cerrarHUD();
        break;
      case 'fps':
        this.fpsVisible = !this.fpsVisible;
        this.siguienteFPS = 0;
        this.fpsTexto?.setVisible(this.fpsVisible);
        break;
      case 'clicFondo':
        if (this.scene.isActive('HUDMaquina')) this.cerrarHUD();
        break;
      case 'camara':
        if (this.modo3d) {
          this.vista3d?.orbitar(accion.dx, accion.dy);
          break;
        }
        this.cameras.main.scrollX -= accion.dx / this.cameras.main.zoom;
        this.cameras.main.scrollY -= accion.dy / this.cameras.main.zoom;
        break;
      case 'zoom': {
        if (this.modo3d) {
          this.vista3d?.zoom(accion.delta);
          break;
        }
        const z = Phaser.Math.Clamp(
          this.cameras.main.zoom - accion.delta * 0.0015,
          this.zoomBase * 0.85,
          this.zoomBase * 1.8
        );
        this.cameras.main.setZoom(z);
        break;
      }
      default:
        break;
    }
  }

  update(time, delta) {
    if (!this.sim) return;
    const antes = this.sim.reloj.tiempo;
    this.sim.actualizar(delta / 1000);
    if (!this.sim.activo) return;

    const segundos = this.sim.reloj.tiempo - antes;
    this.actualizarLogistica(segundos);
    this.actualizarNiveles(time, segundos);
    this.actualizarHilo(time);
    if (this.modo3d) this.actualizarVista3d(delta);

    if (this.tanqueSeleccionado && !this.scene.isActive('HUDMaquina') && !this.scene.isSleeping('HUDMaquina')) {
      this.tanqueSeleccionado = null;
      this.actualizarVista();
    }

    if (this.fpsVisible && time >= this.siguienteFPS) {
      this.siguienteFPS = time + 250;
      const fps = Math.round(this.game.loop.actualFps);
      const restante = this.sim.tiempoRestante();
      this.fpsTexto.setText(
        `F1  fps: ${fps}  ·  sim: ${this.sim.reloj.tiempo.toFixed(1)} s  ·  restante: ${restante.toFixed(0)} s  ·  x${this.sim.velocidad}${this.sim.pausado ? '  · PAUSA' : ''}`
      );
    }
  }

  actualizarLogistica(segundos) {
    if (!this.logistica.actualizar(segundos)) return;
    if (this.modo3d) {
      this.vista3d.invalidar();
      return;
    }
    this.logistica2d.actualizar(this.logistica, this.logistica.botellas);
    this.dibujarCuarto2d(this.logistica.cajasFrio, this.sim.red.lugares[this.sim.red.idxLugar.get('cuarto')].k);
    this.posicionarRobots();
  }

  actualizarVista3d(delta) {
    const ultimoDibujo = this.vista3d.ultimoDibujo;
    if (this.vista3d.actualizar(delta / 1000, this.sim, this.niveles)) this.posicionarEtiquetasYZonas();
    if (ultimoDibujo !== this.vista3d.ultimoDibujo) this.posicionarRobots();
  }

  actualizarNiveles(tiempo, segundos) {
    const pintar2d = !this.modo3d && tiempo >= this.siguienteDibujo2d;
    if (pintar2d) this.siguienteDibujo2d = tiempo + 33;
    const avance = 1 - Math.exp(-segundos / 0.13);
    for (const tanque of this.sim.tanques) {
      const { id } = tanque;
      const objetivo = nivelTanque(tanque, this.sim.reloj.tiempo);
      const anterior = this.niveles[id];
      const diferencia = objetivo - anterior;
      const nivel = tanque.automata.estado === 'Llenando' || Math.abs(diferencia) <= 0.001
        ? objetivo : anterior + diferencia * avance;
      if (nivel !== this.niveles[id]) {
        this.niveles[id] = nivel;
        this.vista3d?.invalidar();
      }
      if (pintar2d && Math.abs(nivel - this.nivelesPintados[id]) > 0.002) this.dibujarTanque2d(tanque, nivel);
    }
  }
}

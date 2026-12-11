import { PALETA, hex } from '../arte/paleta.js';
import { COLOR_HILO } from '../arte/hiloRojo.js';
import { analizarRiesgo, copiarMarcado, HORIZONTE_RADAR, NOMBRES_DISPARO, rutaAlInterbloqueo } from '../juego/riesgo.js';
import { describirFotograma, primerRiesgo, RamaPetri } from '../juego/repeticion.js';
import { configurarCamara } from './camara.js';
import { TableroPetri } from './TableroPetri.js';
import { boton, FUENTE_TECNICA, MONO, panel, texto } from './estilos.js';

const LINEA = { x: 226, y: 494, ancho: 690 };
const ESTADO_RADAR = { verde: 'Sin ruta en ≤3', amarillo: 'Ruta de riesgo', rojo: 'Bloqueo confirmado' };
const vector = (M) => `[${M.join(' ')}]`;

export class Autopsia extends Phaser.Scene {
  constructor() {
    super('Autopsia');
  }

  init({ simulador, traza }) {
    this.sim = simulador;
    this.traza = traza;
    this.indice = traza.length - 1;
    this.foto = null;
    this.primerRiesgo = primerRiesgo(simulador.red, traza);
    this.vista = 'planta';
    this.rama = null;
    this.reproduccion = null;
    this.arrastre = null;
  }

  create() {
    configurarCamara(this);
    this.scene.setVisible(false, 'Resultados');
    this.scene.pause('Resultados');
    this.planta = this.scene.get('Planta');
    this.planta.prepararRepeticion();
    this.add.rectangle(0, 0, 960, 540, PALETA.fondo, 0.17).setOrigin(0).setInteractive();
    this.crearCabecera();
    this.crearDiagrama();
    this.crearLectura();
    this.crearRama();
    this.crearLinea();
    this.irA(this.indice);

    this.input.keyboard.on('keydown', (event) => this.tecla(event));
    const redibujarPlanta = () => { if (this.vista === 'planta') this.actualizarVista(); };
    this.scale.on('resize', redibujarPlanta);
    this.events.once('shutdown', () => {
      this.scale.off('resize', redibujarPlanta);
      if (this.scene.isPaused('Planta')) {
        this.scene.setVisible(true, 'Planta');
        this.planta.cerrarRepeticion();
      }
      if (this.scene.isPaused('Resultados')) {
        this.scene.setVisible(true, 'Resultados');
        this.scene.resume('Resultados');
      }
    });
  }

  crearCabecera() {
    panel(this, 10, 8, 940, 66, 1, 0x596a6d);
    texto(this, 30, 14, 'Autopsia del turno', {
      color: hex(PALETA.leche), fontSize: '25px', fontFamily: FUENTE_TECNICA, fontStyle: 'bold'
    });
    texto(this, 31, 45, 'Rebobina para ver qué decisión cambió el marcado.', {
      color: hex(PALETA.textoSuave), fontSize: '12px'
    });
    this.botonVista = boton(this, 530, 39, 102, 28, 'Ver red', () => {
      this.vista = this.vista === 'planta' ? 'red' : 'planta';
      this.actualizarVista();
    }, { borde: PALETA.frio });
    const riesgo = boton(this, 670, 39, 148, 28, 'Saltar al primer riesgo', () => {
      this.pausar();
      this.irA(this.primerRiesgo);
    }, { borde: PALETA.acento });
    riesgo.setEnabled(this.primerRiesgo >= 0);
    boton(this, 865, 39, 136, 28, 'Volver a resultados', () => this.scene.stop());
  }

  crearDiagrama() {
    const fondo = panel(this, 10, 82, 623, 343, 1);
    const titulo = texto(this, 28, 95, 'Red de Petri', {
      fontFamily: FUENTE_TECNICA, fontSize: '21px', fontStyle: 'bold', color: hex(PALETA.leche)
    });
    this.etiquetaRed = texto(this, 28, 127, '', { fontSize: '11px', color: hex(PALETA.textoSuave) });
    const leyenda = texto(this, 28, 396, 'Círculo: fichas/capacidad · Casilla verde: transición habilitada por el marcado', {
      fontSize: '10px', color: hex(PALETA.textoSuave)
    });
    this.tablero = new TableroPetri(this, this.sim.red, { x: 15, y: 172, ancho: 616 });
    this.elementosRed = [fondo, titulo, this.etiquetaRed, leyenda, this.tablero.grupo];
  }

  crearLectura() {
    panel(this, 644, 82, 306, 343, 1, 0x4f666d);
    this.tituloLectura = texto(this, 660, 95, '', {
      fontFamily: FUENTE_TECNICA, fontSize: '16px', fontStyle: 'bold', color: hex(PALETA.leche)
    });
    this.botonRama = boton(this, 878, 106, 109, 26, '¿Y si…?', () => this.alternarRama(), {
      color: 0x255460, borde: PALETA.frio
    });
    const estilo = { color: hex(PALETA.textoSuave), fontSize: '11px', wordWrap: { width: 272 }, lineSpacing: 2 };
    const etiqueta = { color: hex(PALETA.frio), fontSize: '12px', fontStyle: 'bold' };
    this.M = texto(this, 661, 136, '', { fontFamily: MONO, fontSize: '12px' });
    this.cambioTitulo = texto(this, 661, 177, 'Qué cambió', etiqueta);
    this.cambio = texto(this, 661, 199, '', estilo);
    this.radarTitulo = texto(this, 661, 282, '', etiqueta);
    this.ruta = texto(this, 661, 304, '', estilo);
    this.grafoRadar = this.add.graphics();
    const leyendaRadar = texto(this, 661, 409, `Exploración hasta ${HORIZONTE_RADAR} disparos`, {
      color: hex(PALETA.textoSuave), fontSize: '9px'
    });
    this.elementosLectura = [this.M, this.cambioTitulo, this.cambio, this.radarTitulo, this.ruta, this.grafoRadar, leyendaRadar];
  }

  crearRama() {
    this.columnas = [661, 803].map((x) => ({
      titulo: texto(this, x, 133, '', { color: hex(PALETA.textoSuave), fontSize: '10px' }),
      M: texto(this, x, 151, '', { fontFamily: MONO, fontSize: '9px' }),
      radar: texto(this, x, 170, '', { fontSize: '10px' })
    }));
    const nota = texto(this, 661, 193, 'Solo red de Petri: sin esperas del reloj ni lavado CIP.', {
      color: hex(PALETA.textoSuave), fontSize: '10px'
    });
    this.botonesDisparo = this.sim.red.transiciones.map(({ id }, i) => {
      const b = boton(this, 727 + (i % 2) * 137, 226 + Math.floor(i / 2) * 30, 132, 24, NOMBRES_DISPARO[id], () => {
        this.avisoRama = this.rama.disparar(id);
        this.actualizar();
      }, { fontSize: '11px' });
      return { id, b };
    });
    this.cupoRama = boton(this, 722, 320, 122, 24, 'Cupo: OFF', () => {
      const red = this.rama.red;
      red.setMonitor(!red.monitorActivo);
      this.avisoRama = null;
      this.actualizar();
    });
    const reiniciar = boton(this, 865, 320, 132, 24, 'Reiniciar rama', () => this.abrirRama());
    this.detalleRama = texto(this, 661, 343, '', {
      color: hex(PALETA.textoSuave), fontSize: '11px', wordWrap: { width: 272 }, lineSpacing: 2
    });
    const botones = [...this.botonesDisparo.map(({ b }) => b), this.cupoRama, reiniciar];
    this.elementosRama = [...this.columnas.flatMap((c) => [c.titulo, c.M, c.radar]), nota, this.detalleRama,
      ...botones.flatMap((b) => [b.fondo, b.label])];
  }

  crearLinea() {
    panel(this, 10, 434, 940, 98, 1, 0x596a6d);
    this.evento = texto(this, 30, 442, '', {
      fontFamily: FUENTE_TECNICA, fontSize: '16px', fontStyle: 'bold', color: hex(PALETA.leche)
    });
    this.posicion = texto(this, 925, 445, '', { fontFamily: MONO, fontSize: '11px' }).setOrigin(1, 0);
    this.play = boton(this, 75, 494, 91, 29, 'Reproducir', () => this.alternarReproduccion(), { borde: PALETA.frio });
    this.anterior = boton(this, 144, 494, 33, 29, '‹', () => this.paso(-1), { fontSize: '18px' });
    this.siguiente = boton(this, 187, 494, 33, 29, '›', () => this.paso(1), { fontSize: '18px' });
    this.marcas = this.add.graphics();
    texto(this, LINEA.x, 508, 'Arrastra para rebobinar · ← / → paso a paso', {
      fontSize: '10px', color: hex(PALETA.textoSuave)
    });
    this.add.zone(LINEA.x + LINEA.ancho / 2, LINEA.y, LINEA.ancho + 12, 27)
      .setInteractive({ useHandCursor: true }).on('pointerdown', (pointer) => {
        this.arrastre = pointer.id;
        this.pausar();
        this.rebobinar(pointer);
      });
    this.input.on('pointermove', (pointer) => {
      if (this.arrastre === pointer.id && pointer.isDown) this.rebobinar(pointer);
    });
    this.input.on('pointerup', () => { this.arrastre = null; });
    this.input.on('pointerupoutside', () => { this.arrastre = null; });
  }

  tecla(event) {
    switch (event.key) {
      case 'ArrowLeft': this.paso(-1); break;
      case 'ArrowRight': this.paso(1); break;
      case 'Home': this.pausar(); this.irA(0); break;
      case 'End': this.pausar(); this.irA(this.traza.length - 1); break;
      case ' ': if (!event.repeat) this.alternarReproduccion(); break;
      case 'Escape': this.scene.stop(); break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  alternarReproduccion() {
    if (this.reproduccion) {
      this.pausar();
      return;
    }
    if (this.indice === this.traza.length - 1) this.irA(0);
    this.reproduccion = this.time.addEvent({
      delay: 650, loop: true,
      callback: () => {
        this.irA(this.indice + 1);
        if (this.indice === this.traza.length - 1) this.pausar();
      }
    });
    this.play.setLabel('Pausar');
  }

  pausar() {
    this.reproduccion?.remove();
    this.reproduccion = null;
    this.play.setLabel('Reproducir');
  }

  paso(delta) {
    this.pausar();
    this.irA(this.indice + delta);
  }

  rebobinar(pointer) {
    const { x } = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.irA(Math.round((x - LINEA.x) / LINEA.ancho * (this.traza.length - 1)));
  }

  irA(indice) {
    indice = Math.max(0, Math.min(indice, this.traza.length - 1));
    if (this.foto && indice === this.indice) return;
    this.indice = indice;
    this.foto = this.traza[indice];
    this.red = copiarMarcado(this.sim.red, this.foto.M, this.foto.monitorActivo);
    this.radar = analizarRiesgo(this.red);
    this.rama = null;
    this.actualizar();
  }

  alternarRama() {
    if (this.rama) {
      this.rama = null;
      this.vista = this.vistaAnterior;
      this.actualizar();
      return;
    }
    this.pausar();
    this.vistaAnterior = this.vista;
    this.vista = 'red';
    this.abrirRama();
  }

  abrirRama() {
    this.rama = new RamaPetri(this.sim.red, this.traza, this.indice);
    this.avisoRama = null;
    this.actualizar();
  }

  actualizar() {
    for (const obj of this.elementosLectura) obj.setVisible(!this.rama);
    for (const obj of this.elementosRama) obj.setVisible(Boolean(this.rama));
    this.tituloLectura.setText(this.rama ? 'Rama de Petri' : 'Marcado real');
    this.botonRama.setLabel(this.rama ? 'Cerrar rama' : '¿Y si…?');
    if (this.rama) this.actualizarRama();
    else this.actualizarLectura();
    this.actualizarVista();
    this.dibujarLinea();
  }

  actualizarLectura() {
    const anterior = this.traza[this.indice - 1];
    const cambios = anterior ? this.red.lugares.flatMap(({ nombre }, i) =>
      anterior.M[i] !== this.foto.M[i] ? [`${nombre}: ${anterior.M[i]} → ${this.foto.M[i]}`] : []) : [];
    this.M.setText(`M = ${vector(this.foto.M)}`);
    const sinCambios = this.foto.tipo === 'fin' ? 'Marcado final. Rebobina un paso para ver el último evento.'
      : this.foto.tanque ? `${this.foto.tanque} → ${this.foto.estados[Number(this.foto.tanque.slice(1)) - 1]} · M sin cambios.`
        : 'El marcado no cambió en este paso.';
    const detalle = this.foto.razon ? `${this.foto.evento}: ${this.foto.razon}` : cambios.join('\n') || sinCambios;
    this.cambio.setText(detalle);
    const ruta = rutaAlInterbloqueo(this.radar);
    this.radarTitulo.setText(`${ESTADO_RADAR[this.radar.color]} · Cupo ${this.red.monitorActivo ? 'ON' : 'OFF'}`)
      .setColor(hex(COLOR_HILO[this.radar.color] ?? PALETA.frio));
    this.ruta.setText(ruta.length ? `Una ruta desde este punto:\n${ruta.map((id, i) => `${i + 1}. ${NOMBRES_DISPARO[id]}`).join('\n')}`
      : this.radar.color === 'rojo' ? 'El cuarto está lleno y la embotelladora no tiene vapor para arrancar. Rebobina al primer riesgo para probar otra decisión.'
        : 'El radar no encuentra una espera circular en los próximos tres disparos.');
    this.dibujarRadar();
  }

  dibujarRadar() {
    const g = this.grafoRadar.clear();
    const { nodos, aristas, muertosCirc, profundidad } = this.radar;
    const muertos = new Set(muertosCirc.map((n) => n.id));
    const posiciones = new Map();
    for (let nivel = 0; nivel <= profundidad; nivel++) {
      const grupo = nodos.filter((n) => n.nivel === nivel);
      const separacion = Math.min(9, 31 / Math.max(1, grupo.length - 1));
      grupo.forEach(({ id }, i) => posiciones.set(id, {
        x: 670 + nivel * 80, y: 386 + (i - (grupo.length - 1) / 2) * separacion
      }));
    }
    for (const { de, a } of aristas) {
      const origen = posiciones.get(de);
      const destino = posiciones.get(a);
      if (destino.x > origen.x) g.lineStyle(1, PALETA.metal, 0.55).lineBetween(origen.x, origen.y, destino.x, destino.y);
    }
    for (const [id, { x, y }] of posiciones) {
      const color = muertos.has(id) ? COLOR_HILO.rojo : id === 'M0' ? PALETA.frio : PALETA.metal;
      g.fillStyle(color, 0.94).fillCircle(x, y, muertos.has(id) || id === 'M0' ? 3.6 : 2.4);
    }
  }

  actualizarRama() {
    const alterna = this.rama.red;
    const real = this.rama.referencia();
    const redReal = copiarMarcado(this.sim.red, real.foto.M, real.foto.monitorActivo);
    const pasos = alterna.disparos.length;
    for (const [i, red] of [redReal, alterna].entries()) {
      const { titulo, M, radar } = this.columnas[i];
      const color = analizarRiesgo(red).color;
      titulo.setText(i === 0 ? `Turno real · ${real.pasos} pasos` : `Rama · ${pasos}/${HORIZONTE_RADAR} pasos`);
      M.setText(vector(red.M));
      radar.setText(ESTADO_RADAR[color]).setColor(hex(COLOR_HILO[color] ?? PALETA.botella));
    }
    this.cupoRama.setLabel(`Cupo: ${alterna.monitorActivo ? 'ON' : 'OFF'}`);
    this.cupoRama.setColor(alterna.monitorActivo ? PALETA.operacion : PALETA.panelBorde);
    for (const { id, b } of this.botonesDisparo) {
      b.setColor(alterna.habilitada(id) ? 0x2d6655 : PALETA.metalOscuro);
    }
    const secuencia = alterna.disparos.map((d) => NOMBRES_DISPARO[d.transicion]).join(' → ');
    this.detalleRama.setText(this.avisoRama ?? (secuencia || 'Pulsa una transición o alterna Cupo y compara los dos marcados.'))
      .setColor(hex(this.avisoRama ? PALETA.acento : PALETA.textoSuave));
  }

  actualizarVista() {
    const verRed = this.vista === 'red';
    this.botonVista.setLabel(verRed ? 'Ver planta' : 'Ver red');
    this.scene.setVisible(!verRed, 'Planta');
    for (const obj of this.elementosRed) obj.setVisible(verRed);
    if (verRed) {
      this.planta.vista3d?.ocultar();
      this.etiquetaRed.setText(this.rama ? 'Marcado de la rama alternativa' : 'Marcado real en el punto de la línea de tiempo');
      this.tablero.dibujar(this.rama?.red ?? this.red, !this.rama && this.foto.transicion ? { id: this.foto.transicion } : null);
      return;
    }
    const tanques = this.sim.tanques.map(({ id, nombre }, i) => ({
      id, nombre, automata: { estado: this.foto.estados[i] }
    }));
    this.planta.mostrarFotograma({
      red: this.red, tanques, tanque: (id) => tanques.find((t) => t.id === id), niveles: this.foto.niveles
    }, this.radar.color);
  }

  dibujarLinea() {
    this.anterior.setEnabled(this.indice > 0);
    this.siguiente.setEnabled(this.indice < this.traza.length - 1);
    this.evento.setText(describirFotograma(this.foto));
    this.posicion.setText(`${this.foto.tiempo.toFixed(1)} s   /   paso ${this.indice + 1} de ${this.traza.length}`);
    const { x, y, ancho } = LINEA;
    const posicion = (i) => x + ancho * i / Math.max(1, this.traza.length - 1);
    const g = this.marcas.clear();
    g.lineStyle(3, PALETA.panelBorde).lineBetween(x, y, x + ancho, y);
    g.lineStyle(2, PALETA.frio).lineBetween(x, y, posicion(this.indice), y);
    this.traza.forEach((foto, i) => {
      const color = foto.motivo === 'deadlock' ? COLOR_HILO.rojo : i === this.primerRiesgo ? COLOR_HILO.amarillo : PALETA.metal;
      const radio = i === this.primerRiesgo || foto.motivo === 'deadlock' ? 4 : 2.3;
      g.fillStyle(color, 0.96).fillCircle(posicion(i), y, radio);
    });
    g.fillStyle(PALETA.panel).fillCircle(posicion(this.indice), y, 7.5);
    g.lineStyle(2, PALETA.leche).strokeCircle(posicion(this.indice), y, 7.5);
  }
}

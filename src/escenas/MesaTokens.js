import { PALETA, hex } from '../arte/paleta.js';
import { PRACTICAS, crearPractica, editarFicha } from '../juego/practicasPetri.js';
import { configurarCamara } from './camara.js';
import { TableroPetri, dibujarFicha } from './TableroPetri.js';
import { boton, FUENTE_TECNICA, MONO, panel, texto } from './estilos.js';

export class MesaTokens extends Phaser.Scene {
  constructor() {
    super('MesaTokens');
  }

  create() {
    configurarCamara(this).setBackgroundColor(hex(PALETA.fondo));
    this.practica = PRACTICAS[0];
    this.red = crearPractica(this.practica);
    this.seleccion = null;
    this.arrastre = null;
    panel(this, 12, 10, 936, 520, 1, 0x48626e);
    texto(this, 34, 22, 'Mesa de Tokens', {
      fontFamily: FUENTE_TECNICA, fontStyle: 'bold', fontSize: '28px', color: hex(PALETA.leche)
    });
    texto(this, 35, 53, 'Laboratorio de Petri · La mesa tiene sus propias fichas; el turno de producción sigue aparte.', {
      fontSize: '12px', color: hex(PALETA.textoSuave)
    });
    this.cupo = boton(this, 749, 40, 126, 28, 'Cupo: OFF', () => {
      this.red.setMonitor(!this.red.monitorActivo);
      this.actualizar();
    }, { borde: PALETA.frio });
    const volver = () => this.scene.start('Titulo');
    boton(this, 872, 40, 104, 28, 'Volver al título', volver, { color: PALETA.metalOscuro });
    this.input.keyboard.on('keydown-ESC', volver);

    this.pestanas = PRACTICAS.map((practica, i) =>
      boton(this, 104 + i * 155, 93, 140, 28, practica.nombre, () => this.elegirPractica(practica)));
    boton(this, 854, 93, 139, 28, 'Reiniciar práctica', () => this.elegirPractica(this.practica));
    this.instrucciones = texto(this, 35, 115, '', { fontSize: '12px', wordWrap: { width: 880 } });
    this.estado = texto(this, 35, 138, '', { fontSize: '10px', fontFamily: MONO });
    texto(this, 921, 138, 'Los marcados editados pueden no ser alcanzables.', {
      fontSize: '10px', color: hex(PALETA.textoSuave)
    }).setOrigin(1, 0);

    panel(this, 23, 156, 914, 268, 1);
    this.tablero = new TableroPetri(this, this.red, {
      x: 24, y: 157, ancho: 912,
      tocarLugar: (id, puntero) => this.tomar(id, puntero),
      tocarTransicion: (id) => {
        this.seleccion = { id, tipo: 'transicion' };
        this.actualizar();
      }
    });
    this.flotante = this.add.graphics().setDepth(100);
    this.input.on('pointermove', (puntero) => this.mover(puntero));
    this.input.on('pointerup', (puntero) => this.soltar(puntero));
    this.input.on('pointerupoutside', () => this.cancelarArrastre());
    this.input.on('gameout', () => this.cancelarArrastre());

    this.crearDetalle();
    this.actualizar();
  }

  crearDetalle() {
    panel(this, 23, 432, 914, 86, 0.92);
    this.detalleTitulo = texto(this, 37, 442, '', {
      fontFamily: FUENTE_TECNICA, fontSize: '15px', fontStyle: 'bold', color: hex(PALETA.leche)
    });
    this.detalle = texto(this, 37, 464, '', { fontSize: '11px', wordWrap: { width: 675 }, lineSpacing: 2 });
    this.sumar = boton(this, 766, 472, 91, 28, '+ Ficha', () => this.editar(null, this.seleccion.id));
    this.restar = boton(this, 872, 472, 92, 28, '− Ficha', () => this.editar(this.seleccion.id, null));
    this.disparo = boton(this, 844, 472, 145, 31, 'Intentar disparo', () => this.disparar(), {
      color: PALETA.operacion, hover: 0x327f59, borde: PALETA.botella
    });
  }

  elegirPractica(practica) {
    this.practica = practica;
    this.red = crearPractica(practica);
    this.seleccion = null;
    this.cancelarArrastre();
    this.actualizar();
  }

  tomar(id, puntero) {
    this.seleccion = { id, tipo: 'lugar' };
    const punto = this.cameras.main.getWorldPoint(puntero.x, puntero.y);
    if (this.red.M[this.red.idxLugar.get(id)] > 0) this.arrastre = { id, puntero: puntero.id, punto };
    this.actualizar();
  }

  mover(puntero) {
    if (this.arrastre?.puntero !== puntero.id || !puntero.isDown) return;
    const punto = this.cameras.main.getWorldPoint(puntero.x, puntero.y);
    if (Math.hypot(punto.x - this.arrastre.punto.x, punto.y - this.arrastre.punto.y) < 5 && !this.arrastre.movida) return;
    this.arrastre.movida = true;
    const g = this.flotante.clear();
    g.fillStyle(PALETA.fondo, 0.95).fillCircle(punto.x, punto.y - 6, 14);
    g.lineStyle(2, PALETA.frio, 0.9).strokeCircle(punto.x, punto.y - 6, 14);
    dibujarFicha(g, this.arrastre.id, { x: punto.x, y: punto.y - 5 }, 0.92);
  }

  soltar(puntero) {
    if (this.arrastre?.puntero !== puntero.id) return;
    const { id, movida } = this.arrastre;
    const punto = this.cameras.main.getWorldPoint(puntero.x, puntero.y);
    const destino = this.tablero.lugarEn(punto);
    this.cancelarArrastre();
    if (movida && destino && id !== destino) this.editar(id, destino);
  }

  cancelarArrastre() {
    this.arrastre = null;
    this.flotante.clear();
  }

  editar(origen, destino) {
    const error = editarFicha(this.red, origen, destino);
    if (!error && destino) this.seleccion = { id: destino, tipo: 'lugar' };
    this.actualizar(error);
  }

  disparar() {
    const id = this.seleccion.id;
    const razon = this.red.razonNoHabilitada(id);
    if (!razon.habilitada) {
      this.actualizar();
      return;
    }
    this.red.disparar(id);
    this.actualizar(null, 'Disparo aplicado. El marcado cambió según Pre y Post.');
  }

  actualizar(error, resultado) {
    this.pestanas.forEach((b, i) => b.setColor(this.practica === PRACTICAS[i] ? 0x2c656b : PALETA.panelBorde));
    this.cupo.setLabel(`Cupo: ${this.red.monitorActivo ? 'ON' : 'OFF'}`);
    this.cupo.setColor(this.red.monitorActivo ? PALETA.operacion : PALETA.panelBorde);
    this.instrucciones.setText(this.practica.instrucciones);
    const logrado = this.practica.objetivo?.(this.red);
    this.estado.setText(logrado ? `✓ ${this.practica.logro}` : `${this.red.habilitadas().length}/${this.red.nT} transiciones habilitadas`)
      .setColor(hex(logrado ? PALETA.botella : PALETA.textoSuave));
    this.tablero.dibujar(this.red, this.seleccion);
    this.actualizarDetalle(error, resultado);
  }

  actualizarDetalle(error, resultado) {
    const { id, tipo } = this.seleccion ?? {};
    for (const b of [this.sumar, this.restar, this.disparo]) {
      const visible = b === this.disparo ? tipo === 'transicion' : tipo === 'lugar';
      b.fondo.setVisible(visible);
      b.label.setVisible(visible);
    }
    this.detalle.setColor(hex(PALETA.textoSuave));
    if (tipo === 'lugar') {
      const i = this.red.idxLugar.get(id);
      const lugar = this.red.lugares[i];
      this.detalleTitulo.setText(`${lugar.nombre}   ·   ${this.red.M[i]}/${lugar.k} fichas`);
      this.detalle.setText(error ?? lugar.descripcion).setColor(hex(error ? PALETA.acento : PALETA.textoSuave));
      return;
    }
    if (tipo === 'transicion') {
      const i = this.red.idxTransicion.get(id);
      const razon = this.red.razonNoHabilitada(id);
      const pesos = (fila) => fila.flatMap((v, p) => v ? [`${this.red.lugares[p].nombre} ×${v}`] : []).join(' + ') || '∅';
      this.detalleTitulo.setText(this.red.transiciones[i].nombre);
      this.detalle.setText(`Pre (consume): ${pesos(this.red.pre[i])}\nPost (produce): ${pesos(this.red.post[i])}\n${resultado ?? (razon.habilitada ? 'Habilitada por el marcado.' : `Bloqueada: ${razon.texto}.`)}`)
        .setColor(hex(resultado || razon.habilitada ? PALETA.botella : PALETA.acento));
      return;
    }
    this.detalleTitulo.setText('Toma una ficha o selecciona una transición');
    this.detalle.setText('Círculo: lugar  /  casilla verde: transición habilitada  /  casilla oscura: transición bloqueada');
  }
}

import { PALETA, hex } from '../arte/paleta.js';
import { ESTACION_ROBOTS, MUELLES } from '../juego/logistica.js';
import { boton, panel, texto, FUENTE_TECNICA, MONO } from './estilos.js';

const IDS = Object.keys(ESTACION_ROBOTS);
const ESTADOS_VIAJE = ['Va a recoger', 'Lleva la carga', 'Regresa a su base'];

export class PanelRobots {
  constructor(escena) {
    this.planta = escena.scene.get('Planta');
    this.id = IDS[0];
    this.visible = false;
    this.boton = boton(escena, 82, 123, 148, 24, 'Robots · L', () => this.alternar(), {
      color: PALETA.panel, borde: PALETA.frio, fontSize: '11px'
    });
    const fondo = panel(escena, 8, 139, 225, 135, 0.98);
    const bloqueo = escena.add.zone(120.5, 206.5, 225, 135).setInteractive();
    this.selectores = IDS.map((id, i) => {
      const ficha = ESTACION_ROBOTS[id];
      return boton(escena, 64 + i * 107, 157, 100, 23, `${ficha.codigo} · ${ficha.nombre}`,
        () => this.seleccionar(id), { borde: PALETA[ficha.color], fontSize: '11px' });
    });
    this.estado = texto(escena, 20, 174, '', { fontSize: '12px', fontStyle: 'bold', fontFamily: FUENTE_TECNICA });
    this.ruta = texto(escena, 20, 191, '', { fontSize: '11px', color: hex(PALETA.textoSuave) });
    this.pendientes = texto(escena, 20, 209, '', { fontSize: '9px', fontFamily: MONO });
    this.control = boton(escena, 120, 235, 199, 22, 'Pausar robot', () => this.alternarPausa(), {
      borde: PALETA.acento, fontSize: '11px'
    });
    const nota = texto(escena, 20, 253, '← / →: elegir · Espacio: pausar / reanudar', {
      fontSize: '9px', color: hex(PALETA.textoSuave)
    });
    this.objetos = [fondo, bloqueo, this.estado, this.ruta, this.pendientes, nota,
      ...[...this.selectores, this.control].flatMap((b) => [b.fondo, b.label])];
    escena.input.keyboard.on('keydown', (event) => this.tecla(event));
    this.cerrar();
  }

  alternar() {
    if (this.visible) this.cerrar();
    else this.seleccionar(this.id);
  }

  seleccionar(id) {
    if (!this.planta.sim.activo || this.planta.scene.isActive('VistaPetri')) return;
    this.id = id;
    this.visible = true;
    for (const objeto of this.objetos) objeto.setVisible(true);
    this.boton.setColor(PALETA.panelBorde);
    this.planta.seleccionarRobot(id);
    this.actualizar();
  }

  cerrar() {
    this.visible = false;
    for (const objeto of this.objetos) objeto.setVisible(false);
    this.boton.setColor(PALETA.panel);
    this.planta.seleccionarRobot(null);
  }

  alternarPausa() {
    if (!this.planta.sim.activo) return;
    const robot = this.planta.logistica.robots[this.id];
    robot.pausado = !robot.pausado;
    this.actualizar();
  }

  tecla(event) {
    if (!this.visible || event.repeat || this.planta.consolaAbierta()) return;
    if (![' ', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === ' ') this.alternarPausa();
    else if (event.key === 'ArrowLeft') this.seleccionar(IDS[0]);
    else this.seleccionar(IDS[1]);
  }

  actualizar() {
    if (!this.visible) return;
    const robot = this.planta.logistica.robots[this.id];
    const tarea = robot.viaje ?? robot.cola[0];
    const estado = robot.pausado ? 'Robot pausado' : robot.viaje ? ESTADOS_VIAJE[robot.tramo] : 'En su base';
    this.estado.setText(estado);
    this.ruta.setText(tarea ? `${MUELLES[tarea.origen].nombre} → ${MUELLES[tarea.destino].nombre}`
      : this.id === 'envases' ? 'Suministra envases vacíos.' : 'Recoge y entrega cajas de lotes.');
    this.pendientes.setText(`Viajes en cola: ${robot.cola.length}`);
    this.control.setLabel(robot.pausado ? 'Reanudar robot' : 'Pausar robot');
    this.selectores.forEach((b, i) => b.setColor(IDS[i] === this.id ? PALETA.panelBorde : PALETA.panel));
  }
}

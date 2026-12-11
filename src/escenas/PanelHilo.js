import { COLOR_HILO } from '../arte/hiloRojo.js';
import { PALETA, hex } from '../arte/paleta.js';
import { NOMBRES_DISPARO, rutaAlInterbloqueo, sugerirPrevencion, HORIZONTE_RADAR } from '../juego/riesgo.js';
import { boton, FUENTE_TECNICA, panel, texto } from './estilos.js';

export class PanelHilo {
  constructor(escena) {
    this.red = escena.sim.red;
    this.visible = false;
    this.boton = boton(escena, 856, 175, 184, 24, 'Hilo Rojo', () => {
      this.mostrar(!this.visible);
      this.actualizar(escena.sim.radar());
    }, { color: PALETA.panel, borde: PALETA.metal, fontSize: '11px' });
    this.fondo = panel(escena, 710, 191, 238, 179, 0.98, 0x76532c);
    this.bloqueo = escena.add.zone(829, 280.5, 238, 179).setInteractive();
    this.titulo = texto(escena, 724, 203, '', {
      fontFamily: FUENTE_TECNICA, fontSize: '15px', fontStyle: 'bold'
    });
    const estilo = { fontSize: '11px', color: hex(PALETA.texto), wordWrap: { width: 209 }, lineSpacing: 3 };
    this.ruta = texto(escena, 724, 228, '', estilo);
    this.explicacion = texto(escena, 724, 278, '', { ...estilo, lineSpacing: 2 });
    this.consejo = texto(escena, 724, 333, '', { ...estilo, color: hex(PALETA.botella) });
    this.mostrar(false);
  }

  mostrar(visible) {
    this.visible = visible;
    for (const objeto of [this.fondo, this.bloqueo, this.titulo, this.ruta, this.explicacion, this.consejo]) {
      objeto.setVisible(visible);
    }
    this.clave = null;
  }

  actualizar(radio) {
    const clave = `${this.visible}|${radio.clave}|${radio.monitor}`;
    if (this.clave === clave) return;
    this.clave = clave;
    const color = COLOR_HILO[radio.color] ?? PALETA.frio;
    const pasos = rutaAlInterbloqueo(radio);
    const aviso = radio.color === 'rojo' ? ' · bloqueo' : pasos.length ? ` · ${pasos.length} paso${pasos.length === 1 ? '' : 's'}` : '';
    this.boton.setLabel(`Hilo Rojo${aviso}${this.visible ? '   −' : '   +'}`);
    this.boton.setColor(radio.color === 'verde' ? PALETA.panel : color);
    if (!this.visible) return;
    if (radio.color === 'verde') {
      this.titulo.setText('El círculo sigue abierto').setColor(hex(color));
      this.ruta.setText(`No se ve un interbloqueo a ${HORIZONTE_RADAR} disparos.`);
      this.explicacion.setY(260).setText('Si aparece una espera circular, el hilo une cuarto frío, embotelladora, caldera y bomba de frío.');
      this.consejo.setText(radio.monitor ? 'Cupo está activo.' : 'Cupo reserva espacio para los lotes en proceso.');
      return;
    }
    this.titulo.setText(pasos.length ? 'Así podría cerrarse' : 'Interbloqueo confirmado').setColor(hex(color));
    this.ruta.setText(pasos.map((id, i) => `${i + 1}. ${NOMBRES_DISPARO[id]}`).join('\n'));
    this.explicacion.setY(pasos.length ? 279 : 228)
      .setText('Cuarto lleno: no se devuelve el frío.\nEl vapor sigue retenido y la\nembotelladora lo necesita.');
    this.consejo.setText(pasos.length ? sugerirPrevencion(this.red) : 'Busca el primer riesgo en Autopsia.');
  }
}

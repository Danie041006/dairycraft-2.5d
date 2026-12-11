import { dibujarToken } from './dibujos.js';
import { PALETA } from './paleta.js';
import { aPantallaConOffset, profundidad } from '../iso/proyeccion.js';
import { ESTACION_ROBOTS, MUELLES } from '../juego/logistica.js';
import { CELDAS } from '../juego/layoutPlanta.js';

function dibujarBandeja(g) {
  g.fillStyle(PALETA.panel);
  g.fillRoundedRect(-14, -8, 28, 9, 2);
  for (const x of [-8, 0, 8]) dibujarToken(g, 'envase', x, -6, 0.72);
  g.lineStyle(1, PALETA.frio, 0.8);
  g.lineBetween(-13, -4, 13, -4);
}

function dibujarChasis(g, color) {
  g.fillStyle(0x000000, 0.4);
  g.fillEllipse(0, 0, 42, 15);
  g.fillStyle(PALETA.fondo);
  g.fillRoundedRect(-19, -10, 38, 12, 4);
  g.fillStyle(PALETA.metalOscuro);
  g.fillRoundedRect(-16, -14, 32, 13, 4);
  g.fillStyle(color);
  g.fillPoints([{ x: -16, y: -12 }, { x: -5, y: -20 }, { x: 16, y: -14 }, { x: 6, y: -7 }], true);
  g.fillStyle(PALETA.texto);
  g.fillRect(9, -7, 5, 2);
}

export class Logistica2D {
  constructor(escena, origen) {
    this.origen = origen;
    const grafico = () => escena.add.graphics();
    this.robots = Object.fromEntries(Object.entries(ESTACION_ROBOTS).map(([id, ficha]) => {
      const chasis = grafico();
      const carga = grafico().setY(-14);
      dibujarChasis(chasis, PALETA[ficha.color]);
      if (id === 'envases') dibujarBandeja(carga);
      else dibujarToken(carga, 'lote', 0, -2, 1.05);
      return [id, { grupo: escena.add.container(0, 0, [chasis, carga]), carga }];
    }));
    this.cajas = Object.fromEntries(['T1', 'T2', 'T3'].map((id) => {
      const caja = grafico();
      dibujarToken(caja, 'lote', 0, -4, 1);
      this.colocar(caja, MUELLES[id]);
      return [id, caja];
    }));
    this.deposito = grafico();
    this.entrada = grafico();
    for (const [grafico, muelle] of [[this.deposito, MUELLES.deposito], [this.entrada, MUELLES.envases]]) {
      dibujarBandeja(grafico);
      this.colocar(grafico, muelle);
    }
    this.cajaEmbotelladora = grafico();
    dibujarToken(this.cajaEmbotelladora, 'lote', 0, -4, 1);
    this.colocar(this.cajaEmbotelladora, MUELLES.cajas);
    this.emb = this.proyectar({ x: CELDAS.embotelladora.x + 0.5, y: CELDAS.embotelladora.y + 0.5 });
    this.banda = grafico().setDepth(184);
    dibujarToken(this.banda, 'botella', 0, 0, 0.85);
    this.salida = grafico().setDepth(185);
    this.botellas = -1;
  }

  proyectar({ x, y }) {
    const { x: ox, y: oy } = this.origen;
    return aPantallaConOffset(x, y, 0, ox, oy);
  }

  colocar(objeto, punto) {
    const pantalla = this.proyectar(punto);
    objeto.setPosition(pantalla.x, pantalla.y).setDepth(Math.floor(profundidad(punto.x, punto.y, 5)));
  }

  actualizar(logistica, botellas) {
    for (const [id, { grupo, carga }] of Object.entries(this.robots)) {
      grupo.setVisible(Boolean(logistica));
      if (!logistica) continue;
      const robot = logistica.robots[id];
      this.colocar(grupo, robot);
      carga.setVisible(Boolean(robot.carga));
    }
    for (const [id, caja] of Object.entries(this.cajas)) caja.setVisible(logistica?.cajasEnTanque[id] > 0);
    this.deposito.setVisible(Boolean(logistica));
    this.entrada.setVisible(logistica?.envases > 0);
    this.cajaEmbotelladora.setVisible(logistica?.cajasEmbotelladora > 0);
    this.actualizarBanda(logistica?.banda ?? null);
    this.dibujarSalida(botellas);
  }

  actualizarBanda(progreso) {
    const visible = progreso !== null && (progreso < 0.68 || progreso > 0.82);
    this.banda.setVisible(visible);
    if (!visible) return;
    // En el tramo oculto la botella cruza el interior de la máquina.
    const x = progreso < 0.68 ? -57 + progreso * 143 : 81 + (progreso - 0.82) * 65;
    this.banda.setPosition(this.emb.x + x, this.emb.y - 22 + progreso * 16);
  }

  dibujarSalida(botellas) {
    this.salida.setVisible(true);
    const cantidad = Math.min(8, botellas);
    if (this.botellas === cantidad) return;
    this.botellas = cantidad;
    this.salida.clear();
    for (let i = 0; i < cantidad; i++) {
      dibujarToken(this.salida, 'botella', this.emb.x + 90 + (i % 2) * 9,
        this.emb.y + 2 - Math.floor(i / 2) * 9, 0.7);
    }
  }

  ocultar() {
    this.actualizar(null, 0);
    this.salida.setVisible(false);
  }
}

import {
  ALTO_TRANSICION, POSICIONES_LUGARES, POSICIONES_TRANSICIONES, RADIO_LUGAR,
  arcosDelDiagrama
} from '../arte/diagramaPetri.js';
import { dibujarToken, dibujarTrayectoConFlecha } from '../arte/dibujos.js';
import { PALETA, hex } from '../arte/paleta.js';
import { FUENTE_TECNICA, MONO, puntosBisel, texto } from './estilos.js';

const TIPOS = {
  leche: 'leche', vapor: 'vapor', frio: 'frio', lote_past: 'lote', lote_enfr: 'lote',
  cuarto: 'lote', botellas: 'botella', cupo: 'cupo'
};

export function dibujarFicha(g, lugar, { x, y }, escala) {
  if (TIPOS[lugar]) dibujarToken(g, TIPOS[lugar], x, y, escala);
  else {
    g.fillStyle(PALETA.frio, 0.87).fillCircle(x, y, 4 * escala);
    g.lineStyle(1, PALETA.leche, 0.6).strokeCircle(x, y, 4 * escala);
  }
}

export class TableroPetri {
  constructor(escena, red, { x, y, ancho, tocarLugar, tocarTransicion }) {
    const escala = ancho / 960;
    this.grupo = escena.add.container(x, y - 210 * escala).setScale(escala);
    this.grafo = escena.add.graphics();
    this.grupo.add(this.grafo);
    this.lugares = red.lugares.map((lugar) => {
      const { x, y, etiqueta = { x, y: y + RADIO_LUGAR + 4 } } = POSICIONES_LUGARES[lugar.id];
      const nombre = texto(escena, etiqueta.x, etiqueta.y, lugar.nombre, {
        fontSize: '13px', color: hex(PALETA.textoSuave)
      }).setOrigin(etiqueta.anclaje ?? 0.5, 0);
      const cuenta = texto(escena, x, y + 10, '', {
        fontSize: '11px', fontFamily: MONO
      }).setOrigin(0.5);
      this.grupo.add([nombre, cuenta]);
      if (tocarLugar) {
        const zona = escena.add.zone(x, y, RADIO_LUGAR * 2, RADIO_LUGAR * 2)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', (pointer) => tocarLugar(lugar.id, pointer));
        this.grupo.add(zona);
      }
      return { ...lugar, x, y, cuenta };
    });
    this.transiciones = red.transiciones.map(({ id }) => {
      const { x, y, ancho, etiqueta } = POSICIONES_TRANSICIONES[id];
      this.grupo.add(texto(escena, x, y, etiqueta, {
        fontSize: '12px', fontFamily: FUENTE_TECNICA, fontStyle: 'bold', align: 'center'
      }).setOrigin(0.5));
      if (tocarTransicion) {
        this.grupo.add(escena.add.zone(x, y, ancho, ALTO_TRANSICION)
          .setInteractive({ useHandCursor: true }).on('pointerdown', () => tocarTransicion(id)));
      }
      return { id, x, y, ancho };
    });
  }

  lugarEn(punto) {
    const { x, y, scaleX } = this.grupo;
    return this.lugares.find((lugar) =>
      Math.hypot((punto.x - x) / scaleX - lugar.x, (punto.y - y) / scaleX - lugar.y) <= RADIO_LUGAR
    )?.id;
  }

  dibujar(red, seleccion = null) {
    const ultimo = red.ultimoDisparo()?.transicion;
    const activo = seleccion?.id ?? ultimo;
    const colorEnfoque = seleccion ? PALETA.frio : PALETA.acento;
    const g = this.grafo.clear();
    const estaEnfocado = (arco) => arco.transicion === activo || arco.lugar === activo;
    const arcos = arcosDelDiagrama(red).sort((a, b) => Number(estaEnfocado(a)) - Number(estaEnfocado(b)));
    for (const arco of arcos) {
      const enfocado = estaEnfocado(arco);
      dibujarTrayectoConFlecha(g, arco.puntos, {
        color: enfocado ? colorEnfoque : PALETA.metal, grosor: enfocado ? 2 : 1.25, alpha: enfocado ? 0.94 : 0.48
      });
    }
    for (const lugar of this.lugares) {
      const { id, x, y, k, cuenta } = lugar;
      const m = red.M[red.idxLugar.get(id)];
      const apagado = id === red.monitor.lugar && !red.monitorActivo;
      const color = id === activo ? PALETA.frio : m > k ? PALETA.fallo : apagado ? PALETA.metalOscuro : PALETA.metal;
      g.fillStyle(PALETA.fondo).fillCircle(x, y, RADIO_LUGAR);
      g.lineStyle(1.5, color, 0.96).strokeCircle(x, y, RADIO_LUGAR);
      g.lineStyle(1, color, 0.20).strokeCircle(x, y, RADIO_LUGAR - 3);
      const visibles = Math.min(3, m);
      for (let i = 0; i < visibles; i++) {
        dibujarFicha(g, id, { x: x + (i - (visibles - 1) / 2) * 11, y: y - 5 }, 0.54);
      }
      cuenta.setText(apagado ? 'OFF' : `${m}/${k}`).setColor(hex(m ? PALETA.texto : PALETA.textoSuave));
    }
    for (const t of this.transiciones) {
      const habilitada = red.habilitada(t.id);
      const borde = t.id === activo ? colorEnfoque : t.id === ultimo ? PALETA.acento
        : habilitada ? PALETA.operacion : PALETA.metalOscuro;
      const forma = puntosBisel(t.x - t.ancho / 2, t.y - ALTO_TRANSICION / 2, t.ancho, ALTO_TRANSICION, 5);
      g.fillStyle(habilitada ? 0x1e3b35 : PALETA.muro).fillPoints(forma, true);
      g.lineStyle(1.6, borde, 0.95).strokePoints(forma, true);
    }
  }
}

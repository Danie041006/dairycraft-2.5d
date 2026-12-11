import { PALETA } from './paleta.js';

export const MAQUINAS_HILO = ['cuarto', 'embotelladora', 'caldera', 'chiller'];
export const COLOR_HILO = { amarillo: 0xffaa4a, rojo: 0xff544f, ruptura: PALETA.botella };

export function dibujarHilo2D(g, anclas, { estado, tiempo, ruptura }) {
  g.clear();
  const color = COLOR_HILO[estado];
  if (!color) return;
  const alpha = estado === 'ruptura' ? (1 - ruptura) : 1;
  for (const [i, a] of anclas.entries()) {
    const b = anclas[(i + 1) % anclas.length];
    const longitud = Math.hypot(b.x - a.x, b.y - a.y);
    const trazo = estado === 'rojo' ? longitud : estado === 'ruptura' ? 14 * alpha + 2 : 12;
    const paso = estado === 'rojo' ? longitud + 1 : estado === 'ruptura' ? 17 + 30 * ruptura : 21;
    const desfase = estado === 'amarillo' ? tiempo * 24 % paso : 0;
    for (let inicio = -desfase; inicio < longitud; inicio += paso) {
      const de = Math.max(0, inicio) / longitud;
      const hasta = Math.min(longitud, inicio + trazo) / longitud;
      if (hasta <= de) continue;
      const x1 = a.x + (b.x - a.x) * de;
      const y1 = a.y + (b.y - a.y) * de;
      const x2 = a.x + (b.x - a.x) * hasta;
      const y2 = a.y + (b.y - a.y) * hasta;
      g.lineStyle(7, color, 0.16 * alpha).lineBetween(x1, y1, x2, y2);
      g.lineStyle(2, color, 0.95 * alpha).lineBetween(x1, y1, x2, y2);
    }
    g.fillStyle(PALETA.fondo, alpha).fillCircle(a.x, a.y, 6);
    g.lineStyle(2, color, alpha).strokeCircle(a.x, a.y, 6);
    g.fillStyle(color, alpha).fillCircle(a.x, a.y, 2.5);
  }
}

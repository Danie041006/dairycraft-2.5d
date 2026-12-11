export const RADIO_LUGAR = 23;
export const ALTO_TRANSICION = 32;

export const POSICIONES_LUGARES = {
  leche: { x: 70, y: 335 },
  tanque: { x: 117, y: 256, etiqueta: { x: 149, y: 249, anclaje: 0 } },
  vapor: { x: 261, y: 254 },
  frio: { x: 469, y: 256 },
  lote_past: { x: 260, y: 335 },
  lote_enfr: { x: 455, y: 335 },
  cuarto: { x: 650, y: 335 },
  emb_lista: { x: 745, y: 408, etiqueta: { x: 714, y: 401, anclaje: 1 } },
  emb_parada: { x: 875, y: 408, etiqueta: { x: 875, y: 366 } },
  botellas: { x: 875, y: 335, etiqueta: { x: 875, y: 288 } },
  cupo: { x: 445, y: 415 }
};

export const POSICIONES_TRANSICIONES = {
  t_iniciar_past: { x: 162, y: 335, ancho: 86, etiqueta: 'Iniciar\npasteurización' },
  t_fin_past: { x: 358, y: 335, ancho: 86, etiqueta: 'Fin de\npasteurización' },
  t_fin_enfr: { x: 553, y: 335, ancho: 86, etiqueta: 'Descargar al\ncuarto frío' },
  t_embotellar: { x: 748, y: 335, ancho: 86, etiqueta: 'Embotellar' },
  t_parar_emb: { x: 810, y: 408, ancho: 66, etiqueta: 'Parar' },
  t_arrancar_emb: { x: 810, y: 460, ancho: 74, etiqueta: 'Arrancar' }
};

// Desvíos visuales para que los retornos y los arcos de doble sentido se
// distingan. No definen conexiones: las conexiones vienen de Pre y Post.
const DESVIOS = {
  't_fin_enfr>tanque': [[553, 213], [117, 213]],
  'cupo>t_iniciar_past': [[162, 415]],
  't_embotellar>cupo': [[707, 382], [445, 382]],
  't_embotellar>emb_lista': [[735, 372]],
  'emb_lista>t_embotellar': [[760, 372]],
  'vapor>t_arrancar_emb': [[253, 222], [926, 222], [926, 485], [810, 485]],
  't_arrancar_emb>vapor': [[914, 460], [914, 234], [284, 234]]
};

function borde(nodo, hacia) {
  const dx = hacia.x - nodo.x;
  const dy = hacia.y - nodo.y;
  const escala = nodo.ancho
    ? 1 / Math.max(Math.abs(dx) / (nodo.ancho / 2 + 1), Math.abs(dy) / (ALTO_TRANSICION / 2 + 1))
    : (RADIO_LUGAR + 1) / Math.hypot(dx, dy);
  return { x: nodo.x + dx * escala, y: nodo.y + dy * escala };
}

function ruta(origen, destino) {
  const a = POSICIONES_LUGARES[origen] ?? POSICIONES_TRANSICIONES[origen];
  const b = POSICIONES_LUGARES[destino] ?? POSICIONES_TRANSICIONES[destino];
  const desvio = (DESVIOS[`${origen}>${destino}`] ?? []).map(([x, y]) => ({ x, y }));
  return [borde(a, desvio[0] ?? b), ...desvio, borde(b, desvio.at(-1) ?? a)];
}

export function arcosDelDiagrama(red) {
  const arcos = [];
  for (const [t, transicion] of red.transiciones.entries()) {
    for (const [p, lugar] of red.lugares.entries()) {
      const crear = (origen, destino) => ({
        origen, destino, lugar: lugar.id, transicion: transicion.id,
        puntos: ruta(origen, destino)
      });
      if (red.pre[t][p] > 0) arcos.push(crear(lugar.id, transicion.id));
      if (red.post[t][p] > 0) arcos.push(crear(transicion.id, lugar.id));
    }
  }
  return arcos;
}

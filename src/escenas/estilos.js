import { PALETA, hex } from '../arte/paleta.js';
import { sonido } from '../audio/sonido.js';
import { CALIDAD } from '../vista/calidad.js';

export const FUENTE = '"Trebuchet MS", "Segoe UI", sans-serif';
export const MONO = 'Consolas, "Courier New", monospace';
export const NOMBRE_FUENTE_TECNICA = 'Chakra Petch';
export const FUENTE_TECNICA = `"${NOMBRE_FUENTE_TECNICA}", ${FUENTE}`;

// Corte en las esquinas superior izquierda e inferior derecha.
export function puntosBisel(x, y, ancho, alto, corte) {
  const c = Math.max(0, Math.min(corte, ancho / 2, alto / 2));
  return [
    { x: x + c, y },
    { x: x + ancho, y },
    { x: x + ancho, y: y + alto - c },
    { x: x + ancho - c, y: y + alto },
    { x, y: y + alto },
    { x, y: y + c }
  ];
}

function mezclarColor(origen, destino, cantidad) {
  const canal = (bits) => {
    const desde = (origen >> bits) & 0xff;
    const hasta = (destino >> bits) & 0xff;
    return Math.round(desde + (hasta - desde) * cantidad);
  };
  return (canal(16) << 16) | (canal(8) << 8) | canal(0);
}

function luminancia(color) {
  return 0.299 * ((color >> 16) & 0xff) + 0.587 * ((color >> 8) & 0xff) + 0.114 * (color & 0xff);
}

export function texto(escena, x, y, contenido, opciones = {}) {
  const {
    fontSize = '12px',
    color = hex(PALETA.texto),
    fontFamily = FUENTE,
    align = 'left',
    ...resto
  } = opciones;
  return escena.add.text(x, y, contenido, { fontFamily, fontSize, color, align, ...resto })
    .setResolution(CALIDAD);
}

export function pintarChip(g, t, borde) {
  const forma = puntosBisel(t.x - 5, t.y - 2, t.width + 11, t.height + 4, 3);
  g.clear();
  g.fillStyle(PALETA.fondo, 0.85);
  g.fillPoints(forma, true);
  g.lineStyle(1, borde, 0.8);
  g.strokePoints(forma, true);
}

export function chip(escena, x, y, contenido, opciones = {}) {
  const { color = PALETA.textoSuave, fontSize = '9px' } = opciones;
  const g = escena.add.graphics();
  const t = texto(escena, x, y, contenido, { fontSize, color: hex(color), fontFamily: MONO });
  pintarChip(g, t, color);
  return { g, t };
}

export function boton(escena, x, y, ancho, alto, etiqueta, onClick, opciones = {}) {
  const {
    color = PALETA.panelBorde,
    hover = PALETA.metalOscuro,
    textoColor = PALETA.texto,
    fontSize = '12px',
    borde = PALETA.metal,
    principal = false
  } = opciones;

  const x0 = x - ancho / 2;
  const y0 = y - alto / 2;
  const corte = Math.min(principal ? 10 : 5, alto / 4, ancho / 4);

  const sombra = escena.add.graphics();
  sombra.fillStyle(0x000000, 0.66);
  sombra.fillPoints(puntosBisel(x0 + 1, y0 + 3, ancho, alto, corte), true);
  if (principal) {
    sombra.lineStyle(5, borde, 0.12);
    sombra.strokePoints(puntosBisel(x0 - 3, y0 - 3, ancho + 6, alto + 6, corte + 2), true);
    sombra.lineStyle(2, borde, 0.32);
    sombra.strokePoints(puntosBisel(x0 - 2, y0 - 2, ancho + 4, alto + 4, corte + 1), true);
  }

  const fondo = escena.add.polygon(x, y, puntosBisel(0, 0, ancho, alto, corte))
    .setOrigin(0.5)
    .setInteractive({ useHandCursor: true });
  const brillo = escena.add.graphics();
  brillo.lineStyle(1, PALETA.leche, principal ? 0.24 : 0.09);
  brillo.strokePoints(puntosBisel(x0 + 2, y0 + 2, ancho - 4, alto - 4, corte - 1), true);
  brillo.lineStyle(1.5, borde, principal ? 0.95 : 0.72);
  brillo.lineBetween(x0 + corte + 2, y0 + 0.5, x0 + corte + ancho * 0.23, y0 + 0.5);
  if (principal) {
    brillo.fillStyle(borde, 0.12);
    brillo.fillPoints([
      { x: x0 + corte + 1, y: y0 + 1 },
      { x: x0 + ancho - 1, y: y0 + 1 },
      { x: x0 + ancho - 1, y },
      { x: x0 + 1, y },
      { x: x0 + 1, y: y0 + corte + 1 }
    ], true);
  }

  const label = texto(escena, x, y, etiqueta, {
    fontFamily: FUENTE_TECNICA,
    fontSize,
    fontStyle: 'bold',
    letterSpacing: principal ? 1 : 0,
    color: hex(textoColor),
    align: 'center'
  }).setOrigin(0.5);

  let colorBase = color;
  let sobre = false;
  let habilitado = true;
  let presionado = false;
  let vivo = true;

  const mover = (dy) => {
    fondo.y = y + dy;
    label.y = y + dy;
    sombra.y = dy;
    brillo.y = dy;
  };

  const pintar = (c) => {
    fondo.setFillStyle(mezclarColor(c, PALETA.fondo, principal ? 0.38 : 0.57));
    fondo.setStrokeStyle(1, principal ? borde : mezclarColor(borde, c, 0.38), 0.9);
  };
  pintar(colorBase);

  const limpiarDecoracion = () => {
    if (!vivo) return;
    vivo = false;
    sombra.destroy();
    brillo.destroy();
  };

  const soltar = () => {
    if (!presionado) return;
    presionado = false;
    mover(0);
  };

  const entrar = () => {
    if (!habilitado) return;
    sobre = true;
    // El hover siempre debe leerse más claro que el color base, incluso si el
    // color de hover recibido es más oscuro (p. ej. panelBorde sobre metalOscuro).
    const hoverClaro = mezclarColor(hover, 0xffffff, 0.18);
    pintar(luminancia(hoverClaro) > luminancia(colorBase) + 6
      ? hoverClaro : mezclarColor(colorBase, 0xffffff, 0.22));
    brillo.setAlpha(1);
  };

  const salir = () => {
    sobre = false;
    soltar();
    pintar(colorBase);
    brillo.setAlpha(habilitado ? 0.85 : 0.4);
  };

  fondo.on('pointerover', entrar);
  fondo.on('pointerout', salir);
  fondo.on('pointerup', soltar);
  fondo.on('pointerupoutside', salir);
  fondo.on('pointerdown', (pointer) => {
    if (!habilitado) return;
    pointer?.event?.stopPropagation?.();
    sonido.asegurar();
    sonido.clic();
    presionado = true;
    mover(1);
    brillo.setAlpha(1);
    onClick?.(pointer);
  });

  // Otros HUD ocultan/eliminan `fondo` directamente: las capas decorativas
  // deben seguir el mismo ciclo de vida.
  const setVisibleOriginal = fondo.setVisible.bind(fondo);
  fondo.setVisible = (visible) => {
    setVisibleOriginal(visible);
    sombra.setVisible(visible);
    brillo.setVisible(visible);
    return fondo;
  };

  const setDepthOriginal = fondo.setDepth.bind(fondo);
  fondo.setDepth = (depth) => {
    setDepthOriginal(depth);
    sombra.setDepth(depth - 0.2);
    brillo.setDepth(depth + 0.01);
    return fondo;
  };

  fondo.once('destroy', limpiarDecoracion);

  return {
    fondo,
    label,
    setColor: (c) => {
      if (c === colorBase) return;
      colorBase = c;
      if (!sobre) pintar(c);
    },
    setLabel: (t) => label.setText(t),
    setEnabled: (v) => {
      habilitado = v;
      if (v) {
        fondo.setInteractive({ useHandCursor: true });
        label.setAlpha(1);
        sombra.setAlpha(1);
        brillo.setAlpha(0.85);
      } else {
        fondo.disableInteractive();
        label.setAlpha(0.45);
        sobre = false;
        soltar();
        pintar(colorBase);
        sombra.setAlpha(0.5);
        brillo.setAlpha(0.4);
      }
    },
    destruir: () => {
      limpiarDecoracion();
      if (fondo.scene) fondo.destroy();
      if (label.scene) label.destroy();
    }
  };
}

export function panel(escena, x, y, ancho, alto, alpha = 0.95, borde = PALETA.panelBorde) {
  const g = escena.add.graphics();
  const c = Math.min(12, ancho / 3, alto / 3);
  const derecha = x + ancho;
  const abajo = y + alto;
  const pts = puntosBisel(x, y, ancho, alto, c);

  g.fillStyle(0x020508, 0.42 * alpha);
  g.fillPoints(puntosBisel(x - 2, y + 3, ancho + 4, alto + 1, c + 1), true);
  g.fillStyle(PALETA.panel, alpha);
  g.fillPoints(pts, true);
  g.lineStyle(1.4, borde, 0.95);
  g.strokePoints(pts, true);
  g.lineStyle(1, PALETA.metalClaro, 0.14);
  g.strokePoints(puntosBisel(x + 2.5, y + 2.5, ancho - 5, alto - 5, c - 1), true);

  // La luz rasante sigue los cortes de la chapa.
  g.lineStyle(1.5, PALETA.acento, 0.76);
  g.strokePoints([
    { x: x + 0.5, y: y + c + 10 },
    { x: x + 0.5, y: y + c },
    { x: x + c, y: y + 0.5 },
    { x: x + c + 19, y: y + 0.5 }
  ]);
  g.lineStyle(1.2, PALETA.acento, 0.48);
  g.strokePoints([
    { x: derecha - c - 12, y: abajo - 0.5 },
    { x: derecha - c, y: abajo - 0.5 },
    { x: derecha - 0.5, y: abajo - c },
    { x: derecha - 0.5, y: abajo - c - 9 }
  ]);
  g.fillStyle(PALETA.acento, 0.78);
  g.fillRect(x + c + 23, y, 6, 1.4);

  return g;
}

export function formatoTiempo(segundos) {
  const s = Math.max(0, Math.floor(segundos));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function separar(numero) {
  return String(Math.round(numero)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

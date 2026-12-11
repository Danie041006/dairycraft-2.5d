import { ANCHO_BASE, ALTO_BASE, CALIDAD } from '../vista/calidad.js';

// Las escenas siguen usando coordenadas de 960 x 540. La cámara hace el zoom
// que lleva ese mundo al lienzo real. El zoom de
// Phaser se aplica alrededor del centro de la cámara, por eso centramos en
// (480, 270): así el mundo 0..960 / 0..540 ocupa toda la pantalla.
export function configurarCamara(escena, { centrar = true } = {}) {
  const camara = escena.cameras.main;
  camara.setZoom(CALIDAD);
  if (centrar) camara.centerOn(ANCHO_BASE / 2, ALTO_BASE / 2);
  return camara;
}

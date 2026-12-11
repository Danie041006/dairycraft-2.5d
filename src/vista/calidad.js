// ?calidad=3 -> 2880 x 1620
// ?calidad=2 -> 1920 x 1080
// ?calidad=1 -> 960 x 540
// ?vista=2d  -> planta dibujada con Phaser, sin Three.js
export const ANCHO_BASE = 960;
export const ALTO_BASE = 540;

const params = new URLSearchParams(
  typeof window !== 'undefined' ? window.location.search : ''
);

function webglAcelerado() {
  if (typeof document === 'undefined') return false;
  const lienzo = document.createElement('canvas');
  const gl = lienzo.getContext('webgl2', { failIfMajorPerformanceCaveat: true, antialias: false });
  if (!gl) return false;
  const extension = gl.getExtension('WEBGL_debug_renderer_info');
  const dispositivo = extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : '';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i.test(dispositivo);
}

export const WEBGL_ACELERADO = webglAcelerado();

function calidadPantalla() {
  if (!WEBGL_ACELERADO) return 1;
  const escala = Math.min(window.innerWidth / ANCHO_BASE, window.innerHeight / ALTO_BASE);
  const densidad = Math.min(window.devicePixelRatio || 1, 2);
  // Redondea hacia arriba para mantener el HUD nítido sin dibujar píxeles
  // que el área visible del juego no necesita.
  return Math.max(1, Math.min(3, Math.ceil(escala * densidad * 4) / 4));
}

const pedido = Number(params.get('calidad'));
const valido = Number.isFinite(pedido) && pedido >= 1 && pedido <= 3;

export const CALIDAD = valido ? pedido : calidadPantalla();
export const EFECTOS_3D_COMPLETOS = pedido === 3 && WEBGL_ACELERADO;
export const MODO_3D = params.get('vista') !== '2d';

export const ANCHO_JUEGO = ANCHO_BASE * CALIDAD;
export const ALTO_JUEGO = ALTO_BASE * CALIDAD;

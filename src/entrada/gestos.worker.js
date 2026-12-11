import { setBackend } from '@tensorflow/tfjs-core';
import { setThreadsCount, setWasmPaths } from '@tensorflow/tfjs-backend-wasm';
// La entrada tfjs usa los modelos de MediaPipe sin cargar su backend WebGL.
import { load } from '@tensorflow-models/hand-pose-detection/dist/tfjs/detector.js';
import wasm from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm?url';
import wasmSimd from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm?url';
import wasmParalelo from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-threaded-simd.wasm?url';

let detector = null;
let lienzo;
let pixeles;
let flujoActivo = null;
let ocupado = false;
let ultimaSesion;

async function iniciar(modelos) {
  self.postMessage({ tipo: 'progreso', paso: 'wasm' });
  setWasmPaths({
    'tfjs-backend-wasm.wasm': new URL(wasm, import.meta.url).href,
    'tfjs-backend-wasm-simd.wasm': new URL(wasmSimd, import.meta.url).href,
    'tfjs-backend-wasm-threaded-simd.wasm': new URL(wasmParalelo, import.meta.url).href
  });
  setThreadsCount(2);
  if (!await setBackend('wasm')) throw new Error('No se pudo activar WASM para el detector.');
  self.postMessage({ tipo: 'progreso', paso: 'modelo' });
  detector = await load({
    runtime: 'tfjs', modelType: 'lite', maxHands: 1,
    detectorModelUrl: new URL('detector/model.json', modelos).href,
    landmarkModelUrl: new URL('landmarks/model.json', modelos).href
  });
  self.postMessage({ tipo: 'listo' });
}

function leerImagen(cuadro) {
  if (cuadro.data) return new ImageData(cuadro.data, cuadro.width, cuadro.height);
  lienzo ??= new OffscreenCanvas(320, 240);
  pixeles ??= lienzo.getContext('2d', { willReadFrequently: true });
  const { displayWidth: ancho, displayHeight: alto } = cuadro;
  const escala = Math.min(1, 320 / ancho, 240 / alto);
  const w = Math.max(1, Math.round(ancho * escala));
  const h = Math.max(1, Math.round(alto * escala));
  if (w !== lienzo.width) lienzo.width = w;
  if (h !== lienzo.height) lienzo.height = h;
  pixeles.drawImage(cuadro, 0, 0, w, h);
  return pixeles.getImageData(0, 0, w, h);
}

const puntosValidos = (mano) => mano?.length === 21
  && mano.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y));

async function leerMano(cuadro, sesion, tiempo) {
  if (ocupado) {
    cuadro.close?.();
    self.postMessage({ tipo: 'omitido', sesion, tiempo });
    return false;
  }
  ocupado = true;
  const inicio = performance.now();
  try {
    if (ultimaSesion !== sesion) {
      detector.reset();
      ultimaSesion = sesion;
    }
    const imagen = leerImagen(cuadro);
    const [deteccion] = await detector.estimateHands(imagen);
    const mano = puntosValidos(deteccion?.keypoints)
      ? deteccion.keypoints.map(({ x, y }) => ({ x: x / imagen.width, y: y / imagen.height }))
      : null;
    const mundo = deteccion?.keypoints3D;
    self.postMessage({
      tipo: 'manos', tiempo, sesion, aspecto: imagen.width / imagen.height,
      inferencia: performance.now() - inicio, landmarks: mano ? [mano] : [],
      mundo: puntosValidos(mundo) && mundo.every((punto) => Number.isFinite(punto.z)) ? mundo : undefined,
      lado: deteccion?.score >= 0.8 ? deteccion.handedness : undefined
    });
    return Boolean(mano);
  } finally {
    cuadro.close?.();
    ocupado = false;
  }
}

async function consumirFlujo({ cuadros, sesion, origen }) {
  const flujo = { lector: cuadros.getReader(), sesion, suspendido: false, buscarDesde: 0, ultimaMano: 0 };
  flujoActivo = flujo;
  const diferenciaOrigen = performance.timeOrigin - origen;
  try {
    while (flujoActivo === flujo) {
      const { value: cuadro, done } = await flujo.lector.read();
      if (done) break;
      const ahora = performance.now() + diferenciaOrigen;
      if (flujoActivo !== flujo || flujo.suspendido || ahora < flujo.buscarDesde) {
        cuadro.close();
        continue;
      }
      // La pista entrega su último cuadro disponible. Su contador puede
      // reiniciarse al reanudar la cámara; la edad usa el reloj de la página.
      if (await leerMano(cuadro, sesion, ahora)) flujo.ultimaMano = ahora;
      flujo.buscarDesde = ahora - flujo.ultimaMano > 200 ? ahora + 70 : 0;
    }
  } catch (error) {
    if (flujoActivo === flujo) console.warn('Se interrumpió la captura directa de gestos.', error);
  } finally {
    flujo.lector.releaseLock();
    if (flujoActivo === flujo) {
      flujoActivo = null;
      self.postMessage({ tipo: 'finFlujo', sesion });
    }
  }
}

self.onmessage = async ({ data: mensaje }) => {
  const { tipo, sesion } = mensaje;
  try {
    if (tipo === 'iniciar') await iniciar(mensaje.modelos);
    else if (tipo === 'flujo') await consumirFlujo(mensaje);
    else if (tipo === 'cuadro') await leerMano(mensaje.cuadro, sesion, mensaje.tiempo);
    else if (tipo === 'suspender' && flujoActivo?.sesion === sesion) flujoActivo.suspendido = mensaje.suspendido;
    else if (tipo === 'detener' && flujoActivo?.sesion === sesion) {
      const { lector } = flujoActivo;
      flujoActivo = null;
      await lector.cancel();
    }
  } catch (error) {
    self.postMessage({ tipo: 'error', sesion, mensaje: error.message });
  }
};

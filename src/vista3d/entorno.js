// Entorno PBR e iluminación de estudio para la vista 3D.
// Todo es procedural: RoomEnvironment construye una sala con focos y
// PMREMGenerator la pre-filtra para que los MeshStandardMaterial metálicos
// tengan reflejos suaves. No se cargan HDRs ni texturas externas.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PALETA } from '../arte/paleta.js';

// Centro aproximado de la planta; las luces de estudio apuntan ahí.
const CENTRO_PLANTA = Object.freeze([7, 1, 7]);

// Libera la geometría y los materiales temporales de la sala procedural una
// vez horneado el environment map. La textura PMREM resultante no se toca.
function liberarSala(sala) {
  sala.traverse((objeto) => {
    if (objeto.geometry) objeto.geometry.dispose();
    if (!objeto.material) return;
    const materiales = Array.isArray(objeto.material) ? objeto.material : [objeto.material];
    materiales.forEach((material) => material.dispose());
  });
}

/**
 * Hornea un environment map PMREM con RoomEnvironment.
 *
 * @param {THREE.WebGLRenderer} renderer Renderer de la vista 3D.
 * @param {object} [opciones]
 * @param {number} [opciones.intensidad=0.65] Valor sugerido para
 *   `scene.environmentIntensity` (three r163+). Subirlo ilumina más el metal;
 *   bajarlo lo deja más oscuro y contrastado.
 * @param {number} [opciones.rotacion=Math.PI / 4] Giro en radianes para
 *   `scene.environmentRotation.y`; cambia dónde caen los brillos.
 * @param {number} [opciones.tamano=256] Resolución del PMREM. 256 es suficiente
 *   para reflejos difusos; 512 afina los brillos más nítidos.
 * @returns {{ textura: THREE.Texture, intensidad: number, rotacion: number,
 *   dispose: () => void }}
 */
export function crearEntorno(renderer, opciones = {}) {
  const {
    intensidad = 0.65,
    rotacion = Math.PI / 4,
    tamano = 256
  } = opciones;

  const generador = new THREE.PMREMGenerator(renderer);
  const sala = new RoomEnvironment();
  let objetivo;

  try {
    // sigma pequeño: suaviza las aristas duras de la sala sin borrar los
    // brillos que necesita el metal.
    objetivo = generador.fromScene(sala, 0.04, 0.1, 100, { size: tamano });
  } finally {
    generador.dispose();
    liberarSala(sala);
  }

  return {
    textura: objetivo.texture,
    intensidad,
    rotacion,
    dispose() {
      // Libera el render target PMREM y su textura.
      objetivo.dispose();
    }
  };
}

/**
 * Asigna el entorno a una escena y ajusta su intensidad y rotación.
 * Equivale a escribir `escena.environment = entorno.textura`, pero concentra
 * los ajustes de three r187 en un solo lugar.
 *
 * @param {THREE.Scene} escena
 * @param {ReturnType<typeof crearEntorno>} entorno
 * @param {object} [opciones] Sobrescribe `intensidad` o `rotacion` del entorno.
 * @returns {ReturnType<typeof crearEntorno>} El mismo entorno, para encadenar.
 */
export function aplicarEntorno(escena, entorno, opciones = {}) {
  const intensidad = opciones.intensidad ?? entorno.intensidad;
  const rotacion = opciones.rotacion ?? entorno.rotacion;

  escena.environment = entorno.textura;

  // three r187 soporta environmentIntensity a nivel de escena y lo aplica a
  // todos los materiales estándar; no hace falta tocar envMapIntensity.
  if ('environmentIntensity' in escena) {
    escena.environmentIntensity = intensidad;
  } else {
    // Respaldo para versiones antiguas: el brillo se controla por material.
    escena.traverse((objeto) => {
      if (!objeto.material) return;
      const materiales = Array.isArray(objeto.material) ? objeto.material : [objeto.material];
      materiales.forEach((material) => {
        if ('envMapIntensity' in material) material.envMapIntensity = intensidad;
      });
    });
  }

  // environmentRotation también existe desde r163; gira los reflejos sin
  // mover la cámara ni las luces.
  if (escena.environmentRotation) {
    escena.environmentRotation.y = rotacion;
  }

  return entorno;
}

/**
 * Añade dos luces direccionales suaves de estudio: una contraluz fría para
 * perfilar el metal y un relleno cálido desde el lado de la cámara.
 * No activa sombras: la luz direccional principal de planta3d.js ya las
 * proyecta y duplicarlas encarecería el render.
 *
 * @param {THREE.Scene} escena
 * @param {object} [opciones]
 * @param {[number, number, number]} [opciones.centro] Punto al que apuntan.
 * @param {number} [opciones.intensidadRim=1.15]
 * @param {number} [opciones.intensidadRelleno=0.5]
 * @returns {{ grupo: THREE.Group, luces: THREE.DirectionalLight[],
 *   objetivo: THREE.Object3D, dispose: () => void }}
 */
export function crearLucesEstudio(escena, opciones = {}) {
  const {
    centro = CENTRO_PLANTA,
    intensidadRim = 1.15,
    intensidadRelleno = 0.5
  } = opciones;

  const grupo = new THREE.Group();
  grupo.name = 'luces-estudio';

  // Las dos luces comparten objetivo y este vive dentro de la escena para que
  // three actualice su matriz mundial antes de renderizar.
  const objetivo = new THREE.Object3D();
  objetivo.name = 'luces-estudio-objetivo';
  objetivo.position.set(centro[0], centro[1], centro[2]);
  grupo.add(objetivo);

  // Contraluz fría: dibuja el borde de los cilindros y los separa del fondo.
  const rim = new THREE.DirectionalLight(PALETA.frio, intensidadRim);
  rim.name = 'rim-frio';
  rim.position.set(centro[0] - 9, centro[1] + 7, centro[2] - 7);
  rim.target = objetivo;
  grupo.add(rim);

  // Relleno cálido y bajo: evita que las caras en penumbra queden planas sin
  // competir con el sol ni con la luz hemisférica existente.
  const relleno = new THREE.DirectionalLight(0xffdfb8, intensidadRelleno);
  relleno.name = 'relleno-calido';
  relleno.position.set(centro[0] + 8, centro[1] + 4.5, centro[2] + 9);
  relleno.target = objetivo;
  grupo.add(relleno);

  escena.add(grupo);

  return {
    grupo,
    luces: [rim, relleno],
    objetivo,
    dispose() {
      rim.dispose?.();
      relleno.dispose?.();
      grupo.removeFromParent();
    }
  };
}

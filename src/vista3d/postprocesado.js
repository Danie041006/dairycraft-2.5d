// Postprocesado de la planta 3D. Aísla EffectComposer y sus pases para que
// planta3d.js solo tenga que cambiar su llamada de render. No toca el modelo
// formal, la rejilla, la vista 2.5D de Phaser ni los materiales existentes.
//
// Integración con el WebGLRenderer de planta3d.js:
// - El renderer conserva ACESFilmicToneMapping, toneMappingExposure y
//   outputColorSpace = SRGBColorSpace. No hay que modificar nada de eso.
// - RenderPass dibuja en un render target HalfFloat en espacio lineal/HDR.
//   three solo aplica tone mapping cuando dibuja directo al canvas, no en
//   render targets; por eso aquí NO se duplica: OutputPass aplica ACES + sRGB
//   una única vez al final.
// - Bloom y SMAA trabajan en ese espacio lineal, de ahí el orden:
//   RenderPass -> UnrealBloomPass -> SMAAPass -> OutputPass.
// - El renderer sigue llamando a setSize(ancho, alto, false) con el tamaño
//   CSS; este módulo recibe ese mismo tamaño y aplica el pixel ratio por su
//   cuenta para que el composer no quede a una resolución distinta.
//
// Uso previsto (ver también el reporte de integración):
//   this.post = new Postprocesado(this.renderer, this.escena3d, this.camara);
//   // tras renderer.setSize(ancho, alto, false):
//   this.post.setSize(ancho, alto);
//   // en el bucle de dibujo, en lugar de renderer.render(...):
//   this.post.render(dt);
//   // al destruir la vista:
//   this.post.dispose();
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Valores pensados para las emisivas de la planta (luces de caldera, frío y
// tokens): halo suficiente para que se lean como luces, sin lavar los metales.
// Umbral 1.0: solo brilla lo que realmente es una luz (HDR > 1).
const BLOOM_FUERZA = 0.25;
const BLOOM_RADIO = 0.35;
const BLOOM_UMBRAL = 1.0;

// Corrección de color barata: un poco de contraste y saturación para que la
// escena no se vea lavada después del bloom.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    contraste: { value: 1.05 },
    saturacion: { value: 1.04 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float contraste;
    uniform float saturacion;
    varying vec2 vUv;
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      float luz = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
      color.rgb = mix(vec3(luz), color.rgb, saturacion);
      color.rgb = (color.rgb - 0.5) * contraste + 0.5;
      gl_FragColor = color;
    }
  `
};

export class Postprocesado {
  constructor(renderer, scene, camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(new UnrealBloomPass(
      renderer.getSize(new THREE.Vector2()),
      BLOOM_FUERZA,
      BLOOM_RADIO,
      BLOOM_UMBRAL
    ));
    // SMAA sustituye al antialias del canvas: al pasar por el composer, el
    // dibujo final ya no es el framebuffer con MSAA del WebGLRenderer.
    this.composer.addPass(new SMAAPass());
    this.composer.addPass(new ShaderPass(GradeShader));
    this.composer.addPass(new OutputPass());
  }

  setSize(ancho, alto) {
    this.composer.setSize(ancho, alto);
  }

  render(dt = 0) {
    this.composer.render(dt);
  }

  dispose() {
    if (!this.composer) return;
    for (const pase of this.composer.passes) {
      pase.dispose?.();
    }
    this.composer.dispose();
    this.composer = null;
  }
}

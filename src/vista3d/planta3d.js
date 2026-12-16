// Vista 3D de la planta con Three.js. Comparte el simulador y la rejilla con
// la vista 2.5D de Phaser: no toca el modelo formal ni las pruebas.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETA, colorEstado, colorLiquidoTanque } from '../arte/paleta.js';
import { CELDAS } from '../juego/layoutPlanta.js';
import { crearEntorno, aplicarEntorno, crearLucesEstudio } from './entorno.js';
import { Postprocesado } from './postprocesado.js';
import { MAQUINAS_HILO } from '../arte/hiloRojo.js';
import { Hilo3D } from './hilo3d.js';
import { Logistica3D } from './logistica3d.js';
import { EFECTOS_3D_COMPLETOS, WEBGL_ACELERADO } from '../vista/calidad.js';

const TAU = Math.PI * 2;
const INTERVALO_3D = 1000 / 60;
const INTERVALO_3D_CON_CAMARA = 1000 / 30;
const INTERVALO_3D_LIGERO = 1000 / 24;
const ANCHO_MAXIMO_3D_LIGERO = 640;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const caja3d = (w, h, d, radio = 0.06) =>
  new RoundedBoxGeometry(w, h, d, WEBGL_ACELERADO ? 3 : 1, radio);

function materialMetal(color = 0x7a909c, opciones = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: 0.42,
    roughness: 0.4,
    ...opciones
  });
}

function materialEmisivo(color, intensidad = 1.2) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensidad,
    metalness: 0.2,
    roughness: 0.4
  });
}

function materialLigero(material) {
  return new THREE.MeshLambertMaterial({
    color: material.color,
    emissive: material.emissive,
    emissiveIntensity: material.emissiveIntensity,
    map: material.map,
    transparent: material.transparent,
    opacity: material.opacity,
    side: material.side,
    depthWrite: material.depthWrite
  });
}

export class Planta3D {
  constructor(escena) {
    this.escena = escena;
    this.sim = escena.sim;
    this.contenedor = document.getElementById('three-container') || this._crearContenedor();
    this.ancho = 0;
    this.alto = 0;
    this.theta = WEBGL_ACELERADO ? 0.68 : Math.PI / 4;
    this.phi = 0.95;
    this.radio = 27;
    this.vistaBase = 15.5;
    this.zoom3d = WEBGL_ACELERADO ? 0.92 : 1;
    this.intro = WEBGL_ACELERADO ? 1.2 : 0;
    this.objetivo = v3(7, 1.0, 7);
    this.maquinas = {};
    this.anclas = {};
    this.alturas = {};
    this.texturas = [];
    this.tokens = {};
    this.ultimosConteos = {};
    this.animaciones = [];
    this.flujos = [];
    this.pulsos = {};
    this.resaltados = new Set();
    this.tiempo = 0;
    this.ligera = false;
    this.medicionCalidad = null;
    this.pendiente = true;
    this.proyeccionPendiente = true;
    this.deltaPendiente = 0;
    this.ultimoDibujo = -Infinity;
    this.sacudida = 0;
    this.proyeccion = v3(0, 0, 0);
    this.ultimaSombra = -Infinity;

    this.renderer = new THREE.WebGLRenderer({
      antialias: WEBGL_ACELERADO && !EFECTOS_3D_COMPLETOS,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, EFECTOS_3D_COMPLETOS ? 1.75 : 1.15));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = EFECTOS_3D_COMPLETOS;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.contenedor.appendChild(this.renderer.domElement);

    this.vineta = document.createElement('div');
    this.vineta.style.cssText =
      'position:absolute;inset:0;pointer-events:none;' +
      'background:radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 38%, rgba(0,0,0,0.52) 100%);';
    this.contenedor.appendChild(this.vineta);
    this.contenedor.style.display = 'block';

    this.escena3d = new THREE.Scene();
    this.escena3d.background = this._crearFondo();
    this.escena3d.fog = new THREE.Fog(PALETA.fondo, 30, 52);

    this.camara = new THREE.OrthographicCamera(-10, 10, 6, -6, 0.1, 120);
    this.camara.zoom = this.zoom3d;
    this.postprocesado = EFECTOS_3D_COMPLETOS ? new Postprocesado(this.renderer, this.escena3d, this.camara) : null;
    this.texturaSombra = this._crearTexturaSombra();
    this._configurarLuces();
    if (WEBGL_ACELERADO) {
      this.entorno = crearEntorno(this.renderer, { intensidad: 0.4, tamano: EFECTOS_3D_COMPLETOS ? 256 : 128 });
      aplicarEntorno(this.escena3d, this.entorno);
    }
    if (EFECTOS_3D_COMPLETOS) {
      this.lucesEstudio = crearLucesEstudio(this.escena3d, { intensidadRim: 0.5, intensidadRelleno: 0.25 });
    }
    this._crearSuelo();
    this._crearMuros();
    this._crearMaquinas();
    this.hiloRojo = new Hilo3D(MAQUINAS_HILO.map((clave) => {
      const { x, z } = this.anclas[clave];
      return v3(x, this.alturas[clave] + 0.18, z);
    }));
    this.escena3d.add(this.hiloRojo.grupo);
    this._crearTuberias();
    this._crearProps();
    this.logistica = new Logistica3D(this.escena3d);
    if (WEBGL_ACELERADO) this._crearPolvo();
    this._crearTokens();
    if (!WEBGL_ACELERADO) this._aligerar();
    this._sincronizarTamano();
    this._actualizarCamara();
    this.actualizar(0, this.sim, this.escena.niveles);
    this.reiniciarMedicionCalidad = () => { this.medicionCalidad = null; };
    // Una escena pausada no genera cuadros; esa espera no mide rendimiento.
    this.escena.events.on('pause', this.reiniciarMedicionCalidad);
    document.addEventListener('visibilitychange', this.reiniciarMedicionCalidad);
    this.escena.scale.on('resize', this._sincronizarTamano, this);
  }

  _crearContenedor() {
    const div = document.createElement('div');
    div.id = 'three-container';
    document.body.prepend(div);
    return div;
  }

  _configurarLuces() {
    this.escena3d.add(new THREE.HemisphereLight(0xc7d3da, 0x334754, 1.35));
    this.escena3d.add(new THREE.AmbientLight(0x9fb3bf, 0.28));

    this.luzRelleno = new THREE.DirectionalLight(0x9fb3bf, 0.5);
    this.luzRelleno.position.set(7, 7, 18);
    this.escena3d.add(this.luzRelleno);

    const sol = new THREE.DirectionalLight(0xfff1d0, 2.15);
    sol.position.set(12, 19, 11);
    sol.castShadow = this.renderer.shadowMap.enabled;
    sol.shadow.mapSize.set(1024, 1024);
    sol.shadow.camera.left = -13;
    sol.shadow.camera.right = 13;
    sol.shadow.camera.top = 13;
    sol.shadow.camera.bottom = -13;
    sol.shadow.camera.near = 1;
    sol.shadow.camera.far = 50;
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 0.02;
    sol.target.position.set(7, 0, 7);
    this.sol = sol;
    this.escena3d.add(sol);
    this.escena3d.add(sol.target);

    this.luzCaldera = new THREE.PointLight(0xf08a3c, 3.4, 5.5, 2);
    this.luzCaldera.position.set(2.5, 1.8, 9.5);
    this.escena3d.add(this.luzCaldera);

    this.luzFrio = new THREE.PointLight(0x7fd1e8, 2.2, 4.5, 2);
    this.luzFrio.position.set(5.5, 1.5, 10.5);
    this.escena3d.add(this.luzFrio);
  }

  _crearFondo() {
    const lienzo = document.createElement('canvas');
    lienzo.width = 512;
    lienzo.height = 512;
    const ctx = lienzo.getContext('2d');
    const fondo = ctx.createLinearGradient(0, 0, 0, 512);
    fondo.addColorStop(0, '#0b1218');
    fondo.addColorStop(0.55, '#101c24');
    fondo.addColorStop(1, '#1a2a33');
    ctx.fillStyle = fondo;
    ctx.fillRect(0, 0, 512, 512);

    const halo = ctx.createRadialGradient(256, 240, 30, 256, 240, 330);
    halo.addColorStop(0, 'rgba(127, 209, 232, 0.12)');
    halo.addColorStop(0.55, 'rgba(127, 209, 232, 0.04)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 512, 512);

    const textura = new THREE.CanvasTexture(lienzo);
    textura.colorSpace = THREE.SRGBColorSpace;
    this.texturas.push(textura);
    return textura;
  }

  _crearTexturaPeligro() {
    const lienzo = document.createElement('canvas');
    lienzo.width = 128;
    lienzo.height = 64;
    const ctx = lienzo.getContext('2d');
    ctx.fillStyle = '#d9a62e';
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 12;
    for (let x = -64; x < 160; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 64, 0);
      ctx.stroke();
    }
    const textura = new THREE.CanvasTexture(lienzo);
    textura.wrapS = THREE.RepeatWrapping;
    textura.repeat.set(3, 1);
    textura.colorSpace = THREE.SRGBColorSpace;
    this.texturas.push(textura);
    return textura;
  }

  _crearTexturaSombra() {
    const lienzo = document.createElement('canvas');
    lienzo.width = 128;
    lienzo.height = 128;
    const ctx = lienzo.getContext('2d');
    const gradiente = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    gradiente.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    gradiente.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
    gradiente.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradiente;
    ctx.fillRect(0, 0, 128, 128);
    const textura = new THREE.CanvasTexture(lienzo);
    textura.colorSpace = THREE.SRGBColorSpace;
    this.texturas.push(textura);
    return textura;
  }

  _sombraContacto(grupo, radio, x = 0, z = 0) {
    const sombra = new THREE.Mesh(
      new THREE.PlaneGeometry(radio * 2.2, radio * 2.2),
      new THREE.MeshBasicMaterial({
        map: this.texturaSombra,
        transparent: true,
        opacity: 0.85,
        depthWrite: false
      })
    );
    sombra.rotation.x = -Math.PI / 2;
    sombra.position.set(x, 0.02, z);
    sombra.renderOrder = 1;
    grupo.add(sombra);
  }

  _crearTexturaSuelo() {
    const lienzo = document.createElement('canvas');
    lienzo.width = 256;
    lienzo.height = 256;
    const ctx = lienzo.getContext('2d');
    ctx.fillStyle = '#24343f';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#2b3d49';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillRect(128, 128, 128, 128);
    ctx.strokeStyle = 'rgba(70, 96, 112, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.strokeRect(128, 0, 128, 128);
    ctx.strokeRect(0, 128, 128, 128);
    ctx.strokeRect(128, 128, 128, 128);

    const textura = new THREE.CanvasTexture(lienzo);
    textura.wrapS = THREE.RepeatWrapping;
    textura.wrapT = THREE.RepeatWrapping;
    textura.repeat.set(7, 7);
    textura.colorSpace = THREE.SRGBColorSpace;
    if (WEBGL_ACELERADO) textura.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.texturas.push(textura);
    return textura;
  }

  _crearSuelo() {
    const suelo = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshStandardMaterial({
        map: this._crearTexturaSuelo(),
        roughness: 0.86,
        metalness: 0.08
      })
    );
    suelo.rotation.x = -Math.PI / 2;
    suelo.position.set(7, 0, 7);
    suelo.receiveShadow = true;
    this.escena3d.add(suelo);

    const rejilla = new THREE.GridHelper(14, 14, 0x38505e, 0x2d3f4b);
    rejilla.position.set(7, 0.012, 7);
    rejilla.material.transparent = true;
    rejilla.material.opacity = 0.3;
    this.escena3d.add(rejilla);

    // Pasillo de circulación, un poco más claro.
    const pasillo = new THREE.Mesh(
      new THREE.PlaneGeometry(12.8, 1.25),
      new THREE.MeshStandardMaterial({ color: 0x314855, roughness: 0.85, metalness: 0.1 })
    );
    pasillo.rotation.x = -Math.PI / 2;
    pasillo.position.set(7, 0.006, 7);
    pasillo.receiveShadow = true;
    this.escena3d.add(pasillo);

    // Plataforma industrial y borde de seguridad.
    const plataforma = new THREE.Mesh(
      caja3d(15.4, 0.55, 15.4, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x16242c, metalness: 0.45, roughness: 0.55 })
    );
    plataforma.position.set(7, -0.3, 7);
    plataforma.receiveShadow = true;
    this.escena3d.add(plataforma);

    const amarillo = new THREE.MeshStandardMaterial({
      color: 0xd9a62e,
      metalness: 0.25,
      roughness: 0.45,
      emissive: 0xd9a62e,
      emissiveIntensity: 0.03
    });
    const bordes = [
      [7, 0.22, 14.2, 0.1],
      [7, 13.78, 14.2, 0.1],
      [0.22, 7, 0.1, 14.2],
      [13.78, 7, 0.1, 14.2]
    ];
    const marcas = bordes.map(([x, z, ancho, fondo]) =>
      new THREE.BoxGeometry(ancho, 0.025, fondo).translate(x, 0.028, z));

    // Pasillo punteado para guiar la circulación.
    for (let i = 0; i < 12; i++) {
      marcas.push(new THREE.BoxGeometry(0.5, 0.02, 0.07).translate(1.4 + i, 0.032, 7));
    }
    this.escena3d.add(new THREE.Mesh(mergeGeometries(marcas), amarillo));

    // Franja de peligro frente al cuarto frío.
    const peligro = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.62),
      new THREE.MeshStandardMaterial({
        map: this._crearTexturaPeligro(),
        roughness: 0.6,
        metalness: 0.1
      })
    );
    peligro.rotation.x = -Math.PI / 2;
    peligro.position.set(13.4, 0.034, 12.65);
    this.escena3d.add(peligro);
  }

  _crearMuros() {
    const muro = new THREE.MeshStandardMaterial({
      color: 0x22343f,
      roughness: 0.78,
      metalness: 0.22
    });
    const norte = new THREE.Mesh(new THREE.BoxGeometry(14, 2.5, 0.26), muro);
    norte.position.set(7, 1.25, -0.13);
    norte.castShadow = true;
    norte.receiveShadow = true;
    this.escena3d.add(norte);

    const oeste = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.5, 14), muro);
    oeste.position.set(-0.13, 1.25, 7);
    oeste.castShadow = true;
    oeste.receiveShadow = true;
    this.escena3d.add(oeste);

    const remate = new THREE.MeshStandardMaterial({
      color: PALETA.acento,
      emissive: PALETA.acento,
      emissiveIntensity: 0.07,
      roughness: 0.5
    });
    const lineaN = new THREE.Mesh(new THREE.BoxGeometry(14, 0.045, 0.3), remate);
    lineaN.position.set(7, 2.5, -0.13);
    this.escena3d.add(lineaN);
    const lineaO = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.045, 14), remate);
    lineaO.position.set(-0.13, 2.5, 7);
    this.escena3d.add(lineaO);

    // Paneles verticales para que el muro no quede plano.
    const panel = new THREE.MeshStandardMaterial({ color: 0x2a3f4c, roughness: 0.7 });
    for (let i = 0; i < 7; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 1.35), panel);
      p.position.set(-0.005, 1.2, 1.1 + i * 1.85);
      this.escena3d.add(p);
    }

    // Letrero de la planta en el muro norte.
    const marco = new THREE.Mesh(
      new RoundedBoxGeometry(6.7, 1.75, 0.08, 2, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x101c24, metalness: 0.4, roughness: 0.5 })
    );
    marco.position.set(7, 1.92, 0.01);
    this.escena3d.add(marco);
    const letrero = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 1.5),
      new THREE.MeshBasicMaterial({ map: this._crearTexturaLetrero() })
    );
    letrero.position.set(7, 1.92, 0.06);
    this.escena3d.add(letrero);

    // Tablero de control en el muro oeste.
    const tablero = new THREE.Mesh(
      new RoundedBoxGeometry(0.09, 1.05, 1.8, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x101c24, metalness: 0.5, roughness: 0.4 })
    );
    tablero.position.set(-0.005, 1.25, 4.7);
    this.escena3d.add(tablero);
    const luces = [PALETA.operacion, PALETA.espera, PALETA.fallo, PALETA.frio, PALETA.operacion, PALETA.acento];
    luces.forEach((color, i) => {
      const luz = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 10, 10),
        materialEmisivo(color, 1.0)
      );
      luz.position.set(0.06, 1.5 - Math.floor(i / 3) * 0.28, 4.05 + (i % 3) * 0.3);
      this.escena3d.add(luz);
    });
  }

  _crearTexturaLetrero() {
    const lienzo = document.createElement('canvas');
    lienzo.width = 1024;
    lienzo.height = 256;
    const ctx = lienzo.getContext('2d');
    ctx.fillStyle = '#101c24';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 1004, 236);
    ctx.fillStyle = '#f2c14e';
    ctx.textAlign = 'center';
    ctx.font = 'bold 78px "Trebuchet MS", sans-serif';
    ctx.fillText('DAIRYCRAFT', 512, 120);
    ctx.fillStyle = '#eaf2f5';
    ctx.font = '26px "Trebuchet MS", sans-serif';
    ctx.fillText('PLANTA PASTEURIZADORA · FASE 1', 512, 180);
    const textura = new THREE.CanvasTexture(lienzo);
    textura.colorSpace = THREE.SRGBColorSpace;
    this.texturas.push(textura);
    return textura;
  }

  _grupo(celda, y = 0) {
    const g = new THREE.Group();
    g.position.set(celda.x + 0.5, y, celda.y + 0.5);
    this.escena3d.add(g);
    return g;
  }

  _crearMaquinas() {
    this._crearCilindro('silo', 0.8, 4.0);
    for (const clave of ['t1', 't2', 't3']) this._crearCilindro(clave, 0.78, 2.32);
    this._crearCaldera();
    this._crearChiller();
    this._crearEmbotelladora();
    this._crearCuarto();
  }

  _crearCilindro(clave, radio, altura) {
    const celda = CELDAS[clave];
    const grupo = this._grupo(celda);
    this._sombraContacto(grupo, radio + 0.35);
    const lados = WEBGL_ACELERADO ? 32 : 24;
    const casco = new THREE.MeshLambertMaterial({ color: 0x50646e, side: THREE.DoubleSide });
    const tapas = new THREE.MeshLambertMaterial({ color: 0x748893 });

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(radio + 0.06, radio + 0.1, 0.16, lados), tapas
    );
    base.position.y = 0.08;
    base.castShadow = true;
    base.receiveShadow = true;
    grupo.add(base);

    // La abertura cubre el recorrido de la cámara orbital sin vidrio reflectante.
    const ventana = 1.95;
    const cuerpo = new THREE.Mesh(
      new THREE.CylinderGeometry(radio, radio, altura, lados, 1, true,
        Math.PI / 4 + ventana / 2, TAU - ventana), casco
    );
    cuerpo.position.y = 0.16 + altura / 2;
    cuerpo.castShadow = true;
    cuerpo.receiveShadow = true;
    grupo.add(cuerpo);

    const alturaLiquido = altura * 0.83;
    const liquido = new THREE.Mesh(
      new THREE.CylinderGeometry(radio * 0.86, radio * 0.86, 1, lados),
      new THREE.MeshLambertMaterial({ color: PALETA.leche })
    );

    const superficie = new THREE.Mesh(
      new THREE.CylinderGeometry(radio * 0.87, radio * 0.87, 0.026, lados),
      new THREE.MeshBasicMaterial({ color: PALETA.leche })
    );
    const tapa = new THREE.Mesh(
      new THREE.CylinderGeometry(radio + 0.025, radio + 0.025, 0.12, lados), tapas
    );
    tapa.position.y = 0.16 + altura + 0.06;
    tapa.castShadow = true;

    const anillo = new THREE.Mesh(
      new THREE.TorusGeometry(radio + 0.085, 0.022, 4, lados),
      new THREE.MeshLambertMaterial({ color: PALETA.operacion })
    );
    anillo.rotation.x = Math.PI / 2;
    anillo.position.y = 0.07;
    grupo.add(liquido, superficie, tapa, anillo);
    if (clave === 'silo') {
      const cono = new THREE.Mesh(new THREE.CylinderGeometry(0.12, radio, 0.48, lados), tapas);
      cono.position.y = 0.26 + altura + 0.24;
      cono.castShadow = true;
      grupo.add(cono);
    } else {
      this._crearMarcasNivel(grupo, radio, alturaLiquido);
    }

    this.alturas[clave] = altura;
    this.anclas[clave] = v3(celda.x + 0.5, 0, celda.y + 0.5);
    this.maquinas[clave] = { grupo, liquido, superficie, anillo, alturaLiquido, baseLiquido: 0.18 };
  }

  _crearMarcasNivel(grupo, radio, altura) {
    const angulo = Math.PI / 4 + 1.01;
    const x = Math.sin(angulo) * (radio + 0.01);
    const z = Math.cos(angulo) * (radio + 0.01);
    const marcas = [0, 0.5, 1].flatMap((nivel) => {
      const y = 0.18 + altura * nivel;
      return [v3(x, y, z), v3(x * 1.12, y, z * 1.12)];
    });
    grupo.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(marcas),
      new THREE.LineBasicMaterial({ color: PALETA.textoSuave })));
  }

  _crearCaldera() {
    const celda = CELDAS.caldera;
    const grupo = this._grupo(celda);
    this._sombraContacto(grupo, 1.35);
    const metal = materialMetal(PALETA.metal);
    const metalOscuro = materialMetal(PALETA.metalOscuro);
    const metalClaro = materialMetal(PALETA.metalClaro, { roughness: 0.24 });

    const cuerpo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 2.0, 36),
      metal
    );
    cuerpo.rotation.z = Math.PI / 2;
    cuerpo.position.y = 0.95;
    cuerpo.castShadow = true;
    cuerpo.receiveShadow = true;
    grupo.add(cuerpo);

    const tapaA = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.08, 32), metalClaro);
    tapaA.rotation.z = Math.PI / 2;
    tapaA.position.set(-1.0, 0.95, 0);
    grupo.add(tapaA);
    const tapaB = tapaA.clone();
    tapaB.position.x = 1.0;
    grupo.add(tapaB);

    const puerta = new THREE.Mesh(
      new THREE.CircleGeometry(0.34, 28),
      materialEmisivo(0xf08a3c, 1.25)
    );
    puerta.position.set(0.42, 0.92, 0.73);
    grupo.add(puerta);

    const aroPuerta = new THREE.Mesh(
      new THREE.TorusGeometry(0.37, 0.045, 8, 28),
      metalOscuro
    );
    aroPuerta.position.copy(puerta.position);
    grupo.add(aroPuerta);

    const chimenea = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.16, 0.95, 16),
      metalOscuro
    );
    chimenea.position.set(-0.55, 1.95, 0);
    chimenea.castShadow = true;
    grupo.add(chimenea);

    const manometro = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.045, 24),
      metalClaro
    );
    manometro.rotation.x = Math.PI / 2;
    manometro.position.set(-0.2, 1.2, 0.72);
    grupo.add(manometro);

    const aguja = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.11, 0.01), metalOscuro);
    aguja.position.set(-0.2, 1.2, 0.75);
    aguja.rotation.z = -0.6;
    grupo.add(aguja);

    const luz = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 12),
      materialEmisivo(PALETA.espera, 1.0)
    );
    luz.position.set(-0.55, 2.5, 0);
    grupo.add(luz);

    this.particulasVapor = [];
    for (let i = 0; i < 12; i++) {
      const particula = new THREE.Mesh(
        new THREE.SphereGeometry(0.08 + Math.random() * 0.05, 8, 8),
        new THREE.MeshBasicMaterial({
          color: PALETA.vapor,
          transparent: true,
          opacity: 0,
          depthWrite: false
        })
      );
      particula.position.set(
        -0.55 + (Math.random() - 0.5) * 0.18,
        2.0 + Math.random() * 1.1,
        (Math.random() - 0.5) * 0.18
      );
      grupo.add(particula);
      this.particulasVapor.push({
        malla: particula,
        velocidad: 0.18 + Math.random() * 0.22,
        fase: Math.random() * TAU
      });
    }

    this.alturas.caldera = 1.8;
    this.anclas.caldera = v3(celda.x + 0.5, 0, celda.y + 0.5);
    this.maquinas.caldera = {
      grupo,
      puerta,
      luz,
      tipo: 'caldera'
    };
  }

  _crearChiller() {
    const celda = CELDAS.chiller;
    const grupo = this._grupo(celda);
    this._sombraContacto(grupo, 1.15);
    const metal = materialMetal(PALETA.metal);
    const metalClaro = materialMetal(PALETA.metalClaro, { roughness: 0.24 });
    const metalOscuro = materialMetal(PALETA.metalOscuro);

    const caja = new THREE.Mesh(caja3d(1.6, 1.35, 1.3, 0.08), metal);
    caja.position.y = 0.72;
    caja.castShadow = true;
    caja.receiveShadow = true;
    grupo.add(caja);

    const panel = new THREE.Mesh(
      caja3d(1.3, 1.0, 0.04, 0.02),
      new THREE.MeshStandardMaterial({ color: PALETA.panel, roughness: 0.6, metalness: 0.3 })
    );
    panel.position.set(0, 0.74, 0.66);
    grupo.add(panel);

    const ventilador = new THREE.Group();
    ventilador.position.set(0, 0.8, 0.69);
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 8, 28), metalClaro);
    ventilador.add(aro);
    for (let i = 0; i < 4; i++) {
      const aspa = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.3, 0.018),
        metalClaro
      );
      aspa.position.set(0, 0.16, 0);
      aspa.rotation.z = (i / 4) * TAU;
      ventilador.add(aspa);
    }
    grupo.add(ventilador);

    for (let i = 0; i < 4; i++) {
      const espira = new THREE.Mesh(
        new THREE.TorusGeometry(0.2, 0.022, 6, 20),
        materialEmisivo(PALETA.frio, 0.5)
      );
      espira.rotation.y = Math.PI / 2;
      espira.position.set(0.84, 0.45 + i * 0.19, 0.12);
      grupo.add(espira);
    }

    const luz = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 12, 12),
      materialEmisivo(PALETA.frio, 1.0)
    );
    luz.position.set(0.55, 1.45, 0.4);
    grupo.add(luz);

    this.alturas.chiller = 1.4;
    this.anclas.chiller = v3(celda.x + 0.5, 0, celda.y + 0.5);
    this.maquinas.chiller = { grupo, ventilador, luz, tipo: 'chiller' };
  }

  _crearEmbotelladora() {
    const celda = CELDAS.embotelladora;
    const grupo = this._grupo(celda);
    this._sombraContacto(grupo, 2.0, -0.35);
    const metal = materialMetal(PALETA.metal);
    const metalClaro = materialMetal(PALETA.metalClaro, { roughness: 0.24 });
    const metalOscuro = materialMetal(PALETA.metalOscuro);

    const banda = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.24, 0.7), metalOscuro);
    banda.position.set(-0.4, 0.36, 0);
    banda.castShadow = true;
    banda.receiveShadow = true;
    grupo.add(banda);

    const superficie = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 0.04, 0.62),
      materialMetal(0x314855, { roughness: 0.55 })
    );
    superficie.position.set(-0.4, 0.5, 0);
    grupo.add(superficie);

    const maquina = new THREE.Mesh(caja3d(1.15, 1.55, 1.15, 0.07), metal);
    maquina.position.set(1.0, 0.86, 0);
    maquina.castShadow = true;
    maquina.receiveShadow = true;
    grupo.add(maquina);

    const tolva = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.12, 0.55, 20),
      metalClaro
    );
    tolva.position.set(1.0, 1.9, 0);
    tolva.castShadow = true;
    grupo.add(tolva);

    const panel = new THREE.Mesh(
      caja3d(0.42, 0.38, 0.04, 0.02),
      new THREE.MeshStandardMaterial({ color: PALETA.panel, roughness: 0.5 })
    );
    panel.position.set(1.0, 1.05, 0.6);
    grupo.add(panel);

    const luz = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 12, 12),
      materialEmisivo(PALETA.operacion, 1.1)
    );
    luz.position.set(1.0, 1.45, 0.62);
    grupo.add(luz);

    this.alturas.embotelladora = 2.0;
    this.anclas.embotelladora = v3(celda.x + 0.5, 0, celda.y + 0.5);
    this.maquinas.embotelladora = { grupo, luz, tipo: 'embotelladora' };
  }

  _crearCuarto() {
    const celda = CELDAS.cuarto;
    const grupo = this._grupo(celda);
    this._sombraContacto(grupo, 1.9);
    const metal = materialMetal(PALETA.metal);
    const metalClaro = materialMetal(PALETA.metalClaro, { roughness: 0.24 });

    const caja = new THREE.Mesh(caja3d(2.4, 2.0, 2.2, 0.1), metal);
    caja.position.y = 1.0;
    caja.castShadow = true;
    caja.receiveShadow = true;
    grupo.add(caja);

    const puerta = new THREE.Mesh(
      caja3d(1.6, 1.6, 0.06, 0.03),
      new THREE.MeshStandardMaterial({ color: PALETA.panel, roughness: 0.5, metalness: 0.35 })
    );
    puerta.position.set(0, 0.95, 1.12);
    grupo.add(puerta);

    const manija = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.07), metalClaro);
    manija.position.set(0.62, 0.95, 1.18);
    grupo.add(manija);

    const ranuras = [];
    for (let i = 0; i < 4; i++) {
      const ranura = new THREE.Mesh(
        caja3d(0.28, 0.28, 0.05, 0.02),
        new THREE.MeshStandardMaterial({ color: PALETA.muro, roughness: 0.6 })
      );
      ranura.position.set(-0.45 + (i % 2) * 0.55, 1.25 - Math.floor(i / 2) * 0.42, 1.16);
      grupo.add(ranura);
      ranuras.push(ranura);
    }

    const luz = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      materialEmisivo(PALETA.frio, 1.0)
    );
    luz.position.set(0.88, 1.9, 1.13);
    grupo.add(luz);

    const termometro = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8),
      materialEmisivo(PALETA.frio, 0.6)
    );
    termometro.position.set(-0.9, 1.1, 1.16);
    grupo.add(termometro);

    this.alturas.cuarto = 2.0;
    this.anclas.cuarto = v3(celda.x + 0.5, 0, celda.y + 0.5);
    this.maquinas.cuarto = { grupo, luz, ranuras, tipo: 'cuarto' };
  }

  _crearProps() {
    // Barriles junto al silo.
    for (const [x, z, color] of [[0.9, 5.9, PALETA.mantenimiento], [1.55, 5.75, PALETA.fallo]]) {
      const barril = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.62, 16),
        new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.42 })
      );
      barril.position.set(x, 0.31, z);
      barril.castShadow = true;
      barril.receiveShadow = true;
      this.escena3d.add(barril);
      for (const y of [0.12, 0.5]) {
        const aro = new THREE.Mesh(
          new THREE.TorusGeometry(0.225, 0.018, 6, 18),
          materialMetal(PALETA.metalClaro, { roughness: 0.3 })
        );
        aro.rotation.x = Math.PI / 2;
        aro.position.set(x, y, z);
        this.escena3d.add(aro);
      }
    }

  }

  _crearPolvo() {
    const cantidad = 120;
    const posiciones = new Float32Array(cantidad * 3);
    for (let i = 0; i < cantidad; i++) {
      posiciones[i * 3] = Math.random() * 14;
      posiciones[i * 3 + 1] = 0.3 + Math.random() * 4.6;
      posiciones[i * 3 + 2] = Math.random() * 14;
    }
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
    const material = new THREE.PointsMaterial({
      color: PALETA.vapor,
      size: 0.035,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      sizeAttenuation: true
    });
    this.polvo = new THREE.Points(geometria, material);
    this.escena3d.add(this.polvo);
  }

  _crearTuberias() {
    const metal = materialMetal(PALETA.metalOscuro, { roughness: 0.78, metalness: 0.2 });
    const pares = [
      ['silo', 't1'],
      ['silo', 't2'],
      ['silo', 't3'],
      ['caldera', 't2'],
      ['caldera', 't3'],
      ['chiller', 't1'],
      ['chiller', 't2'],
      ['t1', 'embotelladora'],
      ['t2', 'embotelladora'],
      ['t3', 'embotelladora'],
      ['embotelladora', 'cuarto']
    ];

    const curvas = pares.map(([a, b]) => {
      const p1 = v3(CELDAS[a].x + 0.5, 0.18, CELDAS[a].y + 0.5);
      const p2 = v3(CELDAS[b].x + 0.5, 0.18, CELDAS[b].y + 0.5);
      const medio = p1.clone().lerp(p2, 0.5);
      medio.y = 0.075;
      const curva = new THREE.CatmullRomCurve3([p1, medio, p2]);
      const color = a === 'chiller' ? PALETA.frio : a === 'caldera' ? PALETA.espera : PALETA.leche;
      const malla = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), materialEmisivo(color, 0.9));
      this.escena3d.add(malla);
      this.flujos.push({
        curva, malla,
        t: Math.random(),
        velocidad: 0.08 + Math.random() * 0.06
      });
      return curva;
    });

    // La red fija comparte materiales y pasa una sola vez por el render y las sombras.
    const segmentos = curvas.map((curva) =>
      new THREE.TubeGeometry(curva, WEBGL_ACELERADO ? 28 : 16, 0.055, WEBGL_ACELERADO ? 8 : 5, false));
    const tubos = new THREE.Mesh(mergeGeometries(segmentos), metal);
    tubos.castShadow = true;
    this.escena3d.add(tubos);
    this._crearHerrajesTuberias(curvas);
  }

  _crearHerrajesTuberias(curvas) {
    const metalBrida = materialMetal(PALETA.metalClaro, { roughness: 0.28 });
    const metalValvula = new THREE.MeshStandardMaterial({ color: PALETA.fallo, metalness: 0.5, roughness: 0.38 });
    const bridas = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.105, 0.105, 0.07, 12), metalBrida, curvas.length * 2);
    const ruedas = new THREE.InstancedMesh(new THREE.TorusGeometry(0.1, 0.026, 6, 14), metalValvula, curvas.length);
    const radios = new THREE.InstancedMesh(new THREE.BoxGeometry(0.018, 0.19, 0.018), metalValvula, curvas.length * 3);
    const pieza = new THREE.Object3D();
    const arriba = v3(0, 1, 0);
    const frente = v3(0, 0, 1);
    for (const [i, curva] of curvas.entries()) {
      for (const extremo of [0, 1]) {
        curva.getPointAt(extremo, pieza.position);
        pieza.quaternion.setFromUnitVectors(arriba, curva.getTangentAt(extremo));
        pieza.updateMatrix();
        bridas.setMatrixAt(i * 2 + extremo, pieza.matrix);
      }
      curva.getPointAt(0.38, pieza.position);
      pieza.quaternion.setFromUnitVectors(frente, curva.getTangentAt(0.38));
      pieza.updateMatrix();
      ruedas.setMatrixAt(i, pieza.matrix);
      for (let radio = 0; radio < 3; radio++) {
        pieza.rotation.set(0, 0, radio * TAU / 3);
        pieza.updateMatrix();
        radios.setMatrixAt(i * 3 + radio, pieza.matrix);
      }
    }
    this.escena3d.add(bridas, ruedas, radios);
  }

  _crearPila(tipo, cantidad, posicion, geometria, material, separacion = 0.22) {
    const grupo = new THREE.InstancedMesh(geometria, material, cantidad);
    grupo.position.copy(posicion);
    grupo.castShadow = true;
    const matriz = new THREE.Matrix4();
    for (let i = 0; i < cantidad; i++) {
      matriz.makeTranslation(
        (i % 4) * separacion,
        Math.floor(i / 4) * separacion,
        Math.floor(i / 4) * separacion * 0.4
      );
      grupo.setMatrixAt(i, matriz);
    }
    // La esfera debe cubrir también las fichas que aún están ocultas.
    grupo.computeBoundingSphere();
    grupo.count = 0;
    this.escena3d.add(grupo);
    this.tokens[tipo] = {
      grupo, cantidad,
      base: posicion.clone(),
      fase: Math.random() * TAU
    };
  }

  _crearTokens() {
    const blanco = materialEmisivo(PALETA.leche, 0.12);
    const vapor = new THREE.MeshStandardMaterial({
      color: PALETA.vapor,
      emissive: PALETA.vapor,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.65,
      roughness: 0.2
    });
    const frio = materialEmisivo(PALETA.frio, 0.35);
    const lote = materialEmisivo(PALETA.lote, 0.12);
    const botella = materialEmisivo(PALETA.botella, 0.15);
    const cupo = materialEmisivo(PALETA.operacion, 0.4);

    this._crearPila('leche', 12, v3(1.5, 4.55, 7.5), new THREE.SphereGeometry(0.14, 10, 10), blanco, 0.34);
    this._crearPila('vapor', 4, v3(2.5, 2.65, 9.5), new THREE.SphereGeometry(0.2, 10, 10), vapor, 0.38);
    this._crearPila('frio', 4, v3(6.2, 1.75, 10.4), new THREE.OctahedronGeometry(0.16), frio, 0.36);
    this._crearPila('lote', 4, v3(11.95, 0.16, 12.8), new THREE.BoxGeometry(0.28, 0.32, 0.28), lote, 0.34);
    this._crearPila('botellas', 12, v3(11.24, 0.15, 7.96), new THREE.CylinderGeometry(0.07, 0.09, 0.3, 8), botella, 0.24);
    this._crearPila('cupo', 4, v3(12.3, 1.2, 9.5), new THREE.OctahedronGeometry(0.15), cupo, 0.32);
  }

  _actualizarTokens(logistica) {
    const M = this.sim.red.M;
    const idx = (id) => this.sim.red.idxLugar.get(id);
    const cuentas = {
      leche: M[idx('leche')],
      vapor: M[idx('vapor')],
      frio: M[idx('frio')],
      lote: logistica?.cajasFrio ?? M[idx('cuarto')],
      botellas: logistica?.botellas ?? M[idx('botellas')],
      cupo: M[idx('cupo')]
    };
    for (const [tipo, cuenta] of Object.entries(cuentas)) {
      if (this.ultimosConteos[tipo] === cuenta) continue;
      this.ultimosConteos[tipo] = cuenta;
      const pila = this.tokens[tipo];
      if (!pila) continue;
      pila.grupo.count = clamp(cuenta, 0, pila.cantidad);
    }
  }

  _aplicarNivel(maquina, nivel) {
    const alto = maquina.alturaLiquido * clamp(nivel, 0, 1);
    maquina.liquido.visible = maquina.superficie.visible = alto > 0;
    if (alto === 0) return;
    maquina.liquido.scale.y = alto;
    maquina.liquido.position.y = maquina.baseLiquido + alto / 2;
    maquina.superficie.position.y = maquina.baseLiquido + alto;
  }

  _actualizarTanques(sim, niveles, dt) {
    for (const { id, automata: { estado } } of sim.tanques) {
      const clave = id.toLowerCase();
      const tanque = this.maquinas[clave];
      const color = colorLiquidoTanque(estado);
      tanque.liquido.material.color.setHex(color).multiplyScalar(0.68);
      tanque.superficie.material.color.setHex(color);
      tanque.anillo.material.color.setHex(colorEstado(estado));
      const pulso = this.pulsos[clave] ?? 0;
      tanque.anillo.material.emissive.setHex(colorEstado(estado));
      tanque.anillo.material.emissiveIntensity = this.resaltados.has(clave) ? 0.24 : 0.12 * pulso;
      if (pulso > 0) this.pulsos[clave] = Math.max(0, pulso - dt * 2.2);
      this._aplicarNivel(tanque, niveles?.[id] ?? 0);
    }
  }

  _ajustarCalidad(ahora) {
    if (this.ligera) return;
    this.medicionCalidad ??= { desde: ahora, cuadros: 0 };
    const medicion = this.medicionCalidad;
    const ms = ahora - medicion.desde;
    if (++medicion.cuadros < 4 || ms < 1200) return;
    this.medicionCalidad = null;
    if (ms <= (medicion.cuadros - 1) * 28) return;

    if (this.postprocesado) {
      this.postprocesado.dispose();
      this.postprocesado = null;
      this.renderer.shadowMap.enabled = false;
      this.sol.castShadow = false;
      this.sol.shadow.dispose();
      this.renderer.setPixelRatio(Math.min(this.renderer.getPixelRatio(), 1));
      this.invalidar();
    } else {
      this._aligerar();
    }
  }

  _aligerar() {
    this.ligera = true;
    this.escena3d.environment = null;
    this.entorno?.dispose();
    this.entorno = null;
    this.lucesEstudio?.dispose();
    this.lucesEstudio = null;
    this.luzRelleno.visible = false;
    this.luzCaldera.visible = false;
    this.luzFrio.visible = false;
    if (this.polvo) this.polvo.visible = false;
    if (this.ancho > 0) this._ajustarEscalaLigera();
    const materiales = new Map();
    this.escena3d.traverse((objeto) => {
      const original = objeto.material;
      if (!original?.isMeshStandardMaterial) return;
      if (!materiales.has(original)) materiales.set(original, materialLigero(original));
      objeto.material = materiales.get(original);
    });
    for (const original of materiales.keys()) original.dispose();
    this.invalidar();
  }

  invalidar() {
    this.pendiente = true;
  }

  _ajustarEscalaLigera() {
    const escala = Math.min(0.58, ANCHO_MAXIMO_3D_LIGERO / this.ancho);
    if (escala !== this.renderer.getPixelRatio()) this.renderer.setPixelRatio(escala);
  }

  _debeDibujar(ahora, sim) {
    const camara = this.escena.game.gestos?.estado;
    const intervalo = this.ligera ? INTERVALO_3D_LIGERO
      : camara && camara !== 'apagado' ? INTERVALO_3D_CON_CAMARA : INTERVALO_3D;
    if (ahora - this.ultimoDibujo < intervalo - 1) return false;
    // En portátiles sin aceleración la planta se conserva en el lienzo
    // mientras nada cambia. El HUD y la entrada siguen actualizándose aparte.
    return this.pendiente || (!this.ligera && !sim.pausado) || this.animaciones.length > 0;
  }

  actualizar(dt, sim, niveles) {
    if (!sim) return false;
    this.sim = sim;
    this.tiempo += dt;
    const ahora = performance.now();
    if (dt > 0) {
      this._ajustarCalidad(ahora);
      this.deltaPendiente += dt;
      if (!this._debeDibujar(ahora, sim)) return false;
      dt = Math.min(0.12, this.deltaPendiente);
    }
    this.deltaPendiente = 0;
    this.ultimoDibujo = ahora;
    this.pendiente = false;

    if (this.intro > 0) {
      this.intro = Math.max(0, this.intro - dt);
      const t = 1 - this.intro / 1.2;
      const suave = t * t * (3 - 2 * t);
      this.theta = 0.68 + (Math.PI / 4 - 0.68) * suave;
      this.zoom3d = 0.92 + 0.08 * suave;
      this.camara.zoom = this.zoom3d;
      this.camara.updateProjectionMatrix();
      this._actualizarCamara();
    }

    const M = sim.red.M;
    const idx = (id) => sim.red.idxLugar.get(id);
    const logistica = sim === this.escena.sim ? this.escena.logistica : null;
    this._actualizarTanques(sim, niveles, dt);

    const nivelSilo = M[idx('leche')] / Math.max(1, sim.red.lugares[idx('leche')].k);
    this._aplicarNivel(this.maquinas.silo, nivelSilo);

    const vapor = M[idx('vapor')] > 0;
    this.maquinas.caldera.puerta.material.emissiveIntensity = vapor ? 1.0 + Math.sin(this.tiempo * 6) * 0.2 : 0.04;
    this.luzCaldera.intensity = vapor ? 3.4 + Math.sin(this.tiempo * 7) * 0.8 : 0.12;
    this.maquinas.caldera.luz.material.emissiveIntensity = vapor ? 1.0 : 0.1;
    for (const particula of this.particulasVapor) {
      particula.malla.visible = vapor && !this.ligera;
      if (!particula.malla.visible) continue;
      particula.malla.position.y += dt * particula.velocidad;
      particula.malla.position.x += Math.sin(this.tiempo * 1.7 + particula.fase) * dt * 0.04;
      const avance = clamp((particula.malla.position.y - 2.0) / 1.25, 0, 1);
      particula.malla.material.opacity = 0.34 * (1 - avance);
      particula.malla.scale.setScalar(0.75 + avance * 1.2);
      if (particula.malla.position.y > 3.25) {
        particula.malla.position.set(
          -0.55 + (Math.random() - 0.5) * 0.18,
          2.0,
          (Math.random() - 0.5) * 0.18
        );
      }
    }

    const frio = M[idx('frio')] > 0;
    this.maquinas.chiller.ventilador.rotation.z += dt * (frio ? 7 : 1);
    this.maquinas.chiller.luz.material.emissiveIntensity = frio ? 1.0 : 0.15;
    this.luzFrio.intensity = frio ? 2.2 : 0.2;

    const enMarcha = M[idx('emb_lista')] > 0;
    this.maquinas.embotelladora.luz.material.color.setHex(enMarcha ? PALETA.operacion : PALETA.fallo);
    this.maquinas.embotelladora.luz.material.emissive.setHex(enMarcha ? PALETA.operacion : PALETA.fallo);
    this.maquinas.embotelladora.luz.material.emissiveIntensity = 1.1;

    const lleno = M[idx('cuarto')] >= sim.red.lugares[idx('cuarto')].k;
    this.maquinas.cuarto.luz.material.color.setHex(lleno ? PALETA.fallo : PALETA.frio);
    this.maquinas.cuarto.luz.material.emissive.setHex(lleno ? PALETA.fallo : PALETA.frio);
    const cajasEnFrio = logistica?.cajasFrio ?? M[idx('cuarto')];
    this.maquinas.cuarto.ranuras.forEach((ranura, i) => {
      ranura.material.color.setHex(i < cajasEnFrio ? PALETA.lote : PALETA.muro);
    });

    this.logistica.actualizar(logistica);
    this._actualizarTokens(logistica);

    if (this.polvo) {
      this.polvo.rotation.y += dt * 0.012;
      this.polvo.position.y = Math.sin(this.tiempo * 0.35) * 0.04;
    }

    if (this.sacudida > 0.002) {
      this.camara.position.x += (Math.random() - 0.5) * this.sacudida;
      this.camara.position.y += (Math.random() - 0.5) * this.sacudida;
      this.sacudida *= Math.pow(0.0025, dt);
      this.proyeccionPendiente = true;
      this.invalidar();
    }

    for (const tipo of ['leche', 'vapor', 'frio', 'cupo']) {
      const pila = this.tokens[tipo];
      pila.grupo.position.y = pila.base.y + Math.sin(this.tiempo * 1.6 + pila.fase) * 0.045;
    }

    for (const flujo of this.flujos) {
      flujo.t = (flujo.t + dt * flujo.velocidad) % 1;
      flujo.curva.getPointAt(flujo.t, flujo.malla.position);
    }

    for (let i = this.animaciones.length - 1; i >= 0; i--) {
      const a = this.animaciones[i];
      a.t += dt / a.duracion;
      if (a.t >= 1) {
        this.escena3d.remove(a.malla);
        a.malla.geometry.dispose();
        a.malla.material.dispose();
        this.animaciones.splice(i, 1);
      } else {
        const p = a.desde.clone().lerp(a.hasta, a.t);
        p.y += Math.sin(a.t * Math.PI) * 0.8;
        a.malla.position.copy(p);
      }
    }

    // Las sombras siguen en el espacio de la planta al mover la cámara.
    // Botellas y fichas se mueven poco entre dos actualizaciones del mapa.
    if (this.renderer.shadowMap.enabled) {
      if (dt === 0 || ahora - this.ultimaSombra >= 32) {
        this.renderer.shadowMap.needsUpdate = true;
        this.ultimaSombra = ahora;
      }
    }
    if (this.postprocesado) this.postprocesado.render(dt);
    else this.renderer.render(this.escena3d, this.camara);
    const cambiarProyeccion = this.proyeccionPendiente;
    this.proyeccionPendiente = false;
    return cambiarProyeccion;
  }

  transicion(data) {
    this.invalidar();
    const clave = data.tanque?.toLowerCase();
    if (clave) this.pulsos[clave] = 1;

    if (data.tipo === 'llenar') this._animarEntradaLeche(clave);
    if (data.tipo === 'llegada_leche'
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const { x, y } = CELDAS.silo;
      const cantidad = data.cantidad ?? 1;
      for (let i = 0; i < cantidad; i++) {
        const lateral = x + 0.34 + i * 0.32;
        this._animarGota(v3(lateral, 5.1, y + 0.6), v3(lateral, 3.85, y + 0.6), 0.55 + i * 0.12);
      }
    }
  }

  _animarEntradaLeche(clave) {
    const desde = v3(2.2, 1.2, 7.5);
    const { x, y } = CELDAS[clave];
    const hasta = v3(x + 0.5, 1, y + 0.5);
    this._animarGota(desde, hasta, 0.85);
  }

  _animarGota(desde, hasta, duracion) {
    const material = new THREE.MeshLambertMaterial({ color: PALETA.leche });
    const malla = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), material);
    malla.position.copy(desde);
    malla.castShadow = true;
    this.escena3d.add(malla);
    this.animaciones.push({ malla, desde, hasta, t: 0, duracion });
  }

  resaltar(clave, activo) {
    const maquina = this.maquinas[clave];
    if (!maquina || this.resaltados.has(clave) === activo) return;
    if (activo) this.resaltados.add(clave);
    else this.resaltados.delete(clave);
    maquina.grupo.scale.setScalar(activo ? 1.035 : 1);
    this.invalidar();
  }

  sacudir(fuerza = 0.2) {
    if (this.ligera) return;
    this.sacudida = Math.max(this.sacudida, fuerza);
    this.invalidar();
  }

  limpiarResaltados() {
    for (const clave of [...this.resaltados]) this.resaltar(clave, false);
  }

  orbitar(dx, dy) {
    this.intro = 0;
    const theta = clamp(this.theta - dx * 0.004, 0.3, 1.2);
    const phi = clamp(this.phi - dy * 0.003, 0.6, 1.2);
    if (theta === this.theta && phi === this.phi) return;
    this.theta = theta;
    this.phi = phi;
    this._actualizarCamara();
  }

  zoom(delta) {
    this.intro = 0;
    const zoom = clamp(this.zoom3d - delta * 0.0015, 0.75, 1.8);
    if (zoom === this.zoom3d) return;
    this.zoom3d = zoom;
    this.camara.zoom = zoom;
    this.camara.updateProjectionMatrix();
    this.proyeccionPendiente = true;
    this.invalidar();
  }

  configurarRepeticion(activa) {
    if (activa) {
      this.intro = 0;
      this.sacudida = 0;
      this.pulsos = {};
      this.limpiarResaltados();
      for (const { malla } of this.animaciones) {
        this.escena3d.remove(malla);
        malla.geometry.dispose();
        malla.material.dispose();
      }
      this.animaciones.length = 0;
      this.camara.zoom = Math.min(this.zoom3d, 1) * 0.73;
      this.camara.setViewOffset(960, 540, 156, 14, 960, 540);
      this._actualizarCamara();
    } else {
      this.camara.zoom = this.zoom3d;
      this.camara.clearViewOffset();
      this.proyeccionPendiente = true;
      this.invalidar();
    }
  }

  _actualizarCamara() {
    const sx = this.radio * Math.sin(this.phi) * Math.cos(this.theta);
    const sy = this.radio * Math.cos(this.phi);
    const sz = this.radio * Math.sin(this.phi) * Math.sin(this.theta);
    this.camara.position.set(this.objetivo.x + sx, this.objetivo.y + sy, this.objetivo.z + sz);
    this.camara.lookAt(this.objetivo);
    this.camara.updateMatrixWorld();
    this.proyeccionPendiente = true;
    this.invalidar();
  }

  _sincronizarTamano() {
    const canvas = this.escena.game.canvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ancho = Math.max(1, Math.round(rect.width));
    const alto = Math.max(1, Math.round(rect.height));
    this.contenedor.style.left = `${rect.left}px`;
    this.contenedor.style.top = `${rect.top}px`;
    if (ancho === this.ancho && alto === this.alto) return;
    this.ancho = ancho;
    this.alto = alto;
    this.contenedor.style.width = `${ancho}px`;
    this.contenedor.style.height = `${alto}px`;
    if (this.ligera) this._ajustarEscalaLigera();
    this.renderer.setSize(ancho, alto, false);
    this.postprocesado?.setSize(ancho, alto);
    const aspecto = ancho / alto;
    this.camara.left = (-this.vistaBase * aspecto) / 2;
    this.camara.right = (this.vistaBase * aspecto) / 2;
    this.camara.top = this.vistaBase / 2;
    this.camara.bottom = -this.vistaBase / 2;
    this.camara.updateProjectionMatrix();
    this.proyeccionPendiente = true;
    this.invalidar();
  }

  proyectar(x, y, z) {
    const p = this.proyeccion.set(x, y, z).project(this.camara);
    return {
      x: (p.x * 0.5 + 0.5) * 960,
      y: (-p.y * 0.5 + 0.5) * 540
    };
  }

  anclaEtiqueta(clave) {
    const a = this.anclas[clave];
    if (!a) return { x: 480, y: 270 };
    if (clave === 'silo') {
      // El silo es muy alto: su etiqueta va al costado para no chocar con el HUD.
      return this.proyectar(a.x - 1.6, 1.1, a.z);
    }
    const altura = this.alturas[clave] ?? 1;
    return this.proyectar(a.x, altura + 0.25, a.z);
  }

  anclaZona(clave) {
    const a = this.anclas[clave];
    const altura = this.alturas[clave] ?? 1;
    return a ? this.proyectar(a.x, altura * 0.55, a.z) : { x: 480, y: 270 };
  }

  escalaZona() {
    return clamp(this.zoom3d, 0.7, 2.2);
  }

  ocultar() {
    this.medicionCalidad = null;
    this.contenedor.style.display = 'none';
  }

  mostrar() {
    this._sincronizarTamano();
    this.contenedor.style.display = 'block';
    this.invalidar();
  }

  destruir() {
    this.escena.events.off('pause', this.reiniciarMedicionCalidad);
    document.removeEventListener('visibilitychange', this.reiniciarMedicionCalidad);
    this.escena.scale.off('resize', this._sincronizarTamano, this);
    this.postprocesado?.dispose();
    if (this.renderer.shadowMap.enabled) this.sol.shadow.dispose();
    this.escena3d.environment = null;
    this.lucesEstudio?.dispose();
    this.entorno?.dispose();
    for (const textura of this.texturas ?? []) textura.dispose();
    this.texturas = [];
    this.escena3d.traverse((objeto) => {
      if (objeto.isInstancedMesh) objeto.dispose();
      if (objeto.geometry) objeto.geometry.dispose();
      if (objeto.material) {
        const materiales = Array.isArray(objeto.material) ? objeto.material : [objeto.material];
        materiales.forEach((m) => m.dispose());
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.vineta?.remove();
    this.contenedor.style.display = 'none';
  }
}

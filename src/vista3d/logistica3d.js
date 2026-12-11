import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETA } from '../arte/paleta.js';
import { ESTACION_ROBOTS, MUELLES } from '../juego/logistica.js';
import { CELDAS } from '../juego/layoutPlanta.js';

const mate = (color) => new THREE.MeshLambertMaterial({ color });
function caja(ancho, alto, fondo, material, y) {
  const malla = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), material);
  malla.position.y = y;
  return malla;
}

function bandeja(geometria, chasis, vidrio) {
  const grupo = new THREE.Group();
  grupo.add(caja(0.66, 0.09, 0.45, chasis, 0.045));
  const envases = new THREE.InstancedMesh(geometria, vidrio, 3);
  const matriz = new THREE.Matrix4();
  for (let i = 0; i < 3; i++) envases.setMatrixAt(i, matriz.makeTranslation((i - 1) * 0.2, 0.08, 0));
  grupo.add(envases);
  return grupo;
}

function crearChasis(color, materialOscuro) {
  const grupo = new THREE.Group();
  const ruedas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.19, 0.78), materialOscuro, 2);
  const matriz = new THREE.Matrix4();
  ruedas.setMatrixAt(0, matriz.makeTranslation(-0.36, 0.1, 0));
  ruedas.setMatrixAt(1, matriz.makeTranslation(0.36, 0.1, 0));
  const cuerpo = caja(0.9, 0.25, 1.02, mate(color), 0.27);
  cuerpo.castShadow = true;
  const sensor = caja(0.32, 0.055, 0.04, new THREE.MeshBasicMaterial({ color: PALETA.texto }), 0.3);
  sensor.position.z = 0.52;
  grupo.add(ruedas, cuerpo, sensor);
  return grupo;
}

export class Logistica3D {
  constructor(escena) {
    this.grupo = new THREE.Group();
    escena.add(this.grupo);
    const oscuro = mate(PALETA.panelBorde);
    const carton = mate(PALETA.lote);
    const vidrio = mate(PALETA.textoSuave);
    const botella = mergeGeometries([
      new THREE.CylinderGeometry(0.07, 0.075, 0.22, 8).translate(0, 0.11, 0),
      new THREE.CylinderGeometry(0.035, 0.055, 0.09, 8).translate(0, 0.25, 0)
    ]);
    const cajaLote = () => caja(0.49, 0.39, 0.43, carton, 0.2);
    const crearBandeja = () => bandeja(botella, oscuro, vidrio);
    this.robots = Object.fromEntries(Object.entries(ESTACION_ROBOTS).map(([id, ficha]) => {
      const chasis = crearChasis(PALETA[ficha.color], oscuro);
      const carga = new THREE.Group();
      carga.position.y = 0.39;
      carga.add(id === 'envases' ? crearBandeja() : cajaLote());
      chasis.add(carga);
      this.grupo.add(chasis);
      return [id, { chasis, carga }];
    }));
    const deposito = new THREE.Group();
    deposito.add(caja(1.09, 0.25, 0.73, oscuro, 0.125));
    const existencias = crearBandeja();
    existencias.position.y = 0.25;
    deposito.add(existencias);
    this.colocar(deposito, MUELLES.deposito);
    this.entrada = crearBandeja();
    this.colocar(this.entrada, MUELLES.envases);
    this.cajas = Object.fromEntries(['T1', 'T2', 'T3'].map((id) => [id, this.colocar(cajaLote(), MUELLES[id])]));
    this.cajaEmbotelladora = this.colocar(cajaLote(), MUELLES.cajas);
    this.banda = new THREE.Mesh(botella, mate(PALETA.botella));
    this.grupo.add(this.banda);
  }

  colocar(objeto, punto) {
    objeto.position.x = punto.x;
    objeto.position.z = punto.y;
    this.grupo.add(objeto);
    return objeto;
  }

  actualizar(logistica) {
    this.grupo.visible = Boolean(logistica);
    if (!logistica) return;
    for (const [id, { chasis, carga }] of Object.entries(this.robots)) {
      const robot = logistica.robots[id];
      chasis.position.set(robot.x, 0, robot.y);
      chasis.rotation.y = robot.rumbo;
      carga.visible = Boolean(robot.carga);
    }
    this.entrada.visible = logistica.envases > 0;
    this.cajaEmbotelladora.visible = logistica.cajasEmbotelladora > 0;
    for (const [id, caja] of Object.entries(this.cajas)) caja.visible = logistica.cajasEnTanque[id] > 0;
    this.actualizarBanda(logistica.banda);
  }

  actualizarBanda(progreso) {
    this.banda.visible = progreso !== null;
    if (progreso === null) return;
    const salida = Math.max(0, (progreso - 0.82) / 0.18);
    const { x, y } = CELDAS.embotelladora;
    this.banda.position.set(x - 1.2 + 3.44 * progreso, 0.52 - salida * 0.46, y + 0.5 + salida * 0.46);
    this.banda.material.color.setHex(progreso < 0.82 ? PALETA.textoSuave : PALETA.botella);
  }
}

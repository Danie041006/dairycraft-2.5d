import { Group, Mesh, MeshBasicMaterial, QuadraticBezierCurve3, RingGeometry } from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { COLOR_HILO } from '../arte/hiloRojo.js';

export class Hilo3D {
  constructor(anclas) {
    this.grupo = new Group();
    this.grupo.visible = false;
    this.cable = new LineMaterial({ linewidth: 2.6, transparent: true, depthWrite: false, alphaToCoverage: true });
    this.baliza = new MeshBasicMaterial({ transparent: true, depthWrite: false });
    const anillo = new RingGeometry(0.12, 0.175, 24);
    anclas.forEach((a, i) => {
      const b = anclas[(i + 1) % anclas.length];
      const medio = a.clone().lerp(b, 0.5);
      medio.y = Math.max(a.y, b.y) + 1.5;
      const curva = new QuadraticBezierCurve3(a, medio, b);
      const geometria = new LineGeometry().setPositions(curva.getPoints(18).flatMap((p) => [p.x, p.y, p.z]));
      const linea = new Line2(geometria, this.cable);
      linea.computeLineDistances();
      const terminal = new Mesh(anillo, this.baliza);
      terminal.rotation.x = -Math.PI / 2;
      terminal.position.copy(a);
      this.grupo.add(linea, terminal);
    });
  }

  actualizar(estado, tiempo, ruptura) {
    const color = COLOR_HILO[estado];
    this.grupo.visible = color !== undefined;
    if (!this.grupo.visible) return;
    const abriendose = estado === 'ruptura';
    const alpha = abriendose ? 1 - ruptura : 1;
    this.cable.color.setHex(color).multiplyScalar(1.75);
    this.cable.dashed = estado !== 'rojo';
    this.cable.dashSize = abriendose ? 0.36 * alpha : 0.38;
    this.cable.gapSize = abriendose ? 0.24 + ruptura * 1.15 : 0.26;
    this.cable.dashOffset = estado === 'amarillo' ? -tiempo * 0.85 : 0;
    this.cable.opacity = alpha;
    this.baliza.color.setHex(color).multiplyScalar(2.4);
    this.baliza.opacity = alpha;
  }
}

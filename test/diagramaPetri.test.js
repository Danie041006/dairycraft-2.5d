import test from 'node:test';
import assert from 'node:assert/strict';
import redJson from '../src/sed/modelos/dairycraft.json' with { type: 'json' };
import { RedPetri } from '../src/sed/redPetri.js';
import { arcosDelDiagrama } from '../src/arte/diagramaPetri.js';

const direccion = ({ origen, destino }) => `${origen}>${destino}`;

test('el diagrama conserva los arcos en ambos sentidos de los bucles', () => {
  const arcos = arcosDelDiagrama(new RedPetri(redJson, { monitorActivo: false }));
  const direcciones = new Set(arcos.map(direccion));
  assert.equal(direcciones.size, 22);
  for (const [lugar, transicion] of [['emb_lista', 't_embotellar'], ['vapor', 't_arrancar_emb']]) {
    assert.ok(direcciones.has(`${lugar}>${transicion}`));
    assert.ok(direcciones.has(`${transicion}>${lugar}`));
  }
  for (const { puntos } of arcos) {
    assert.ok(puntos.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)));
    assert.notDeepEqual(puntos.at(-2), puntos.at(-1));
  }
});

test('al activar y desactivar Cupo cambian solo los dos arcos del monitor', () => {
  const red = new RedPetri(redJson, { monitorActivo: false });
  const sinCupo = arcosDelDiagrama(red).map(direccion);
  red.setMonitor(true);
  const conCupo = arcosDelDiagrama(red).map(direccion);
  assert.deepEqual(conCupo.filter((arco) => !sinCupo.includes(arco)).sort(), [
    'cupo>t_iniciar_past', 't_embotellar>cupo'
  ]);
  assert.ok(sinCupo.every((arco) => conCupo.includes(arco)));
  red.setMonitor(false);
  assert.deepEqual(arcosDelDiagrama(red).map(direccion), sinCupo);
});

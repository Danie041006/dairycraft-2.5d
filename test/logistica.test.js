import test from 'node:test';
import assert from 'node:assert/strict';
import { Logistica } from '../src/juego/logistica.js';
import { Simulador } from '../src/juego/simulador.js';

test('las cajas en cola y los envases llegan antes de mostrar la botella de salida', () => {
  const sim = new Simulador();
  const logistica = new Logistica(sim.red.marcadoObj());
  sim.emisor.on('transicion', (evento) => logistica.transicion(evento));

  const cajas = logistica.robots.cajas;
  cajas.pausado = true;
  sim.solicitarEvento('T1', 'abrir_valvula');
  sim.actualizar(2.5);
  assert.equal(sim.solicitarEvento('T1', 'iniciar_past').ok, true);
  sim.actualizar(14);
  assert.equal(sim.solicitarEvento('T1', 'descargar').ok, true);
  sim.actualizar(4);
  logistica.actualizar(4);

  assert.equal(sim.red.marcadoObj().botellas, 1);
  assert.equal(logistica.cajasEnTanque.T1, 1);
  assert.equal(logistica.cajasFrio, 0);
  assert.equal(logistica.botellas, 0);
  assert.equal(cajas.cola.length, 2);

  cajas.pausado = false;
  let cajaEntregada = false;
  let botellaEnBanda = false;
  for (let cuadro = 0; cuadro < 400 && logistica.botellas === 0; cuadro++) {
    logistica.actualizar(0.05);
    cajaEntregada ||= logistica.cajasFrio === 1;
    botellaEnBanda ||= logistica.banda !== null;
    if (logistica.banda !== null) assert.equal(cajaEntregada, true);
    assert.ok(logistica.cajasFrio >= 0);
  }
  assert.equal(cajaEntregada, true);
  assert.equal(botellaEnBanda, true);
  assert.equal(logistica.botellas, 1);
  assert.equal(logistica.cajasEnTanque.T1, 0);
});

test('la pausa conserva el punto de recogida y el reinicio recupera el marcado sin viajes anteriores', () => {
  const logistica = new Logistica({ cuarto: 0, botellas: 0 });
  const robot = logistica.robots.envases;
  logistica.actualizar(0.3);
  assert.equal(robot.carga, 'envase');
  const posicion = [robot.x, robot.y];
  robot.pausado = true;
  logistica.actualizar(5);
  assert.deepEqual([robot.x, robot.y], posicion);
  assert.equal(logistica.envases, 0);
  logistica.reiniciar({ cuarto: 3, botellas: 7 });
  logistica.actualizar(5);
  assert.equal(logistica.envases, 1);
  assert.equal(logistica.cajasFrio, 3);
  assert.equal(logistica.botellas, 7);
});

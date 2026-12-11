import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulador } from '../src/juego/simulador.js';
import { analizarRiesgo, rutaAlInterbloqueo, sugerirPrevencion } from '../src/juego/riesgo.js';
import { PRACTICAS, crearPractica, editarFicha } from '../src/juego/practicasPetri.js';
import { RamaPetri } from '../src/juego/repeticion.js';
import { mensajeDeRadio } from '../src/juego/radio.js';

test('cada paso del Hilo Rojo es un disparo habilitado y lleva al interbloqueo', () => {
  const red = crearPractica(PRACTICAS[3]);
  const inicial = red.marcado();
  const riesgo = analizarRiesgo(red);
  assert.equal(riesgo.color, 'amarillo');
  const ruta = rutaAlInterbloqueo(riesgo);
  assert.equal(ruta.length, 2);
  const final = ruta.reduce((M, id) => red.resultado(id, M), inicial);
  assert.equal(analizarRiesgo(red, final).color, 'rojo');
  assert.match(sugerirPrevencion(red), /Activa Cupo/);
  assert.deepEqual(red.M, inicial);
  red.disparar('t_iniciar_past');
  assert.doesNotMatch(sugerirPrevencion(red), /Activa Cupo/);
});

test('la traza registra estados, llegadas y tiempos; el reintento corta la rama descartada', () => {
  const sim = new Simulador();
  sim.alternarMonitor();
  sim.solicitarEvento('T1', 'abrir_valvula');
  sim.actualizar(3);
  sim.solicitarEvento('T1', 'iniciar_past');
  sim.actualizar(12);
  const foto = sim.log.find((f) => f.transicion === 't_fin_past');
  assert.equal(foto.tiempo, 11);
  assert.equal(foto.estados[0], 'Enfriando');
  assert.equal(foto.M[sim.red.idxLugar.get('frio')], 0);
  assert.equal(sim.log.at(-1).tipo, 'llegada_leche');
  assert.equal(sim.log.at(-1).tiempo, 15);
  sim.alternarMonitor();
  sim.finalizar('tiempo');
  assert.equal(sim.log.at(-1).tipo, 'fin');
  assert.equal(sim.reintentarSeguro(), true);
  assert.equal(sim.red.monitorActivo, true);
  assert.equal(sim.log.at(-1).tipo, 'reintento');
  assert.equal(sim.log.some((f) => f.tipo === 'fin' || (f.tipo === 'cupo' && !f.monitorActivo)), false);
});

test('la rama de Autopsia aplica la red y no modifica ninguno de los marcados reales', () => {
  const red = crearPractica(PRACTICAS[3]);
  const inicio = red.marcado();
  red.disparar('t_iniciar_past');
  const traza = [{ M: inicio, monitorActivo: false }, {
    M: red.marcado(), monitorActivo: false, transicion: 't_iniciar_past'
  }];
  const rama = new RamaPetri(red, traza, 0);
  rama.red.setMonitor(true);
  assert.match(rama.disparar('t_iniciar_past'), /Cupo_frio/);
  assert.equal(rama.disparar('t_embotellar'), null);
  assert.equal(rama.referencia().foto, traza[1]);
  assert.deepEqual(inicio, traza[0].M);
  assert.deepEqual(red.M, traza[1].M);
  assert.equal(red.monitorActivo, false);
});

test('las fichas de la Mesa no atraviesan la capacidad estricta al trasladarlas', () => {
  const red = crearPractica(PRACTICAS[2]);
  const antes = red.marcado();
  assert.match(editarFicha(red, 'leche', 'cuarto'), /No cabe otra ficha/);
  assert.deepEqual(red.M, antes);
  assert.match(editarFicha(red, null, 'cupo'), /Activa Cupo/);
  red.disparar('t_embotellar');
  assert.equal(editarFicha(red, 'leche', 'cuarto'), null);
  assert.equal(red.marcadoObj().cuarto, 4);
  assert.equal(red.marcadoObj().leche, antes[0] - 1);
});

test('la Radio explica el mismo bloqueo CIP en claro y en términos del supervisor', () => {
  const sim = new Simulador();
  for (const id of ['T1', 'T2']) {
    sim.solicitarEvento(id, 'abrir_valvula');
    sim.solicitarEvento(id, 'perdida_temp');
  }
  sim.solicitarEvento('T1', 'iniciar_CIP');
  const aviso = mensajeDeRadio(sim, 'T2');
  assert.match(aviso.claro, /Tanque 1 ocupa el único circuito/);
  assert.match(aviso.tecnico, /T2.*supervisor|T2.*Lavado_CIP/i);
});

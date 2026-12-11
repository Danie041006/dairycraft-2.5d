import test from 'node:test';
import assert from 'node:assert/strict';
import { CADENA_DEMANDA, DEMANDA, PASOS_POR_TURNO, simularTurnosDemanda } from '../src/juego/demandaLeche.js';
import { Simulador } from '../src/juego/simulador.js';
import { CadenaMarkov, matrizDesdeConteos } from '../src/sed/markov.js';

test('la matriz se estima por fila y el muestreo usa la fila de origen', () => {
  assert.deepEqual(CADENA_DEMANDA.matriz[1], [0.2, 0.6, 0.2]);
  assert.equal(CADENA_DEMANDA.siguiente(1, 0.1999), 0);
  assert.equal(CADENA_DEMANDA.siguiente(1, 0.2), 1);
  assert.equal(CADENA_DEMANDA.siguiente(1, 0.8), 2);
  assert.throws(() => new CadenaMarkov([[0.8]]), RangeError);
  assert.throws(() => matrizDesdeConteos([[0, 0], [1, 0]]), RangeError);
});

test('la potencia y la estacionaria coinciden con el modelo del anexo', () => {
  const potencia = CADENA_DEMANDA.potencia(2);
  assert.deepEqual(potencia.map((fila) => fila.map((p) => Math.round(100 * p))), [
    [43, 39, 18], [26, 48, 26], [18, 39, 43]
  ]);
  CADENA_DEMANDA.estacionaria().forEach((p, i) => {
    assert.ok(Math.abs(p - [2 / 7, 3 / 7, 2 / 7][i]) < 1e-10);
  });
  const terminales = simularTurnosDemanda(500, 20261116);
  assert.deepEqual(simularTurnosDemanda(500, 20261116), terminales);
  assert.ok(Math.abs(terminales.reduce((suma, p) => suma + p, 0) - 1) < 1e-10);
});

test('las llegadas de dos y cero lotes pasan por el silo y quedan en la traza', () => {
  const sim = new Simulador({ modoMarkov: true });
  const leche = sim.red.idxLugar.get('leche');
  sim.red.M[leche] = 10;
  const sorteos = [0.95, 0.05];
  sim.aleatorioDemanda.siguiente = () => sorteos.shift();
  sim.actualizar(15);
  assert.equal(sim.red.M[leche], 12);
  assert.equal(sim.estadisticas.desbordes, 2);
  assert.equal(sim.puntuacion, -20);
  sim.actualizar(15);
  assert.equal(sim.red.M[leche], 12);
  assert.deepEqual(sim.log.filter((foto) => foto.pasoDemanda).map(({ tipo, pasoDemanda }) => [
    tipo, pasoDemanda.desde, pasoDemanda.hacia, pasoDemanda.lotes
  ]), [['llegada_leche', 1, 2, 2], ['demanda_sin_llegada', 2, 0, 0]]);
});

test('al reintentar se recuperan el siguiente instante y la secuencia aleatoria de demanda', () => {
  const sim = new Simulador({ modoMarkov: true });
  const aleatorioFallos = sim.aleatorio.estado;
  sim.actualizar(29);
  const punto = sim.puntoSeguro;
  sim.pausar();
  sim.actualizar(20);
  assert.equal(sim.demanda.pasos.length, 1);
  sim.pausar();
  sim.actualizar(18);
  const descartados = sim.demanda.pasos.slice(1);
  sim.puntoSeguro = punto;
  sim.reintentarSeguro();
  assert.equal(sim.demanda.siguienteEn, 30);
  assert.equal(sim.demanda.pasos.length, 1);
  sim.actualizar(18);
  assert.deepEqual(sim.demanda.pasos.slice(1), descartados);
  assert.equal(sim.aleatorio.estado, aleatorioFallos);
});

test('un turno Markov completo toma 11 muestras y el clásico conserva sus llegadas', () => {
  const markov = new Simulador({ modoMarkov: true });
  const clasico = new Simulador();
  markov.actualizar(180);
  clasico.actualizar(180);
  assert.equal(markov.demanda.pasos.length, PASOS_POR_TURNO);
  assert.equal(markov.demanda.pasos.at(-1).tiempo, 165);
  assert.equal(clasico.demanda, null);
  assert.deepEqual(clasico.log.filter((foto) => foto.tipo === 'llegada_leche').map((foto) => foto.tiempo),
    Array.from({ length: PASOS_POR_TURNO }, (_, i) => (i + 1) * DEMANDA.periodo));
});

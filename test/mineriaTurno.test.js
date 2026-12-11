import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulador } from '../src/juego/simulador.js';
import {
  agruparVariantes, compararBombasFrio, descubrirFlujo, exportarRegistroCsv,
  extraerCasos, tiempoCicloMedio
} from '../src/juego/mineriaTurno.js';

test('la minería separa intentos por tanque y asigna las botellas por orden de descarga', () => {
  const sim = new Simulador();
  sim.pararEmbotelladora();
  sim.solicitarEvento('T1', 'abrir_valvula');
  sim.solicitarEvento('T2', 'abrir_valvula');
  sim.actualizar(3);
  sim.solicitarEvento('T2', 'iniciar_past');
  sim.actualizar(8);
  sim.solicitarEvento('T1', 'iniciar_past');
  sim.actualizar(9);
  sim.solicitarEvento('T2', 'descargar');
  sim.actualizar(7);
  sim.solicitarEvento('T1', 'descargar');
  sim.arrancarEmbotelladora();
  sim.actualizar(6);
  sim.solicitarEvento('T3', 'abrir_valvula');
  sim.solicitarEvento('T3', 'perdida_temp');
  sim.solicitarEvento('T3', 'iniciar_CIP');
  sim.reparar('T3', 'PSEAEZ');
  sim.solicitarEvento('T3', 'abrir_valvula');
  sim.finalizar('tiempo');

  const casos = extraerCasos(sim.log);
  assert.deepEqual(casos.map(({ tanque, estado, eventos }) => [tanque, estado, eventos.at(-1).tiempo]), [
    ['T1', 'conforme', 32], ['T2', 'conforme', 28], ['T3', 'fallido', 33], ['T3', 'pendiente', 33]
  ]);
  const { arcos } = descubrirFlujo(casos);
  assert.equal(arcos.length, 5);
  assert.deepEqual(arcos.find(({ desde }) => desde === 'descargar'),
    { desde: 'descargar', hacia: 'embotellar', cantidad: 2, media: 6.5 });
  assert.deepEqual(agruparVariantes(casos).map((variante) => variante.casos.length), [2, 1, 1]);
  assert.equal(tiempoCicloMedio(casos), 30);
  const comparacion = compararBombasFrio(casos);
  // Los dos lotes ocupan el frío 9 y 6 s; con una bomba, el segundo espera 1 s.
  assert.deepEqual(comparacion, {
    cantidad: 2, una: { espera: 0.5, permanencia: 8 }, dos: { espera: 0, permanencia: 7.5 }
  });
});

test('una traza parcial no se completa en el grafo ni se confunde con una desviación', () => {
  const casos = extraerCasos([
    { tipo: 'llenar', tanque: 'T1', tiempo: 1 },
    { tipo: 'llenar', tanque: 'T2', tiempo: 1 },
    { tipo: 'descargar', tanque: 'T2', tiempo: 7 },
    { tipo: 'fin', tiempo: 10 }
  ]);
  assert.equal(casos[0].estado, 'pendiente');
  assert.equal(casos[1].estado, 'desviado');
  assert.match(casos[1].motivo, /Iniciar pasteurización.*Descargar al cuarto frío/);
  assert.deepEqual(descubrirFlujo(casos).arcos, [{ desde: 'llenar', hacia: 'descargar', cantidad: 1, media: 6 }]);
  assert.equal(tiempoCicloMedio(casos), null);
  assert.equal(compararBombasFrio(casos), null);
});

test('el registro CSV conserva tiempo, orden y recurso aun con marcas iguales', () => {
  const casos = extraerCasos([
    { tipo: 'llenar', tanque: 'T1', tiempo: 2.125 },
    { tipo: 'llenar', tanque: 'T2', tiempo: 2.125 },
    { tipo: 'fallo', tanque: 'T1', tiempo: 2.125, evento: 'perdida_temp' },
  ]);
  const [cabecera, ...filas] = exportarRegistroCsv(casos).split('\r\n');
  assert.match(cabecera, /^caso,actividad,timestamp,tiempo_sim_s,orden,recurso/);
  assert.deepEqual(filas.map((fila) => fila.split(',')[0]), ['"L01"', '"L02"', '"L01"']);
  assert.match(filas[2], /2000-01-01T00:00:02\.125Z","2\.125","2","T1","fallido","perdida_temp"/);
});

test('el reintento descarta los eventos de la rama perdida y recalibra la solicitud de frío', () => {
  const sim = new Simulador();
  sim.solicitarEvento('T1', 'abrir_valvula');
  sim.actualizar(3);
  sim.solicitarEvento('T1', 'iniciar_past');
  sim.actualizar(2);
  const punto = sim.puntoSeguro;
  sim.actualizar(12);
  sim.solicitarEvento('T1', 'descargar');
  sim.puntoSeguro = punto;
  sim.reintentarSeguro();
  sim.actualizar(14);
  sim.solicitarEvento('T1', 'descargar');
  const [caso] = extraerCasos(sim.log);
  assert.deepEqual(caso.eventos.map(({ tiempo }) => tiempo), [0, 3, 13, 19]);
  assert.equal(caso.eventos[2].solicitudFrio, 13);
});

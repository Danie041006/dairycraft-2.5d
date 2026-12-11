import test from 'node:test';
import assert from 'node:assert/strict';
import { ReconocerGestos } from '../src/entrada/reconocerGestos.js';

function mano({ pinza = false, barrido = false, puno = false, espejo = false, dx = 0, dy = 0 } = {}) {
  const pulgar = pinza === 'casi' ? [0.41, 0.36] : pinza ? [0.448, 0.34] : [0.37, 0.51];
  const puntos = [
    [0.50, 0.65], [0.44, 0.60], [0.42, 0.55], [0.43, 0.35], pulgar,
    [0.45, 0.50], [0.45, 0.44], [0.45, 0.38], [0.45, 0.32],
    [0.49, 0.51], [0.49, 0.44], [0.49, 0.43], barrido ? [0.49, 0.30] : [0.49, 0.54],
    [0.53, 0.52], [0.53, 0.46], [0.53, 0.45], [0.53, 0.55],
    [0.56, 0.53], [0.56, 0.48], [0.56, 0.47], [0.56, 0.56]
  ];
  if (puno) {
    puntos[3] = [0.45, 0.56];
    puntos[4] = [0.46, 0.54];
    puntos[8] = [0.45, 0.55];
  }
  return puntos.map(([x, y]) => ({ x: espejo ? 1 - x - dx : x + dx, y: y + dy }));
}

test('una pinza clara pulsa en un cuadro, conserva el blanco y permite arrastrar', () => {
  const entrada = new ReconocerGestos();
  const apuntado = entrada.actualizar([mano()], 0, 1);
  assert.equal(entrada.pinzaLista, true);
  const pulsado = entrada.actualizar([mano({ pinza: true, dy: 0.02 })], 33, 1);
  assert.equal(pulsado.presionado, true);
  assert.deepEqual(pulsado.puntero, apuntado.puntero);
  const arrastre = entrada.actualizar([mano({ pinza: true, dx: -0.1, dy: 0.02 })], 100, 1);
  assert.equal(arrastre.presionado, true);
  assert.ok(arrastre.puntero.x > pulsado.puntero.x);
  const suelto = entrada.actualizar([mano()], 133, 1);
  assert.equal(suelto.presionado, false);
  assert.equal(entrada.pinzaLista, true);
});

test('una pinza menos cerrada requiere dos lecturas consecutivas', () => {
  const entrada = new ReconocerGestos();
  const casi = [mano({ pinza: 'casi' })];
  entrada.actualizar([mano()], 0, 1);
  assert.equal(entrada.actualizar(casi, 33, 1).presionado, false);
  entrada.actualizar([mano()], 66, 1);
  assert.equal(entrada.actualizar(casi, 99, 1).presionado, false);
  assert.equal(entrada.actualizar(casi, 132, 1).presionado, true);
});

test('el cursor ignora el temblor y sigue un movimiento grande en un cuadro con cualquiera de las manos', () => {
  const derecha = new ReconocerGestos();
  const izquierda = new ReconocerGestos();
  const par = (dx, tiempo) => [
    derecha.actualizar([mano({ dx })], tiempo, 4 / 3, { lado: 'Right' }).puntero,
    izquierda.actualizar([mano({ dx, espejo: true })], tiempo, 4 / 3, { lado: 'Left' }).puntero
  ];
  const origen = par(0, 0);
  assert.deepEqual(par(0.002, 33), origen);
  const [p, q] = par(-0.15, 66);
  assert.ok(p.x - origen[0].x > 0.12);
  assert.ok(Math.abs(p.x + q.x - 1) < 1e-8);
  assert.equal(p.y, q.y);
});

test('el cursor llega a las cuatro esquinas con todos los puntos dentro de la cámara', () => {
  const esquinas = [
    { dx: 0.28, dy: -0.23, x: 0, y: 0 },
    { dx: -0.28, dy: -0.23, x: 1, y: 0 },
    { dx: 0.28, dy: 0.12, x: 0, y: 1 },
    { dx: -0.28, dy: 0.12, x: 1, y: 1 }
  ];
  for (const { dx, dy, x, y } of esquinas) {
    const entrada = new ReconocerGestos();
    entrada.actualizar([mano()], 0, 4 / 3);
    const puntos = mano({ dx, dy });
    assert.ok(puntos.every(p => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1));
    entrada.actualizar([puntos], 33, 4 / 3);
    assert.deepEqual(entrada.actualizar([puntos], 66, 4 / 3).puntero, { x, y });
  }
});

test('solo un puño sostenido pausa y perderlo un instante no vuelve a dispararlo', () => {
  const entrada = new ReconocerGestos();
  entrada.actualizar([mano()], 0, 1);
  const puno = [mano({ puno: true })];
  assert.equal(entrada.actualizar(puno, 33, 1).accion, null);
  assert.equal(entrada.actualizar(puno, 66, 1).accion, null);
  assert.deepEqual(entrada.actualizar(puno, 100, 1).accion, { tipo: 'pausa' });
  assert.equal(entrada.actualizar([mano()], 133, 1).accion, null);
  assert.equal(entrada.actualizar(puno, 166, 1).accion, null);
  assert.equal(entrada.actualizar(puno, 233, 1).accion, null);
  assert.equal(entrada.actualizar([], 360, 1), null);
  assert.equal(entrada.actualizar(puno, 400, 1).accion, null);
  assert.equal(entrada.actualizar(puno, 467, 1).accion, null);
  entrada.actualizar([mano()], 500, 1);
  entrada.actualizar([mano()], 600, 1);
  entrada.actualizar(puno, 633, 1);
  assert.deepEqual(entrada.actualizar(puno, 700, 1).accion, { tipo: 'pausa' });
});

test('dos cuadros frescos y consecutivos confirman el puño aunque el ritmo sea bajo', () => {
  const entrada = new ReconocerGestos();
  const puno = [mano({ puno: true })];
  const seguimientoLento = { pausaMaxima: 850 };
  entrada.actualizar([mano()], 0, 1, seguimientoLento);
  assert.equal(entrada.actualizar(puno, 500, 1, seguimientoLento).accion, null);
  assert.deepEqual(entrada.actualizar(puno, 1000, 1, seguimientoLento).accion, { tipo: 'pausa' });
});

test('un cambio de mano confirmado suelta el arrastre sin heredar la pinza', () => {
  const entrada = new ReconocerGestos();
  const derecha = { lado: 'Right' };
  const izquierda = { lado: 'Left' };
  const pinza = [mano({ pinza: true })];
  entrada.actualizar([mano()], 0, 1, derecha);
  entrada.actualizar(pinza, 33, 1, derecha);
  assert.equal(entrada.actualizar(pinza, 66, 1, derecha).presionado, true);
  assert.equal(entrada.actualizar(pinza, 100, 1, izquierda).presionado, true);
  assert.equal(entrada.actualizar(pinza, 133, 1, derecha).presionado, true);
  const otraPinza = [mano({ pinza: true, espejo: true })];
  entrada.actualizar(otraPinza, 166, 1, izquierda);
  assert.equal(entrada.actualizar(otraPinza, 199, 1, izquierda), null);
  assert.equal(entrada.actualizar(otraPinza, 232, 1, izquierda).presionado, false);
  assert.equal(entrada.actualizar([mano({ espejo: true })], 265, 1, izquierda).pinzaLista, true);
});

test('la pinza usa la separación real si las yemas se superponen solo en pantalla', () => {
  const entrada = new ReconocerGestos();
  const puntos = mano({ pinza: true });
  const mundo = puntos.map(({ x, y }, i) => ({ x: x / 2, y: y / 2, z: i === 4 ? 0.06 : 0 }));
  entrada.actualizar([mano()], 0, 1);
  entrada.actualizar([puntos], 33, 1, { mundo });
  assert.equal(entrada.actualizar([puntos], 66, 1, { mundo }).presionado, false);
  const contacto = mundo.map((punto) => ({ ...punto, z: 0 }));
  entrada.actualizar([puntos], 99, 1, { mundo: contacto });
  assert.equal(entrada.actualizar([puntos], 132, 1, { mundo: contacto }).presionado, true);
});

test('una mano que entra cerrada no pulsa hasta que se abre una vez', () => {
  const entrada = new ReconocerGestos();
  assert.equal(entrada.actualizar([mano({ pinza: true })], 0, 1).presionado, false);
  assert.equal(entrada.actualizar([mano({ pinza: true })], 300, 1).presionado, false);
  entrada.actualizar([mano()], 350, 1);
  assert.equal(entrada.pinzaLista, true);
  entrada.actualizar([mano({ pinza: true })], 400, 1);
  assert.equal(entrada.actualizar([mano({ pinza: true })], 500, 1).presionado, true);
});

test('un cuadro atrasado corta la confirmación sin perder el blanco', () => {
  const entrada = new ReconocerGestos();
  const abierto = entrada.actualizar([mano()], 0, 1);
  const pinza = [mano({ pinza: 'casi' })];
  entrada.actualizar(pinza, 33, 1);
  entrada.descartarCuadro();
  const nuevoIntento = entrada.actualizar(pinza, 180, 1);
  assert.equal(nuevoIntento.presionado, false);
  assert.deepEqual(nuevoIntento.puntero, abierto.puntero);
  assert.equal(entrada.actualizar(pinza, 700, 1).presionado, false);
  assert.equal(entrada.actualizar(pinza, 733, 1).presionado, true);
  entrada.descartarCuadro();
  assert.equal(entrada.actualizar(pinza, 766, 1).presionado, false);
});

test('el barrido de dos dedos es espejado y se emite una sola vez por pose', () => {
  const entrada = new ReconocerGestos();
  entrada.actualizar([mano({ barrido: true })], 0, 1);
  const lectura = entrada.actualizar([mano({ barrido: true, dx: -0.21 })], 160, 1);
  assert.deepEqual(lectura.accion, { tipo: 'barrido', direccion: 'derecha' });
  assert.equal(entrada.actualizar([mano({ barrido: true, dx: -0.24 })], 220, 1).accion, null);
});

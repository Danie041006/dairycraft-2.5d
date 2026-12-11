import redJson from '../sed/modelos/dairycraft.json' with { type: 'json' };
import { RedPetri } from '../sed/redPetri.js';
import { esInterbloqueoCircular } from './riesgo.js';

export const PRACTICAS = [
  {
    nombre: 'Mesa libre',
    instrucciones: 'Arrastra una ficha entre lugares o usa +/−. Selecciona una transición para leer su regla de disparo.'
  },
  {
    nombre: 'Vapor prestado',
    instrucciones: 'A un lote en marcha le falta frío. Descarga el que se está enfriando y libera vapor para habilitar Pasteurizar.',
    preparar(red) {
      for (const id of redJson.deadlock.secuencia.slice(0, 3)) red.disparar(id);
    },
    objetivo: (red) => red.habilitada('t_iniciar_past'),
    logro: 'Pasteurizar ya tiene todos sus recursos de entrada.'
  },
  {
    nombre: 'Cuarto al límite',
    instrucciones: 'El cuarto frío ya tiene cuatro lotes. Prueba a descargar; luego embotella para hacer espacio.',
    preparar(red) {
      for (const id of redJson.deadlock.secuencia.slice(0, -2)) red.disparar(id);
    },
    objetivo: (red) => red.habilitada('t_fin_enfr'),
    logro: 'Ahora se puede descargar sin exceder la capacidad del cuarto frío.'
  },
  {
    nombre: 'Cierra el círculo',
    instrucciones: 'Desde este marcado, encuentra dos disparos que dejen a la planta sin salida.',
    preparar(red) {
      for (const id of redJson.deadlock.secuencia.slice(0, -2)) red.disparar(id);
    },
    objetivo: (red) => esInterbloqueoCircular(red),
    logro: 'Cuarto lleno, embotelladora detenida y vapor y frío retenidos: ninguna transición habilitada.'
  }
];

export function crearPractica(practica) {
  const red = new RedPetri(redJson, { monitorActivo: false });
  practica.preparar?.(red);
  red.disparos.length = 0;
  return red;
}

export function editarFicha(red, origen, destino) {
  if (origen === destino) return 'La ficha sigue en el mismo lugar.';
  const lugarMonitor = !red.monitorActivo && red.monitor?.lugar;
  if (lugarMonitor && [origen, destino].includes(lugarMonitor)) return 'Activa Cupo para editar ese lugar.';
  if (origen && red.M[red.idxLugar.get(origen)] === 0) return 'Ese lugar no tiene fichas.';

  if (destino) {
    const cambio = red.agregarToken(destino);
    if (cambio.excedido) return `No cabe otra ficha en ${cambio.lugar}.`;
  }
  if (origen) red.agregarToken(origen, -1);
  return null;
}

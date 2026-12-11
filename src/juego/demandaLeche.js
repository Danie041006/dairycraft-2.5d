import { CONFIG } from '../config.js';
import { Aleatorio } from '../sed/aleatorio.js';
import { CadenaMarkov, matrizDesdeConteos } from '../sed/markov.js';
import modelo from '../sed/modelos/demandaLeche.json' with { type: 'json' };

export const DEMANDA = modelo;
export const CADENA_DEMANDA = new CadenaMarkov(matrizDesdeConteos(DEMANDA.conteosIlustrativos));
export const PASOS_POR_TURNO = Math.ceil(CONFIG.DURACION_TURNO / DEMANDA.periodo) - 1;

export function simularTurnosDemanda(cantidad, semilla) {
  const aleatorio = new Aleatorio(semilla);
  const finales = DEMANDA.estados.map(() => 0);
  for (let turno = 0; turno < cantidad; turno++) {
    let estado = DEMANDA.inicial;
    for (let paso = 0; paso < PASOS_POR_TURNO; paso++) {
      estado = CADENA_DEMANDA.siguiente(estado, aleatorio.siguiente());
    }
    finales[estado]++;
  }
  return finales.map((total) => total / cantidad);
}

const TOLERANCIA = 1e-10;

export function matrizDesdeConteos(conteos) {
  return conteos.map((fila) => {
    const total = fila.reduce((suma, valor) => suma + valor, 0);
    if (!total || !fila.every((valor) => Number.isSafeInteger(valor) && valor >= 0)) {
      throw new RangeError('Cada fila necesita conteos no negativos y al menos una transición.');
    }
    return fila.map((valor) => valor / total);
  });
}

export class CadenaMarkov {
  constructor(matriz) {
    const orden = matriz.length;
    const valida = matriz.every((fila) => fila.length === orden
      && fila.every((p) => Number.isFinite(p) && p >= 0 && p <= 1)
      && Math.abs(fila.reduce((suma, p) => suma + p, 0) - 1) < TOLERANCIA);
    if (!orden || !valida) throw new RangeError('Se necesita una matriz cuadrada con filas que sumen 1.');
    this.matriz = matriz.map((fila) => Object.freeze([...fila]));
    Object.freeze(this.matriz);
  }

  siguiente(estado, u) {
    const fila = this.matriz[estado];
    if (!fila || !Number.isFinite(u) || u < 0 || u >= 1) {
      throw new RangeError('Se necesita un estado válido y un número aleatorio en [0, 1).');
    }
    let acumulada = 0;
    let ultimoDestino = estado;
    for (const [destino, probabilidad] of fila.entries()) {
      if (probabilidad > 0) ultimoDestino = destino;
      acumulada += probabilidad;
      if (u < acumulada) return destino;
    }
    return ultimoDestino; // Redondeo de la suma cuando U está muy cerca de 1.
  }

  potencia(pasos) {
    if (!Number.isSafeInteger(pasos) || pasos < 0) throw new RangeError('El número de pasos debe ser entero y no negativo.');
    let resultado = this.matriz.map((_, i) => this.matriz.map((_, j) => Number(i === j)));
    for (let paso = 0; paso < pasos; paso++) {
      resultado = resultado.map((fila) => fila.map((_, j) =>
        fila.reduce((suma, p, k) => suma + p * this.matriz[k][j], 0)));
    }
    return resultado;
  }

  estacionaria() {
    const ultima = this.matriz.length - 1;
    // Una ecuación por columna de πP = π; la última se reemplaza por Σπ = 1.
    const sistema = this.matriz.map((_, i) => [
      ...this.matriz.map((fila, j) => i === ultima ? 1 : fila[i] - Number(i === j)),
      Number(i === ultima)
    ]);
    for (let i = 0; i <= ultima; i++) {
      let pivote = i;
      for (let j = i + 1; j <= ultima; j++) {
        if (Math.abs(sistema[j][i]) > Math.abs(sistema[pivote][i])) pivote = j;
      }
      if (Math.abs(sistema[pivote][i]) < TOLERANCIA) return null;
      [sistema[i], sistema[pivote]] = [sistema[pivote], sistema[i]];
      const divisor = sistema[i][i];
      sistema[i] = sistema[i].map((valor) => valor / divisor);
      sistema.forEach((fila, j) => {
        if (j !== i) sistema[j] = fila.map((valor, k) => valor - fila[i] * sistema[i][k]);
      });
    }
    return sistema.map((fila) => fila.at(-1));
  }
}

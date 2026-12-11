# Anexo · Demanda de leche con una cadena de Markov

En **Turno Markov**, el suministro externo del silo cambia cada **15 s de
simulación**. El estado inicial es **Media**; en el instante de inicio no se
agregan lotes. En cada paso se sortea el nuevo estado y se aplica su llegada:

| Estado | Lotes que llegan al silo |
|---|---:|
| Baja | 0 |
| Media | 1 |
| Alta | 2 |

En un turno de 180 s, las llegadas se evalúan de 15 s a 165 s: 11 pasos. La
cadena avanza incluso si el silo está lleno o la planta no produce. Las
reglas del autómata, la red de Petri y el supervisor CIP siguen rigiendo la
operación. La probabilidad del próximo estado de demanda depende de su estado
actual y la matriz es la misma en todos los pasos. La proyección se refiere
a la demanda; el radar de Petri sigue mostrando alcanzabilidad del interbloqueo.

## Construir y validar la matriz

Estos conteos son **ilustrativos**: sirven para enseñar a estimar una matriz,
no provienen de mediciones de una planta.

| Desde \ Hacia | Baja | Media | Alta | Total |
|---|---:|---:|---:|---:|
| Baja | 60 | 30 | 10 | 100 |
| Media | 20 | 60 | 20 | 100 |
| Alta | 10 | 30 | 60 | 100 |

Al dividir por el total de **cada fila** se obtiene:

```text
     Baja  Media  Alta
P = [0,60  0,30   0,10]  Baja
    [0,20  0,60   0,20]  Media
    [0,10  0,30   0,60]  Alta
```

Todas las entradas son positivas y cada fila suma 1. Todos los estados se
comunican y tienen lazo, así que la cadena es finita, irreducible y aperiódica.

## Pronóstico, largo plazo y primera pasada

Con Chapman–Kolmogorov, `Pⁿ` da las probabilidades a `n` pasos. Por ejemplo,
la probabilidad de estar en Alta en 30 s si hoy está en Alta es
`0,10 × 0,10 + 0,30 × 0,20 + 0,60 × 0,60 = 0,43`. El Panel Markov permite
elegir el estado de origen y recorrer los horizontes de 15, 30 y 45 s.

La distribución estacionaria se obtiene de `π = πP` y `Σπ = 1`:
`π = (2/7, 3/7, 2/7)`. A largo plazo, las proporciones de Baja, Media y
Alta son aproximadamente 28,6 %, 42,9 % y 28,6 %. Se espera en promedio
`0·(2/7) + 1·(3/7) + 2·(2/7) = 1` lote por paso. Como el turno arranca
en Media y la matriz es simétrica respecto al intercambio Baja/Alta, ese
promedio también se cumple en cada paso de un turno sin corte anticipado,
aunque el total observado varía.

Para llegar a Alta por primera vez, `m_Alta = 0` al comenzar en Alta.
Desde Baja y Media, las ecuaciones en pasos son
`m_Baja = 1 + 0,60 m_Baja + 0,30 m_Media` y
`m_Media = 1 + 0,20 m_Baja + 0,60 m_Media`. Resultan 7 pasos (105 s)
desde Baja y 6 pasos (90 s) desde Media.

## Qué se puede comprobar en el juego

1. Inicia **Turno Markov** y espera al primer paso. La tarjeta de demanda muestra
   el estado y los lotes llegados. Tócala o pulsa `M` para consultar el panel.
2. En **Pronóstico**, la matriz indica origen por fila y destino por columna.
   Selecciona **Alta** y **2 pasos** para verificar el 43 %.
3. En **Laboratorio**, revisa los estados de la trayectoria y el `U` del último
   sorteo. Desde Media, `U` en `[0, 0,20)` lleva a Baja; en `[0,20, 0,80)` a
   Media; en `[0,80, 1)` a Alta.
4. Compara la frecuencia de los pasos jugados con `π`. Una trayectoria de
   hasta 11 pasos puede alejarse bastante de la distribución de largo plazo.
5. **Simular 500 turnos** estima la distribución del estado final a 11 pasos
   desde Media. Su referencia es la fila Media de `P¹¹`, porque se mide el
   estado final de cada réplica a ese horizonte. El experimento solo simula
   la demanda, sin producir lotes ni mover el reloj de la planta.

El modo **Turno clásico** conserva la llegada fija de un lote por paso.
El modelo vive en `src/sed/modelos/demandaLeche.json`, los cálculos en
`src/sed/markov.js` y la integración con el reloj y el silo en
`src/juego/simulador.js`. Los sorteos de demanda, de fallos y del laboratorio
usan secuencias separadas; el punto seguro conserva el estado de demanda, la
traza y el instante de la siguiente llegada.

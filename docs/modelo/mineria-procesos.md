# Anexo · Minería de procesos del turno

Al cerrar un turno clásico o Markov, abre **Resultados → Minería del turno**.
Las tres vistas usan el registro que se produjo al jugar DairyCraft. Son
**datos simulados**; no son observaciones de una planta física.

## Qué representa el registro

Cada caso `L01`, `L02`… es un **intento de producir un lote** desde que se abre
la válvula del tanque. Dos intentos del mismo tanque tienen identificadores
distintos. La transición de descarga pasa el caso al cuarto frío. La red
contabiliza allí fichas sin identidad; para reconstruir el registro se asigna
cada embotellado al caso de la descarga más antigua pendiente (FIFO).

La actividad, el tiempo de simulación y el recurso (`T1`, `T2`, `T3` o
`Embotelladora`) acompañan a cada caso. El orden de la traza resuelve empates de
tiempo. Las entradas al silo, el CIP y los intentos bloqueados siguen en
Autopsia del turno; el registro minado proyecta las actividades de producción.
Un reintento desde el verde conserva el prefijo restaurado de la traza y elimina
los eventos descartados.

## Descubrimiento, conformidad y mejoramiento

- **Descubrimiento:** se agrupan las trazas iguales en variantes. El grafo
  directamente seguido por (DFG) cuenta cada par consecutivo dentro del mismo
  caso. Las posiciones de las actividades son fijas para mantener el plano
  legible; los nodos, arcos y frecuencias provienen del registro. Un arco
  observado no prueba causalidad ni paralelismo.
- **Conformidad:** se comprueba la ruta nominal `Abrir válvula → Iniciar
  pasteurización → Pasar a enfriamiento → Descargar al cuarto frío →
  Embotellar`. Se distingue coincidencia completa, prefijo sin terminar,
  fallo previsto por el autómata y primera diferencia de orden. Es una
  comprobación de secuencia por caso; no calcula fitness ni precisión de PM4Py.
- **Mejoramiento:** se miden los intervalos medios entre pares de eventos
  observados y el ciclo medio solo en lotes conformes. Son tiempos entre hitos
  y pueden combinar servicio, espera de recursos y decisiones del jugador.

### Experimento: dos bombas de frío

Se toman los casos que alcanzaron la descarga y tienen una solicitud de frío
reconstruible. Cada lote solicita el recurso al cumplir el tiempo nominal de
pasteurización; si se restauró un punto seguro durante esa etapa, se usa el
instante del reinicio de la actividad que aplica el juego. Se conserva el
tiempo observado de ocupación de la bomba, desde conseguir frío hasta descargar.

Se procesan las mismas solicitudes en orden FIFO con una o dos bombas y se
comparan la espera media y el tiempo medio desde solicitar frío hasta descargar.
Es una simulación aislada del recurso: no cambia la partida ni recalcula el
curso del vapor, la capacidad del cuarto, los lotes sin descarga o los bloqueos.
Si las solicitudes no compiten entre sí, la segunda bomba no reduce la espera.

## Usar el CSV en PM4Py

**Descargar CSV** exporta `caso`, `actividad`, `timestamp`, `tiempo_sim_s`,
`orden`, `recurso`, `estado_caso` y `detalle`. `timestamp` usa el
1 de enero de 2000 UTC como origen artificial para representar segundos de
simulación; `orden` conserva la secuencia exacta de eventos.

```python
import pandas as pd
import pm4py

df = pd.read_csv("dairycraft-registro-del-turno.csv", parse_dates=["timestamp"])
df = pm4py.format_dataframe(
    df.sort_values("orden"), case_id="caso",
    activity_key="actividad", timestamp_key="timestamp",
)
dfg, inicios, finales = pm4py.discover_dfg(df)
print(dfg)
```

Para descubrir solo la ruta de producción completada en PM4Py, filtra
`estado_caso == "conforme"` antes de formatear el registro. Los casos pendientes
son útiles para ver dónde se detuvo una partida, pero no equivalen a trazas
completas de producción. El CSV exportado corresponde a DairyCraft; el taller de
reparación de los apuntes usa su propio registro.

# Revisar un plan de manuscrito en español

La aprobación de la estructura fija el orden de las subsecciones y la ubicación de los elementos visuales para una revisión concreta. No convierte una afirmación sin respaldo en un resultado ni autoriza la redacción. Este ejemplo usa un inventario ficticio; no genera figuras ni texto de manuscrito.

## Conciliar el informe de ideas con la fuente

Compare las afirmaciones del informe con la versión vigente de la fuente **antes** de pedir aprobación. En este caso, el recuento de la bandeja A no cambió; la bandeja B pasó de cuatro fichas a dos. Marque `bandeja-b` como desactualizado y corrija la afirmación antes de fijar las subsecciones. Los diez lavados no constan en ninguna versión: mantenga `duracion` sin evidencia y deje el pendiente a cargo de `equipo-ensayos` hasta que haya un registro.

| Subsección | Afirmaciones | Ubicación del elemento visual |
| --- | --- | --- |
| Alcance del recuento | `bandeja-a`; `duracion` (pendiente, fuera del elemento visual) | `tabla-a`: recuento de la bandeja A |
| Recuento de la bandeja B | `bandeja-b` (corregida) | `figura-b`: esquema previsto de la bandeja B, limitado al recuento vigente |

Registre la nueva versión del plan con SHA-256 de los archivos completos y de cada tramo de bytes UTF-8 que ancla una afirmación o una fuente. Un cambio en el archivo fuente invalida el vínculo del plan anterior aunque algunos tramos sigan idénticos. Comparar esos tramos anteriores con los actuales ayuda a localizar el cambio, pero no renueva la aprobación. Si no hay fuente para un elemento visual, deje `source` en `null` y conserve su responsable; no lo trate como listo por tener una ubicación.

## Revisar y archivar

Desde la raíz del repositorio, con registros locales propios:

```sh
node skills/research-manuscript-drafting/scripts/check-manuscript-plan.mjs plan.json ideas.txt recuento.txt
node skills/research-manuscript-drafting/scripts/check-manuscript-plan.mjs plan.json ideas.txt recuento.txt revision.json
```

`revision.json` declara `kind: "manuscript-plan-review"`, `schemaVersion: 1` y una lista `decisions` con `planSha256`, `reviewerId` y `decision`. La persona revisora debe registrar `approved` para el SHA-256 de los **bytes exactos** del plan revisado. No reconvierta una aprobación anterior cambiando el hash; hasta quitar un salto de línea requiere una nueva declaración. El comprobador verifica la declaración registrada, no la identidad ni la autoridad de la persona revisora.

Si hay una aprobación exacta, los anclajes están vigentes y la revisión de estructura y ubicación no presenta incidencias, archive una copia byte por byte del plan aprobado junto con la declaración y las versiones de los insumos. Mantenga los pendientes en esa copia. En el ejemplo, solo quedan `missing-evidence` y `open-claim-item` para `duracion`: se archiva la **estructura revisada**, pero el informe sigue en `not-ready` (código de salida 1). Una figura sin fuente (`display-proposed`) impide archivar este plan como estructura revisada. El comprobador solo emite el informe: no archiva el plan ni escribe el manuscrito.

Para reproducir el caso sintético desde una copia de trabajo del repositorio, ejecute `node --test test/research-manuscript-drafting/spanish-plan-revision.test.mjs`. La prueba ejecuta el comprobador existente y no requiere compiladores, cuadernos ni servicios externos. El paso de archivo se simula en un directorio temporal con una declaración ficticia; no es una aprobación real.

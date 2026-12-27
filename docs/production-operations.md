# Operación de producción — Fase 9

**Estado de este documento:** runbook de planificación y verificación previa.
No despliega, no crea recursos, no ejecuta migraciones, no activa el dominio
público y no modifica DNS. En esta unidad no se accedió a ninguna cuenta de
Cloudflare ni externa, credenciales, datos reales, panel de facturación ni DNS;
tampoco se realizaron compras, commits ni envíos a remotos.

**Estado de preparación:** **no listo para lanzamiento**. Todas las compuertas
del [checklist final](#checklist-final-de-lanzamiento) están pendientes y
requieren responsable y evidencia. Una migración a D1, un backup restaurado o
una política de acceso solo se consideran válidos cuando existe evidencia
observada; este documento no los declara verificados.

Para el preflight del artefacto público, la carga directa en Cloudflare Pages,
la separación entre canónico y DNS, HSTS/CSP, el smoke test público y la
reversión de Pages, usar [`docs/prelaunch.md`](prelaunch.md). Este runbook no
repite esos procedimientos: los enlaza como compuertas de lanzamiento.

## Cómo usar este runbook

1. Leer **Arquitectura y límites** y **Separación de datos** antes de proponer
   cualquier recurso de producción.
2. Usar **SQLite local y D1** para decidir si hace falta migrar; no migrar por
   defecto.
3. Preparar **CI/CD, variables, backups y rollback**. Activar el despliegue
   público solo después de registrar las aprobaciones e instalar los secretos
   del entorno de producción mediante los paneles autorizados.
4. Revisar **Costes y agotamiento de cuotas** con el propietario de la cuenta.
5. Completar el **Checklist final** con evidencia y aprobación por compuerta.
6. Cualquier cambio de dominio, DNS, plan de pago, recurso o publicación
   necesita autorización explícita del operador fuera de este documento.

## Arquitectura y límites

Objetivo: mantener el sitio público estático en Cloudflare Pages y, solo si se
autoriza la recepción privada, ejecutar un Worker y una base D1 privados como
un plano independiente. La infraestructura gratuita es la opción preferida;
cualquier paso a un plan de pago requiere confirmación de facturación y
aprobación humana.

```text
Plano público (estático, sin secretos)
  Repositorio Git -> CI de solo lectura -> build `dist/` -> preflight local
  -> Cloudflare Pages (carga directa, sin D1 ni bindings privados)
  -> dominio canónico https://brechasrd.com (solo tras autorización DNS)

Plano privado (no creado, no publicado)
  Hostname privado independiente -> Cloudflare Access (revisión de acceso)
  -> Private Worker -> D1 privada
  -> exportaciones cifradas para backup / restauración verificada

Separación: sin D1 compartida, sin bucket público compartido, sin credenciales
compartidas y sin ruta automática del plano privado al plano público.
```

| Componente | Decisión de planificación | Estado actual | Límite de esta unidad |
| --- | --- | --- | --- |
| Sitio público | Astro estático en `dist/` sobre Cloudflare Pages, carga directa del artefacto validado y sin Functions ni bindings privados. | Proyecto `brechasrd` existente; automatización pendiente de configuración del entorno de GitHub. | La activación se gestiona según [`deploy-cloudflare.md`](deploy-cloudflare.md). |
| Datos públicos | `src/data/incidents.json`, activos de `public/`, páginas generadas, RSS, `robots.txt` y sitemaps; publicación solo por revisión y PR. | Catálogo versionado y validado por esquema. | No se editaron datos públicos. |
| Worker privado | Proceso separado para recepción/revisión privada futura y tareas programadas autorizadas; sin escritura directa al catálogo público ni a Pages. | No existe implementación de producción ni despliegue. | No se creó Worker, ruta ni cron. |
| D1 privada | Candidata por defecto para almacenamiento privado remoto si se activa el Worker; base separada por entorno, sin datos públicos ni reales antes de aprobarse. | No existe base D1 ni migración ejecutada. | No se creó D1, no se importaron datos y no se verificó migración. |
| Access privado | Cloudflare Access delante del hostname privado, más validación de identidad y autorización en el Worker; mínimo privilegio, MFA y revisión de logs. | Sin configurar. | No se accedió a Zero Trust ni se probaron políticas. |
| Worker local / Fase 3 | `drafts.sqlite` con `node:sqlite` para prototipo local y solo datos sintéticos. | Implementación local aislada; no es servicio de producción. | No se migró ni se respaldaron datos reales. |

Condiciones estructurales:

- No exponer D1 ni el Worker privado en el sitio público, en el bundle del
  navegador, en el repositorio público ni en artefactos de Pages.
- El plano privado no puede desencadenar despliegues públicos. La publicación de
  una ficha sigue siendo un cambio revisado y validado en el catálogo público,
  conforme a [`DATA_POLICY.md`](../DATA_POLICY.md) y
  [`docs/legal-research.md`](legal-research.md).
- La activación de fuentes reales sigue bloqueada por
  [`docs/authorized-ingestion.md`](authorized-ingestion.md). Un Cron Trigger
  futuro, si se autoriza, no habilita por sí mismo descarga de fuentes reales:
  primero debe existir una fuente aprobada, pruebas y gobierno editorial.
- El hostname privado, el dominio personalizado y los registros DNS están sin
  crear. Ningún procedimiento de este runbook autoriza cambios de DNS; el
  dominio público no se activa sin autorización escrita.
- Todo recurso de producción debe pertenecer a una cuenta con propietario y
  responsables identificados, MFA en la cuenta, tokens de mínimo privilegio y
  registro de facturación revisable. Esa verificación de cuenta está pendiente.

## Separación de datos públicos y privados

| Dato | Dónde vive | Quién puede leerlo | Prohibición |
| --- | --- | --- | --- |
| Incidentes verificados y fichas públicas | `src/data/incidents.json` y `dist/`; Pages público. | Público tras autorización y publicación. | No incluir borradores, evidencia interna, datos personales ni contenido crudo. |
| Evidencia editorial y borradores | Directorio privado local fuera del árbol del repo y, si se autoriza, D1 privada aislada. | Editor y revisor autorizados, con mínimo privilegio. | No versionar en Git, no copiar a issues/PR, logs de CI, correo grupal ni Pages. |
| Credenciales y secretos | Gestión de secretos de la plataforma o entorno protegido, nunca en el repo. | Responsable de cuenta/operación designado. | No incluir en `PUBLIC_*`, `dist/`, capturas, documentación ni logs. |
| Backups privados | Almacén cifrado privado fuera del repositorio público y separado del artefacto público. | Operador autorizado; acceso auditado. | No compartir con Pages, GitHub público ni otra base pública. |
| Backups/artefactos públicos | Historial de Git y artefacto `dist/` validado/historial de Pages. | Público/equipo editorial. | No contienen secretos ni datos privados. |

Reglas de frontera que se verifican en la revisión de acceso y en la revisión
técnica:

- **Proyectos y credenciales independientes:** el token de Pages no debe poder
  administrar D1 ni el Worker privado; el Worker privado y su identidad no deben
  poder escribir en el repositorio público ni desplegar Pages. Si no se puede
  separar por token, usar entornos y aprobaciones separadas y documentar la
  excepción antes de activar producción.
- **Sin base compartida:** D1 privada solo contiene datos privados; el sitio
  público no consulta D1 en tiempo de ejecución ni en el build. El JSON público
  no incluye secretos ni campos privados.
- **Publicación explícita:** cualquier paso de un borrador revisado al catálogo
  público es una propuesta saneada, revisada por una segunda persona y validada
  con las pruebas del proyecto; nunca una escritura automática del Worker.
- **Entornos aislados:** desarrollo, vista previa y producción usan bases y
  secretos separados. Los datos reales no pasan a local, vista previa ni CI; las
  pruebas usan fixtures sintéticas y dominios reservados.
- **Logs y cabeceras:** el Worker privado no registra cuerpos de reportes,
  credenciales ni datos personales; sus respuestas no se cachean públicamente y
  no se indexan. La protección real es Access + autorización, no `robots.txt`.

La revisión de privacidad y encargados de Cloudflare (IP, logs técnicos,
regiones, subencargados y contrato) sigue pendiente según
[`docs/prelaunch.md`](prelaunch.md) y [`docs/legal-research.md`](legal-research.md).

## SQLite local y D1: decisión y migración

**Decisión:** el catálogo público no se migra a una base de datos; sigue en JSON
versionado y build estático. El `drafts.sqlite` local de Fase 3 **no necesita
migrarse ahora** mientras sea un prototipo de un solo operador con datos
sintéticos. Si se autoriza un Worker privado con recepción remota, D1 privada es
la candidata por defecto para ese almacenamiento privado, pero la migración no
se ha diseñado ni verificado en esta unidad.

| Situación | Decisión | Motivo |
| --- | --- | --- |
| Sitio público | Sin base de datos; sin migración. | Un JSON validado y un build estático cumplen el contrato actual y reducen superficie y coste. |
| Motor local de borradores con un operador y uso offline | Mantener SQLite local, con backup y restauración verificados antes de usar datos reales. | No hay necesidad de servicio remoto ni de coste adicional; `node:sqlite` y transacciones locales ya están probados en Fase 3 (ver [`docs/phase3-engine.md`](phase3-engine.md)). |
| Recepción privada remota autorizada, varios revisores o ejecución programada | Evaluar y, si la revisión lo aprueba, migrar el esquema privado a D1 privada. | D1 se integra con Worker y facilita acceso controlado y backups gestionados, con límites y semántica distintos a `node:sqlite`. |
| Necesidad futura fuera de límites de D1 (volumen, transacciones o retención) | Evaluar otra solución compatible y privada; no cambiar por defecto. | Implica otro proveedor, coste y revisión de privacidad; requiere decisión expresa. |

Brechas de compatibilidad que deben resolverse antes de afirmar que la
migración es viable:

- **API y transacciones:** `node:sqlite` usa `BEGIN IMMEDIATE`, espera acotada y
  control de contención local; el Worker usa el binding de D1 y operaciones
  por lotes. No se debe suponer que la concurrencia, los bloqueos o el
  aislamiento se comportan igual. El acceso a datos debe adaptarse y probarse.
- **Esquema e invariantes:** conservar `phase3-drafts-v1`, claves únicas,
  `CHECK` de estado, índices de deduplicación y orden determinista, o definir
  una nueva versión de esquema con migración revisada. Verificar restricciones,
  colaciones, tipos y límites reales de D1.
- **Límites del proveedor:** tamaño de base, filas leídas/escritas, duración de
  consultas, tamaño de fila y concurrencia deben contrastarse con los enlaces
  de D1 antes de dimensionar. Los valores de referencia están en
  [Costes y agotamiento de cuotas](#costes-operativos-y-agotamiento-de-cuotas).
- **Inicialización y atomicidad:** el patrón local de publicación atómica de
  `drafts.sqlite` no se traslada literalmente a D1. La inicialización remota y
  las migraciones necesitan un procedimiento propio, versionado y reversible.
- **Datos:** no hay datos reales que migrar. Cualquier prueba usa exclusivamente
  fixtures sintéticas.

### Verificación offline de migración y restauración (pendiente)

Antes de autorizar cualquier migración o apertura de recepción real se debe
ejecutar y registrar esta verificación en un entorno local aislado, sin cuentas
externas ni datos reales. No se ha ejecutado ninguna de estas verificaciones
para migración o producción, no existe aún un comando de exportación del motor
Fase 3 y no hay migración a D1. El único antecedente es el experimento
sintético aislado de `VACUUM INTO` en `tests/phase3-hardening.test.ts`
(descrito en [`docs/phase3-engine.md`](phase3-engine.md)), que no es un backup
de producción ni un flujo de restauración crash-safe validado y no cubre los
pasos siguientes; implementar la exportación es trabajo futuro fuera de este
documento.

1. **Línea base:** partir de un snapshot sintético identificable de la base
   local, con hash y copia en directorio privado temporal con permisos
   restringidos. Confirmar que el snapshot de origen no se modifica.
2. **Migración en local:** aplicar el esquema versionado a una base local
   equivalente a D1 (entorno local de desarrollo de D1 o SQLite temporal),
   importar los registros y comparar número de filas, claves, estados,
   índices, huellas y resultados de deduplicación contra la línea base.
3. **Restauración:** exportar la base migrada, restaurarla en una base nueva y
   comparar de nuevo contenido e invariantes. Repetir con el snapshot previo a
   la migración para demostrar que se puede volver atrás sin pérdida.
4. **Casos de fallo:** probar lote inválido, duplicado, interrupción,
   restauración de un archivo ajeno/corrupto, contención o timeout y cuota
   agotada simulada. Un fallo no debe dejar datos parciales, duplicar filas ni
   modificar la base de origen; debe quedar un diagnóstico saneado.
5. **Evidencia:** guardar en el registro privado el commit/herramienta usada,
   hashes de snapshot/exportación, recuentos, invariantes comprobados,
   operador, revisor, fecha y resultado. Si la evidencia incluye datos
   privados, no se copia al repositorio público.
6. **Corte futuro:** solo con autorización, congelar escrituras, hacer backup
   final, ejecutar la migración revisada, verificar en el entorno autorizado y
   conservar el punto de retorno. El corte no se automatiza y no se incluye
   aquí como comando listo para ejecutar.

## Acceso privado: revisión obligatoria

El Worker privado no se publica hasta completar una revisión de acceso con
evidencia. Como mínimo:

- Identidad: proveedor de identidad aprobado, MFA obligatorio, sin cuentas
  compartidas ni altas públicas; altas y bajas con responsable.
- Autorización: grupos o roles separados para editor, revisor y operador;
  denegación por defecto y mínimo privilegio. La autorización se comprueba
  también en el Worker, no solo en el borde.
- Sesiones y tokens: duración de sesión revisada; tokens de servicio solo si son
  imprescindibles, con alcance mínimo y rotación documentada.
- Superficie: hostname privado separado del público, sin enlaces desde el sitio
  público ni desde el repositorio, sin caché pública, sin listado abierto y sin
  exponer un `*.workers.dev` como sustituto de la protección. Verificar la
  protección efectiva del hostname elegido antes de habilitarlo.
- Pruebas de acceso: una identidad no autorizada recibe denegación; un usuario
  autorizado accede según su rol; revocar acceso surte efecto; los intentos
  denegados y las acciones privilegiadas quedan auditables sin registrar
  contenido sensible.
- Retención y respuesta: logs, copias y alertas tienen responsable, retención
  aprobada y procedimiento de incidentes. La recepción de reportes sigue
  deshabilitada hasta cumplir las condiciones de
  [`docs/legal-research.md`](legal-research.md).

La revisión de acceso no se puede cerrar solo desde el repositorio: requiere
acceso autorizado al panel y evidencia de las pruebas. En esta unidad no se
accedió a ninguna cuenta ni se ejecutaron esas pruebas.

## CI/CD y variables de entorno

### Estado actual y principio de control

- **CI:** [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) ejecuta
  `check`, pruebas, build y E2E en Node.js 24 con permisos de solo lectura.
  Este job no recibe credenciales de Cloudflare. En `push` a `main` comprueba
  el PR fusionado con `pull-requests: read` y ejecuta el preflight del commit
  exacto antes de empaquetar `dist/`.
- **CD público:** tras configurar el entorno `production`, solo un `push` a
  `main` confirmado como resultado de fusionar un PR puede iniciar la carga
  directa del `dist/` validado. Registrar la autorización escrita del operador
  y las aprobaciones aplicables antes del merge. La configuración del entorno, el
  respaldo manual y el smoke test están en [`deploy-cloudflare.md`](deploy-cloudflare.md).
- **CD privado:** sigue pendiente. Será un flujo separado, con aprobación
  explícita, credenciales distintas de Pages, migraciones D1 revisadas aparte
  del código del Worker y prueba de denegación/autorización antes de exponerlo.
  Ningún despliegue privado puede escribir el catálogo público ni disparar Pages.
- **DNS:** nunca forma parte de CI/CD. Cualquier cambio de dominio o DNS sigue
  siendo una operación manual, separada y autorizada.

Antes de activar el CD público, verificar el alcance del token, la protección
del entorno, el registro de auditoría, la rotación y el procedimiento de
rollback. Toda credencial queda fuera del repositorio y de los artefactos.

### Variables y secretos

| Contexto | Nombre o categoría | Estado | Regla |
| --- | --- | --- | --- |
| Build público | `PUBLIC_GITHUB_URL` | Existe como variable opcional. | URL pública; nunca secreto ni dato privado. |
| Build público | `PUBLIC_REPORT_URL` | Existe como variable opcional reservada. | URL pública; no habilita la recepción ni debe usarse para afirmar que el canal está activo. |
| CI | Sin secretos de Cloudflare. | Configurado en el workflow. | Mantener permisos de solo lectura y separar del job de despliegue. |
| CD público | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Configuración a cargo del operador; ver [`deploy-cloudflare.md`](deploy-cloudflare.md). | Solo secretos del entorno `production`; nunca en `PUBLIC_*` ni en el repo. |
| Worker privado futuro | Binding de plataforma a D1 privada | No configurado. | Separar por entorno; no compartir con producción pública; sin acceso desde Pages. |
| Worker privado futuro | Variables/secretos de Access y entorno (por ejemplo, dominio del equipo, `AUD` y entorno) | No configurados; nombres propuestos. | Nombres definitivos en la implementación; valores secretos fuera de Git; validar el JWT de Access en el Worker y no confiar solo en cabeceras. |
| Local | Variables de proceso o archivo privado ignorado fuera del repo | No crear secretos en el repo. | Usar directorio privado fuera del árbol; nunca versionar `.env` ni credenciales. |

## Backups y rollback

No existe producción privada ni backups de datos reales en esta unidad. Las
copias públicas actuales son el historial de Git y el artefacto `dist/`
reproducible del commit validado. El candidato actual solo añade pruebas
sintéticas aisladas del mecanismo SQLite `VACUUM INTO` en
`tests/phase3-hardening.test.ts` (ver [`docs/phase3-engine.md`](phase3-engine.md)):
no existe API ni CLI de backup o restore en el motor, no hay backup de
producción, no se ha migrado a D1 y no hay un flujo de restauración crash-safe
validado. El backup y la restauración reales siguen pendientes. Cuando existan
datos privados, el responsable de operación debe aprobar frecuencia y retención
antes de recibir el primer dato real.

Coste operativo del backup/restore local: **0 USD en nube**, sin proveedor
externo, sin activar servicios ni compras; solo consume disco y tiempo local.

| Objeto | Backup mínimo propuesto | Restauración | Evidencia exigida |
| --- | --- | --- | --- |
| Sitio público | Commit validado en Git + artefacto exacto validado o historial de despliegues de Pages. | Volver a la implementación conocida como buena o subir de nuevo el `dist/` validado; repetir el smoke test de [`prelaunch.md`](prelaunch.md). | Commit, hash del artefacto, resultado del preflight, hora y operador. |
| Estado privado local | Copia verificada y cifrada del directorio privado antes de cambios o datos reales; nunca dentro del repo. | Restaurar en directorio privado limpio con permisos correctos y comprobar invariantes. | Hash, prueba de restauración y resultado sin mutaciones parciales. |
| D1 privada (futura) | Exportación periódica y antes de cada migración/cambio, cifrada, con acceso restringido y retención aprobada; Time Travel puede complementar, no sustituir, la exportación verificada. | Importar en una base limpia, validar esquema/datos y conmutar solo tras aprobación; conservar el backup previo. | Exportación, hash, prueba de restauración, recuentos/invariantes y responsable. |
| Secretos y configuración | Registro de versión/configuración en el gestor de secretos y procedimiento de rotación. | Restaurar versión autorizada o rotar credenciales; verificar acceso. | Fecha, responsable, alcance y prueba de acceso/revocación. |

Ninguna fila está verificada y el experimento sintético de `VACUUM INTO` no
satisface estas compuertas: no cubre cifrado, retención, interrupciones del
sistema, backups de datos reales ni una restauración crash-safe validada.

Reglas de rollback:

- **Público:** seguir la reversión de [`prelaunch.md`](prelaunch.md). El
  historial de Pages o el artefacto anterior son la vía preferida; no se borra
  historial ni se usan comandos destructivos de Git. Un cambio de DNS solo se
  revierte con autorización y verificando propagación y TLS.
- **Privado:** mantener código del Worker y esquema de D1 versionados y
  desplegables por separado. Preferir migraciones compatibles hacia adelante
  (expandir, desplegar, retirar) sobre migraciones destructivas; si hay que
  retroceder datos, restaurar desde una copia verificada en una base limpia y
  confirmar invariantes antes de conmutar. No ejecutar una migración destructiva
  sin backup y plan de retorno aprobados.
- **Incidente de acceso o exposición:** revocar/rotar credenciales y sesiones,
  cerrar el acceso privado, preservar evidencia sin copiar datos sensibles a
  logs públicos y coordinar con el responsable legal. No ocultar el incidente
  borrando historial.
- **Criterio de parada:** si el smoke test, la denegación de acceso, la
  restauración o la comprobación de datos falla, se detiene la activación y se
  revierte al último estado conocido como bueno.

## Costes operativos y agotamiento de cuotas

### Supuestos y límites de la investigación

- **Facturación confirmada:** ninguna. Esta unidad no accedió a ninguna cuenta,
  panel de facturación, pedido ni medio de pago. No hay compromiso de compra ni
  upgrade automático.
- **Límites de investigación previa:** son valores de referencia pública de la
  documentación oficial enlazada al final. Pueden cambiar, depender del plan o
  de la cuenta y no se confirmaron contra el panel. Antes de activar nada, el
  propietario de la cuenta debe revisar el plan vigente, límites, moneda,
  impuestos y alertas de facturación.
- **Moneda y alcance:** estimaciones orientativas en USD, sin impuestos, sin
  costes de dominio/renovación, asesoría legal, tiempo editorial ni
  observabilidad externa. Los costes de dominio, DNS/registro y cualquier
  proveedor externo están excluidos y requieren confirmación aparte.
- **Prioridad gratuita:** el diseño evita Functions en Pages, servicios de pago
  y automatización no imprescindible. Solo se consideraría un plan de pago si
  el uso real lo exige y con aprobación expresa.

### Estimación por escenario

| Escenario | Supuesto de uso | Estimación orientativa | Cuándo se agota o cambia |
| --- | --- | --- | --- |
| A. Solo repositorio y operación local | Sin recursos Cloudflare activos; pruebas y motor local con datos sintéticos, incluido el mecanismo local de snapshot/restore probado solo en pruebas. | **0 USD/mes** de infraestructura Cloudflare; backup/restore local sin proveedor externo, **0 USD en nube**. | No aplica cuota Cloudflare; el tiempo operativo, el disco y el dominio no están incluidos. |
| B. Público en Pages + privado en Free (futuro autorizado) | Pages estático con carga directa, sin Functions; Worker privado con poco tráfico y D1 pequeña; cron moderado y sin picos. | **0 USD/mes** si se mantiene dentro de las cuotas gratuitas. | Alcanzar solicitudes/día, CPU, filas leídas/escritas, almacenamiento o límites de cron; picos, bucles de reintento o crecimiento de borradores. |
| C. Necesidad de plan de pago (futuro) | Se supera el plan gratuito o se necesita una función de pago. | Referencia pública: desde **5 USD/mes** de Workers Paid, más posibles excesos de D1/almacenamiento/observabilidad. | Requiere presupuesto, confirmación de facturación y aprobación humana antes de cambiar de plan. |
| D. Alternativa fuera de Cloudflare (no planificada) | Otro proveedor gestionado o base más grande. | No estimado; requiere análisis de coste, privacidad y contrato. | No se inicia sin decisión expresa. |

Valores de referencia para la planificación (no confirmados en cuenta):

- **Workers Free:** referencia pública de 100.000 solicitudes por día y 10 ms de
  CPU por invocación; verificar en [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
  y [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
  Los Cron Triggers son invocaciones programadas y tienen documentación y
  límites propios: [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/).
- **D1 Free:** referencia pública de 500 MB de almacenamiento, 5 millones de
  filas leídas por día y 100.000 filas escritas por día; confirmar en
  [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) y
  [D1 limits](https://developers.cloudflare.com/d1/platform/limits/). El plan
  de pago de D1 se asocia a Workers Paid según la documentación del proveedor;
  confirmar cuota incluida y excesos antes de comprar.
- **Pages:** sin Functions ni bindings privados en el diseño; confirmar límites
  de builds/carga y plan en [Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
  y [planes de Cloudflare Developer Platform](https://www.cloudflare.com/plans/developer-platform/).
  El uso de vista previa debe protegerse según [`prelaunch.md`](prelaunch.md).

### Agotamiento de cuotas y comportamiento esperado

Los umbrales operativos son propuestas internas, no valores de Cloudflare:

| Señal | Umbral propuesto | Acción operativa | Evidencia |
| --- | --- | --- | --- |
| Consumo de solicitudes/CPU de Worker | 70 % aviso; 85 % restringir; 95 % pausar recepción. | Avisar al responsable, reducir o pausar tráfico privado y revisar reintentos; no activar pago automático. | Panel/registro de uso, fecha, decisión y responsable. |
| D1: filas leídas/escritas o almacenamiento | 70 % aviso; 85 % limitar escrituras; 95 % modo de solo lectura/parada controlada. | El plano privado falla cerrado sin afectar al sitio público; preservar datos y registrar el error saneado. | Uso, comprobación de integridad, aviso y aprobación de continuación. |
| Cron Trigger | Retrasos, solapamientos o errores repetidos. | Asumir ejecución idempotente y no garantizada exactamente una vez; revisar documentación, detener el cron si falla y reintentar solo de forma controlada. | Última ejecución, errores, prueba de idempotencia y decisión. |
| Límite de plan/API | Error de cuota, autenticación o facturación. | Detener despliegues y recepción, revisar plan y panel; cualquier upgrade es decisión humana con coste confirmado. | Captura/registro del error sin secretos y aprobación. |
| Pages | Error de carga/build o límite del plan. | No publicar un artefacto distinto; revertir o esperar según [`prelaunch.md`](prelaunch.md). | Estado de CI/preflight, artefacto y operador. |

La degradación del plano privado nunca debe tumbar ni alterar el sitio público.
Si el agotamiento impide guardar un reporte, el sistema debe rechazarlo de
forma segura y visible para el operador, sin pérdida silenciosa ni exposición
de datos en logs.

## Checklist final de lanzamiento

Todas las casillas empiezan **pendientes**. Cada compuerta necesita un
responsable identificado con nombre/rol y evidencia almacenada en el lugar
autorizado. Una casilla no se marca por intuición, por este documento ni por
el hecho de que el código exista. Si una compuerta no se cumple, el lanzamiento
se detiene o se registra una excepción explícita con responsable, motivo,
fecha de caducidad y aprobación; no se considera lista por defecto.

| # | Compuerta y criterio | Responsable de aprobar | Evidencia necesaria | Estado |
| --- | --- | --- | --- | --- |
| 1 | Autorización escrita del operador para cualquier despliegue, cambio de DNS, activación de dominio, compra o upgrade. | Operador/propietario de cuenta | Aprobación escrita con alcance y fecha; ausencia de DNS/modificación no autorizada. | [ ] Pendiente |
| 2 | Aprobaciones legales, editoriales y de privacidad aplicables al lanzamiento. | Responsable legal/privacidad + editor | Revisión y decisión registradas conforme a [`legal-research.md`](legal-research.md) y [`prelaunch.md`](prelaunch.md); política de privacidad y aviso legal finales. | [ ] Pendiente |
| 3 | Separación público/privado revisada: Pages sin D1/secretos, Worker/D1 privados aislados, sin credenciales ni rutas cruzadas. | Responsable técnico + revisión independiente | Revisión de configuración/permisos, inventario de proyectos y bindings, prueba de que el build público no contiene secretos ni datos privados. | [ ] Pendiente |
| 4 | Preflight público, CI y artefacto exacto validados en el commit a publicar. | Responsable técnico | CI en verde del commit exacto, salida `release-check: OK`, hash del `dist/` y revisión de que se carga el artefacto validado según [`prelaunch.md`](prelaunch.md). | [ ] Pendiente |
| 5 | Revisión de acceso privado completada con denegación, autorización y revocación probadas. | Responsable de seguridad/accesos | Políticas de Access, roles, MFA, prueba de usuario no autorizado, prueba de revocación, validación en Worker y revisión de logs/retención. | [ ] Pendiente |
| 6 | Migración/restauración offline de D1 (si se activa almacenamiento privado remoto) demostrada con datos sintéticos y casos de fallo. | Responsable técnico + revisor independiente | Snapshot, exportación, restauración, hashes, invariantes, prueba de fallo sin mutación parcial y decisión de compatibilidad; sin datos reales. | [ ] Pendiente |
| 7 | Backups y restauración de cada plano definidos, cifrados, con retención aprobada y prueba registrada; el experimento sintético de `VACUUM INTO` no cuenta como backup de producción. | Responsable de operación + privacidad | Ubicación separada, cifrado, control de acceso, retención, prueba de restauración y responsable de custodia. | [ ] Pendiente |
| 8 | Rollback público y privado ensayado o verificado con procedimiento y evidencia; sin migraciones destructivas sin retorno. | Responsable técnico + operador | Prueba de rollback del Worker/esquema y del artefacto público, criterios de parada, responsable y hora. | [ ] Pendiente |
| 9 | Costes, plan y cuotas confirmados en el panel; alertas y umbrales de agotamiento asignados. | Propietario de cuenta/facturación | Plan vigente, límites confirmados, estimación revisada, alertas configuradas, umbrales 70/85/95 y procedimiento de no upgrade automático. | [ ] Pendiente |
| 10 | Canales privados y gubernamentales de reportes, contacto, retención, derechos y supresión aprobados; `/reportar/` publica solo el canal de correo no cifrado indicado. | Responsable legal/privacidad + editor | Aviso previo, contacto atendido, procedimiento de derechos, supresión probada en copia de prueba y confirmación de que no hay formulario ni recepción automática. | [ ] Pendiente |
| 11 | Proveedores, subencargados, regiones, logs y transferencias revisados; sin datos reales en repo, CI, vista previa ni backup público. | Responsable legal/privacidad + operación | Inventario de proveedores y datos, contrato/retención revisados, confirmación de datos sintéticos en entornos no autorizados. | [ ] Pendiente |
| 12 | DNS y dominio público: decisión explícita sobre `brechasrd.com`, `www`, HSTS, CSP y subdominios; ningún cambio sin autorización. | Operador + responsable técnico | Decisión de DNS documentada, revisión TLS/HSTS/CSP de [`prelaunch.md`](prelaunch.md) y aprobación separada antes de tocar DNS. | [ ] Pendiente |
| 13 | Observabilidad e incidentes: alertas, responsable, retención de logs y ruta de escalado; sin contenido sensible en logs. | Responsable de operación/seguridad | Alertas definidas, contacto de guardia, prueba de aviso, muestra de logs saneada y procedimiento de incidentes. | [ ] Pendiente |
| 14 | Revisión final de lanzamiento y decisión go/no-go registrada antes de cualquier publicación o DNS. | Operador + responsables de las compuertas anteriores | Acta breve con fecha, commit/artefacto, compuertas completadas, excepciones aprobadas y siguiente acción autorizada. | [ ] Pendiente |

Criterio de lanzamiento: no se declara listo mientras exista una compuerta
pendiente sin aprobación; no se activa el dominio públicamente, no se modifican
DNS, no se compran recursos y no se despliega nada como consecuencia de leer o
actualizar este documento.

## Enlaces de proveedor y referencias internas

Documentación oficial de Cloudflare para contrastar límites y procedimientos
(no consultada mediante cuenta ni panel en esta unidad):

- [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
- [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)
- [D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
- [D1 local development](https://developers.cloudflare.com/d1/best-practices/local-development/)
- [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)
- [D1 import/export](https://developers.cloudflare.com/d1/best-practices/import-export-data/)
- [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
- [Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
- [Cloudflare Developer Platform plans](https://www.cloudflare.com/plans/developer-platform/)
- [Cloudflare One / Access](https://developers.cloudflare.com/cloudflare-one/)

Referencias internas:

- [`docs/prelaunch.md`](prelaunch.md): preflight público, carga directa en Pages,
  DNS canónico, HSTS/CSP, smoke test y reversión pública.
- [`docs/legal-research.md`](legal-research.md): condiciones legales y de
  privacidad antes de recibir reportes o publicar.
- [`docs/authorized-ingestion.md`](authorized-ingestion.md): fuentes y admisión
  autorizada.
- [`docs/phase3-engine.md`](phase3-engine.md): motor local de borradores y
  garantías de SQLite.
- [`docs/phase4-sources.md`](phase4-sources.md): prototipo aislado de
  adaptadores.
- [`DATA_POLICY.md`](../DATA_POLICY.md): política de datos y publicación.
- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml): CI sin secretos y
  despliegue de Pages en un job separado para pushes a `main` confirmados como
  resultado de fusionar un PR.

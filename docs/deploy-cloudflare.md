# Despliegue de producción de BrechasRD

La publicación usa Direct Upload en Cloudflare Pages, al proyecto existente
**`brechasrd`**, rama de producción **`main`**, para servir
**https://brechasrd.com**. El [workflow de GitHub Actions](../.github/workflows/ci.yml)
no cambia DNS, dominios ni la configuración de Pages. El despliegue automático
no está activo hasta completar la configuración siguiente.

## Configuración del despliegue automático

1. Antes de activarlo, confirmar con el operador el proyecto y la rama de
   producción existentes. Mantener la protección de `main`: exigir PR incluso a
   administradores, prohibir force pushes y exigir revisión y el check
   `Checks (Node 24)`. Limitar quién puede modificar el workflow o publicar en
   esa rama. Antes de fusionar un PR, registrar la autorización escrita del
   operador y las [aprobaciones legales, editoriales y operativas
   aplicables](prelaunch.md). El workflow comprueba el merge, no la autorización.
2. En GitHub, ir a **Settings → Environments**, crear `production` y permitir
   despliegues solo desde la rama **`main`** bajo **Deployment branches and tags**
   (seleccionar la rama; no permitir etiquetas). Si una publicación requiere
   aprobación separada, configurar revisores del entorno o aplazar el merge
   hasta obtener esa aprobación.
3. Siguiendo la [guía oficial de Cloudflare](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/),
   el administrador autorizado configura un token dedicado con **Account →
   Cloudflare Pages → Edit**, limitado a la cuenta del proyecto `brechasrd`, sin
   acceso a DNS ni permisos adicionales. Ese permiso de Pages se limita a la
   cuenta, no a un único proyecto. Guardar el token como `CLOUDFLARE_API_TOKEN`
   y el identificador de la cuenta como `CLOUDFLARE_ACCOUNT_ID` en **Environment
   secrets** de `production`, no como secretos generales del repositorio. No
   compartir los valores en chats, PR, issues ni logs; gestionar su caducidad y
   rotación desde los paneles autorizados.
4. Tras completar la configuración, CI ejecuta los checks en Node.js 24. En
   un `push` a `main`, consulta la API de GitHub para confirmar que el SHA es el
   resultado de un PR fusionado en `main` de este repositorio. Si no puede
   confirmarlo, falla sin publicar. Una vez confirmado, ejecuta
   `node scripts/check-release.mjs`. El job de producción verifica los SHA-256
   del archivo `dist/` y los dos archivos de dependencias de Wrangler, e
   instala Wrangler con `npm ci --ignore-scripts` sin reconstruir `dist/`.
   Los PR y **Run workflow** no despliegan ni cancelan checks de pushes a `main`.
5. Confirmar el resultado en **Actions → CI → Deploy Cloudflare Pages
   (production)** y completar el [smoke test de producción](#4-comprobar-lo-que-realmente-quedó-publicado).
   Un job omitido no es una publicación; si faltan los secretos o falla una
   comprobación, no dar el despliegue por realizado.

GitHub Actions pone en cola los despliegues automáticos de producción sin
reemplazar los pendientes al llegar uno nuevo (hasta el límite de GitHub).
Cuando le toca publicar a un job, vuelve a comprobar la punta de `main` tras
preparar Wrangler: si el SHA ya no coincide, no publica. Esta comprobación y
la carga de Cloudflare no son atómicas: un merge posterior a la comprobación
puede ocurrir mientras se publica la versión anterior. Verificar qué commit
quedó publicado antes de dar el despliegue por terminado.

## Respaldo manual por Direct Upload

Usar esta vía si la automatización está deshabilitada o falla, con el visto
bueno escrito del operador. Antes de cargar, coordinar con el operador para
que no haya despliegues automáticos en curso o pendientes: la concurrencia de
GitHub Actions no cubre las cargas manuales.

## 1. Confirmar qué se va a publicar

- Obtener autorización explícita y escrita del operador para publicar ese commit en
  producción y confirmar las aprobaciones aplicables del [preflight](prelaunch.md).
- Trabajar desde la raíz del repositorio, con un checkout limpio del commit
  exacto de `main` aprobado para publicar. `git status --short` debe quedar
  vacío y `git rev-parse HEAD` debe coincidir con el SHA aprobado. Confirmar que
  el CI de **ese SHA** está en verde (no basta el CI del PR). Completar los
  controles de seguridad del candidato: Gitleaks y Semgrep sobre el rango de
  cambios con la base prevista para la publicación.
- Usar el acceso de Cloudflare ya autorizado para ese proyecto. Si falta
  acceso, si el destino no coincide o si falla una comprobación, detenerse antes
  de subir nada. Nunca guardar credenciales ni secretos en Git, en `dist/`, en
  este documento ni en logs.

## 2. Construir y validar el artefacto

Con **Node.js 24**, ejecutar desde la raíz, en orden:

```bash
npm ci
npm run build
node scripts/check-release.mjs
npx --no-install wrangler --version
```

Continuar solo si todos los comandos terminan con código `0` y el preflight
muestra `release-check: OK`. Wrangler debe estar disponible de antemano en el
entorno del operador (la versión usada en el despliegue de referencia fue
`4.177.0`). Si no está disponible, detenerse; no quitar `--no-install` ni
aceptar una instalación implícita. Subir el mismo `dist/` que pasó el preflight,
sin editarlo ni reconstruirlo entre la comprobación y la carga.

## 3. Subir a Cloudflare Pages

```bash
npx --no-install wrangler pages deploy dist --project-name=brechasrd --branch=main
```

Guardar el SHA, la versión de Wrangler, la hora y el identificador o URL de
`pages.dev` que devuelve la carga. Esa URL identifica el despliegue para
verificarlo; no sustituye al dominio de producción ni se comparte como tal.

## 4. Comprobar lo que realmente quedó publicado

- Abrir la URL devuelta por Wrangler y comprobar por separado
  `https://brechasrd.com/` y `https://brechasrd.com/en-verificacion/`: deben
  responder `200` por HTTPS. Un éxito de Wrangler por sí solo no demuestra que
  el dominio público esté sirviendo el nuevo despliegue.
- Verificar en el dominio público al menos un cambio visible de **esa** release,
  en la ruta que corresponda. Por ejemplo, en el despliegue del commit
  `1889ef85b98970be727bd08109c408e3b749a793` se comprobó el nuevo pie con
  «Wilson» y la señal «VIVA + Santiago» en «En verificación». Usar una señal
  propia de la próxima release, no esos textos como requisito permanente.
- Completar el [smoke test de prelaunch](prelaunch.md#smoke-test-tras-el-despliegue-autorizado)
  y registrar el resultado junto al SHA y al identificador del despliegue.

Si falla la comprobación en producción, no dar el despliegue por bueno. Con
aprobación del operador, usar el historial de despliegues de Cloudflare Pages
para volver al último despliegue de producción conocido como bueno y repetir
el smoke test en `brechasrd.com`. Registrar qué despliegue se restauró y cuándo.
La [reversión de Pages](prelaunch.md#reversión) no requiere tocar DNS.

## Referencia: publicación del 27 de diciembre de 2026 (UTC)

- Commit publicado: `1889ef85b98970be727bd08109c408e3b749a793`.
- Wrangler: `4.177.0`; comando ejecutado:
  `npx wrangler pages deploy dist --project-name=brechasrd --branch=main`.
- Despliegue: https://71bb9814.brechasrd.pages.dev.
- Se comprobó HTTP 200 en `/` y `/en-verificacion/`, tanto en esa URL como en
  `https://brechasrd.com`, y se observaron en las respuestas el pie «Wilson» y
  las señales VIVA y Santiago. Estas comprobaciones no registran por sí solas
  un smoke test completo.

# DevOps 007D OLS — EP3: Observabilidad y entornos reales

## Descripción del servicio

Microservicio HTTP de Node.js instrumentado con `prom-client`. Expone:

- `GET /`: devuelve un mensaje JSON.
- `GET /health`: devuelve el estado de salud en JSON.
- `GET /metrics`: expone métricas Prometheus de solicitudes, errores, latencia y proceso.
- Otras rutas: responden `404`.

Las solicitudes generan logs JSON con timestamp, método, ruta, código de respuesta,
duración e identificador de correlación `X-Request-ID`. El endpoint `/metrics`
expone solicitudes, errores, latencia y métricas del proceso para Prometheus.

## Pipeline CI/CD

El pipeline está definido en [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml).

```mermaid
flowchart LR
    A[Push o pull request] --> B[Test Node.js 24]
    B --> C[Seguridad: Snyk y Trivy]
    C --> D[Build Docker en main]
    D --> E[Escaneo Trivy de imagen]
    E --> F[Publicar imagen en GHCR]
    F --> G[Deploy Compose en staging]
    F --> I[Deploy AKS cuando AKS_ENABLED=true]
    I --> J[Smoke test y métricas CI/CD]
    J --> K[Pushgateway y Prometheus]
    K --> L[Grafana y alertas]
    B -. fallo en push .-> N[Issue de alerta]
    C -. fallo en push .-> N
    D -. fallo en push .-> N
    G -. fallo en push .-> N
    J -. fallo en push .-> N
```

### Jobs

- `test`: se ejecuta en todos los pushes y en los pull requests dirigidos a `main`; corre los tests con el runner nativo de Node, exige al menos 80% de cobertura de líneas y publica los reportes HTML, `reports/coverage.txt` y `coverage/lcov.info` como artifacts.
- `security`: depende de `test`; descarga el reporte LCOV, analiza dependencias y código con Snyk, ejecuta Trivy sobre el filesystem y espera el Quality Gate de SonarQube Cloud. Los controles fallidos bloquean los jobs siguientes.
- `build-scan-push`: en push a `main` y en tags de release `v*`; construye la imagen con etiquetas OCI, la escanea con Trivy y la publica en GHCR y Docker Hub. Los tags válidos también publican la versión SemVer junto al SHA corto del commit.
- `vars.DOCKERHUB_USERNAME` y `secrets.DOCKERHUB_TOKEN` son requisitos del job de publicación; si faltan, el pipeline falla explícitamente.
- `deploy`: solo después de publicar la imagen; selecciona el entorno GitHub `staging`, descarga esa misma imagen por SHA, la levanta con Compose y ejecuta un smoke test HTTP.
- `deploy-aks`: descarga el artifact de cobertura, mide el tiempo del job, despliega en Azure Kubernetes Service, instala Prometheus/Grafana y Pushgateway, y publica métricas de CI/CD después del smoke test.
- `alert`: abre un issue automático en GitHub si falla un job previo en un push.

Los jobs `build-scan-push` y `deploy` solo corren en push a `main`; los jobs `test` y `security` corren para todos los pushes y para pull requests dirigidos a `main`.

## Relación con los 10 pasos del encargo

| Paso | Implementación |
|---|---|
| 01. Dockerfile | [Dockerfile](Dockerfile): build multistage, `node:26-alpine3.24`, `USER 1000:1000`, `EXPOSE` y `HEALTHCHECK`. [.dockerignore](.dockerignore) excluye archivos innecesarios del contexto de construcción. |
| 02. Compose | [compose.yaml](compose.yaml) ejecuta `app`, `nginx` y el servicio de prueba por perfil. |
| 03. Variables | `.env` local basado en [.env.example](.env.example); `.env` está excluido en [.gitignore](.gitignore). |
| 04. Healthchecks | Healthchecks HTTP para `app` y `nginx` en [compose.yaml](compose.yaml). |
| 05. Orden | NGINX usa `depends_on` con `condition: service_healthy` para `app`. |
| 06. Documentación | Este README documenta ejecución, pipeline, calidad y trazabilidad. |
| 07. Volúmenes | NGINX monta [nginx.conf](nginx.conf) como solo lectura; las pruebas montan `./reports` al host. |
| 08. Tests | [test/basic.test.js](test/basic.test.js) cubre `/health`, `/` y 404 con `node:test`. |
| 09. Automatización | `npm test`, servicio Compose `tests` bajo perfil `test` y workflow GitHub Actions. |
| 10. Reporte | [scripts/generate-report.js](scripts/generate-report.js) genera `reports/test-report.html`; Actions lo publica como artefacto. |

El contenedor `tests` es un proceso de ejecución única, no un servidor HTTP. Los healthchecks HTTP aplican a los servicios de larga ejecución (`app` y `nginx`).

## Indicadores de la Evaluación Parcial N°3

La implementación EP3 se organiza alrededor de los indicadores `IE1`–`IE6`:

- **IE1 — Instrumentación:** `/metrics`, contadores, histograma y `X-Request-ID` en [`src/index.js`](src/index.js), con casos en [`test/basic.test.js`](test/basic.test.js).
- **IE2 — Despliegue seguro en Kubernetes:** réplicas, probes, recursos, usuario no root y etiqueta de imagen por SHA en [`k8s/deployment.yaml`](k8s/deployment.yaml), HPA/PDB en [`k8s/autoscaling.yaml`](k8s/autoscaling.yaml), política de red en [`k8s/network-policy.yaml`](k8s/network-policy.yaml) y guía en [`docs/kubernetes-aks.md`](docs/kubernetes-aks.md).
- **IE3 — Dashboard y señales operacionales:** métricas de servicio/AKS y CI/CD en [`k8s/grafana-dashboard.yaml`](k8s/grafana-dashboard.yaml), descubrimiento en [`k8s/servicemonitor.yaml`](k8s/servicemonitor.yaml) y alertas en [`k8s/prometheus-rules.yaml`](k8s/prometheus-rules.yaml); instalación y Pushgateway en [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml).
- **IE4 — Documentación de observabilidad:** arquitectura, decisiones, runbook y seguimiento por `request_id` en [`docs/observabilidad-ep3.md`](docs/observabilidad-ep3.md).
- **IE5 — Auditoría de cumplimiento:** controles ejecutables de manifiesto, Trivy, Snyk y cobertura en [`scripts/validate-compliance.js`](scripts/validate-compliance.js), usados por el job `security` de [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml).
- **IE6 — Falla crítica demostrable:** pasos reproducibles en [`scripts/demo-falla/README.md`](scripts/demo-falla/README.md) y evidencia esperada con espacios para capturas en [`docs/evidence.md`](docs/evidence.md); la rama `demo/falla-critica` se mantiene separada y sin fusionar.

## Política de calidad y seguridad

- Al menos 80% de cobertura de líneas; pruebas fallidas o cobertura insuficiente fallan `npm test` y el job `test`.
- Snyk aplica el umbral `high` a dependencias y análisis de código.
- SonarQube Cloud analiza calidad, mantenibilidad y seguridad estática según `sonar-project.properties`.
- El análisis Sonar importa `coverage/lcov.info` y espera el resultado del Quality Gate antes de dar por exitoso el job `security`.
- Trivy usa `HIGH,CRITICAL` y `exit-code: 1` para filesystem e imagen.
- Los jobs de build y despliegue dependen del job de seguridad exitoso.
- La imagen de runtime contiene solo las dependencias de ejecución declaradas, incluido `prom-client`, y corre como usuario no root.
- La etapa runtime elimina npm y npx, que no son necesarios para ejecutar el servicio; npm permanece disponible en la etapa de pruebas.
- Compose limita memoria/CPU, elimina capabilities y activa `no-new-privileges`; los servicios de aplicación y NGINX usan filesystem de solo lectura.

## Trazabilidad

El SHA corto identifica la imagen publicada en GHCR. La imagen incluye los labels OCI `org.opencontainers.image.revision` y `org.opencontainers.image.source`. El job de despliegue descarga esa imagen por la misma etiqueta y registra el despliegue en el Environment `staging`. El reporte de pruebas queda asociado a la ejecución de Actions como artefacto.

Los controles de seguridad y cadena de suministro están documentados en
[docs/security.md](docs/security.md).

La estrategia de ramas, convenciones de commits, Pull Requests, SemVer y rollback
está documentada en [docs/branching.md](docs/branching.md).

### Despliegue Kubernetes en AKS

La fase Kubernetes incorpora manifiestos en [`k8s/`](k8s/) para desplegar
tres réplicas en Azure Kubernetes Service, con probes HTTP, límites de
recursos, ejecución no root, HPA, PDB y NetworkPolicy. Istio inyecta sidecars
en `devops-staging`; el gateway es la única entrada pública de la aplicación y
el Service de `micro-demo` permanece interno.
El workflow ejecuta el job `deploy-aks` cuando la variable de repositorio
`AKS_ENABLED` vale `true`. La configuración de Azure, OIDC, GHCR y el smoke
test está documentada en [`docs/kubernetes-aks.md`](docs/kubernetes-aks.md).
La instalación de Istio, el enrutamiento HTTP y la verificación de mTLS entre
proxies también están descritos en esa guía.

### Observabilidad en AKS

La fase de observabilidad instala `kube-prometheus-stack` y configura:

- Prometheus para recopilar `/metrics` mediante [`k8s/servicemonitor.yaml`](k8s/servicemonitor.yaml).
- Grafana con un LoadBalancer público y el dashboard incluido en [`k8s/grafana-dashboard.yaml`](k8s/grafana-dashboard.yaml).
- Alertas para indisponibilidad, tasa alta de errores y latencia p95 en [`k8s/prometheus-rules.yaml`](k8s/prometheus-rules.yaml).
- Pushgateway (`pushgateway-prometheus-pushgateway`) para publicar cobertura, duración,
  timestamp y resultado de `deploy-aks`. Su ServiceMonitor queda con `honorLabels: true`
  para conservar `job="ci_cd_micro_demo"`.

La arquitectura, los paneles, las consultas PromQL y el procedimiento de respuesta están
documentados en [`docs/observabilidad-ep3.md`](docs/observabilidad-ep3.md).

## Ejecución local

Requiere Node.js 24 o superior para ejecutar el proyecto directamente y Docker con Docker Compose para ejecutar el stack contenedorizado.

```bash
# Instalar las dependencias declaradas en package-lock.json
npm ci

# Ejecutar el servicio directamente en http://localhost:3000
npm start

# Ejecutar pruebas, validar cobertura mínima y generar el reporte HTML
npm test

# Generar solamente el reporte HTML de pruebas
npm run test:report

# Configurar variables para Docker Compose
cp .env.example .env

# Construir la imagen
docker build -t devops-007d-ols:latest .

# Levantar la aplicación y NGINX; el escalamiento se indica explícitamente
docker compose up -d --build --scale app="${APP_REPLICAS:-3}"

# Smoke test local a través de NGINX
curl --fail http://localhost:8080/health

# Ejecutar pruebas dentro del contenedor y escribir el reporte en ./reports
docker compose --profile test run --rm tests
```

El servicio directo utiliza `PORT=3000` por defecto. En Docker Compose, NGINX publica el puerto definido por `NGINX_PORT` (por defecto, `8080`) y reenvía las solicitudes al servicio `app`.

En Linux, configura `TEST_UID` y `TEST_GID` en `.env` con los resultados de `id -u` e `id -g` si el proceso de pruebas no tiene permiso para escribir en `./reports`.

### Variables de entorno

Las variables se pueden definir en `.env` a partir de [.env.example](.env.example):

| Variable | Descripción | Valor predeterminado |
|---|---|---|
| `PORT` | Puerto interno al ejecutar Node.js directamente; Compose mantiene el puerto interno fijo en `3000` | `3000` |
| `NODE_ENV` | Entorno de ejecución | `production` |
| `IMAGE_NAME` | Nombre de la imagen Docker de la aplicación | `devops-007d-ols` |
| `IMAGE_TAG` | Etiqueta de la imagen Docker | `latest` |
| `NGINX_PORT` | Puerto publicado por NGINX | `8080` |
| `APP_REPLICAS` | Cantidad configurada de réplicas de `app` | `3` |
| `TEST_UID` | UID usado por el contenedor de pruebas | `1000` |
| `TEST_GID` | GID usado por el contenedor de pruebas | `1000` |

Los scripts disponibles en [package.json](package.json) son:

| Comando | Propósito |
|---|---|
| `npm start` | Inicia el servicio HTTP en el puerto configurado por `PORT`. |
| `npm test` | Ejecuta las pruebas, valida el 80% mínimo de cobertura y genera el reporte HTML. |
| `npm run test:report` | Ejecuta las pruebas y genera `reports/test-report.html` sin aplicar el umbral de cobertura. |
| `npm run test:acceptance` | Ejecuta la suite de aceptación HTTP contra `BASE_URL` (valor predeterminado `http://localhost:3000`). |

## Preparación de GitHub y staging simulado

Antes de ejecutar el pipeline en GitHub:

1. Configurar los secrets de repositorio `SNYK_TOKEN` (Snyk), `SONAR_TOKEN` (SonarQube Cloud) y `DOCKERHUB_TOKEN` junto con la variable `DOCKERHUB_USERNAME` (Docker Hub). Los jobs `security` y `build-scan-push` fallan explícitamente si faltan; no omiten los controles.
2. Crear el GitHub Environment `staging`. El job `deploy` lo usa para identificar el destino de entrega.
3. Dar acceso de lectura y escritura a GitHub Actions para publicar paquetes en GHCR. El workflow usa `GITHUB_TOKEN`; no requiere un token personal para publicar.
4. Habilitar Dependabot alerts y security updates en la configuración del repositorio. Las actualizaciones semanales están declaradas en [.github/dependabot.yml](.github/dependabot.yml).
5. Proteger `main` y exigir Pull Request con los checks `test` y `security` (que se ejecutan en cada PR hacia `main`) antes de aceptar cambios. `build-scan-push`, `deploy` y `deploy-aks` se ejecutan tras el merge en `push` a `main`.
6. Integrar los cambios en `main`. Solo un `push` a esa rama publica la imagen y ejecuta el despliegue simulado.

El job `deploy` levanta Docker Compose y verifica `/health` en el runner de GitHub Actions. Es un entorno cloud simulado y temporal: no es un servicio de staging persistente después de que termina el job. El SHA corto del commit identifica la imagen en GHCR y se reutiliza en el despliegue; los labels OCI guardan el SHA completo y el origen del repositorio.

## Checklist y evidencias para la presentación

Las verificaciones de infraestructura y las acciones que requieren intervención individual
están en [`docs/checklist-presentacion.md`](docs/checklist-presentacion.md). El registro de
evidencias EP3 está en [`docs/evidence.md`](docs/evidence.md).

## Uso de herramientas de apoyo

Se utilizó GitHub Copilot como herramienta de apoyo para confirmar errores, colaborar
en la documentación y asistir en tareas repetitivas. No se utilizó como desarrollador
principal del proyecto. Los integrantes revisaron y validaron los resultados.
Cita de la herramienta según la guía institucional:
[CITA DE IA: completar según https://bibliotecas.duoc.cl/ia].

## Reflexiones individuales

### Reflexión EP3 de Angel

En este proyecto me encargué de la capa de calidad y de las señales operacionales: la cobertura de pruebas, su integración con SonarQube Cloud, el dashboard de Grafana, el script de validación de cumplimiento y la demostración de falla crítica con una dependencia vulnerable. Antes entendía la cobertura como un porcentaje que simplemente había que superar. Al publicarla como artefacto, importarla en Sonar y enviarla después a Pushgateway para verla en Grafana, comprendí que es una señal que atraviesa varias herramientas y que cada eslabón puede romperse sin que el anterior lo note.

Lo que más me costó fue lograr que Sonar importara la cobertura. El análisis automático de la plataforma chocaba con el análisis que enviaba el pipeline, las rutas `SF:` del reporte LCOV no coincidían con las del runner y los Quality Gates no se consultan en ramas secundarias. Lo resolví desactivando el análisis automático, normalizando las rutas en `run-tests.js` y limitando el escaneo a `main` y a los pull requests (commits `153769a`, `4f4a268` y `944771a`). El run #86 muestra el resultado: el LCOV se importó y el Quality Gate quedó en `PASSED`. Con la demo de `lodash@4.17.15` vi además el efecto contrario: el job `security` falló por cinco hallazgos HIGH de Snyk, bloqueó los jobs siguientes y generó un issue automático.

Si repitiera el proyecto, configuraría Sonar desde el principio con el análisis automático desactivado y exigiría la cobertura mínima desde el primer pull request. También reconozco que mis controles revisan el contenido de los manifiestos, pero todavía no los he probado contra un entorno real, y que faltan las capturas y la protección de `main`, que siguen como pasos manuales. Esa es la parte que Israel sí pudo llevar a un clúster, y es la que me gustaría validar junto a él.

### Reflexión EP3 de Israel

Mi contribución se centró en la plataforma donde corre el servicio: el despliegue en AKS, la observabilidad con Prometheus y Grafana, los manifiestos de alta disponibilidad (HPA, PDB y NetworkPolicy), el ingreso mediante Istio, los controles de cadena de suministro (SBOM, firma con Cosign y escaneo de secretos) y el versionado con tags SemVer. De todo eso, lo que mejor aprendí fue Kubernetes y su relación con la seguridad. Un caso claro fue el usuario del contenedor: con `runAsNonRoot` el kubelet no puede verificar un nombre como `node`, así que AKS rechazaba el pod hasta que lo cambié a `1000:1000` (PR #55). También decidí que el servicio fuera `ClusterIP` y que el gateway de Istio fuera la única entrada pública, para reducir la superficie expuesta.

La mayor dificultad apareció con Istio. En el run #112, `istiod` quedó en `Pending` y el despliegue se cortó. Lo fui resolviendo paso a paso: primero los conflictos de webhooks (PR #88), luego el reconocimiento de los sidecars nativos (#91) y finalmente los identificadores de petición de Envoy en las pruebas de aceptación (#93 y #95). En el run #135 el primer intento falló al firmar con Cosign porque no obtuvo credenciales OIDC de Fulcio, y el reintento pasó sin cambiar nada. Eso me enseñó a distinguir una falla transitoria de una de configuración antes de tocar el código.

Me llevo de este proyecto la costumbre de dejar documentado qué se verificó y qué no: `docs/evidence.md` reconoce que el run #135 no comprueba el escalado del HPA bajo carga, el mTLS con `istioctl`, las métricas reales de cada panel ni la protección de ramas. En otro proyecto probaría esos puntos con evidencia y no solo con configuración. Además, apoyarme en los controles de cumplimiento y de cobertura que construyó Angel me mostró que la plataforma es más confiable cuando las señales de calidad que la alimentan también lo son.



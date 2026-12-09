# Seguridad y cadena de suministro

## Controles bloqueantes

El pipeline de `security` ejecuta controles antes de permitir la construcción:

| Control | Herramienta | Criterio |
|---|---|---|
| Secretos en el repositorio | Gitleaks | El trabajo falla si encuentra secretos |
| Secretos en el filesystem | Trivy secret | El trabajo falla si encuentra secretos |
| Dependencias npm | Snyk y `npm audit` | `HIGH/CRITICAL` bloquean |
| Código | Snyk Code | Severidad `high` bloquea |
| Calidad estática | SonarQube Cloud | Quality Gate bloquea |
| Imagen base y paquetes | Trivy | `HIGH/CRITICAL` bloquean |

## Gestión de credenciales

No almacenar claves en archivos del repositorio, manifiestos o workflows.
Usar:

- Secrets de GitHub Actions para Snyk, Docker Hub, Azure y Sonar.
- Variables de repositorio únicamente para valores no sensibles.
- Permisos mínimos por job.
- GitHub OIDC para Azure y Cosign.

Los secretos existentes deben rotarse periódicamente. Un secreto expuesto debe
tratarse como comprometido: revocarlo, reemplazarlo y limpiar el historial si
corresponde.

## SBOM

El build genera un SBOM SPDX JSON mediante Syft. El artifact
`micro-demo-sbom` debe conservarse con la ejecución de GitHub Actions y revisarse
antes de aprobar releases.

El SBOM permite:

- Enumerar paquetes incluidos.
- Relacionar vulnerabilidades con componentes concretos.
- Auditar la procedencia de dependencias.
- Investigar una vulnerabilidad publicada después del despliegue.

## Firma de imagen

Cosign firma la imagen publicada en GHCR utilizando identidad keyless de
GitHub Actions. La firma usa OIDC y no requiere una clave privada persistente
del equipo.

Verificar la firma desde un runner autenticado:

```bash
cosign verify \
  --certificate-identity-regexp='https://github.com/<owner>/<repository>' \
  --certificate-oidc-issuer='https://token.actions.githubusercontent.com' \
  ghcr.io/<owner>/<repository>:<sha-corto>
```

La identidad exacta debe coincidir con el workflow ejecutado. Cualquier diferencia
en repositorio, rama o workflow requiere investigar antes de aceptar la imagen.

## Escaneo local recomendado

```bash
gitleaks detect --source . --no-banner
npm audit --package-lock-only --audit-level=high
trivy fs --scanners vuln,secret --severity HIGH,CRITICAL --exit-code 1 .
docker build -t devops-007d-ols:local .
trivy image --severity HIGH,CRITICAL --exit-code 1 devops-007d-ols:local
```

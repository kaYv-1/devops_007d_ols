# Estrategia de ramas y trazabilidad

## Modelo adoptado

El proyecto utiliza un modelo inspirado en **GitHub Flow**, con una rama de
integración adicional durante el desarrollo académico:

| Rama | Propósito | Integración permitida |
|---|---|---|
| `main` | Contiene la versión presentable y desplegable | Pull Request revisado y checks exitosos |
| `develop` | Integra cambios antes de preparar una entrega | Push o Pull Request con tests y seguridad |
| `feature/<tema>` | Implementa una capacidad nueva | `develop` mediante Pull Request |
| `fix/<tema>` | Corrige un defecto no crítico | `develop` mediante Pull Request |
| `hotfix/<tema>` | Corrige un incidente crítico | `main` mediante Pull Request y luego a `develop` |
| `docs/<tema>` | Cambia exclusivamente documentación | Rama base correspondiente mediante Pull Request |
| `demo/<tema>` | Evidencia controlada de una falla o condición excepcional | No debe fusionarse a `main` |

`main` es la fuente de producción. `develop` es la rama de integración y no
debe reemplazar a `main` como destino final de releases.

## Comparación de enfoques

- **Git Flow:** aporta ramas adicionales y releases explícitos, pero resulta
  excesivo para este microservicio.
- **Trunk-based:** simplifica la integración, pero dificulta demostrar varias
  fases académicas separadas.
- **GitHub Flow:** mantiene pocas ramas y exige revisión mediante Pull Requests,
  por lo que es adecuado para un equipo pequeño que despliega desde `main`.

## Convención de commits

Los commits deben seguir el formato:

```text
<tipo>(<alcance>): <descripción en presente>
```

Tipos admitidos:

- `feat`: nueva funcionalidad.
- `fix`: corrección de código o configuración.
- `docs`: documentación.
- `test`: pruebas.
- `ci`: automatización.
- `security`: controles o dependencias de seguridad.
- `chore`: mantenimiento sin cambio funcional.
- `demo`: evidencia deliberadamente vulnerable o riesgosa.

Ejemplos:

```bash
git commit -m "feat(k8s): agregar autoscaling horizontal"
git commit -m "fix(compose): mantener puerto interno en 3000"
git commit -m "docs(branching): documentar estrategia Git"
```

## Flujo de una característica

```bash
git switch develop
git pull --ff-only
git switch -c feature/nueva-funcionalidad
# implementar y confirmar cambios
git push -u origin feature/nueva-funcionalidad
```

Crear el Pull Request hacia `develop`, comprobar `test`, `security` y la revisión
de un integrante, y eliminar la rama temporal después del merge.

Para integrar una entrega a producción:

```bash
git switch main
git pull --ff-only
git switch develop
git merge --no-ff main
```

La entrega final debe usar un Pull Request de `develop` hacia `main`, no un push
directo.

## Flujo de un hotfix

```bash
git switch main
git pull --ff-only
git switch -c hotfix/descripcion
# aplicar la corrección mínima
git push -u origin hotfix/descripcion
```

Crear un Pull Request hacia `main`, exigir los checks obligatorios y una revisión.
Después del merge, integrar el mismo cambio a `develop` mediante otro Pull Request.

## Versionado y releases

Usar [SemVer](https://semver.org/) para las entregas:

- `MAJOR`: cambio incompatible.
- `MINOR`: nueva funcionalidad compatible.
- `PATCH`: corrección compatible.

Cada release debe llevar una etiqueta anotada:

```bash
git tag -a v1.0.0 -m "Release v1.0.0"
git push origin v1.0.0
```

El push de un tag `v*` ejecuta tests, seguridad y validación estricta de SemVer.
Solo los tags válidos publican la imagen escaneada con ambos tags: SHA del commit
y versión SemVer, en GHCR y Docker Hub. Como Docker no admite `+` en los tags,
el separador de metadata se representa como `_` en el tag de imagen; la versión
original exacta queda en la etiqueta OCI `org.opencontainers.image.version`.
Los tags de release no despliegan a staging ni a AKS.

Una imagen publicada debe conservar su relación con el commit mediante SHA:

```text
ghcr.io/<owner>/<repository>:<sha-corto>
docker.io/<usuario>/<repository>:<sha-corto>
```

Las etiquetas `latest` y `main` pueden ser convenientes, pero no sustituyen la
etiqueta inmutable basada en el SHA.

## Pull Requests

Cada Pull Request debe incluir:

- Objetivo y alcance.
- Cambios realizados.
- Evidencia de tests y cobertura.
- Controles de seguridad ejecutados.
- Impacto en despliegue y rollback.
- Variables o secretos necesarios.
- Capturas o enlaces a evidencia externa cuando corresponda.

Una rama no debe fusionarse si hay conflicto, un check requerido fallido o
insuficiencia de revisión.

## Rollback

En Compose o staging:

```bash
docker compose pull app
docker compose up -d --no-build --scale app=3
```

En Kubernetes:

```bash
kubectl rollout undo deployment/micro-demo -n devops-staging
kubectl rollout status deployment/micro-demo -n devops-staging --timeout=180s
kubectl rollout history deployment/micro-demo -n devops-staging
```

El rollback siempre debe verificarse con `/health`, el smoke test y Prometheus.
No se considera terminado hasta que las réplicas estén disponibles y el endpoint
responda correctamente.

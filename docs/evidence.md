# Evidencia de ejecución y trazabilidad

## Evidencia principal

- Pull request de observabilidad y AKS: [#40](https://github.com/kaYv-1/devops_007d_ols/pull/40).
- Corrección de vulnerabilidades Trivy: [#44](https://github.com/kaYv-1/devops_007d_ols/pull/44).
- Corrección de runtime y OIDC: [#47](https://github.com/kaYv-1/devops_007d_ols/pull/47).
- Diagnóstico de rollout AKS: [#52](https://github.com/kaYv-1/devops_007d_ols/pull/52).
- Usuario numérico para AKS: [#55](https://github.com/kaYv-1/devops_007d_ols/pull/55).
- Prometheus y Grafana: [#58](https://github.com/kaYv-1/devops_007d_ols/pull/58).
- Workflow final exitoso: [CI/CD #77](https://github.com/kaYv-1/devops_007d_ols/actions/runs/45340834505).
- Commit final de observabilidad: `ee7e8d8047cf39b61a2696c520f867b870d4310e`.

## Resultado actual de CI/CD y AKS

El run [CI/CD #135](https://github.com/kaYv-1/devops_007d_ols/actions/runs/48861289462),
del commit `6cde35f` en `main`, terminó con `success` en el intento 2. El primer
intento falló al obtener credenciales OIDC de Fulcio durante la firma keyless;
se reintentó sin cambiar la configuración. En el intento exitoso pasaron
`test`, `security`, `build-scan-push` (incluida la firma), `deploy` y `deploy-aks`.

En AKS se instalaron Istio, Prometheus/Grafana y Pushgateway; se aplicaron los
manifiestos de la aplicación, HPA, PDB, NetworkPolicy y routing de Istio. El
workflow confirmó el rollout, `micro-demo` como `ClusterIP`, la presencia de
`istio-proxy`, el endpoint externo del gateway, `/health` y todas las pruebas de
aceptación. La publicación de métricas de CI/CD en Pushgateway también finalizó
correctamente.

El run #135 no verifica las métricas reales de cada panel de Grafana, el
escalado efectivo del HPA bajo carga, la aplicación de NetworkPolicy por el
dataplane, un handshake mTLS mediante `istioctl`, la protección de ramas de
GitHub ni la integración con CloudWatch. Esos puntos siguen requiriendo
comprobación/evidencia manual o permisos externos. El issue automático
[#97](https://github.com/kaYv-1/devops_007d_ols/issues/97), generado por el
primer intento fallido, se cerró tras confirmar el éxito del reintento.

## Ejecuciones recientes

El run [CI/CD #112](https://github.com/kaYv-1/devops_007d_ols/actions/runs/48621676526),
del commit `308581b` en `main`, terminó con `failure`. Pasaron `test`, `security`,
`build-scan-push` y el despliegue Compose con aceptación. El repositorio Helm
actualizado respondió correctamente y `istio-base` se instaló, pero el Deployment
`istiod` permaneció `Pending` hasta agotar el timeout (`Available: 0/1`). El
diagnóstico mostró el pod sin nodo asignado; los logs disponibles no identifican
la causa concreta del scheduling. Por este fallo no se completó el despliegue
AKS ni se instalaron el gateway, Prometheus/Grafana o Pushgateway en esta
ejecución. La publicación de métricas quedó omitida porque Pushgateway no llegó
a instalarse. Se requiere diagnóstico de eventos/capacidad del clúster por una
persona con acceso a AKS.

El tag anotado `v1.0.0` apunta al mismo commit `308581b`. El run
[CI/CD #113](https://github.com/kaYv-1/devops_007d_ols/actions/runs/48633609885)
terminó con `success`: validación SemVer, tests, seguridad, build y publicación
de imágenes versionadas en GHCR y Docker Hub pasaron. También se generó el SBOM
y se firmó la imagen con Cosign. Los jobs `deploy` y `deploy-aks` quedaron
`skipped` por diseño para tags de release; esta ejecución no valida un despliegue.

Los fallos de despliegue documentados en el run #112 son históricos y quedaron
superados por los cambios integrados en los PR #88, #91, #93 y #95, y por los
resultados completos de los runs #132 y #135.

## Evidencia histórica de CI/CD #77

El workflow final verificó:

1. 11 pruebas locales exitosas.
2. Cobertura de líneas mínima superior al 80 %.
3. Análisis Snyk de dependencias y código.
4. Trivy `HIGH,CRITICAL` sobre filesystem e imagen con bloqueo activo.
5. SonarQube Cloud.
6. Publicación de la imagen en GHCR.
7. Despliegue Compose.
8. Autenticación Azure mediante OIDC.
9. Rollout de Kubernetes.
10. Smoke test `/health`.
11. Instalación de Prometheus y Grafana.

## Validación del chart Pushgateway para EP3

Validación estática realizada el 2026-11-24 con Helm 4.3.2 y el chart
`prometheus-community/prometheus-pushgateway` versión 3.11.2:

```bash
helm template pushgateway prometheus-community/prometheus-pushgateway \
  --version 3.11.2 --namespace monitoring \
  --set serviceMonitor.enabled=true \
  --set serviceMonitor.namespace=monitoring \
  --set serviceMonitor.additionalLabels.release=kube-prometheus-stack \
  --set serviceMonitor.honorLabels=true
```

Resultado del render: Service `pushgateway-prometheus-pushgateway` y
ServiceMonitor del mismo nombre, label `release=kube-prometheus-stack` y
`honorLabels=true`. El workflow repite estas comprobaciones contra el clúster
en tiempo de despliegue. Esta validación no instala recursos en AKS ni
comprueba un clúster real; el encendido y `AKS_ENABLED=true` son pasos manuales
del equipo descritos en [`checklist-presentacion.md`](checklist-presentacion.md).

## Validación local de cambios EP3

Ejecutada el 2026-11-24, hora local `-03:00`, desde la rama
`feature/ep3-observability`:

| Comando | Resultado | Salida generada |
|---|---|---|
| `npm.cmd test` | 12/12 pruebas; cobertura de líneas 88.00% (mínimo 80%). | `reports/coverage.txt` contiene `88.00`; `coverage/lcov.info` contiene registros LCOV; `reports/test-report.html`. |
| `npm.cmd audit` | 0 vulnerabilidades en la rama de trabajo. | Salida de auditoría en terminal. |
| `node scripts/validate-compliance.js` | 8/8 controles PASS. | Tabla impresa en terminal. |
| `actionlint .github/workflows/ci-cd.yml` | Exit code 0; workflow sin diagnósticos. | Validación en terminal. |

## Ejecución real del workflow de GitHub

El 2026-11-24, el push del commit `93ea027` en
[`feature/ep3-observability`](https://github.com/kaYv-1/devops_007d_ols/actions/runs/45428622007)
terminó con conclusión `success`: `test` y `security` pasaron; el artifact
`coverage` se publicó. `build-scan-push`, `deploy` y `deploy-aks` quedaron
`skipped` por sus condiciones de ejecución en `main` y la variable
`AKS_ENABLED`; este run no verifica el despliegue en AKS.

En el commit `153769a`, el run
[#86](https://github.com/kaYv-1/devops_007d_ols/actions/runs/45431670789)
también terminó con `test` y `security` exitosos. El job `security` descargó
el artifact `coverage`, validó `coverage/lcov.info` y SonarQube Cloud registró
en su log `Analysing [.../coverage/lcov.info]` y
`QUALITY GATE STATUS: PASSED`. Así queda verificada la importación de cobertura
y la espera efectiva del Quality Gate. Los jobs de publicación y despliegue
siguen omitidos en esta rama, por lo que este run no acredita AKS.

El push del commit `b985348` en
[`demo/falla-critica`](https://github.com/kaYv-1/devops_007d_ols/actions/runs/45428621730)
terminó con conclusión `failure`: `test` pasó; `security` falló en el análisis
de dependencias Snyk por 5 hallazgos HIGH en `lodash@4.17.15`; los trabajos
`build-scan-push`, `deploy` y `deploy-aks` quedaron `skipped` por sus condiciones
de rama `main`/`AKS_ENABLED`. El job `alert` terminó correctamente y abrió el
issue [#61](https://github.com/kaYv-1/devops_007d_ols/issues/61). El check local
Trivy documentado abajo también terminó con exit code 1. No se abrió PR para la
demo, por lo que la comprobación de checks de PR y el bloqueo por protección de
`main` siguen pendientes.

## Comandos de evidencia

```bash
npm test
node scripts/validate-compliance.js

kubectl get deployments,pods,service -n devops-staging
kubectl rollout status deployment/micro-demo -n devops-staging
kubectl get service micro-demo -n devops-staging
kubectl get service -n monitoring
kubectl get servicemonitor,prometheusrule -A
```

## Capturas necesarias para la entrega

Conservar capturas de:

- ejecución verde de CI/CD #77;
- resultado del smoke test de AKS;
- dashboard de Grafana;
- consultas a Prometheus;
- alertas o panel de reglas;
- configuración de protección de la rama `main`;
- checks obligatorios de GitHub;
- lista de secrets configurados sin mostrar los valores;
- historial de Pull Requests fusionados.

## Demostración IE6

La rama `demo/falla-critica` agrega `lodash@4.17.15` como dependencia directa,
sin utilizarla en el microservicio. El flujo esperado es crear un PR hacia `main`,
dejar que Snyk y/o Trivy detecten la vulnerabilidad HIGH, y comprobar que el check
`security` fallido impide la fusión cuando la protección manual de `main` está activa.
El push fallido a la rama activa el job `alert`, que crea un issue; el job de alerta
se ejecuta para `push`, no para el evento `pull_request`. Los jobs de publicación y
despliegue permanecen bloqueados por la dependencia `needs: security` y/o por sus
condiciones de ejecución sobre `main`.

No se fusiona el PR de demostración ni se reutiliza la dependencia en el servicio.
Tomar las capturas personalmente, evitando mostrar secrets o tokens:

1. **PR de demostración con checks rojos:** [CAPTURA 1]
2. **Job `security` fallido y hallazgo HIGH de Snyk o Trivy:** [CAPTURA 2]
3. **Fusión bloqueada por protección de `main`:** [CAPTURA 3]
4. **Issue automático creado por el fallo del push:** [CAPTURA 4]

### Verificación local de la rama de demostración

Ejecutada el 2026-11-24 sobre el commit `b985348` de `demo/falla-critica`:

| Comando | Resultado real |
|---|---|
| `trivy fs --scanners vuln --severity HIGH,CRITICAL --exit-code 1 .` | Exit code 1; `package-lock.json`: 4 HIGH, 0 CRITICAL. Hallazgos `CVE-2020-8203`, `CVE-2021-23337`, `CVE-2026-4800` y `NSWG-ECO-516`. |
| `npm.cmd audit` | Exit code 1; 1 vulnerabilidad HIGH para `lodash <=4.17.23`. |
| `npm.cmd test` | 11/11 pruebas; cobertura de líneas 88.14%. |

El run remoto confirma el fallo del job `security` por Snyk; la acción Trivy no
se ejecutó en ese run porque el paso anterior ya había fallado. La prueba local
Trivy encontró los hallazgos y finalizó con exit code 1. El equipo debe completar
las capturas de PR y protección de `main` cuando realice esa demostración.

## Reflexiones individuales

Las reflexiones individuales deben ser redactadas por los estudiantes, basadas
en su propio trabajo. No deben incluir secretos, tokens ni datos sensibles.

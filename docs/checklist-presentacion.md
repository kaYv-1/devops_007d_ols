# Checklist de presentación EP3

## Verificaciones antes de exponer

- [x] Estrategia de ramas documentada en `docs/branching.md`.
- [x] Modelo de commits y plantilla de Pull Request disponibles.
- [x] Rama `hotfix/*` y flujo de corrección demostrados mediante el PR [#85](https://github.com/kaYv-1/devops_007d_ols/pull/85).
- [x] Tag `v1.0.0` creado; CI valida SemVer y publica imágenes con tags SHA y SemVer en GHCR y Docker Hub.
- [x] Variables `DOCKERHUB_USERNAME` y `DOCKERHUB_REPOSITORY` configuradas.
- [x] Secret `DOCKERHUB_TOKEN` creado y funcionando.
- [x] Secret `GHCR_PULL_TOKEN` configurado; el job `deploy-aks` lo validó y autenticó en el run #135.
- [x] Una ejecución verde publica la imagen tanto en GHCR como en Docker Hub.
- [x] Las pruebas de aceptación pasan en Compose y AKS en el run [#135](https://github.com/kaYv-1/devops_007d_ols/actions/runs/48861289462).
- [x] Gitleaks y Trivy secret finalizan sin secretos encontrados.
- [x] `npm audit --package-lock-only --audit-level=high` finaliza sin vulnerabilidades HIGH/CRITICAL.
- [x] El artifact `micro-demo-sbom` contiene el SBOM SPDX.
- [x] Cosign publica una firma keyless asociada a la ejecución de GitHub Actions.
- [x] El run #135 aplicó los manifiestos HPA, PDB y NetworkPolicy en `devops-staging`.
- [x] `istiod` y `istio-ingressgateway` estuvieron disponibles durante el run #135.
- [x] El run #135 verificó que los pods incluyeran `istio-proxy` y que `micro-demo` fuera `ClusterIP`.
- [x] El gateway atendió `/health` en el run #135; el Service de la aplicación se mantiene interno.
- [x] `Gateway`, `VirtualService` y `DestinationRule` se aplicaron en el run #135; el `DestinationRule` declara `ISTIO_MUTUAL`.
- [ ] Verificar con carga que el HPA recibe métricas CPU y mantiene al menos tres réplicas.
- [ ] Verificar el handshake mTLS en ejecución con `istioctl authn tls-check`.
- [ ] Verificar que el dataplane de AKS aplica efectivamente la NetworkPolicy; el run #135 confirma que el objeto se aplicó, no su enforcement.
- [ ] Métricas y logs visibles en CloudWatch `sa-east-1`, con identidad federada y sin claves AWS estáticas (pendiente de cuenta/permisos AWS).
- [x] El job `deploy-aks` obtuvo contexto de AKS mediante OIDC y ejecutó el run #135.
- [x] La variable `AKS_ENABLED=true` está activa; el job `deploy-aks` se ejecutó en el run #135.
- [x] El último workflow de `main` está verde y `deploy-aks` corrió en el run [#135](https://github.com/kaYv-1/devops_007d_ols/actions/runs/48861289462).
- [ ] URL de Grafana y credenciales de acceso disponibles para el equipo por un canal seguro; no copiarlas a capturas ni al repositorio.
- [x] Dashboard Micro Demo de diez paneles desplegado; `test/basic.test.js` valida su estructura.
- [ ] Confirmar en Grafana que los diez paneles muestran datos reales.
- [x] El run #135 publicó métricas en Pushgateway usando `job="ci_cd_micro_demo"`.
- [x] La rama de demostración vulnerable permanece sin fusionar en el PR abierto [#84](https://github.com/kaYv-1/devops_007d_ols/pull/84).
- [ ] Protección de `main` activa y checks obligatorios verificados en GitHub.
- [ ] Capturas de pipeline, dashboard, alertas, demo de falla y protección de rama tomadas por el equipo, sin secretos visibles.
- [ ] Reflexiones individuales redactadas por cada integrante sin IA.
- [ ] Después de la presentación y la nota, apagar o eliminar el clúster AKS y los recursos de observabilidad que generen costos.

## Pasos manuales fuera del alcance de la automatización

1. **Activar protección de rama:** GitHub → Settings → Branches (o Rulesets) → exigir
   Pull Request y status checks obligatorios que se ejecuten en PR, como `test` y `security`, y no
   permitir bypass. Verificar los nombres reales de checks disponibles y tomar captura.
2. **Encender AKS:** iniciar el clúster en Azure y definir la variable de repositorio
   `AKS_ENABLED=true`. Revisar previamente el costo y los recursos asociados.
3. **Presentación y autoría:** tomar las capturas requeridas y escribir las reflexiones
   personales individuales. No delegar estas tareas a IA.
4. **Cierre de costos:** apagar o eliminar el clúster y los recursos temporales al
   terminar la presentación, según el procedimiento autorizado del equipo.
5. **AWS/CloudWatch:** la cuenta/laboratorio disponible no concede permisos IAM
   para configurar la federación OIDC. Se necesita una cuenta y un rol IAM
   autorizados en `sa-east-1`, o la aprobación del docente para una alternativa.
   No usar claves temporales ni estáticas como workaround.

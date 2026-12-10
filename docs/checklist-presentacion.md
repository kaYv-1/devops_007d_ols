# Checklist de presentación EP3

## Verificaciones antes de exponer

- [ ] Estrategia de ramas documentada en `docs/branching.md`.
- [ ] Modelo de commits y plantilla de Pull Request disponibles.
- [ ] Rama `hotfix/*` y flujo de corrección demostrados mediante PR.
- [x] Tag `v1.0.0` creado; CI valida SemVer y publica imágenes con tags SHA y SemVer en GHCR y Docker Hub.
- [x] Variables `DOCKERHUB_USERNAME` y `DOCKERHUB_REPOSITORY` configuradas.
- [x] Secret `DOCKERHUB_TOKEN` creado y funcionando.
- [ ] Secret `GHCR_PULL_TOKEN` configurado para que AKS pueda descargar imágenes.
- [x] Una ejecución verde publica la imagen tanto en GHCR como en Docker Hub.
- [ ] Las pruebas de aceptación pasan en el despliegue Compose y en AKS.
- [x] Gitleaks y Trivy secret finalizan sin secretos encontrados.
- [x] `npm audit --package-lock-only --audit-level=high` finaliza sin vulnerabilidades HIGH/CRITICAL.
- [x] El artifact `micro-demo-sbom` contiene el SBOM SPDX.
- [x] Cosign publica una firma keyless asociada a la ejecución de GitHub Actions.
- [ ] AKS muestra HPA, PDB y NetworkPolicy aplicados en `devops-staging`.
- [ ] AKS muestra Istio `istiod` y el gateway `istio-ingressgateway` disponibles.
- [ ] Pods de `micro-demo` incluyen `istio-proxy`; su Service es `ClusterIP`.
- [ ] El gateway de Istio es la única entrada pública de la aplicación y pasa `/health`.
- [ ] `Gateway`, `VirtualService` y `DestinationRule` aplicados; mTLS entre proxies.
- [ ] El HPA recibe métricas CPU y mantiene el mínimo de tres réplicas.
- [ ] Verificar el soporte NetworkPolicy del plugin de red de AKS.
- [ ] Métricas y logs visibles en CloudWatch `sa-east-1`, con identidad federada y sin claves AWS estáticas (pendiente de cuenta/permisos AWS).
- [ ] Clúster AKS encendido y accesible con `kubectl config current-context`.
- [ ] Variable de repositorio `AKS_ENABLED=true` configurada antes del push que ejecuta `deploy-aks`.
- [ ] Último workflow de `main` en estado verde; confirmar que `deploy-aks` corrió si AKS está habilitado.
- [ ] URL de Grafana y credenciales de acceso disponibles para el equipo por un canal seguro; no copiarlas a capturas ni al repositorio.
- [ ] Dashboard Micro Demo cargado y con datos en sus diez paneles: cuatro señales de aplicación, CPU/memoria por pod, tiempo de despliegue, cobertura, errores de última hora y disponibilidad.
- [ ] Pushgateway tiene métricas de la última ejecución y el label `job="ci_cd_micro_demo"` se conserva.
- [ ] Rama `demo/falla-critica` lista; su cambio de dependencia vulnerable no se ha fusionado.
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
5. **AWS/CloudWatch:** crear primero una cuenta AWS en `sa-east-1`, revisar costos y
   configurar un rol IAM federado para el OIDC issuer de AKS. La integración no está
   desplegada ni validada mientras no exista esa cuenta y el acceso requerido.

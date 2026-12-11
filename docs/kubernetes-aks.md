# Despliegue en Azure Kubernetes Service

La aplicación se despliega en el namespace `devops-staging` mediante los
manifiestos de [k8s/](../k8s/). El `Deployment` mantiene tres réplicas,
ejecuta el contenedor como usuario no root, limita CPU y memoria, y usa
`/health` para readiness y liveness. El `Service` `micro-demo` es interno (`ClusterIP`) y el tráfico HTTP público entra a través del LoadBalancer de `istio-ingressgateway`.

## Escalabilidad, disponibilidad y red

`k8s/autoscaling.yaml` define un HPA `autoscaling/v2` que escala de 3 a 10 pods
al superar 70% de utilización promedio de CPU. El Deployment declara requests de
CPU para permitir el cálculo de utilización. La reducción tiene una ventana de
estabilización de cinco minutos para evitar oscilaciones; el crecimiento permite
añadir pods con rapidez.

El mismo archivo declara un PodDisruptionBudget con `minAvailable: 2`, de modo
que las disrupciones voluntarias no desalojen todas las instancias disponibles.
El Deployment usa `RollingUpdate` con `maxUnavailable: 0`, startup probe HTTP
contra `/health` y 30 segundos de gracia para cerrar el servidor.

`k8s/network-policy.yaml` permite el tráfico entrante al puerto TCP 3000 y
permite conexiones desde el gateway de Istio y Prometheus. También permite
sondas de salud de Istio en los puertos TCP 15020 y 15021, y limita egress a
DNS y al plano de control de Istio por TCP/15012. La política requiere que el
plugin de red del clúster aplique Kubernetes NetworkPolicies; confirmar soporte
en la configuración AKS antes del despliegue.

## Istio e ingreso externo

El workflow instala Istio 1.32.1 mediante los charts oficiales de Helm desde
`https://blob.istio.io/istio-release/charts`, incluido
el plano de control `istiod` y el gateway `istio-ingressgateway` en `istio-system`.
El namespace `devops-staging` habilita inyección automática de sidecars. El
Service `micro-demo` es `ClusterIP`; su tráfico HTTP público entra por el
LoadBalancer del gateway, definido por `k8s/istio-gateway.yaml` con un
`Gateway`, `VirtualService` y `DestinationRule` que exige `ISTIO_MUTUAL` entre
proxies del mesh. El scraping de Prometheus continúa llegando al puerto 3000
del Service.

Verificación de Istio después del despliegue:

```bash
kubectl get pods,service -n istio-system -o wide
kubectl get gateway,virtualservice,destinationrule -n devops-staging
kubectl get service istio-ingressgateway -n istio-system
kubectl get service micro-demo -n devops-staging
kubectl get pods -n devops-staging -l app.kubernetes.io/name=micro-demo \
  -o jsonpath='{range .items[*]}{.metadata.name}{" containers="}{.spec.containers[*].name}{" initContainers="}{.spec.initContainers[*].name}{"\n"}{end}'
```

Confirma que los pods de `micro-demo` incluyen `istio-proxy`, el Service de la
aplicación es `ClusterIP` y el servicio `istio-ingressgateway` tiene una IP externa.
En Kubernetes recientes, el sidecar nativo puede aparecer en `initContainers`.
El smoke test del workflow valida el acceso público a través del gateway.

Si falla el ingreso después de integrar el cambio, revierte el commit mediante
un Pull Request de reversión. Eso restaura el Service público anterior y la
política de red previa; el workflow vuelve a desplegar la aplicación y prueba
`/health`. No desinstales `istio-base` ni `istiod` antes de que los pods de la
aplicación hayan terminado su rollout sin sidecars.

Verificación operativa después del despliegue:

```bash
kubectl get hpa,pdb,networkpolicy -n devops-staging
kubectl describe hpa micro-demo -n devops-staging
kubectl get pods -n devops-staging -l app.kubernetes.io/name=micro-demo -o wide
```

## Configuración requerida en GitHub

El workflow necesita estas variables y secretos:

- Variables: `AKS_RESOURCE_GROUP` y `AKS_CLUSTER_NAME`.
- Variable optativa para activar el job: `AKS_ENABLED=true`.
- Secretos: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` y
  `GHCR_PULL_TOKEN`.

La identidad federada de Azure debe permitir a GitHub Actions autenticarse
mediante OIDC y tener permisos `Azure Kubernetes Service Cluster User Role`
sobre el clúster. Para este repositorio y el Environment `staging`, la
credencial federada debe usar:

- Issuer: `https://token.actions.githubusercontent.com`.
- Audience: `api://AzureADTokenExchange`.
- Subject: `repo:kaYv-1@173298876/devops_007d_ols@1338805463:environment:staging`.

El `subject` debe coincidir exactamente con el que muestra el error de
`azure/login`; no se debe sustituir por el formato genérico
`repo:kaYv-1/devops_007d_ols:environment:staging`. Configura `GHCR_PULL_TOKEN`
como secreto del repositorio o del Environment `staging`; debe ser un token
con permiso `read:packages` perteneciente a una cuenta con acceso al paquete.
No uses `GITHUB_TOKEN` como credencial persistente del clúster, porque expira al
finalizar el workflow.

## Flujo de despliegue

El job `deploy-aks` se ejecuta en pushes a `main` cuando
`vars.AKS_ENABLED` es `true`. Depende de la publicación de la imagen y del job
`test`; este último publica `reports/coverage.txt` como artifact `coverage`. El job:

1. Registra la hora de inicio y descarga el artifact de cobertura.
2. Se autentica en Azure mediante OIDC y obtiene el contexto de AKS.
3. Crea o actualiza el secreto de lectura de GHCR.
4. Fija Helm 3.22.2 para usar parches client-side y evitar el conflicto SSA de
   Helm 4 con el admission controller de AKS; instala Istio 1.32.1: CRDs,
   `istiod` y el gateway público. Revisa esta fijación cuando el clúster o Helm
   resuelvan la propiedad compartida de los selectores del webhook.
5. Sustituye el marcador de imagen por la etiqueta SHA corta del commit.
6. Aplica namespace con inyección, configuración, Deployment, Service interno,
   NetworkPolicy y recursos de enrutamiento Istio.
7. Instala Prometheus y Grafana con `kube-prometheus-stack`, y aplica
   ServiceMonitor, reglas de alerta y dashboard.
8. Instala Pushgateway con el release `pushgateway` del chart versión `3.11.2`,
   `ServiceMonitor` habilitado y `honorLabels: true`.
9. Comprueba el nombre real del Service (`pushgateway-prometheus-pushgateway`),
   el label `release: kube-prometheus-stack` y el valor `honorLabels`.
10. Espera el rollout de tres réplicas con sidecars.
11. Espera la IP externa de `istio-ingressgateway` y ejecuta el smoke test de `/health`.
12. Después del smoke test, calcula la duración y publica cobertura, duración,
    timestamp y resultado 1/0 en `/metrics/job/ci_cd_micro_demo` por port-forward.

## Observabilidad

El `ServiceMonitor` descubre el puerto `http` del Service `micro-demo` y
recolecta `/metrics` cada 30 segundos. Las métricas disponibles incluyen
solicitudes totales, errores, duración HTTP, memoria y CPU.

El dashboard se carga automáticamente en Grafana mediante el sidecar de
dashboards. Conserva solicitudes por segundo, errores por segundo, latencia
p95 y memoria RSS; agrega CPU y memoria de trabajo por pod, duración del último
despliegue, cobertura de pruebas, errores de la última hora y disponibilidad.
El gauge de cobertura cambia a rojo bajo 80%. Las reglas de Prometheus generan alertas para:

- servicio no disponible;
- más del 5 % de solicitudes con error;
- latencia p95 superior a 1 segundo.

La guía de consultas PromQL y el runbook están en
[`observabilidad-ep3.md`](observabilidad-ep3.md).

## Integración pendiente con CloudWatch

La aplicación y el clúster actualmente envían métricas a Prometheus/Grafana; no
envían telemetría a AWS. La cuenta AWS y los permisos necesarios aún no están
disponibles, por lo que CloudWatch no está instalado ni verificado.

Para completar esa integración después de crear la cuenta en `sa-east-1`, se
debe configurar identidad federada entre el OIDC issuer de AKS y un rol IAM de
mínimo privilegio, y desplegar un collector compatible con los endpoints OTLP
de CloudWatch para métricas y logs. No guardar claves AWS de larga duración en
GitHub ni en Kubernetes. Revisar costos de ingestión y retención antes de
habilitar el envío; la guía vigente de AWS recomienda CloudWatch Agent para la
mayoría de los casos ([guía oficial](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-OTLPGettingStarted.html)).

Para consultar Grafana:

```bash
kubectl get service -n monitoring
kubectl get secret -n monitoring kube-prometheus-stack-grafana \
  -o jsonpath="{.data.admin-password}" | base64 --decode
```

Abre la IP externa del servicio `kube-prometheus-stack-grafana` y usa el
usuario `admin` con la contraseña obtenida arriba.

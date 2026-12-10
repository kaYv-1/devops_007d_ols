const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function read(relativePath) {
  const filePath = path.join(root, relativePath);
  if (!fs.existsSync(filePath)) {
    return '';
  }
  return fs.readFileSync(filePath, 'utf8');
}

function indentOf(line) {
  return line.length - line.trimStart().length;
}

function yamlPathValue(lines, pathParts) {
  let scope = lines;

  for (let partIndex = 0; partIndex < pathParts.length; partIndex += 1) {
    const key = pathParts[partIndex].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const keyPattern = new RegExp(`^(\\s*)${key}:\\s*(.*?)\\s*$`);
    const lineIndex = scope.findIndex((line) => keyPattern.test(line));
    if (lineIndex < 0) {
      return null;
    }

    const match = scope[lineIndex].match(keyPattern);
    const value = match[2].replace(/\s+#.*$/, '').trim().replace(/^(['"])(.*)\1$/, '$2');
    if (partIndex === pathParts.length - 1) {
      return value || null;
    }

    const parentIndent = indentOf(scope[lineIndex]);
    let endIndex = lineIndex + 1;
    while (endIndex < scope.length) {
      const line = scope[endIndex];
      if (line.trim() && !line.trimStart().startsWith('#') && indentOf(line) <= parentIndent) {
        break;
      }
      endIndex += 1;
    }
    scope = scope.slice(lineIndex + 1, endIndex);
  }

  return null;
}

function findMicroDemoContainer(deploymentLines) {
  const containersIndex = deploymentLines.findIndex((line) => /^\s*containers:\s*$/.test(line));
  if (containersIndex < 0) {
    return [];
  }

  const containersIndent = indentOf(deploymentLines[containersIndex]);
  const containerIndex = deploymentLines.findIndex(
    (line, index) => index > containersIndex && /^\s*-\s+name:\s*micro-demo\s*$/.test(line),
  );
  if (containerIndex < 0 || indentOf(deploymentLines[containerIndex]) <= containersIndent) {
    return [];
  }

  const containerIndent = indentOf(deploymentLines[containerIndex]);
  let endIndex = containerIndex + 1;
  while (endIndex < deploymentLines.length) {
    const line = deploymentLines[endIndex];
    if (line.trim() && !line.trimStart().startsWith('#') && indentOf(line) <= containerIndent) {
      break;
    }
    endIndex += 1;
  }

  return deploymentLines.slice(containerIndex, endIndex);
}

function workflowSteps(workflow) {
  const lines = workflow.split(/\r?\n/);
  const starts = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (/^\s{6}- name:/.test(lines[index])) {
      starts.push(index);
    }
  }
  return starts.map((start, index) => (
    lines.slice(start, starts[index + 1] ?? lines.length).join('\n')
  ));
}

const deployment = read('k8s/deployment.yaml');
const deploymentLines = deployment.split(/\r?\n/);
const containerLines = findMicroDemoContainer(deploymentLines);
const autoscaling = read('k8s/autoscaling.yaml');
const networkPolicy = read('k8s/network-policy.yaml');
const istioGateway = read('k8s/istio-gateway.yaml');
const namespace = read('k8s/namespace.yaml');
const service = read('k8s/service.yaml');
const workflow = read('.github/workflows/ci-cd.yml');
const steps = workflowSteps(workflow);
const trivySteps = steps.filter((step) => /uses:\s*aquasecurity\/trivy-action@/.test(step));
const trivyVulnerabilitySteps = trivySteps.filter((step) => !/scanners:\s*secret/.test(step));
const snykStep = steps.find((step) => (
  /uses:\s*snyk\/actions\/node@/.test(step)
  && /--severity-threshold(?:=|\s+)high(?:\s|$)/.test(step)
));
const runTests = read('scripts/run-tests.js');
const manifestImages = deploymentLines
  .map((line) => line.match(/^\s*image:\s*["']?([^\s"']+)/))
  .filter(Boolean)
  .map((match) => match[1]);

const requestsCpu = yamlPathValue(containerLines, ['resources', 'requests', 'cpu']);
const requestsMemory = yamlPathValue(containerLines, ['resources', 'requests', 'memory']);
const limitsCpu = yamlPathValue(containerLines, ['resources', 'limits', 'cpu']);
const limitsMemory = yamlPathValue(containerLines, ['resources', 'limits', 'memory']);
const readinessPath = yamlPathValue(containerLines, ['readinessProbe', 'httpGet', 'path']);
const livenessPath = yamlPathValue(containerLines, ['livenessProbe', 'httpGet', 'path']);
const minimumCoverage = runTests.match(/const\s+MINIMUM_COVERAGE_PERCENT\s*=\s*(\d+)/);
const coverageIsEnforced = minimumCoverage
  && Number(minimumCoverage[1]) === 80
  && /coveragePercent\s*<\s*MINIMUM_COVERAGE_PERCENT/.test(runTests);
const replacesShaPlaceholder = /IMAGE_REF=.*GITHUB_SHA::7/.test(workflow)
  && /s\|ghcr\.io\/kayv-1\/devops_007d_ols:sha-placeholder\|\$IMAGE_REF\|g/.test(workflow);
const publishesDockerHub = /docker\/login-action@/.test(workflow)
  && /DOCKERHUB_IMAGE_REF/.test(workflow)
  && /docker push "\$\{\{ env\.DOCKERHUB_IMAGE_REF \}\}"/.test(workflow);
const hasAcceptanceGate = /npm run test:acceptance/.test(workflow)
  && /BASE_URL: http:\/\/localhost:8080/.test(workflow)
  && /BASE_URL: http:\/\/\$\{\{ env\.EXTERNAL_IP \}\}/.test(workflow);
const hasSecretScanning = /gitleaks\/gitleaks-action@/.test(workflow)
  && /scanners:\s*secret/.test(workflow);
const hasSupplyChainControls = /anchore\/sbom-action@/.test(workflow)
  && /sigstore\/cosign-installer@/.test(workflow)
  && /cosign sign --yes/.test(workflow);
const hasKubernetesAvailabilityControls = /type:\s*RollingUpdate/.test(deployment)
  && /maxUnavailable:\s*0/.test(deployment)
  && /startupProbe:\s*\r?\n\s+httpGet:\s*\r?\n\s+path:\s*\/health/.test(containerLines.join('\n'))
  && /terminationGracePeriodSeconds:\s*30/.test(deployment);
const hasAutoscaling = /kind:\s*HorizontalPodAutoscaler/.test(autoscaling)
  && /apiVersion:\s*autoscaling\/v2/.test(autoscaling)
  && /minReplicas:\s*3/.test(autoscaling)
  && /maxReplicas:\s*10/.test(autoscaling)
  && /averageUtilization:\s*70/.test(autoscaling);
const hasDisruptionBudget = /kind:\s*PodDisruptionBudget/.test(autoscaling)
  && /minAvailable:\s*2/.test(autoscaling);
const hasNetworkPolicy = /kind:\s*NetworkPolicy/.test(networkPolicy)
  && /policyTypes:[\s\S]*Ingress[\s\S]*Egress/.test(networkPolicy)
  && /kubernetes\.io\/metadata\.name:\s*istio-system/.test(networkPolicy)
  && /kubernetes\.io\/metadata\.name:\s*monitoring/.test(networkPolicy)
  && /port:\s*3000/.test(networkPolicy)
  && /port:\s*53/.test(networkPolicy)
  && /port:\s*15012/.test(networkPolicy)
  && /port:\s*15020/.test(networkPolicy)
  && /port:\s*15021/.test(networkPolicy);
const hasIstioIngress = /istio-injection:\s*enabled/.test(namespace)
  && /type:\s*ClusterIP/.test(service)
  && /kind:\s*Gateway/.test(istioGateway)
  && /kind:\s*VirtualService/.test(istioGateway)
  && /kind:\s*DestinationRule/.test(istioGateway)
  && /istio:\s*ingressgateway/.test(istioGateway)
  && /host:\s*micro-demo\.devops-staging\.svc\.cluster\.local/.test(istioGateway)
  && /mode:\s*ISTIO_MUTUAL/.test(istioGateway)
  && /ISTIO_VERSION:\s*1\.32\.1/.test(workflow)
  && /helm upgrade --install istio-ingressgateway istio\/gateway/.test(workflow)
  && /kubectl apply -f k8s\/istio-gateway\.yaml/.test(workflow)
  && /kubectl get service istio-ingressgateway -n istio-system/.test(workflow);

const checks = [
  {
    name: 'Deployment no publica la etiqueta :latest',
    passed: manifestImages.length > 0 && manifestImages.every((image) => !/:latest(?:$|@)/.test(image)),
    evidence: manifestImages.length ? manifestImages.join(', ') : 'no se encontró image',
  },
  {
    name: 'La imagen de AKS se reemplaza por el SHA del commit',
    passed: replacesShaPlaceholder,
    evidence: replacesShaPlaceholder ? 'marcador sha-placeholder → IMAGE_REF con GITHUB_SHA' : 'mapeo por SHA ausente',
  },
  {
    name: 'El contenedor define requests y limits de CPU y memoria',
    passed: Boolean(requestsCpu && requestsMemory && limitsCpu && limitsMemory),
    evidence: [
      requestsCpu && requestsMemory ? `requests ${requestsCpu}/${requestsMemory}` : 'requests incompletos',
      limitsCpu && limitsMemory ? `limits ${limitsCpu}/${limitsMemory}` : 'limits incompletos',
    ].join('; '),
  },
  {
    name: 'El contenedor ejecuta con runAsNonRoot=true',
    passed: yamlPathValue(containerLines, ['securityContext', 'runAsNonRoot']) === 'true',
    evidence: yamlPathValue(containerLines, ['securityContext', 'runAsNonRoot']) || 'configuración ausente',
  },
  {
    name: 'Readiness y liveness prueban /health por HTTP',
    passed: readinessPath === '/health' && livenessPath === '/health',
    evidence: `readiness=${readinessPath || 'ausente'}; liveness=${livenessPath || 'ausente'}`,
  },
  {
    name: 'Trivy bloquea HIGH/CRITICAL en filesystem e imagen',
    passed: trivyVulnerabilitySteps.length >= 2 && trivyVulnerabilitySteps.every((step) => (
      /severity:\s*HIGH,CRITICAL/.test(step) && /exit-code:\s*["']1["']/.test(step)
    )),
    evidence: `${trivyVulnerabilitySteps.length} escaneos Trivy de vulnerabilidades con HIGH/CRITICAL y exit-code 1`,
  },
  {
    name: 'Snyk bloquea vulnerabilidades de severidad high',
    passed: Boolean(snykStep),
    evidence: snykStep ? '--severity-threshold=high' : 'argumento de severidad high ausente',
  },
  {
    name: 'El runner exige cobertura mínima de 80%',
    passed: Boolean(coverageIsEnforced),
    evidence: minimumCoverage ? `mínimo ${minimumCoverage[1]}% aplicado al resultado` : 'umbral ejecutable ausente',
  },
  {
    name: 'La imagen validada se publica en Docker Hub',
    passed: publishesDockerHub,
    evidence: publishesDockerHub ? 'login Docker Hub y docker push por SHA configurados' : 'publicación Docker Hub ausente',
  },
  {
    name: 'Los despliegues ejecutan pruebas de aceptación',
    passed: hasAcceptanceGate,
    evidence: hasAcceptanceGate ? 'aceptación Compose y AKS configurada' : 'gate de aceptación incompleto',
  },
  {
    name: 'El pipeline detecta secretos expuestos',
    passed: hasSecretScanning,
    evidence: hasSecretScanning ? 'Gitleaks y Trivy secret configurados' : 'escaneo de secretos ausente',
  },
  {
    name: 'La imagen genera SBOM y firma de identidad',
    passed: hasSupplyChainControls,
    evidence: hasSupplyChainControls ? 'Syft, Cosign y firma keyless configurados' : 'cadena de suministro incompleta',
  },
  {
    name: 'Deployment usa rolling update y startup probe',
    passed: hasKubernetesAvailabilityControls,
    evidence: hasKubernetesAvailabilityControls ? 'maxUnavailable=0, /health y apagado con gracia' : 'política de rollout incompleta',
  },
  {
    name: 'HPA escala de 3 a 10 pods según CPU',
    passed: hasAutoscaling,
    evidence: hasAutoscaling ? 'autoscaling/v2; CPU objetivo 70%' : 'HPA ausente o incompleto',
  },
  {
    name: 'PDB conserva dos pods disponibles',
    passed: hasDisruptionBudget,
    evidence: hasDisruptionBudget ? 'minAvailable=2' : 'PDB ausente o incompleto',
  },
  {
    name: 'NetworkPolicy limita tráfico y permite DNS/control de Istio',
    passed: hasNetworkPolicy,
    evidence: hasNetworkPolicy
      ? 'ingress de aplicación y health; egress DNS/53 y control-plane/15012'
      : 'política de red ausente o incompleta para Istio',
  },
  {
    name: 'Istio inyecta sidecars y enruta tráfico por el gateway público',
    passed: hasIstioIngress,
    evidence: hasIstioIngress
      ? 'Gateway/VirtualService, mTLS ISTIO_MUTUAL, Service ClusterIP y chart fijado'
      : 'inyección, gateway, mTLS o despliegue de Istio incompletos',
  },
];

const nameWidth = Math.max(...checks.map(({ name }) => name.length), 'Control'.length);
const evidenceWidth = Math.max(...checks.map(({ evidence }) => evidence.length), 'Evidencia'.length);
const border = `+${'-'.repeat(nameWidth + 2)}+--------+${'-'.repeat(evidenceWidth + 2)}+`;
console.log(border);
console.log(`| ${'Control'.padEnd(nameWidth)} | Estado | ${'Evidencia'.padEnd(evidenceWidth)} |`);
console.log(border);
for (const check of checks) {
  console.log(`| ${check.name.padEnd(nameWidth)} | ${(check.passed ? 'PASS' : 'FAIL').padEnd(6)} | ${check.evidence.padEnd(evidenceWidth)} |`);
}
console.log(border);

const failures = checks.filter(({ passed }) => !passed);
if (failures.length > 0) {
  console.error(`Cumplimiento fallido: ${failures.length}/${checks.length} controles incumplidos.`);
  process.exitCode = 1;
} else {
  console.log(`Cumplimiento verificable: ${checks.length}/${checks.length} controles aprobados.`);
}

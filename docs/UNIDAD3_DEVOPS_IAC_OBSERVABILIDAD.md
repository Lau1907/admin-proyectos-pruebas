# Unidad III: Liberación, IaC, Observabilidad y Rendimiento

> **Proyecto:** `admin-proyectos-pruebas` (`Ejercicio5MyAPIGestor` + `Ejercicio5Cliente`)  
> **Stack:** Spring Boot 2.7.18 & 3.2.5, Java 21, Terraform, Prometheus, Grafana, k6  
> **Despliegue Productivo:** Railway (Backend) y Render (Frontend)

---

## 1. Arquitectura de Liberación, Observabilidad y Pruebas

```mermaid
flowchart LR
    K6["k6 Load Generator<br/>(performance/load-test.js)"] -->|"HTTPS POST<br/>5 -> 15 VUs"| BE["Railway: Ejercicio5MyAPIGestor<br/>Spring Boot 2.7.18 / Java 21<br/>/actuator/prometheus"]
    FE["Render: Ejercicio5Cliente<br/>Spring Boot 3.2.5 / Java 21<br/>/actuator/prometheus"] -->|"API_BASE_URL"| BE
    BE -->|"JDBC"| DB[("MariaDB")]
    TF["Terraform IaC<br/>(iac/*.tf)"] -.->|"Provisiona render_web_service"| FE
    PROM["Prometheus v2.54.1<br/>Puerto 9091 -> 9090<br/>scrape_interval: 15s"] -->|"HTTPS /actuator/prometheus"| BE
    PROM -->|"HTTPS /actuator/prometheus"| FE
    GRAF["Grafana 11.2.2<br/>Puerto 3000 (admin/admin)"] -->|"PromQL"| PROM
```

### Servicios Desplegados
| Componente | Módulo | Tecnología | URL de Producción |
|---|---|---|---|
| **Backend API REST** | `Ejercicio5MyAPIGestor` | Spring Boot 2.7.18 + Java 21 | `https://admin-proyectos-pruebas-production.up.railway.app` |
| **Frontend Web** | `Ejercicio5Cliente` | Spring Boot 3.2.5 + Java 21 | `https://gestor-proyectos-frontend-gly5.onrender.com` |

---

## 2. Telemetría y Métricas Prometheus (Actuator + Micrometer)

En ambos microservicios se habilitaron:
- **Dependencias Maven** (`pom.xml` gestionado por `spring-boot-starter-parent` de cada módulo):
  - `org.springframework.boot:spring-boot-starter-actuator`
  - `io.micrometer:micrometer-registry-prometheus`
- **Propiedades de exposición** (`src/main/resources/application.properties`):
  ```properties
  management.endpoints.web.exposure.include=health,info,prometheus,metrics
  management.endpoint.health.show-details=always
  management.metrics.tags.application=${spring.application.name:gestor-proyectos}
  management.metrics.distribution.percentiles-histogram.http.server.requests=true
  ```
  > La propiedad `percentiles-histogram.http.server.requests=true` garantiza que Micrometer exponga las series `http_server_requests_seconds_bucket` necesarias para calcular el percentil 95 (`histogram_quantile(0.95, ...)`) en Prometheus.

### Verificación Local de Compilación y Cobertura (Maven + JaCoCo)
```powershell
# Backend (Spring Boot 2.7.18 + Java 21)
cd Ejercicio5MyAPIGestor
.\mvnw.cmd clean verify

# Frontend (Spring Boot 3.2.5 + Java 21)
cd ..\Ejercicio5Cliente
.\mvnw.cmd clean verify
```

### Verificación de Endpoints Actuator en Producción
```bash
curl -s https://admin-proyectos-pruebas-production.up.railway.app/actuator/health
curl -s https://admin-proyectos-pruebas-production.up.railway.app/actuator/prometheus | head -n 20

curl -s https://gestor-proyectos-frontend-gly5.onrender.com/actuator/health
curl -s https://gestor-proyectos-frontend-gly5.onrender.com/actuator/prometheus | head -n 20
```

---

## 3. Infraestructura como Código (Terraform en `iac/`)

### Estructura de Archivos
- [`iac/versions.tf`](../iac/versions.tf): Configura `render-oss/render` (`~> 1.3.0`) y `kreuzwerker/docker` (`~> 3.0.2`).
  > **Nota técnica:** El antiguo namespace `hashicorp/docker` fue archivado y transferido oficialmente a `kreuzwerker/docker` en el Terraform Registry para las versiones `3.0.x`.
- [`iac/variables.tf`](../iac/variables.tf): Define `render_api_key` (`sensitive = true`), `render_owner_id`, `repo_url`, `branch`, `api_base_url`, `render_region` y `render_plan`.
- [`iac/main.tf`](../iac/main.tf): Declara el recurso `render_web_service.gestor_proyectos_frontend` con runtime Docker (`dockerfile_path = "./Ejercicio5Cliente/Dockerfile"`, `context = "."`), `API_BASE_URL`, `JAVA_TOOL_OPTIONS` y `MANAGEMENT_ENDPOINTS_WEB_EXPOSURE_INCLUDE`.
  > **Nota sobre el plan en Render:** El esquema oficial del proveedor `render-oss/render` acepta planes pagos como `starter`, `standard`, `pro`, etc. (`var.render_plan` usa `starter` por defecto).
- [`iac/outputs.tf`](../iac/outputs.tf): Expone `frontend_service_id` y `frontend_public_url`.
- [`iac/terraform.tfvars.example`](../iac/terraform.tfvars.example): Plantilla segura sin secretos reales.
- [`.gitignore`](../.gitignore): Excluye `*.tfvars` (conservando `!*.tfvars.example`), `*.tfstate`, `*.tfstate.*` y `.terraform/`.

### Comandos de Ejecución (Terraform)
```powershell
cd iac
Copy-Item terraform.tfvars.example terraform.tfvars
# Editar terraform.tfvars con tu render_api_key y render_owner_id reales (o exportar TF_VAR_render_api_key)

terraform init
terraform fmt -check
terraform validate
terraform plan -out=tfplan
# Aplicar solo si se desea aprovisionar o actualizar el servicio en Render:
terraform apply tfplan
```

---

## 4. Stack de Observabilidad (`observability/`)

### Archivos
- [`observability/prometheus.yml`](../observability/prometheus.yml): Scrape cada `15s` sobre HTTPS `/actuator/prometheus` para los jobs `gestor-backend-railway` y `gestor-frontend-render`.
- [`observability/alert_rules.yml`](../observability/alert_rules.yml):
  - `ServicioCaido`: `up == 0` durante `1m` (`critical`).
  - `AltaLatenciaHTTP`: `histogram_quantile(0.95, sum by (le, job) (rate(http_server_requests_seconds_bucket[5m]))) > 2.0` durante `2m` (`warning`).
  - `MemoriaJVMAlta`: `(sum by (job, instance) (jvm_memory_used_bytes{area="heap"}) / sum by (job, instance) (jvm_memory_max_bytes{area="heap"} > 0)) > 0.85` durante `2m` (`warning`).
- [`observability/docker-compose.yml`](../observability/docker-compose.yml): Levanta `prom/prometheus:v2.54.1` en puerto `9091:9090` y `grafana/grafana:11.2.2` en puerto `3000:3000` (usuario/contraseña `admin`/`admin`), montando configuraciones en modo `:ro`.

### Comandos de Operación
```powershell
# Levantar stack de observabilidad
docker compose -f observability/docker-compose.yml up -d

# Verificar estado de contenedores y logs
docker compose -f observability/docker-compose.yml ps
docker compose -f observability/docker-compose.yml logs -f prometheus

# Detener stack
docker compose -f observability/docker-compose.yml down
```

### Validación en Prometheus y Grafana
1. **Prometheus Targets:** Abrir `http://localhost:9091/targets` y confirmar estado `UP` en `gestor-backend-railway` y `gestor-frontend-render`.
2. **Prometheus Alerts:** Abrir `http://localhost:9091/alerts` y verificar cargadas `ServicioCaido`, `AltaLatenciaHTTP` y `MemoriaJVMAlta`.
3. **Grafana:** Abrir `http://localhost:3000` (`admin` / `admin`) -> *Connections > Data sources > Add data source > Prometheus* -> URL `http://prometheus:9090` -> *Save & test*.
4. **Dashboard JVM:** Importar el dashboard comunitario **JVM (Micrometer)** ID `4701` (o crear paneles propios con `jvm_memory_used_bytes`, `http_server_requests_seconds_count`, `process_cpu_usage` y `system_cpu_usage`).

---

## 5. Pruebas de Rendimiento Controladas con k6 (`performance/`)

El script [`performance/load-test.js`](../performance/load-test.js) ejecuta un perfil seguro para planes gratuitos:
- **Rampa:** `15s` hasta `5 VUs` (warm-up) -> `30s` sostenidos a `15 VUs` -> `15s` descenso a `0 VUs` (cool-down).
- **Umbrales (SLOs):**
  - `http_req_duration`: `p(95) < 2500 ms`
  - `http_req_failed`: `rate < 0.05` (< 5%)
  - `functional_errors`: `rate < 0.05` (< 5%)
- **Escenario funcional por iteración:**
  1. `POST /getUsuarioLogin` (`ana22533@cbtis75.edu.mx` / `1234`) -> mide `endpoint_login_duration`.
  2. `POST /buscarProyectos` (`id_usuario: 131`) -> mide `endpoint_proyectos_duration`.
  3. `POST /getTarea` (`id_proyecto: 197`) -> mide `endpoint_tareas_duration`.
  > **Nota de enrutamiento:** En el código fuente de `Ejercicio5MyAPIGestor` (`TareasController.java`), el endpoint del backend es `POST /getTarea`, mientras que `POST /obtenerTareas` reside en el frontend `Ejercicio5Cliente` (`GestorController.java`). Por defecto el script apunta a `/getTarea` contra `API_BASE_URL` y permite sobreescribir la ruta con `-e TAREAS_PATH=/obtenerTareas`.

### Comandos de Ejecución (k6)
```powershell
# Opcion A: k6 instalado localmente
k6 run performance/load-test.js

# Opcion B: Ejecutando k6 via Docker (sin instalacion local de k6)
docker run --rm -i -v "${PWD}/performance:/scripts" grafana/k6 run /scripts/load-test.js

# Ejecucion parametrizada contra otro entorno
k6 run -e API_BASE_URL=https://admin-proyectos-pruebas-production.up.railway.app performance/load-test.js
```

---

## 6. Checklist de Evidencias para Entrega
1. Captura/salida de `.\mvnw.cmd clean verify` en ambos módulos mostrando pruebas unitarias en verde y generación de reportes JaCoCo.
2. Captura de `GET /actuator/health` y `/actuator/prometheus` en Railway y Render.
3. Salida de `terraform init`, `terraform validate` y `terraform plan` (sin exponer `terraform.tfvars`).
4. Captura de `http://localhost:9091/targets` (`UP`), `http://localhost:9091/alerts` y dashboard de Grafana (`http://localhost:3000`) durante la prueba de carga.
5. Resumen completo de salida de `k6 run performance/load-test.js` validando el cumplimiento de todos los `thresholds`.

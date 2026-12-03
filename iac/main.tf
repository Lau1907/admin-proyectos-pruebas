resource "render_web_service" "gestor_proyectos_frontend" {
  name   = "gestor-proyectos-frontend"
  plan   = var.render_plan
  region = var.render_region

  runtime_source = {
    docker = {
      repo_url        = var.repo_url
      branch          = var.branch
      auto_deploy     = true
      dockerfile_path = "./Ejercicio5Cliente/Dockerfile"
      context         = "."
    }
  }

  env_vars = {
    API_BASE_URL = {
      value = var.api_base_url
    }
    JAVA_TOOL_OPTIONS = {
      value = "-Xmx300m -Xms128m -Djava.net.preferIPv4Stack=true"
    }
    MANAGEMENT_ENDPOINTS_WEB_EXPOSURE_INCLUDE = {
      value = "health,info,prometheus,metrics"
    }
  }
}

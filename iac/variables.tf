variable "render_api_key" {
  description = "API Key de Render para autenticacion del proveedor Terraform (inyectar via TF_VAR_render_api_key o terraform.tfvars)"
  type        = string
  sensitive   = true
}

variable "render_owner_id" {
  description = "Identificador del propietario o equipo en Render (ej. usr-xxxx o tea-xxxx)"
  type        = string
}

variable "repo_url" {
  description = "URL del repositorio Git que contiene el microservicio frontend"
  type        = string
  default     = "https://github.com/Lau1907/admin-proyectos-pruebas"
}

variable "branch" {
  description = "Rama Git desplegada en Render"
  type        = string
  default     = "practica3-parte2"
}

variable "api_base_url" {
  description = "URL base del backend Spring Boot desplegado en Railway"
  type        = string
  default     = "https://admin-proyectos-pruebas-production.up.railway.app"
}

variable "render_region" {
  description = "Region de despliegue en Render"
  type        = string
  default     = "oregon"
}

variable "render_plan" {
  description = "Plan de instancia soportado por el provider render_web_service"
  type        = string
  default     = "starter"
}

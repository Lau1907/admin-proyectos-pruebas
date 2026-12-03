output "frontend_service_id" {
  description = "Identificador unico del servicio web en Render"
  value       = render_web_service.gestor_proyectos_frontend.id
}

output "frontend_public_url" {
  description = "URL publica HTTPS asignada por Render al frontend"
  value       = render_web_service.gestor_proyectos_frontend.url
}

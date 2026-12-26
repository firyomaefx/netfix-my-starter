output "environment" {
  description = "Environment this root module manages."
  value       = "development"
}

output "d1_database_id" {
  description = "D1 database UUID, or null when create_d1 is false."
  value       = module.foundation.d1_database_id
}

output "d1_database_name" {
  description = "D1 database name, or null when create_d1 is false."
  value       = module.foundation.d1_database_name
}

output "r2_bucket_name" {
  description = "Private evidence R2 bucket name, or null when create_r2 is false."
  value       = module.foundation.r2_bucket_name
}

output "d1_database_id" {
  description = "D1 database UUID, or null when create_d1 is false. Pass this to the owner-approved deployment configuration as the DB binding id."
  value       = one(cloudflare_d1_database.primary[*].id)
}

output "d1_database_name" {
  description = "D1 database name, or null when create_d1 is false."
  value       = one(cloudflare_d1_database.primary[*].name)
}

output "r2_bucket_name" {
  description = "Private evidence R2 bucket name, or null when create_r2 is false."
  value       = one(cloudflare_r2_bucket.evidence[*].name)
}

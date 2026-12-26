variable "cloudflare_account_id" {
  description = "Cloudflare account ID dedicated to the staging environment. Supply via TF_VAR_cloudflare_account_id; never commit it."
  type        = string
  default     = ""
}

variable "create_d1" {
  description = "Create the staging D1 database. Keep false until the owner approves resource creation."
  type        = bool
  default     = false
}

variable "create_r2" {
  description = "Create the staging private evidence R2 bucket. Keep false until the owner approves resource creation."
  type        = bool
  default     = false
}

variable "r2_bucket_name" {
  description = "Globally unique R2 bucket name. Required only when create_r2 is true."
  type        = string
  default     = ""
}

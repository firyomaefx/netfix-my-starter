variable "environment" {
  description = "Environment name. Each environment uses its own Cloudflare account/resources, state and credentials."
  type        = string
  validation {
    condition     = contains(["development", "staging", "production"], var.environment)
    error_message = "environment must be one of: development, staging, production."
  }
}

variable "account_id" {
  description = "Cloudflare account ID for this environment. Supply through TF_VAR_cloudflare_account_id or a local, gitignored tfvars file."
  type        = string
  default     = ""
  validation {
    condition     = var.account_id == "" || can(regex("^[0-9a-f]{32}$", var.account_id))
    error_message = "account_id must be empty or a 32-character lowercase hexadecimal Cloudflare account ID."
  }
}

variable "create_d1" {
  description = "Create the environment D1 database. Defaults to false so no resource is created by a plan or apply unless explicitly enabled by the owner."
  type        = bool
  default     = false
}

variable "create_r2" {
  description = "Create the environment private evidence R2 bucket. Defaults to false; may be billable and requires approval."
  type        = bool
  default     = false
}

variable "d1_primary_location_hint" {
  description = "D1 primary location hint. apac is closest to Malaysia."
  type        = string
  default     = "apac"
  validation {
    condition     = contains(["wnam", "enam", "weur", "eeur", "apac", "oc"], var.d1_primary_location_hint)
    error_message = "d1_primary_location_hint must be one of: wnam, enam, weur, eeur, apac, oc."
  }
}

variable "r2_bucket_name" {
  description = "Globally unique bucket name. Required only when create_r2 is true."
  type        = string
  default     = ""
}

variable "r2_location" {
  description = "R2 bucket location hint. apac is closest to Malaysia."
  type        = string
  default     = "apac"
  validation {
    condition     = contains(["apac", "eeur", "enam", "weur", "wnam", "oc"], var.r2_location)
    error_message = "r2_location must be one of: apac, eeur, enam, weur, wnam, oc."
  }
}

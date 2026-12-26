# NetFix MY - supported Cloudflare infrastructure for one environment.
#
# Ownership: Terraform creates the D1 database and (optionally) the private evidence
# R2 bucket. The Worker code, its bindings and database migrations are owned by the
# application deploy (cf / cloudflare.config.ts) and must reference these outputs.
# Terraform never deploys Worker code or applies SQL migrations.
#
# Safety: every resource is opt-in (count = 0 by default). Nothing is created by a
# plan/apply until the owner explicitly enables the matching flag and supplies an
# account ID and credentials.

resource "cloudflare_d1_database" "primary" {
  count = var.create_d1 ? 1 : 0

  account_id            = var.account_id
  name                  = "netfix-my-${var.environment}-d1"
  primary_location_hint = var.d1_primary_location_hint
  read_replication = {
    mode = "disabled"
  }

  lifecycle {
    precondition {
      condition     = length(var.account_id) == 32
      error_message = "Set a valid cloudflare_account_id (TF_VAR_cloudflare_account_id) before enabling create_d1."
    }
  }
}

resource "cloudflare_r2_bucket" "evidence" {
  count = var.create_r2 ? 1 : 0

  account_id    = var.account_id
  name          = var.r2_bucket_name
  location      = var.r2_location
  storage_class = "Standard"

  lifecycle {
    prevent_destroy = true
    precondition {
      condition     = length(var.account_id) == 32 && length(var.r2_bucket_name) > 0
      error_message = "Set cloudflare_account_id and a globally unique r2_bucket_name before enabling create_r2."
    }
  }
}

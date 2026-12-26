terraform {
  required_version = ">= 1.9.0, < 2.0.0"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "5.30.0"
    }
  }

  # Local state is used for skeleton validation only. Before any real apply,
  # configure an encrypted remote backend with locking (see backend.tf.example).
}

# Credentials come from CLOUDFLARE_API_TOKEN in the environment; never commit them.
provider "cloudflare" {}

module "foundation" {
  source = "../../modules/cloudflare-foundation"

  environment    = "development"
  account_id     = var.cloudflare_account_id
  create_d1      = var.create_d1
  create_r2      = var.create_r2
  r2_bucket_name = var.r2_bucket_name
}

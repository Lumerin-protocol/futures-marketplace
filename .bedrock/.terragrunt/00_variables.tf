variable "create_core" {
  description = "Decide whether or not to create the core resources"
  type        = bool
  default     = false
}

# Optional hostname (e.g. beta.hashpower.exchange) with its own CloudFront distribution
# on the marketplace S3 origin. While apex_site is "hold" or "beta", CI publishes
# the UI to that distribution. Defaults off.
variable "beta_alias" {
  description = "Optional hostname (e.g. beta.hashpower.exchange) served by a second CloudFront distribution on the app bucket"
  type = object({
    create   = bool
    hostname = string # FQDN, must be a direct child of hashpower.exchange (e.g. beta.hashpower.exchange)
  })
  default = {
    create   = false
    hostname = ""
  }
}

# app  — apex distribution serves the app bucket (dev, and any env left as it is today).
# hold — apex distribution serves the static coming-soon bucket. UI deploys go to beta.
# beta — cutover. Apex alias and DNS move onto the beta distribution. Requires beta_alias.create.
variable "apex_site" {
  description = "Where the zone apex is served from: app (apex distribution, app bucket), hold (static coming-soon page), or beta (apex hostname moves onto the beta distribution)."
  type        = string
  default     = "app"

  validation {
    condition     = contains(["app", "hold", "beta"], var.apex_site)
    error_message = "apex_site must be app, hold, or beta."
  }
}

# Creates the exchange CloudFront Web ACL and attaches it to the trading-app distribution.
# This is the only switch that creates or destroys that ACL.
variable "exchange_waf_create" {
  description = "Create the exchange Web ACL and attach it to the trading app. exchange_geo_block does not create or destroy this ACL."
  type        = bool
  default     = true
}

# The lists are always counted and logged. This switch only changes the cookie.
# false: every viewer gets hpdx_allowed=1.
# true: listed countries and regions get hpdx_allowed=0. The page still loads.
# Both lists empty gives everyone hpdx_allowed=1.
variable "exchange_geo_block" {
  description = "When true, viewers in exchange_blocked_countries or exchange_blocked_regions receive hpdx_allowed=0. When false, every viewer receives hpdx_allowed=1. The Web ACL still counts those viewers either way."
  type        = bool
  default     = false
}

variable "exchange_blocked_countries" {
  description = "ISO 3166-1 alpha-2 codes counted by the exchange Web ACL. When exchange_geo_block is true they also receive hpdx_allowed=0. US territories are separate codes (PR, GU, VI, AS, MP). Empty matches no country."
  type        = list(string)
  default     = []

  validation {
    condition = alltrue([
      for code in var.exchange_blocked_countries : can(regex("^[A-Za-z]{2}$", trimspace(code)))
    ])
    error_message = "exchange_blocked_countries entries must be two-letter ISO codes."
  }
}

variable "exchange_blocked_regions" {
  description = "Subdivisions counted by the exchange Web ACL, written COUNTRY-REGION (CA-ON, UA-43). When exchange_geo_block is true they also receive hpdx_allowed=0. Empty matches no region."
  type        = list(string)
  default     = []

  validation {
    condition = alltrue([
      for code in var.exchange_blocked_regions : can(regex("^[A-Za-z]{2}-[A-Za-z0-9]{1,3}$", trimspace(code)))
    ])
    error_message = "exchange_blocked_regions entries must look like CA-ON or UA-43."
  }
}

variable "ecs_cluster" {
  description = "ECS Cluster Variables"
  type        = map(any)
  default     = {}
}

variable "market_maker" {
  description = "Market Maker Service Variables"
  type        = map(any)
  default     = {}
}

variable "market_maker_private_key" {
  description = "Private key for the market maker"
  type        = string
  sensitive   = true
  default     = ""
}

variable "market_maker_eth_node_url" {
  description = "ETH Node URL for the market maker"
  type        = string
  default     = ""
}

variable "notifications_service" {
  description = "Notifications Service Variables"
  type        = map(any)
  default     = {}
}

variable "telegram_bot_token" {
  description = "Telegram Bot Token for Notifications service"
  type        = string
  sensitive   = true
  default     = ""
}

################################################################################
# SHARED INFRASTRUCTURE (used across multiple services)
################################################################################

variable "ethereum_rpc_url" {
  description = "Ethereum RPC URL (used by oracle lambda and indexer)"
  type        = string
  sensitive   = true
  default     = ""
}

################################################################################
# GOLDSKY SUBGRAPH CONFIGURATION
# Public Goldsky endpoints for querying deployed subgraphs
################################################################################

variable "gs_subgraphs" {
  description = "Goldsky public GraphQL endpoints keyed by subgraph name"
  type        = map(string)
  default     = {}
}

################################################################################
# LEGACY — The Graph Network (no longer used; kept for state compatibility)
################################################################################

variable "graph_api_key" {
  description = "(legacy) The Graph API Key — replaced by Goldsky public endpoints"
  type        = string
  sensitive   = true
  default     = ""
}

variable "futures_subgraph_id" {
  description = "(legacy) The Graph Subgraph ID for Futures — replaced by gs_subgraphs"
  type        = string
  default     = ""
}

variable "oracles_subgraph_id" {
  description = "(legacy) The Graph Subgraph ID for Oracles — replaced by gs_subgraphs"
  type        = string
  default     = ""
}

################################################################################
# SHARED CONTRACT ADDRESSES (used across multiple services)
################################################################################

variable "clone_factory_address" {
  description = "Clone Factory contract address (used by indexer)"
  type        = string
  default     = ""
}

variable "hashrate_oracle_address" {
  description = "Hashrate Oracle contract address (used by oracle lambda and indexer)"
  type        = string
  default     = ""
}

variable "futures_address" {
  description = "Futures Marketplace contract address (used by market maker)"
  type        = string
  default     = ""
}

variable "multicall_address" {
  description = "Multicall3 contract address (same address on all EVM chains)"
  type        = string
  default     = ""
}


################################################################################
# MONITORING CONFIGURATION
################################################################################

variable "monitoring" {
  description = "Monitoring configuration for alarms, dashboards, and metric filters"
  type = object({
    create                   = bool
    create_alarms            = bool
    create_dashboards        = bool
    create_metric_filters    = bool
    create_synthetics_canary = bool   # Synthetics canary for UI (production only)
    notifications_enabled    = bool   # Set false to disable SNS notifications (alarms still visible in console)
    # Topic *names* looked up with data.aws_sns_topic (foundation-core).
    # titanio-{env}-hpdx-alerts (Slack) / titanio-{env}-hpdx-page (SMS/email, LMN).
    dev_alerts_topic_name    = string
    devops_alerts_topic_name = string
    dashboard_period         = number
  })
  default = {
    create                   = false
    create_alarms            = false
    create_dashboards        = false
    create_metric_filters    = false
    create_synthetics_canary = false
    notifications_enabled    = false
    dev_alerts_topic_name    = ""
    devops_alerts_topic_name = ""
    dashboard_period         = 300
  }
}

variable "monitoring_schedule" {
  description = "Schedule rates for monitoring resources and alarm timing"
  type = object({
    synthetics_canary_rate_minutes = number # How often to run canary (5-60)
    unhealthy_alarm_period_minutes = number # How long to tolerate "bad" before alarm triggers
  })
  default = {
    synthetics_canary_rate_minutes = 15
    unhealthy_alarm_period_minutes = 15
  }
}

variable "alarm_thresholds" {
  description = "Environment-specific alarm thresholds (relaxed for dev/stg, strict for prod)"
  type = object({
    ecs_cpu_threshold         = number
    ecs_memory_threshold      = number
    ecs_min_running_tasks     = number
    lambda_error_threshold    = number
    lambda_duration_threshold = number
    lambda_throttle_threshold = number
    alb_5xx_threshold         = number
    alb_unhealthy_threshold   = number
    alb_latency_threshold     = number
    rds_cpu_threshold         = number
    rds_storage_threshold     = number
    rds_connections_threshold = number
    cloudfront_5xx_threshold  = number # Percentage
    cloudfront_4xx_threshold  = number # Percentage
  })
  default = {
    ecs_cpu_threshold         = 90
    ecs_memory_threshold      = 90
    ecs_min_running_tasks     = 1
    lambda_error_threshold    = 5
    lambda_duration_threshold = 240000
    lambda_throttle_threshold = 10
    alb_5xx_threshold         = 20
    alb_unhealthy_threshold   = 1
    alb_latency_threshold     = 15
    rds_cpu_threshold         = 90
    rds_storage_threshold     = 5
    rds_connections_threshold = 90
    cloudfront_5xx_threshold  = 5
    cloudfront_4xx_threshold  = 10
  }
}

# Common Account Variables
variable "account_shortname" { description = "Code describing customer  and lifecycle. E.g., mst, sbx, dev, stg, prd" }
variable "account_lifecycle" {
  description = "environment lifecycle, can be 'prod', 'nonprod', 'sandbox'...dev and stg are considered nonprod"
  type        = string
}
variable "account_number" {}
variable "default_region" {}
variable "region_shortname" {
  description = "Region 4 character shortname"
  default     = "use1"
}
variable "vpc_index" {}
variable "devops_keypair" {}
variable "titanio_net_edge_vpn" {}
variable "protect_environment" {}
variable "ecs_task_role_arn" {}
variable "default_tags" {
  description = "Default tag values common across all resources in this account. Values can be overridden when configuring a resource or module."
  type        = map(string)
}
variable "foundation_tags" {
  description = "Default Tags for Bedrock Foundation resources"
  type        = map(string)
}
variable "provider_profile" {
  description = "Provider config added for use in aws_config.tf"
}

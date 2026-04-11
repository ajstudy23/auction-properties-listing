variable "function_name" { type = string }
variable "handler" {
  type    = string
  default = "handler.handler"
}
variable "source_dir" { type = string }
variable "role_arn"   { type = string }
variable "runtime" {
  type    = string
  default = "python3.12"
}
variable "memory_size" {
  type    = number
  default = 256
}
variable "timeout" {
  type    = number
  default = 15
}
variable "layers" {
  type    = list(string)
  default = []
}
variable "log_retention" {
  type    = number
  default = 30
}
variable "reserved_concurrency" {
  type    = number
  default = null
}
variable "environment" {
  type    = map(string)
  default = {}
}

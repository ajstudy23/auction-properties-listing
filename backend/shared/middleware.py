"""
AWS Lambda Powertools setup: Logger, Tracer, Metrics.
Import and use these instances across all Lambda functions.
"""
from aws_lambda_powertools import Logger, Tracer, Metrics
from aws_lambda_powertools.metrics import MetricUnit  # re-exported
from aws_lambda_powertools.utilities.typing import LambdaContext

logger  = Logger()
tracer  = Tracer()
metrics = Metrics()

__all__ = ["logger", "tracer", "metrics", "MetricUnit", "LambdaContext"]

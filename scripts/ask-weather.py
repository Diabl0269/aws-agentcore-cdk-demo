#!/usr/bin/env python3
"""Demo script to invoke the deployed weather agent via AgentCore Runtime.

Prerequisites:
  1. Deploy the infrastructure: cd infra && npx cdk deploy --all -c env=dev
  2. Create a Cognito user: aws cognito-idp admin-create-user ...
  3. Set environment variables (see below)

Usage:
  python scripts/ask-weather.py "What's the weather in Tel Aviv?"
  python scripts/ask-weather.py "Give me a 5-day forecast for Tokyo"

Environment Variables:
  AWS_REGION          - AWS region (default: us-east-1)
  AGENT_RUNTIME_ARN   - Agent Runtime ARN from CDK output
"""

import argparse
import json
import sys

import boto3


def get_stack_output(stack_name: str, output_key: str, region: str = "us-east-1") -> str:
    """Get a specific output from a CloudFormation stack."""
    cfn = boto3.client("cloudformation", region_name=region)
    response = cfn.describe_stacks(StackName=stack_name)
    outputs = response["Stacks"][0].get("Outputs", [])
    for output in outputs:
        if output["OutputKey"] == output_key:
            return output["OutputValue"]
    raise ValueError(f"Output '{output_key}' not found in stack '{stack_name}'")


def invoke_agent(query: str, env: str = "dev", region: str = "us-east-1") -> dict:
    """Invoke the weather agent via AgentCore Runtime."""
    stack_name = f"AcDemoAgentCoreStack-{env}"
    runtime_arn = get_stack_output(stack_name, "AgentRuntimeArn", region)

    print(f"Invoking agent runtime: {runtime_arn}")
    print(f"Query: {query}\n")

    client = boto3.client("bedrock-agentcore", region_name=region)
    response = client.invoke_agent_runtime(
        agentRuntimeArn=runtime_arn,
        contentType="application/json",
        accept="application/json",
        payload=json.dumps({"query": query}).encode("utf-8"),
    )

    body = response["response"].read().decode("utf-8")
    return json.loads(body)


def main():
    parser = argparse.ArgumentParser(description="Ask the weather agent a question")
    parser.add_argument("query", help="Weather question to ask")
    parser.add_argument("--env", default="dev", help="Environment name (default: dev)")
    parser.add_argument("--region", default="us-east-1", help="AWS region (default: us-east-1)")
    args = parser.parse_args()

    try:
        result = invoke_agent(args.query, args.env, args.region)
        print("Agent Response:")
        print("-" * 40)
        print(json.dumps(result, indent=2, default=str))
    except Exception as e:
        print(f"Failed to invoke agent: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()

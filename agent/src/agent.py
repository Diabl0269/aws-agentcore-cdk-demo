"""Weather assistant agent using Strands with MCP tools from Gateway."""

import os
import logging

from strands import Agent
from strands.models.bedrock import BedrockModel

from app_pkg.src.gateway_client import GatewayMCPClient

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are a helpful weather assistant. Use the available tools to get current weather conditions and forecasts for any city the user asks about. Present the information in a clear, friendly format."""


def run_weather_agent(query: str) -> str:
    """Run the weather agent with the given query.

    Args:
        query: User's weather question.

    Returns:
        Agent's text response.
    """
    model = BedrockModel(
        model_id=os.getenv("BEDROCK_MODEL_ID", "us.anthropic.claude-sonnet-4-20250514-v1:0"),
        region_name=os.getenv("AWS_REGION", "us-east-1"),
    )

    with GatewayMCPClient() as gateway:
        tools = gateway.tools
        agent = Agent(
            model=model,
            tools=tools,
            system_prompt=SYSTEM_PROMPT,
        )

        result = agent(query)
        return str(result)

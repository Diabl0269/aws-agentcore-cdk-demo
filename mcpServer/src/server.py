"""FastMCP Server with weather tools for AgentCore Demo."""

import sys

import structlog
from mcp.server.fastmcp import FastMCP

from src.tools import weather_tools

structlog.configure(
    processors=[
        structlog.stdlib.filter_by_level,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.stdlib.PositionalArgumentsFormatter(),
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        structlog.processors.UnicodeDecoder(),
        structlog.processors.JSONRenderer(),
    ],
    context_class=dict,
    logger_factory=structlog.stdlib.LoggerFactory(),
    cache_logger_on_first_use=True,
)

logger = structlog.get_logger()
mcp = FastMCP(host="0.0.0.0", stateless_http=True)


@mcp.tool()
def get_current_weather(city: str) -> dict:
    """Get current weather for a city. Returns temperature, humidity, wind speed, and conditions."""
    logger.info("Tool called: get_current_weather", city=city)
    return weather_tools.get_current_weather(city)


@mcp.tool()
def get_forecast(city: str, days: int = 3) -> dict:
    """Get weather forecast for a city. Returns daily forecasts with temperature and conditions."""
    logger.info("Tool called: get_forecast", city=city, days=days)
    return weather_tools.get_forecast(city, days)


def main() -> None:
    """Run the MCP server."""
    try:
        logger.info("Starting Weather MCP server", host="0.0.0.0", port=8000, stateless_http=True)
        mcp.run(transport="streamable-http")
    except Exception as e:
        logger.error("Server error", error=str(e), exc_info=True)
        sys.exit(1)


if __name__ == "__main__":
    main()

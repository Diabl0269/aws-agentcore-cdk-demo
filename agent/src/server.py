"""Weather Agent server for AWS AgentCore Runtime."""

import os
import logging

from bedrock_agentcore.runtime import BedrockAgentCoreApp

from app_pkg.src.agent import run_weather_agent

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger(__name__)

app = BedrockAgentCoreApp()


@app.entrypoint
def invoke(payload, context=None):
    """Invoke the weather assistant agent.

    Args:
        payload: Dict with 'query' key containing the user's question.
        context: Optional RequestContext from AgentCore.

    Returns:
        Dict with the agent's response.
    """
    query = payload.get("query", "")
    if not query:
        return {"success": False, "error": "Missing 'query' in payload"}

    logger.info("Received query: %s", query)

    try:
        result = run_weather_agent(query)
        return {"success": True, "response": result}
    except Exception as e:
        logger.error("Agent error: %s", e, exc_info=True)
        return {"success": False, "error": str(e)}


if __name__ == "__main__":
    logger.info("Starting Weather Agent server...")
    app.run()

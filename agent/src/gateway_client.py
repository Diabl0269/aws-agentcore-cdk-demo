"""Gateway MCP Client for connecting to AgentCore Gateway.

Uses OAuth2/Cognito authentication with client credentials flow.
Configuration is loaded from environment variables set by AgentCore Runtime.
"""

import os
import base64
import logging
from typing import Callable, List, Optional

import requests
from mcp.client.streamable_http import streamablehttp_client
from strands.tools.mcp import MCPClient

logger = logging.getLogger(__name__)


class GatewayMCPClient:
    """MCP Client wrapper for AgentCore Gateway connection.

    Handles OAuth2 authentication via Cognito client credentials flow and provides
    a context manager interface for the MCPClient lifecycle.

    Configuration is loaded from environment variables:
    - GATEWAY_ID: AgentCore Gateway ID
    - AWS_REGION: AWS region (defaults to us-east-1)
    - COGNITO_CLIENT_ID: Cognito Client ID
    - COGNITO_CLIENT_SECRET: Cognito Client Secret
    - COGNITO_DOMAIN: Cognito Domain prefix
    - ENV_NAME: Environment name (for OAuth scopes)
    """

    def __init__(
        self,
        gateway_id: Optional[str] = None,
        region: Optional[str] = None,
    ):
        self.gateway_id = gateway_id or os.getenv("GATEWAY_ID")
        self.region = region or os.getenv("AWS_REGION", "us-east-1")
        self.env_name = os.getenv("ENV_NAME", "dev")

        self.client_id = os.getenv("COGNITO_CLIENT_ID")
        self.client_secret = os.getenv("COGNITO_CLIENT_SECRET")
        self.cognito_domain = os.getenv("COGNITO_DOMAIN")

        self._mcp_client: Optional[MCPClient] = None
        self._access_token: Optional[str] = None

        self._validate_config()

    def _validate_config(self) -> None:
        if not self.gateway_id:
            raise ValueError("Missing required configuration: GATEWAY_ID")
        if not self.client_id or not self.client_secret:
            raise ValueError("Missing required configuration: COGNITO_CLIENT_ID or COGNITO_CLIENT_SECRET")
        if not self.cognito_domain:
            raise ValueError("Missing required configuration: COGNITO_DOMAIN")

    @property
    def gateway_url(self) -> str:
        return f"https://{self.gateway_id}.gateway.bedrock-agentcore.{self.region}.amazonaws.com/mcp"

    @property
    def token_endpoint(self) -> str:
        return f"https://{self.cognito_domain}.auth.{self.region}.amazoncognito.com/oauth2/token"

    def _get_oauth_token(self) -> str:
        scopes = f"acdemo-{self.env_name}-gateway/read acdemo-{self.env_name}-gateway/write"

        credentials = f"{self.client_id}:{self.client_secret}"
        encoded_credentials = base64.b64encode(credentials.encode()).decode()

        headers = {
            "Content-Type": "application/x-www-form-urlencoded",
            "Authorization": f"Basic {encoded_credentials}",
        }

        data = {
            "grant_type": "client_credentials",
            "scope": scopes,
        }

        try:
            response = requests.post(
                self.token_endpoint,
                headers=headers,
                data=data,
                timeout=10,
            )
            response.raise_for_status()

            token_data = response.json()
            access_token = token_data.get("access_token")

            if not access_token:
                raise RuntimeError(f"No access_token in response: {token_data}")

            expires_in = token_data.get("expires_in", "unknown")
            logger.info("OAuth token obtained (expires in %ss)", expires_in)

            return access_token

        except requests.exceptions.RequestException as e:
            logger.error("Failed to obtain OAuth token: %s", e)
            raise RuntimeError(f"Failed to obtain OAuth token from Cognito: {e}") from e

    def _create_client_factory(self) -> Callable:
        if not self._access_token:
            self._access_token = self._get_oauth_token()

        gateway_url = self.gateway_url
        access_token = self._access_token

        def factory():
            return streamablehttp_client(
                url=gateway_url,
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json",
                },
            )

        return factory

    def connect(self) -> "GatewayMCPClient":
        logger.info("Connecting to Gateway %s", self.gateway_url)
        self._mcp_client = MCPClient(self._create_client_factory())
        self._mcp_client.__enter__()
        logger.info("Connected to Gateway successfully")
        return self

    def disconnect(self) -> None:
        if self._mcp_client:
            logger.info("Disconnecting from Gateway")
            self._mcp_client.__exit__(None, None, None)
            self._mcp_client = None
            self._access_token = None

    def __enter__(self) -> "GatewayMCPClient":
        return self.connect()

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.disconnect()

    def list_tools(self) -> List:
        if not self._mcp_client:
            raise RuntimeError("Not connected. Use 'with' statement or call connect() first.")
        tools = self._mcp_client.list_tools_sync()
        logger.info("Listed %d tools from Gateway", len(tools))
        return tools

    @property
    def tools(self) -> List:
        return self.list_tools()

    @property
    def mcp_client(self) -> Optional[MCPClient]:
        return self._mcp_client

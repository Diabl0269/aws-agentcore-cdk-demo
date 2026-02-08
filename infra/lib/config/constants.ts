export const RESOURCE_PREFIXES = {
  APP: 'acdemo',
  MCP_RUNTIME: 'acdemomcp',
  AGENT: 'acdemo-agent',
} as const;

export const RESOURCE_NAMES = {
  // Cognito
  USER_POOL: (env: string) => `${RESOURCE_PREFIXES.APP}-${env}-user-pool`,
  COGNITO_DOMAIN: (env: string, account: string) => `${RESOURCE_PREFIXES.APP}-${env}-${account}`,
  RUNTIME_CLIENT: (env: string) => `${RESOURCE_PREFIXES.APP}-${env}-runtime-client`,
  GATEWAY_CLIENT: (env: string) => `${RESOURCE_PREFIXES.APP}-${env}-gateway-client`,
  GATEWAY_RESOURCE_SERVER: (env: string) => `${RESOURCE_PREFIXES.APP}-${env}-gateway`,
  GATEWAY_SCOPES: (env: string) => ({
    READ: `${RESOURCE_PREFIXES.APP}-${env}-gateway/read`,
    WRITE: `${RESOURCE_PREFIXES.APP}-${env}-gateway/write`,
  }),

  // AgentCore
  OAUTH_PROVIDER: (env: string) => `${RESOURCE_PREFIXES.APP}-mcp-oauth-${env}`,
  MCP_RUNTIME: (env: string) => `${RESOURCE_PREFIXES.MCP_RUNTIME}runtime${env}`,
  GATEWAY: (env: string) => `${RESOURCE_PREFIXES.APP}-gateway-${env}`,
  MCP_TARGET: (env: string) => `${RESOURCE_PREFIXES.MCP_RUNTIME}runtime${env}`,
  MCP_TOOLS: (env: string) => `${RESOURCE_PREFIXES.APP}-mcp-tools-${env}`,
  GATEWAY_INVOKE_POLICY: (env: string) => `gateway-invoke-mcp-${env}`,

  // Agent Runtime Policies
  AGENT_INVOKE_GATEWAY_POLICY: (env: string) => `agent-invoke-gateway-${env}`,
  AGENT_INVOKE_BEDROCK_POLICY: (env: string) => `agent-invoke-bedrock-${env}`,
  AGENT_CLOUDWATCH_LOGS_POLICY: (env: string) => `agent-cloudwatch-logs-${env}`,
  AGENT_XRAY_POLICY: (env: string) => `agent-xray-${env}`,
  AGENT_CLOUDWATCH_METRICS_POLICY: (env: string) => `agent-cloudwatch-metrics-${env}`,

  // Monitoring
  ALARM_TOPIC: (env: string) => `${RESOURCE_PREFIXES.AGENT}-alarms-${env}`,
  DASHBOARD: (env: string) => `${RESOURCE_PREFIXES.AGENT}-monitoring-${env}`,
  ERROR_ALARM: (env: string) => `${RESOURCE_PREFIXES.AGENT}-error-rate-${env}`,
  LATENCY_ALARM: (env: string) => `${RESOURCE_PREFIXES.AGENT}-latency-${env}`,
  APIGW_ALARM: (env: string) => `${RESOURCE_PREFIXES.AGENT}-apigw-5xx-${env}`,
} as const;

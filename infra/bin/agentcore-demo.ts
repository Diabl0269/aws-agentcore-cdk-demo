#!/usr/bin/env node
import 'source-map-support/register';

import * as cdk from 'aws-cdk-lib';
import { config as dotenvConfig } from 'dotenv';
import * as path from 'path';

import { environments } from '../lib/config/environments';
import { AgentCoreStack } from '../lib/stacks/agentcore-stack';
import { CognitoStack } from '../lib/stacks/cognito-stack';
import { MonitoringStack } from '../lib/stacks/monitoring-stack';

// Load environment variables from .env file in the infra directory
dotenvConfig({ path: path.join(__dirname, '..', '.env') });

const app = new cdk.App();

const envName = app.node.tryGetContext('env') || 'dev';
if (!environments[envName]) {
  throw new Error(`Unknown environment: ${envName}. Available: ${Object.keys(environments).join(', ')}`);
}

const config = environments[envName];
const stackEnv = { account: config.account, region: config.region };

console.log(`\nAgentCore Demo Infrastructure [${envName}]`);
console.log(`Account: ${config.account} | Region: ${config.region}`);
console.log(`Log Retention: ${config.logRetentionDays}d\n`);

const cognitoStack = new CognitoStack(app, `AcDemoCognitoStack-${envName}`, {
  env: stackEnv,
  config,
  description: 'AgentCore Demo Cognito Stack - Authentication for Runtime and Gateway',
});

const agentCoreStack = new AgentCoreStack(app, `AcDemoAgentCoreStack-${envName}`, {
  env: stackEnv,
  config,
  cognito: cognitoStack,
  description: 'AgentCore Demo Stack - Runtime, Gateway, and MCP Server',
});
agentCoreStack.addDependency(cognitoStack);

const monitoringStack = new MonitoringStack(app, `AcDemoMonitoringStack-${envName}`, {
  env: stackEnv,
  config,
  mcpRuntimeName: agentCoreStack.mcpRuntime.agentRuntimeName,
  gatewayApiId: agentCoreStack.gateway.gatewayId,
  description: 'AgentCore Demo Monitoring Stack - CloudWatch dashboard and alarms',
});
monitoringStack.addDependency(agentCoreStack);

app.synth();

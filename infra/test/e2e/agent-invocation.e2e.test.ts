/**
 * E2E Tests - Agent Invocation
 */

import { getStackOutputs } from './setup';

const region = process.env.TEST_REGION || 'us-east-1';
const envName = process.env.TEST_ENV || 'dev';

describe('Agent Invocation E2E Tests', () => {
  let agentRuntimeArn: string;
  let agentRuntimeEndpoint: string;
  let gatewayArn: string;

  beforeAll(async () => {
    console.log(`Testing agent in region: ${region}, environment: ${envName}`);

    const outputs = await getStackOutputs(`AcDemoAgentCoreStack-${envName}`);

    agentRuntimeArn = outputs.AgentRuntimeArn;
    agentRuntimeEndpoint = outputs.AgentRuntimeEndpoint;
    gatewayArn = outputs.GatewayArn;
  }, 60000);

  describe('Agent Configuration', () => {
    test('agent runtime ARN is defined and properly formatted', () => {
      expect(agentRuntimeArn).toBeDefined();
      expect(agentRuntimeArn).toContain('arn:');
      expect(agentRuntimeArn).toContain('bedrock-agentcore');
    });

    test('agent runtime endpoint is defined', () => {
      expect(agentRuntimeEndpoint).toBeDefined();
      expect(agentRuntimeEndpoint.length).toBeGreaterThan(0);
    });

    test('gateway ARN is defined', () => {
      expect(gatewayArn).toBeDefined();
      expect(gatewayArn).toContain('gateway');
    });
  });

  describe('Agent Health Check', () => {
    test('agent resources are deployed', () => {
      expect(agentRuntimeArn).toBeDefined();
      expect(gatewayArn).toBeDefined();
    });

    test.todo('can invoke agent with weather query');
    test.todo('agent responds with weather data');
  });
});

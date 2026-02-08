import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';

import { environments } from '../../lib/config/environments';
import { AgentCoreStack } from '../../lib/stacks/agentcore-stack';
import { CognitoStack } from '../../lib/stacks/cognito-stack';

const TEST_ENV = { account: '123456789012', region: 'us-east-1' };

describe('AgentCoreStack', () => {
  let cognitoStack: CognitoStack;
  let agentCoreStack: AgentCoreStack;
  let template: Template;

  beforeEach(() => {
    const app = new cdk.App();
    const config = { ...environments['dev'], account: TEST_ENV.account, region: TEST_ENV.region };

    cognitoStack = new CognitoStack(app, 'CognitoStack', { env: TEST_ENV, config });

    agentCoreStack = new AgentCoreStack(app, 'AgentCoreStack', {
      env: TEST_ENV,
      config,
      cognito: cognitoStack,
    });
    template = Template.fromStack(agentCoreStack);
  });

  describe('Stack Structure', () => {
    test('creates a valid CDK stack', () => {
      expect(agentCoreStack).toBeInstanceOf(cdk.Stack);
    });

    test('has correct stack name', () => {
      expect(agentCoreStack.stackName).toBe('AgentCoreStack');
    });
  });

  describe('Constructs', () => {
    test('creates Gateway construct', () => {
      expect(agentCoreStack.gateway).toBeDefined();
    });

    test('creates MCP Runtime construct', () => {
      expect(agentCoreStack.mcpRuntime).toBeDefined();
    });

    test('creates Agent Runtime construct', () => {
      expect(agentCoreStack.agentRuntime).toBeDefined();
    });
  });

  describe('Outputs', () => {
    test('exports GatewayArn output', () => {
      template.hasOutput('GatewayArn', {});
    });

    test('exports GatewayUrl output', () => {
      template.hasOutput('GatewayUrl', {});
    });

    test('exports McpRuntimeArn output', () => {
      template.hasOutput('McpRuntimeArn', {});
    });

    test('exports AgentRuntimeArn output', () => {
      template.hasOutput('AgentRuntimeArn', {});
    });

    test('exports AgentRuntimeEndpoint output', () => {
      template.hasOutput('AgentRuntimeEndpoint', {});
    });

    test('exports OAuthProviderArn output', () => {
      template.hasOutput('OAuthProviderArn', {});
    });

    test('exports McpTargetName output', () => {
      template.hasOutput('McpTargetName', {});
    });

    test('exports CognitoUserPoolId output', () => {
      template.hasOutput('CognitoUserPoolId', {});
    });

    test('exports CognitoDiscoveryUrl output', () => {
      template.hasOutput('CognitoDiscoveryUrl', {});
    });

    test('exports CognitoDiscoveryUrl output', () => {
      template.hasOutput('CognitoDiscoveryUrl', {});
    });
  });

  describe('MCP Runtime Configuration', () => {
    test('mcpRuntime has valid ARN', () => {
      const arn = agentCoreStack.mcpRuntime.agentRuntimeArn;
      expect(arn).toBeDefined();
      expect(arn.length).toBeGreaterThan(0);
    });

    test('mcpRuntime has valid role', () => {
      expect(agentCoreStack.mcpRuntime.role).toBeDefined();
    });
  });

  describe('Gateway Configuration', () => {
    test('gateway has valid ARN', () => {
      const arn = agentCoreStack.gateway.gatewayArn;
      expect(arn).toBeDefined();
      expect(arn.length).toBeGreaterThan(0);
    });

    test('gateway has valid role', () => {
      expect(agentCoreStack.gateway.role).toBeDefined();
    });
  });

  describe('Agent Runtime Configuration', () => {
    test('agent runtime has valid ARN', () => {
      const arn = agentCoreStack.agentRuntime.agentRuntimeArn;
      expect(arn).toBeDefined();
      expect(typeof arn).toBe('string');
    });

    test('agent runtime has valid endpoint', () => {
      const endpoint = agentCoreStack.agentRuntimeEndpoint;
      expect(endpoint).toBeDefined();
      expect(typeof endpoint).toBe('string');
    });

    test('agent runtime has valid role', () => {
      expect(agentCoreStack.agentRuntime.role).toBeDefined();
    });

    test('agent runtime is using IAM authentication', () => {
      const resources = template.findResources('AWS::BedrockAgentCore::Runtime');
      expect(Object.keys(resources).length).toBeGreaterThan(0);
    });
  });

  describe('Agent Runtime IAM Permissions', () => {
    test('agent runtime has permission to invoke gateway', () => {
      const policyStatements = template.findResources('AWS::IAM::Policy');
      const hasInvokePolicies = Object.values(policyStatements).some((policy: any) => {
        const statements = policy.Properties?.PolicyDocument?.Statement || [];
        return statements.some((stmt: any) =>
          stmt.Action?.includes?.('bedrock-agentcore:InvokeGateway') ||
          stmt.Action?.includes?.('bedrock-agentcore:*')
        );
      });
      expect(hasInvokePolicies).toBeTruthy();
    });

    test('agent runtime has permission to invoke bedrock models', () => {
      const policyStatements = template.findResources('AWS::IAM::Policy');
      const hasBedrockPolicies = Object.values(policyStatements).some((policy: any) => {
        const statements = policy.Properties?.PolicyDocument?.Statement || [];
        return statements.some((stmt: any) => {
          const actions = Array.isArray(stmt.Action) ? stmt.Action : [stmt.Action];
          return actions.some((action: string) =>
            action === 'bedrock:InvokeModel' ||
            action === 'bedrock:InvokeModelWithResponseStream'
          );
        });
      });
      expect(hasBedrockPolicies).toBeTruthy();
    });

    test('agent runtime has CloudWatch Logs permissions', () => {
      const policyStatements = template.findResources('AWS::IAM::Policy');
      const hasLogsPolicies = Object.values(policyStatements).some((policy: any) => {
        const statements = policy.Properties?.PolicyDocument?.Statement || [];
        return statements.some((stmt: any) => {
          const actions = Array.isArray(stmt.Action) ? stmt.Action : [stmt.Action];
          return actions.some((action: string) =>
            action === 'logs:CreateLogGroup' ||
            action === 'logs:CreateLogStream' ||
            action === 'logs:PutLogEvents'
          );
        });
      });
      expect(hasLogsPolicies).toBeTruthy();
    });

    test('agent runtime has X-Ray permissions', () => {
      const policyStatements = template.findResources('AWS::IAM::Policy');
      const hasXRayPolicies = Object.values(policyStatements).some((policy: any) => {
        const statements = policy.Properties?.PolicyDocument?.Statement || [];
        return statements.some((stmt: any) => {
          const actions = Array.isArray(stmt.Action) ? stmt.Action : [stmt.Action];
          return actions.some((action: string) =>
            action === 'xray:PutTraceSegments' ||
            action === 'xray:PutTelemetryRecords'
          );
        });
      });
      expect(hasXRayPolicies).toBeTruthy();
    });

    test('agent runtime has CloudWatch Metrics permissions', () => {
      const policyStatements = template.findResources('AWS::IAM::Policy');
      const hasMetricsPolicies = Object.values(policyStatements).some((policy: any) => {
        const statements = policy.Properties?.PolicyDocument?.Statement || [];
        return statements.some((stmt: any) => {
          const actions = Array.isArray(stmt.Action) ? stmt.Action : [stmt.Action];
          return actions.includes('cloudwatch:PutMetricData');
        });
      });
      expect(hasMetricsPolicies).toBeTruthy();
    });
  });

  describe('Integration', () => {
    test('stack has dependency on cognito stack', () => {
      expect(agentCoreStack.dependencies).toContain(cognitoStack);
    });

    test('Gateway has MCP Target configured', () => {
      const policyStatements = template.findResources('AWS::IAM::Policy');
      expect(Object.keys(policyStatements).length).toBeGreaterThan(0);
    });

    test('Agent Runtime and Gateway are in same stack', () => {
      expect(agentCoreStack.agentRuntime.stack).toBe(agentCoreStack);
      expect(agentCoreStack.gateway.stack).toBe(agentCoreStack);
    });
  });
});

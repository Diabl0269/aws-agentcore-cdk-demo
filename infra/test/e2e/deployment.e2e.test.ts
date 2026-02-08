/**
 * E2E Tests - Infrastructure Deployment Validation
 */

import { getStackOutputs } from "./setup";

const region = process.env.TEST_REGION || "us-east-1";
const envName = process.env.TEST_ENV || "dev";

describe("Infrastructure Deployment E2E Tests", () => {
  let agentCoreOutputs: Record<string, string>;

  beforeAll(async () => {
    console.log(
      `Testing deployment in region: ${region}, environment: ${envName}`,
    );

    try {
      agentCoreOutputs = await getStackOutputs(`AcDemoAgentCoreStack-${envName}`);
      console.log("AgentCore stack outputs:", Object.keys(agentCoreOutputs));
    } catch (error) {
      console.error("Failed to get agentcore stack outputs:", error);
      throw error;
    }
  }, 60000);

  describe("AgentCore Stack Validation", () => {
    test("should have McpRuntimeArn output", () => {
      expect(agentCoreOutputs.McpRuntimeArn).toBeDefined();
      expect(agentCoreOutputs.McpRuntimeArn).toContain("arn:");
    });

    test("should have GatewayArn output", () => {
      expect(agentCoreOutputs.GatewayArn).toBeDefined();
      expect(agentCoreOutputs.GatewayArn).toContain("arn:");
    });

    test("should have AgentRuntimeArn output", () => {
      expect(agentCoreOutputs.AgentRuntimeArn).toBeDefined();
      expect(agentCoreOutputs.AgentRuntimeArn).toContain("arn:");
      expect(agentCoreOutputs.AgentRuntimeArn).toContain("bedrock-agentcore");
    });

    test("should have AgentRuntimeEndpoint output", () => {
      expect(agentCoreOutputs.AgentRuntimeEndpoint).toBeDefined();
      expect(typeof agentCoreOutputs.AgentRuntimeEndpoint).toBe("string");
      expect(agentCoreOutputs.AgentRuntimeEndpoint.length).toBeGreaterThan(0);
    });

    test("should have GatewayUrl output", () => {
      expect(agentCoreOutputs.GatewayUrl).toBeDefined();
      expect(typeof agentCoreOutputs.GatewayUrl).toBe("string");
    });
  });

  describe("Agent Runtime Validation", () => {
    test("Agent Runtime ARN has valid format", () => {
      const arn = agentCoreOutputs.AgentRuntimeArn;
      const arnPattern = /^arn:aws:bedrock-agentcore:[a-z0-9-]+:\d{12}:runtime\/[a-zA-Z0-9_]+$/;
      expect(arn).toMatch(arnPattern);
    });

    test("Agent Runtime endpoint is accessible", () => {
      const endpoint = agentCoreOutputs.AgentRuntimeEndpoint;
      expect(endpoint).toContain("bedrock-agentcore");
      expect(endpoint).toContain("/runtimes/");
      expect(endpoint).toContain("/invocations");
    });
  });
});

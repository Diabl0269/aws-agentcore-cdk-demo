/**
 * E2E Tests - MCP Weather Tools
 */

import { getStackOutputs } from './setup';

const envName = process.env.TEST_ENV || 'dev';

describe('MCP Weather Tools E2E Tests', () => {
  beforeAll(async () => {
    const outputs = await getStackOutputs(`AcDemoAgentCoreStack-${envName}`);
    expect(outputs.McpRuntimeArn).toBeDefined();
  }, 60000);

  describe.skip('get_current_weather tool', () => {
    test.todo('should return weather for a valid city');
    test.todo('should handle unknown city gracefully');
  });

  describe.skip('get_forecast tool', () => {
    test.todo('should return forecast for a valid city');
    test.todo('should support configurable forecast days');
  });
});

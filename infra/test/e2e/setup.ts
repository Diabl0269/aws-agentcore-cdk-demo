/**
 * E2E Test Setup - CloudFormation Stack Utilities
 * Provides utilities for discovering stack outputs and waiting for stack readiness
 */

import {
  CloudFormationClient,
  DescribeStacksCommand,
  DescribeStacksCommandInput,
} from '@aws-sdk/client-cloudformation';

const region = process.env.TEST_REGION || 'us-east-1';
const cfnClient = new CloudFormationClient({ region });

/**
 * Get stack outputs by stack name
 * @param stackName Name of the CloudFormation stack
 * @returns Promise<Record<string, string>> Map of output key -> value
 */
export async function getStackOutputs(stackName: string): Promise<Record<string, string>> {
  try {
    const input: DescribeStacksCommandInput = {
      StackName: stackName,
    };
    const response = await cfnClient.send(new DescribeStacksCommand(input));

    const outputs: Record<string, string> = {};
    response.Stacks?.[0]?.Outputs?.forEach((output) => {
      if (output.OutputKey && output.OutputValue) {
        outputs[output.OutputKey] = output.OutputValue;
      }
    });

    return outputs;
  } catch (error) {
    throw new Error(`Failed to get stack outputs for ${stackName}: ${error}`);
  }
}

/**
 * Poll stack status until it's ready or timeout
 * @param stackName Name of the CloudFormation stack
 * @param maxWaitMs Maximum time to wait in milliseconds (default: 300000 = 5 minutes)
 * @returns Promise<void> Resolves when stack is ready
 * @throws Error if stack enters failed state or timeout occurs
 */
export async function waitForStackReady(stackName: string, maxWaitMs = 300000): Promise<void> {
  const startTime = Date.now();
  const pollInterval = 10000; // 10 seconds

  while (Date.now() - startTime < maxWaitMs) {
    try {
      const input: DescribeStacksCommandInput = {
        StackName: stackName,
      };
      const response = await cfnClient.send(new DescribeStacksCommand(input));

      const status = response.Stacks?.[0]?.StackStatus;

      // Check for successful completion
      if (status?.endsWith('_COMPLETE') && !status.includes('ROLLBACK')) {
        console.log(`Stack ${stackName} is ready (status: ${status})`);
        return;
      }

      // Check for failed states
      if (status?.includes('FAILED') || status?.includes('ROLLBACK')) {
        const reason = response.Stacks?.[0]?.StackStatusReason;
        throw new Error(`Stack ${stackName} in failed state: ${status}. Reason: ${reason}`);
      }

      console.log(`Stack ${stackName} status: ${status}. Waiting...`);

      // Wait before polling again
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    } catch (error) {
      // If it's our custom error, throw it
      if (error instanceof Error && error.message.includes('in failed state')) {
        throw error;
      }
      // For other errors (e.g., stack not found yet), continue polling
      console.log(`Polling error (will retry): ${error}`);
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    }
  }

  throw new Error(`Timeout waiting for stack ${stackName} after ${maxWaitMs}ms`);
}

/**
 * Get stack output value by key
 * @param stackName Name of the CloudFormation stack
 * @param outputKey Key of the output to retrieve
 * @returns Promise<string | undefined> Output value or undefined if not found
 */
export async function getStackOutput(stackName: string, outputKey: string): Promise<string | undefined> {
  const outputs = await getStackOutputs(stackName);
  return outputs[outputKey];
}

/**
 * Check if a stack exists
 * @param stackName Name of the CloudFormation stack
 * @returns Promise<boolean> True if stack exists, false otherwise
 */
export async function stackExists(stackName: string): Promise<boolean> {
  try {
    const input: DescribeStacksCommandInput = {
      StackName: stackName,
    };
    await cfnClient.send(new DescribeStacksCommand(input));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('does not exist')) {
      return false;
    }
    throw error;
  }
}

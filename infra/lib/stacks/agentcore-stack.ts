// Step 1-4 imports
import * as path from "node:path";

import * as agentcore from "@aws-cdk/aws-bedrock-agentcore-alpha";
import * as cdk from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import * as cr from "aws-cdk-lib/custom-resources";
import { Construct } from "constructs";

import { EnvironmentConfig } from "../config/environments";
import { RESOURCE_NAMES } from "../config/constants";
import { CognitoStack } from "./cognito-stack";

/**
 * URL-encode a CloudFormation token using intrinsic functions.
 * This works at deploy time, unlike JavaScript's encodeURI() which runs at synth time.
 *
 * Replaces: : → %3A, / → %2F
 */
function cfnUrlEncode(value: string): string {
  const colonEncoded = cdk.Fn.join("%3A", cdk.Fn.split(":", value));
  return cdk.Fn.join("%2F", cdk.Fn.split("/", colonEncoded));
}

export interface AgentCoreStackProps extends cdk.StackProps {
  config: EnvironmentConfig;
  cognito: CognitoStack;
}

/**
 * AgentCore Demo stack using L2 constructs.
 *
 * This stack:
 * - Uses existing Cognito from CognitoStack for authentication
 * - Creates Gateway with explicit JWT authorizer
 * - Inline OAuth2CredentialProvider custom resource
 * - MCP Runtime with OAuth authentication (weather tools)
 * - Main Agent Runtime with IAM authentication
 */
export class AgentCoreStack extends cdk.Stack {
  public readonly gateway: agentcore.Gateway;
  public readonly mcpRuntime: agentcore.Runtime;
  public readonly mcpRuntimeEndpoint: string;
  public readonly agentRuntime: agentcore.Runtime;
  public agentRuntimeEndpoint: string;

  constructor(scope: Construct, id: string, props: AgentCoreStackProps) {
    super(scope, id, props);

    const { config, cognito } = props;

    const gatewayClientId = cognito.gatewayClient.userPoolClientId;
    const gatewayClientSecret = cognito.gatewayClient.userPoolClientSecret;
    const oauthScopes = cognito.getGatewayScopes(config.envName);

    cdk.Tags.of(this).add("Stack", "AgentCore");

    // ============================================================================
    // STEP 1: OAuth2CredentialProvider (CDK Custom Resource)
    // ============================================================================
    const oauthProviderName = RESOURCE_NAMES.OAUTH_PROVIDER(config.envName);

    const cognitoDomain = cognito.domain.domainName;
    const issuer = `https://cognito-idp.${this.region}.amazonaws.com/${cognito.userPool.userPoolId}`;
    const authorizationEndpoint = `https://${cognitoDomain}.auth.${this.region}.amazoncognito.com/oauth2/authorize`;
    const tokenEndpoint = `https://${cognitoDomain}.auth.${this.region}.amazoncognito.com/oauth2/token`;

    const oauthProvider = new cr.AwsCustomResource(this, "OAuthProvider", {
      resourceType: "Custom::OAuth2CredentialProvider",
      installLatestAwsSdk: true,
      onCreate: {
        service: "bedrock-agentcore-control",
        action: "CreateOauth2CredentialProvider",
        parameters: {
          name: oauthProviderName,
          credentialProviderVendor: "CustomOauth2",
          oauth2ProviderConfigInput: {
            customOauth2ProviderConfig: {
              oauthDiscovery: {
                authorizationServerMetadata: {
                  issuer: issuer,
                  authorizationEndpoint: authorizationEndpoint,
                  tokenEndpoint: tokenEndpoint,
                  tokenEndpointAuthMethods: ["client_secret_basic"],
                },
              },
              clientId: gatewayClientId,
              clientSecret: gatewayClientSecret.unsafeUnwrap(),
            },
          },
        },
        physicalResourceId: cr.PhysicalResourceId.of(oauthProviderName),
      },
      onDelete: {
        service: "bedrock-agentcore-control",
        action: "DeleteOauth2CredentialProvider",
        parameters: {
          name: oauthProviderName,
        },
      },
      policy: cr.AwsCustomResourcePolicy.fromStatements([
        new iam.PolicyStatement({
          actions: [
            "bedrock-agentcore:CreateOauth2CredentialProvider",
            "bedrock-agentcore:DeleteOauth2CredentialProvider",
            "bedrock-agentcore:GetOauth2CredentialProvider",
            "bedrock-agentcore:CreateTokenVault",
            "bedrock-agentcore:GetTokenVault",
          ],
          resources: ["*"],
        }),
        new iam.PolicyStatement({
          actions: [
            "secretsmanager:CreateSecret",
            "secretsmanager:DeleteSecret",
            "secretsmanager:GetSecretValue",
            "secretsmanager:PutSecretValue",
          ],
          resources: [
            `arn:aws:secretsmanager:${cdk.Aws.REGION}:${cdk.Aws.ACCOUNT_ID}:secret:bedrock-agentcore-identity*`,
          ],
        }),
      ]),
      timeout: cdk.Duration.minutes(5),
    });

    const oauthProviderArn = `arn:aws:bedrock-agentcore:${this.region}:${this.account}:token-vault/default/oauth2credentialprovider/${oauthProviderName}`;
    const oauthSecretArn = `arn:aws:secretsmanager:${this.region}:${this.account}:secret:bedrock-agentcore-identity!default/oauth2/${oauthProviderName}`;

    new cdk.CfnOutput(this, "OAuthProviderArn", {
      value: oauthProviderArn,
      exportName: `${id}-OAuthProviderArn`,
    });

    // ============================================================================
    // STEP 2: MCP Runtime with Cognito authentication
    // ============================================================================
    this.mcpRuntime = new agentcore.Runtime(this, "McpRuntime", {
      runtimeName: RESOURCE_NAMES.MCP_RUNTIME(config.envName),
      agentRuntimeArtifact: agentcore.AgentRuntimeArtifact.fromAsset(
        path.join(__dirname, "..", "..", "..", "mcpServer"),
      ),
      protocolConfiguration: agentcore.ProtocolType.MCP,
      authorizerConfiguration:
        agentcore.RuntimeAuthorizerConfiguration.usingCognito(
          cognito.userPool,
          [cognito.gatewayClient],
        ),
      networkConfiguration:
        agentcore.RuntimeNetworkConfiguration.usingPublicNetwork(),
    });

    new cdk.CfnOutput(this, "McpRuntimeArn", {
      value: this.mcpRuntime.agentRuntimeArn,
      exportName: `${id}-McpRuntimeArn`,
    });

    // ============================================================================
    // STEP 3: Gateway with Cognito authorizer
    // ============================================================================
    this.gateway = new agentcore.Gateway(this, "Gateway", {
      gatewayName: RESOURCE_NAMES.GATEWAY(config.envName),
      protocolConfiguration: new agentcore.McpProtocolConfiguration({
        searchType: agentcore.McpGatewaySearchType.SEMANTIC,
        supportedVersions: [agentcore.MCPProtocolVersion.MCP_2025_03_26],
      }),
      authorizerConfiguration: agentcore.GatewayAuthorizer.usingCognito({
        userPool: cognito.userPool,
        allowedClients: [cognito.gatewayClient],
      }),
      exceptionLevel: agentcore.GatewayExceptionLevel.DEBUG,
    });

    new cdk.CfnOutput(this, "GatewayArn", {
      value: this.gateway.gatewayArn,
      exportName: `${id}-GatewayArn`,
    });
    new cdk.CfnOutput(this, "GatewayUrl", {
      value: this.gateway.gatewayUrl ?? "N/A",
      exportName: `${id}-GatewayUrl`,
    });

    // ============================================================================
    // STEP 4: MCP Target (connects Gateway to MCP Runtime with OAuth)
    // ============================================================================
    const urlEncodedRuntimeArn = cfnUrlEncode(this.mcpRuntime.agentRuntimeArn);

    this.mcpRuntimeEndpoint = cdk.Fn.join("", [
      "https://bedrock-agentcore.",
      this.region,
      ".amazonaws.com/runtimes/",
      urlEncodedRuntimeArn,
      "/invocations",
    ]);

    const mcpTarget = this.gateway.addMcpServerTarget("McpTarget", {
      gatewayTargetName: RESOURCE_NAMES.MCP_TARGET(config.envName),
      endpoint: this.mcpRuntimeEndpoint,
      credentialProviderConfigurations: [
        agentcore.GatewayCredentialProvider.fromOauthIdentityArn({
          providerArn: oauthProviderArn,
          secretArn: oauthSecretArn,
          scopes: oauthScopes,
        }),
      ],
    });

    mcpTarget.node.addDependency(oauthProvider);
    mcpTarget.node.addDependency(this.mcpRuntime);

    const gatewayInvokePolicy = new iam.Policy(this, "GatewayInvokeMcpPolicy", {
      policyName: RESOURCE_NAMES.GATEWAY_INVOKE_POLICY(config.envName),
      statements: [
        new iam.PolicyStatement({
          actions: ["bedrock-agentcore:InvokeAgentRuntime"],
          resources: [
            this.mcpRuntime.agentRuntimeArn,
            `${this.mcpRuntime.agentRuntimeArn}/*`,
          ],
        }),
        new iam.PolicyStatement({
          actions: [
            "bedrock-agentcore:GetWorkloadAccessToken",
            "bedrock-agentcore:GetResourceOauth2Token",
          ],
          resources: [
            `arn:aws:bedrock-agentcore:${this.region}:${this.account}:workload-identity-directory/default`,
            `arn:aws:bedrock-agentcore:${this.region}:${this.account}:workload-identity-directory/default/*`,
            `arn:aws:bedrock-agentcore:${this.region}:${this.account}:token-vault/default`,
            `arn:aws:bedrock-agentcore:${this.region}:${this.account}:token-vault/default/*`,
          ],
        }),
        new iam.PolicyStatement({
          actions: [
            "secretsmanager:GetSecretValue",
            "secretsmanager:DescribeSecret",
          ],
          resources: [
            `arn:aws:secretsmanager:${this.region}:${this.account}:secret:bedrock-agentcore-identity*`,
          ],
        }),
      ],
    });
    gatewayInvokePolicy.attachToRole(this.gateway.role as iam.Role);

    new cdk.CfnOutput(this, "McpTargetName", {
      value: RESOURCE_NAMES.MCP_TOOLS(config.envName),
      exportName: `${id}-McpTargetName`,
    });

    // ============================================================================
    // STEP 5: Main Agent Runtime with IAM authentication
    // ============================================================================
    const agentEnvironmentVariables: { [key: string]: string } = {
      GATEWAY_ID: this.gateway.gatewayId,
      AWS_REGION: this.region,
      AWS_DEFAULT_REGION: this.region,
      COGNITO_USER_POOL_ID: cognito.userPool.userPoolId,
      COGNITO_CLIENT_ID: gatewayClientId,
      COGNITO_CLIENT_SECRET: gatewayClientSecret.unsafeUnwrap(),
      COGNITO_DOMAIN: cognito.domain.domainName,
      ENV_NAME: config.envName,
      LOG_LEVEL: config.envName === 'prod' ? 'INFO' : 'DEBUG',
    };

    this.agentRuntime = new agentcore.Runtime(this, 'AgentRuntime', {
      runtimeName: `acdemo_agent_runtime_${config.envName}`,
      agentRuntimeArtifact: agentcore.AgentRuntimeArtifact.fromAsset(
        path.join(__dirname, '..', '..', '..', 'agent')
      ),
      authorizerConfiguration: agentcore.RuntimeAuthorizerConfiguration.usingIAM(),
      networkConfiguration: agentcore.RuntimeNetworkConfiguration.usingPublicNetwork(),
      environmentVariables: agentEnvironmentVariables,
    });

    // Grant Agent Runtime permission to invoke Gateway
    const agentInvokeGatewayPolicy = new iam.Policy(this, 'AgentInvokeGatewayPolicy', {
      policyName: RESOURCE_NAMES.AGENT_INVOKE_GATEWAY_POLICY(config.envName),
      statements: [
        new iam.PolicyStatement({
          actions: ['bedrock-agentcore:InvokeGateway'],
          resources: [
            this.gateway.gatewayArn,
            `${this.gateway.gatewayArn}/*`,
          ],
        }),
      ],
    });
    agentInvokeGatewayPolicy.attachToRole(this.agentRuntime.role as iam.Role);

    // Grant Agent Runtime permission to invoke Bedrock models
    const agentInvokeBedrockPolicy = new iam.Policy(this, 'AgentInvokeBedrockPolicy', {
      policyName: RESOURCE_NAMES.AGENT_INVOKE_BEDROCK_POLICY(config.envName),
      statements: [
        new iam.PolicyStatement({
          actions: [
            'bedrock:InvokeModel',
            'bedrock:InvokeModelWithResponseStream',
          ],
          resources: [
            'arn:aws:bedrock:us-east-1::foundation-model/*',
            'arn:aws:bedrock:us-east-2::foundation-model/*',
            'arn:aws:bedrock:us-west-2::foundation-model/*',
            `arn:aws:bedrock:us-east-1:${this.account}:inference-profile/*`,
            `arn:aws:bedrock:us-east-2:${this.account}:inference-profile/*`,
            `arn:aws:bedrock:us-west-2:${this.account}:inference-profile/*`,
          ],
        }),
      ],
    });
    agentInvokeBedrockPolicy.attachToRole(this.agentRuntime.role as iam.Role);

    // Grant Agent Runtime CloudWatch Logs permissions
    const agentCloudWatchLogsPolicy = new iam.Policy(this, 'AgentCloudWatchLogsPolicy', {
      policyName: RESOURCE_NAMES.AGENT_CLOUDWATCH_LOGS_POLICY(config.envName),
      statements: [
        new iam.PolicyStatement({
          actions: [
            'logs:DescribeLogStreams',
            'logs:CreateLogGroup',
          ],
          resources: [
            `arn:aws:logs:${this.region}:${this.account}:log-group:/aws/bedrock-agentcore/runtimes/*`,
          ],
        }),
        new iam.PolicyStatement({
          actions: ['logs:DescribeLogGroups'],
          resources: [`arn:aws:logs:${this.region}:${this.account}:log-group:*`],
        }),
        new iam.PolicyStatement({
          actions: [
            'logs:CreateLogStream',
            'logs:PutLogEvents',
          ],
          resources: [
            `arn:aws:logs:${this.region}:${this.account}:log-group:/aws/bedrock-agentcore/runtimes/*:log-stream:*`,
          ],
        }),
      ],
    });
    agentCloudWatchLogsPolicy.attachToRole(this.agentRuntime.role as iam.Role);

    // Grant Agent Runtime X-Ray permissions
    const agentXRayPolicy = new iam.Policy(this, 'AgentXRayPolicy', {
      policyName: RESOURCE_NAMES.AGENT_XRAY_POLICY(config.envName),
      statements: [
        new iam.PolicyStatement({
          actions: [
            'xray:PutTraceSegments',
            'xray:PutTelemetryRecords',
            'xray:GetSamplingRules',
            'xray:GetSamplingTargets',
          ],
          resources: ['*'],
        }),
      ],
    });
    agentXRayPolicy.attachToRole(this.agentRuntime.role as iam.Role);

    // Grant Agent Runtime CloudWatch Metrics permissions
    const agentCloudWatchMetricsPolicy = new iam.Policy(this, 'AgentCloudWatchMetricsPolicy', {
      policyName: RESOURCE_NAMES.AGENT_CLOUDWATCH_METRICS_POLICY(config.envName),
      statements: [
        new iam.PolicyStatement({
          actions: ['cloudwatch:PutMetricData'],
          resources: ['*'],
          conditions: {
            StringEquals: {
              'cloudwatch:namespace': 'bedrock-agentcore',
            },
          },
        }),
      ],
    });
    agentCloudWatchMetricsPolicy.attachToRole(this.agentRuntime.role as iam.Role);

    new cdk.CfnOutput(this, 'AgentRuntimeArn', {
      value: this.agentRuntime.agentRuntimeArn,
      exportName: `${id}-AgentRuntimeArn`,
    });

    const urlEncodedAgentRuntimeArn = cfnUrlEncode(this.agentRuntime.agentRuntimeArn);
    this.agentRuntimeEndpoint = cdk.Fn.join('', [
      'https://bedrock-agentcore.',
      this.region,
      '.amazonaws.com/runtimes/',
      urlEncodedAgentRuntimeArn,
      '/invocations',
    ]);

    new cdk.CfnOutput(this, 'AgentRuntimeEndpoint', {
      value: this.agentRuntimeEndpoint,
      exportName: `${id}-AgentRuntimeEndpoint`,
    });

    new cdk.CfnOutput(this, "CognitoUserPoolId", {
      value: cognito.userPool.userPoolId,
      exportName: `${id}-CognitoUserPoolId`,
    });
    new cdk.CfnOutput(this, "CognitoDiscoveryUrl", {
      value: cognito.discoveryUrl,
      exportName: `${id}-CognitoDiscoveryUrl`,
    });
  }

}

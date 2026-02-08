import * as cdk from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';

import { EnvironmentConfig } from '../config/environments';
import { RESOURCE_NAMES } from '../config/constants';

export interface CognitoStackProps extends cdk.StackProps {
  config: EnvironmentConfig;
}

/**
 * AgentCore Demo Cognito Authentication Setup
 *
 * This stack implements the Cognito setup for Bedrock AgentCore authentication
 * based on: https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/identity-idp-cognito.html
 *
 * Two authentication patterns are supported:
 * 1. User-to-Machine (Runtime): User password authentication for human users
 * 2. Machine-to-Machine (Gateway): Client credentials flow for service authentication
 */
export class CognitoStack extends cdk.Stack {
  /**
   * The Cognito User Pool
   */
  public readonly userPool: cognito.UserPool;

  /**
   * App client for User-to-Machine authentication (Runtime)
   * No client secret, uses USER_PASSWORD_AUTH flow
   */
  public readonly runtimeClient: cognito.UserPoolClient;

  /**
   * App client for Machine-to-Machine authentication (Gateway)
   * Has client secret, uses client_credentials OAuth2 flow
   */
  public readonly gatewayClient: cognito.UserPoolClient;

  /**
   * Resource server for Gateway scopes
   */
  public readonly resourceServer: cognito.UserPoolResourceServer;

  /**
   * User pool domain
   */
  public readonly domain: cognito.UserPoolDomain;

  /**
   * Discovery URL for OIDC configuration
   */
  public readonly discoveryUrl: string;

  constructor(scope: Construct, id: string, props: CognitoStackProps) {
    super(scope, id, props);

    const { config } = props;
    const account = cdk.Stack.of(this).account;
    const envName = config.envName;
    const domainPrefix = RESOURCE_NAMES.COGNITO_DOMAIN(envName, account);
    const removalPolicy = cdk.RemovalPolicy.RETAIN;

    // STEP 1: Create User Pool
    this.userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: RESOURCE_NAMES.USER_POOL(envName),
      signInCaseSensitive: false,
      selfSignUpEnabled: false, // Only admins can create users
      signInAliases: {
        username: true,
        email: true,
      },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: false,
        tempPasswordValidity: cdk.Duration.days(7),
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: removalPolicy,
    });

    // STEP 2: Create App Client for Runtime (User-to-Machine)
    this.runtimeClient = this.userPool.addClient('RuntimeClient', {
      userPoolClientName: RESOURCE_NAMES.RUNTIME_CLIENT(envName),
      generateSecret: false, // No secret for user-facing clients
      authFlows: {
        userPassword: true, // ALLOW_USER_PASSWORD_AUTH
        userSrp: true, // ALLOW_USER_SRP_AUTH (recommended for security)
      },
      accessTokenValidity: cdk.Duration.minutes(60),
      idTokenValidity: cdk.Duration.minutes(60),
      refreshTokenValidity: cdk.Duration.days(30),
      preventUserExistenceErrors: true,
    });

    // STEP 3: Create Resource Server (for Gateway M2M scopes)
    const readScope = new cognito.ResourceServerScope({
      scopeName: 'read',
      scopeDescription: 'Read access to Gateway',
    });

    const writeScope = new cognito.ResourceServerScope({
      scopeName: 'write',
      scopeDescription: 'Write access to Gateway',
    });

    this.resourceServer = this.userPool.addResourceServer('GatewayResourceServer', {
      identifier: RESOURCE_NAMES.GATEWAY_RESOURCE_SERVER(envName),
      userPoolResourceServerName: `AgentCore Demo ${envName} Gateway Resource Server`,
      scopes: [readScope, writeScope],
    });

    // STEP 4: Create App Client for Gateway (Machine-to-Machine)
    this.gatewayClient = this.userPool.addClient('GatewayClient', {
      userPoolClientName: RESOURCE_NAMES.GATEWAY_CLIENT(envName),
      generateSecret: true, // Required for client_credentials flow
      accessTokenValidity: cdk.Duration.minutes(60),
      refreshTokenValidity: cdk.Duration.days(1),
      enableTokenRevocation: true,
      oAuth: {
        flows: {
          clientCredentials: true, // M2M OAuth2 flow
        },
        scopes: [
          cognito.OAuthScope.resourceServer(this.resourceServer, readScope),
          cognito.OAuthScope.resourceServer(this.resourceServer, writeScope),
        ],
      },
      supportedIdentityProviders: [
        cognito.UserPoolClientIdentityProvider.COGNITO,
      ],
    });

    // STEP 5: Create User Pool Domain
    this.domain = this.userPool.addDomain('Domain', {
      cognitoDomain: {
        domainPrefix: domainPrefix,
      },
    });

    // Computed Values
    const region = cdk.Stack.of(this).region;
    this.discoveryUrl = `https://cognito-idp.${region}.amazonaws.com/${this.userPool.userPoolId}/.well-known/openid-configuration`;

    this.createOutputs(id);
    cdk.Tags.of(this).add('Stack', 'Cognito');
  }

  /**
   * Get the token endpoint URL for M2M authentication
   */
  public getTokenEndpoint(): string {
    return this.domain.baseUrl() + '/oauth2/token';
  }

  /**
   * Get the scopes string for the Gateway client
   * Format: "resource-server-identifier/scope1 resource-server-identifier/scope2"
   */
  public getGatewayScopes(envName: string): string[] {
    const scopes = RESOURCE_NAMES.GATEWAY_SCOPES(envName);
    return [scopes.READ, scopes.WRITE];
  }

  private createOutputs(id: string): void {
    new cdk.CfnOutput(this, 'UserPoolId', {
      value: this.userPool.userPoolId,
      description: 'Cognito User Pool ID',
      exportName: `${id}-UserPoolId`,
    });

    new cdk.CfnOutput(this, 'UserPoolArn', {
      value: this.userPool.userPoolArn,
      description: 'Cognito User Pool ARN',
      exportName: `${id}-UserPoolArn`,
    });

    new cdk.CfnOutput(this, 'DiscoveryUrl', {
      value: this.discoveryUrl,
      description: 'OIDC Discovery URL for AgentCore Gateway/Runtime configuration',
      exportName: `${id}-DiscoveryUrl`,
    });

    new cdk.CfnOutput(this, 'RuntimeClientId', {
      value: this.runtimeClient.userPoolClientId,
      description: 'Client ID for Runtime (User-to-Machine) authentication',
      exportName: `${id}-RuntimeClientId`,
    });

    new cdk.CfnOutput(this, 'GatewayClientId', {
      value: this.gatewayClient.userPoolClientId,
      description: 'Client ID for Gateway (Machine-to-Machine) authentication',
      exportName: `${id}-GatewayClientId`,
    });

    new cdk.CfnOutput(this, 'TokenEndpoint', {
      value: this.getTokenEndpoint(),
      description: 'Token endpoint for client_credentials flow',
      exportName: `${id}-TokenEndpoint`,
    });

    new cdk.CfnOutput(this, 'DomainName', {
      value: this.domain.domainName,
      description: 'Cognito domain name',
      exportName: `${id}-DomainName`,
    });
  }
}

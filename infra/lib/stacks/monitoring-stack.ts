import * as cdk from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as snsactions from 'aws-cdk-lib/aws-cloudwatch-actions';
import { Construct } from 'constructs';

import { EnvironmentConfig } from '../config/environments';
import { RESOURCE_NAMES } from '../config/constants';

export interface MonitoringStackProps extends cdk.StackProps {
  env: { account: string; region: string };
  config: EnvironmentConfig;
  mcpRuntimeName: string;
  gatewayApiId: string;
}

export class MonitoringStack extends cdk.Stack {
  private alarmTopic: sns.Topic;
  private dashboard: cloudwatch.Dashboard;

  constructor(scope: Construct, id: string, props: MonitoringStackProps) {
    super(scope, id, props);

    const { config, mcpRuntimeName, gatewayApiId } = props;
    const { envName } = config;

    this.alarmTopic = new sns.Topic(this, 'AlarmTopic', {
      topicName: RESOURCE_NAMES.ALARM_TOPIC(envName),
      displayName: 'AgentCore Demo Monitoring Alarms',
    });

    cdk.Tags.of(this.alarmTopic).add('Stack', 'Monitoring');

    this.dashboard = new cloudwatch.Dashboard(this, 'Dashboard', {
      dashboardName: RESOURCE_NAMES.DASHBOARD(envName),
    });

    this.createErrorRateAlarm(envName, mcpRuntimeName);
    this.createLatencyAlarm(envName, mcpRuntimeName);
    this.createApiGateway5xxAlarm(envName, gatewayApiId);

    this.createOutputs();
    cdk.Tags.of(this).add('Stack', 'Monitoring');
  }

  private createErrorRateAlarm(envName: string, mcpRuntimeName: string): void {
    const alarm = new cloudwatch.Alarm(this, 'ErrorRateAlarm', {
      alarmName: RESOURCE_NAMES.ERROR_ALARM(envName),
      metric: new cloudwatch.Metric({
        namespace: 'AgentCoreDemo/Runtime',
        metricName: 'Errors',
        statistic: 'Sum',
        period: cdk.Duration.minutes(5),
        dimensionsMap: {
          RuntimeName: mcpRuntimeName,
        },
      }),
      threshold: 5,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
    alarm.addAlarmAction(new snsactions.SnsAction(this.alarmTopic));
  }

  private createLatencyAlarm(envName: string, mcpRuntimeName: string): void {
    const alarm = new cloudwatch.Alarm(this, 'LatencyAlarm', {
      alarmName: RESOURCE_NAMES.LATENCY_ALARM(envName),
      metric: new cloudwatch.Metric({
        namespace: 'AgentCoreDemo/Runtime',
        metricName: 'Duration',
        statistic: 'Average',
        period: cdk.Duration.minutes(5),
        dimensionsMap: {
          RuntimeName: mcpRuntimeName,
        },
      }),
      threshold: 30000,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
    alarm.addAlarmAction(new snsactions.SnsAction(this.alarmTopic));
  }

  private createApiGateway5xxAlarm(
    envName: string,
    gatewayApiId: string
  ): void {
    const alarm = new cloudwatch.Alarm(this, 'ApiGateway5xxAlarm', {
      alarmName: RESOURCE_NAMES.APIGW_ALARM(envName),
      metric: new cloudwatch.Metric({
        namespace: 'AWS/ApiGateway',
        metricName: '5XXError',
        statistic: 'Sum',
        period: cdk.Duration.minutes(5),
        dimensionsMap: {
          ApiId: gatewayApiId,
        },
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
    alarm.addAlarmAction(new snsactions.SnsAction(this.alarmTopic));
  }

  private createOutputs(): void {
    new cdk.CfnOutput(this, 'DashboardUrl', {
      value: `https://console.aws.amazon.com/cloudwatch/home?region=${this.region}#dashboards:name=${this.dashboard.dashboardName}`,
      exportName: `${this.stackName}-DashboardUrl`,
    });

    new cdk.CfnOutput(this, 'AlarmTopicArn', {
      value: this.alarmTopic.topicArn,
      exportName: `${this.stackName}-AlarmTopicArn`,
    });
  }
}

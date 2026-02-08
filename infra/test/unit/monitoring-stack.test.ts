import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';

import { RESOURCE_NAMES } from '../../lib/config/constants';
import { MonitoringStack } from '../../lib/stacks/monitoring-stack';

const TEST_CONFIG = {
  envName: 'test',
  account: '123456789012',
  region: 'us-east-1',
  logRetentionDays: 30,
};

describe('MonitoringStack', () => {
  let template: Template;

  beforeEach(() => {
    const app = new cdk.App();
    const stack = new MonitoringStack(app, 'TestMonitoringStack', {
      env: { account: TEST_CONFIG.account, region: TEST_CONFIG.region },
      config: TEST_CONFIG,
      mcpRuntimeName: 'acdemomcpruntimetest',
      gatewayApiId: 'acdemo-gateway-test',
    });
    template = Template.fromStack(stack);
  });

  describe('Dashboard', () => {
    test('creates CloudWatch dashboard', () => {
      template.resourceCountIs('AWS::CloudWatch::Dashboard', 1);
    });

    test('dashboard has correct name pattern', () => {
      template.hasResourceProperties('AWS::CloudWatch::Dashboard', {
        DashboardName: RESOURCE_NAMES.DASHBOARD('test'),
      });
    });
  });

  describe('SNS Topic', () => {
    test('creates SNS topic for alarms', () => {
      template.resourceCountIs('AWS::SNS::Topic', 1);
    });

    test('SNS topic has correct name pattern', () => {
      template.hasResourceProperties('AWS::SNS::Topic', {
        TopicName: RESOURCE_NAMES.ALARM_TOPIC('test'),
        DisplayName: 'AgentCore Demo Monitoring Alarms',
      });
    });
  });

  describe('Alarms', () => {
    test('creates 3 alarms', () => {
      template.resourceCountIs('AWS::CloudWatch::Alarm', 3);
    });

    test('creates error rate alarm', () => {
      template.hasResourceProperties('AWS::CloudWatch::Alarm', {
        AlarmName: RESOURCE_NAMES.ERROR_ALARM('test'),
        Threshold: 5,
        EvaluationPeriods: 2,
      });
    });

    test('creates latency alarm', () => {
      template.hasResourceProperties('AWS::CloudWatch::Alarm', {
        AlarmName: RESOURCE_NAMES.LATENCY_ALARM('test'),
        Threshold: 30000,
        EvaluationPeriods: 2,
      });
    });

    test('creates API Gateway 5xx alarm', () => {
      template.hasResourceProperties('AWS::CloudWatch::Alarm', {
        AlarmName: RESOURCE_NAMES.APIGW_ALARM('test'),
        Threshold: 1,
        EvaluationPeriods: 1,
      });
    });

    test('all alarms have alarm actions configured', () => {
      const alarms = template.findResources('AWS::CloudWatch::Alarm');
      expect(Object.keys(alarms).length).toBe(3);

      Object.values(alarms).forEach((alarm: any) => {
        expect(alarm.Properties.AlarmActions).toBeDefined();
        expect(Array.isArray(alarm.Properties.AlarmActions)).toBe(true);
        expect(alarm.Properties.AlarmActions.length).toBeGreaterThan(0);
      });
    });

    test('alarms have TreatMissingData set to notBreaching', () => {
      const alarms = template.findResources('AWS::CloudWatch::Alarm');
      Object.values(alarms).forEach((alarm: any) => {
        expect(alarm.Properties.TreatMissingData).toBe('notBreaching');
      });
    });
  });

  describe('Outputs', () => {
    test('exports Dashboard URL', () => {
      template.hasOutput('DashboardUrl', {});
    });

    test('exports SNS Topic ARN', () => {
      template.hasOutput('AlarmTopicArn', {});
    });
  });

  describe('Tags', () => {
    test('SNS topic has Monitoring tag', () => {
      template.hasResourceProperties('AWS::SNS::Topic', {
        Tags: [{ Key: 'Stack', Value: 'Monitoring' }],
      });
    });
  });
});

export interface EnvironmentConfig {
  envName: string;
  logRetentionDays: number;
  account: string;
  region: string;
}

const defaultAwsConfig = {
  account: process.env.CDK_DEFAULT_ACCOUNT || "",
  region: process.env.CDK_DEFAULT_REGION || "us-east-1",
};

export const environments: Record<string, EnvironmentConfig> = {
  dev: { envName: "dev", logRetentionDays: 30, ...defaultAwsConfig },
  prod: { envName: "prod", logRetentionDays: 90, ...defaultAwsConfig },
  demo: { envName: "demo", logRetentionDays: 14, ...defaultAwsConfig },
};

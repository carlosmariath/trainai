export const IPC = {
  // Conversations
  ConversationList:   'conversation:list',
  ConversationImport: 'conversation:import',
  ConversationDelete: 'conversation:delete',

  // TestCase
  TestCaseList:    'testCase:list',
  TestCaseCreate:  'testCase:create',
  TestCaseUpdate:  'testCase:update',
  TestCaseDelete:  'testCase:delete',
  TestCaseExtract: 'testCase:extract',

  // TargetAgent
  TargetAgentList:   'targetAgent:list',
  TargetAgentCreate: 'targetAgent:create',
  TargetAgentUpdate: 'targetAgent:update',
  TargetAgentDelete: 'targetAgent:delete',
  TargetAgentSmokeTest: 'targetAgent:smokeTest',
  TargetAgentTestToken: 'targetAgent:testToken',

  // Connectors
  ConnectorPluginList:  'connector:plugins',
  ConnectorConfigList:  'connectorConfig:list',
  ConnectorConfigCreate:'connectorConfig:create',
  ConnectorConfigDelete:'connectorConfig:delete',
  ConnectorConfigValidate: 'connectorConfig:validate',

  // Runs
  RunList:   'run:list',
  RunCreate: 'run:create',
  RunStart:  'run:start',
  RunCancel: 'run:cancel',
  RunGet:    'run:get',
  CaseRunListByRun: 'caseRun:listByRun',

  // Secrets
  SecretList:  'secret:list',
  SecretWrite: 'secret:write',
  SecretDelete:'secret:delete',

  // Settings
  SettingGet: 'setting:get',
  SettingSet: 'setting:set',
} as const;

export const EVT = {
  RunEvent: 'run:event',   // streaming
} as const;

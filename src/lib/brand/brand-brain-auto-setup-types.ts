export interface BrandBrainAutoSetupResult {
  profile: Record<string, unknown>;
  identity: Record<string, unknown>;
  knowledge: Array<{ title: string; knowledgeType: string; content: string }>;
}

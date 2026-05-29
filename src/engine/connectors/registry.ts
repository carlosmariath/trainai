import type { ConnectorPlugin, LLMConnector, SecretReader } from './types';
import anthropic from './anthropic';
import httpCustom from './http-custom';

export class ConnectorRegistry {
  private plugins = new Map<string, ConnectorPlugin>();

  register(plugin: ConnectorPlugin): void {
    if (this.plugins.has(plugin.manifest.id)) {
      throw new Error(`Connector already registered: ${plugin.manifest.id}`);
    }
    this.plugins.set(plugin.manifest.id, plugin);
  }

  get(id: string): ConnectorPlugin | undefined {
    return this.plugins.get(id);
  }

  list(): ConnectorPlugin[] {
    return [...this.plugins.values()];
  }

  instantiate(id: string, settings: unknown, secrets: SecretReader): LLMConnector {
    const plugin = this.get(id);
    if (!plugin) throw new Error(`Unknown connector: ${id}`);
    return plugin.create(settings, secrets);
  }
}

export function buildDefaultRegistry(): ConnectorRegistry {
  const r = new ConnectorRegistry();
  r.register(anthropic);
  r.register(httpCustom);
  return r;
}

"use client";

import { useState } from "react";

const MCP_ENDPOINT = "https://social-media-brandmind.vercel.app/api/mcp";
type ProviderId = "chatgpt" | "claude" | "gemini";
type Provider = {
  id: ProviderId;
  name: string;
  initial: string;
  label: string;
  availability: string;
  home: string;
  guide: string;
  steps: string[];
  caution: string;
};
const providers: Provider[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    initial: "✳",
    label: "Use with ChatGPT",
    availability: "Custom apps depend on your account or workspace permissions",
    home: "https://chatgpt.com/",
    guide: "https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt",
    steps: [
      "Open ChatGPT and find Plugins or Apps in your account or workspace settings.",
      "Choose BrandMind if it is already available. Otherwise, use the custom MCP setup if your plan and permissions allow it.",
      "Use the copied BrandMind MCP address where a remote server URL is requested.",
      "Sign in to your BrandMind account, review the permissions and test a read-only request first.",
    ],
    caution: "Custom MCP app creation and write actions may be restricted by plan, workspace role or approvals. BrandMind cannot bypass these limits.",
  },
  {
    id: "claude",
    name: "Claude",
    initial: "✦",
    label: "Connect through Claude",
    availability: "Remote MCP custom connector supported; authorization required",
    home: "https://claude.ai/",
    guide: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
    steps: [
      "Open Claude, then go to Customize → Connectors.",
      "Choose Add custom connector and name it BrandMind.",
      "Paste the BrandMind MCP address and follow Claude's authentication prompts.",
      "Allow only the permissions you need. Test by asking for your BrandMind brands or drafts.",
    ],
    caution: "The connector must be authorized in Claude. Some organizations restrict who may add custom connectors.",
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    initial: "✧",
    label: "Use through Gemini CLI",
    availability: "Advanced setup · not a one-click Gemini web connection",
    home: "https://geminicli.com/",
    guide: "https://geminicli.com/docs/reference/configuration/",
    steps: [
      "Open the official Gemini CLI setup guide and install Gemini CLI if needed.",
      "Open Gemini CLI's settings.json file and add an mcpServers entry for BrandMind.",
      "Set the BrandMind server's httpUrl to the copied MCP address.",
      "Complete any authentication supported by the client, then test a read-only tool.",
    ],
    caution: "This is a developer/CLI connection, not a direct connection to the Gemini browser chat. Compatibility and authentication must be tested.",
  },
];

export default function AgentSetupGuide() {
  const [selected, setSelected] = useState<ProviderId>("chatgpt");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const provider = providers.find((option) => option.id === selected) ?? providers[0];

  async function copyEndpoint() {
    try {
      await navigator.clipboard.writeText(MCP_ENDPOINT);
      setCopied(true);
      setError("");
    } catch {
      setCopied(false);
      setError("Select and copy the server address below.");
    }
  }

  return (
    <section className="bm-agent-setup" aria-label="Choose an AI assistant to configure">
      <div className="bm-agent-heading">
        <div><p className="bm-agent-kicker">GUIDED CONNECTION</p><h2>Choose your AI</h2>
          <p>Pick an assistant. Follow a few steps to connect it to your BrandMind workspace.</p></div>
        <span className="bm-agent-setup-note">Connection requires your approval</span>
      </div>
      <div className="bm-agent-provider-grid" role="group" aria-label="AI assistant">
        {providers.map((option) => (
          <button type="button" key={option.id} className="bm-agent-provider"
            data-provider={option.id} aria-pressed={selected === option.id}
            onClick={() => { setSelected(option.id); setCopied(false); setError(""); }}>
            <span className="bm-agent-provider-icon" aria-hidden="true">{option.initial}</span>
            <strong>{option.name}</strong><small>{option.availability}</small>
            <span className="bm-agent-select-action">{selected === option.id ? "Selected ✓" : "Choose →"}</span>
          </button>
        ))}
      </div>
      <div className="bm-agent-guide-layout">
        <div className="bm-agent-guide-main">
          <div className="bm-agent-guide-heading"><span className="bm-agent-guide-icon" aria-hidden="true">{provider.initial}</span>
            <div><p>SETUP GUIDE</p><h3>{provider.label}</h3></div></div>
          <ol className="bm-agent-steps">
            {provider.steps.map((step, index) => (
              <li key={step}><span className="bm-agent-step-number">{index + 1}</span><span>{step}</span></li>
            ))}
          </ol>
          <div className="bm-agent-guide-actions">
            <a href={provider.home} target="_blank" rel="noopener noreferrer" className="bm-agent-open-link">Open {provider.name} ↗</a>
            <a href={provider.guide} target="_blank" rel="noopener noreferrer" className="bm-agent-doc-link">Official setup guide ↗</a>
          </div>
          <p className="bm-agent-caution">{provider.caution}</p>
        </div>
        <aside className="bm-agent-endpoint-box">
          <p className="bm-agent-kicker">BRANDMIND MCP SERVER</p>
          <h3>Copy your connection address</h3>
          <p>Paste this into your AI client's remote MCP connector settings when prompted.</p>
          <div className="bm-agent-endpoint-row">
            <input aria-label="BrandMind remote MCP address" value={MCP_ENDPOINT} readOnly onFocus={(event) => event.currentTarget.select()}/>
            <button type="button" onClick={() => void copyEndpoint()}>{copied ? "Copied ✓" : "Copy"}</button>
          </div>
          {error && <p role="alert" className="bm-agent-copy-error">{error}</p>}
          <p className="bm-agent-safe-note">Never paste passwords, access tokens, or private API keys into this page.</p>
          <p className="bm-agent-safe-note">Opening an AI website does not automatically connect it. Complete the sign-in and authorization there.</p>
        </aside>
      </div>
    </section>
  );
}

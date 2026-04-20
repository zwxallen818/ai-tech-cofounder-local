const BUILT_IN_ROUTES = [
  { agent: "Verifier Verdent", patterns: [/测试|verify|lint|build|pytest|unit/i] },
  { agent: "Reviewer Verdent", patterns: [/评审|review|risk|漏洞|边界/i] },
  { agent: "Multi-Model Planner Verdent", patterns: [/规划|plan|roadmap|milestone/i] },
  { agent: "Verdent Helper Verdent", patterns: [/文档|help|使用|怎么/i] },
  { agent: "Fast Context Verdent", patterns: [/索引|index|定位|where|搜索/i] }
];

function routeMessage(message, customAgents) {
  for (const route of BUILT_IN_ROUTES) {
    if (route.patterns.some((pattern) => pattern.test(message))) {
      return {
        agent: route.agent,
        confidence: 0.82,
        reason: `Matched pattern for ${route.agent}`
      };
    }
  }

  const custom = (customAgents || []).find((item) => {
    const haystack = `${item.name} ${item.description} ${item.prompt}`.toLowerCase();
    return message
      .toLowerCase()
      .split(/\s+/)
      .some((token) => token && haystack.includes(token));
  });

  if (custom) {
    return {
      agent: custom.name,
      confidence: 0.75,
      reason: "Matched custom agent description"
    };
  }

  return {
    agent: "General Verdent",
    confidence: 0.6,
    reason: "Default fallback route"
  };
}

module.exports = {
  routeMessage
};

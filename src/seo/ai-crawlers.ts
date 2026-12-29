// AI crawler groups used by robots.ts, keyed by the use the site owner
// controls in seo.config.json `ai`:
// - training: collect content to train models (follows ai.ai_train)
// - search: index content for AI search answers (follows ai.search)
// - user: fetch a page on behalf of a user prompt (follows ai.ai_input)
//
// robots.ts emits one group per agent so every parser reads the permission
// the same way. Legacy agent names are kept so older scanners see the allow.

export const AI_CRAWLERS = {
  training: [
    "GPTBot",
    "ClaudeBot",
    "Google-Extended",
    "Applebot-Extended",
    "CCBot",
    "Bytespider",
    "meta-externalagent",
    "anthropic-ai",
    "Claude-Web",
    "Amazonbot",
    "cohere-ai",
    "Diffbot",
    "FacebookBot",
    "ImagesiftBot",
    "Omgilibot",
    "Timpibot",
    "YouBot",
  ],
  search: ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Applebot"],
  user: ["ChatGPT-User", "Claude-User", "Perplexity-User", "MistralAI-User"],
} as const;

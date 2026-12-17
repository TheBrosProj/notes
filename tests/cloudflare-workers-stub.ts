export const env: Record<string, any> = {
  HYPERDRIVE: { connectionString: "postgres://test" },
  OPENAI_API_KEY: "test-key",
  AI_RATE_LIMITER: {
    limit: async () => ({ success: true }),
  },
};

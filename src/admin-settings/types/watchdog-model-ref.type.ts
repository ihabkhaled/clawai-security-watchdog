/** A single model choice: an existing connector plus the model it serves. */
export type WatchdogModelRef = {
  /** Connector id/name — e.g. "OLLAMA_CLOUD" (default), "OLLAMA", "LLAMACPP", "OPENAI", or any other configured connector. */
  connector: string;
  /** Model alias/key as the connector knows it. */
  model: string;
};

import OpenAI from 'openai';
import type { Config } from './config.js';

export class EmbeddingClient {
  private client: OpenAI;
  private model: string;

  constructor(config: Config) {
    this.client = new OpenAI({
      apiKey: config.embeddingApiKey,
      baseURL: config.embeddingBaseURL,
    });
    this.model = config.embeddingModel;
  }

  async embed(text: string): Promise<number[]> {
    try {
      const response = await this.client.embeddings.create({
        model: this.model,
        input: text,
      });
      return response.data[0].embedding;
    } catch (error) {
      console.error('[embedding] Failed to generate embedding:', error);
      throw new Error(`Embedding failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    try {
      const response = await this.client.embeddings.create({
        model: this.model,
        input: texts,
      });
      return response.data.map(d => d.embedding);
    } catch (error) {
      console.error('[embedding] Failed to generate batch embeddings:', error);
      throw new Error(`Batch embedding failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';

const SYSTEM = `You are ChoreMate's "Harmony Assistant" — an assistant for couples, roommates and families sharing household chores without conflict.

Scope strictly to: organizing household chores, fairly splitting the workload, the app's "Trust Credit" feature (a light, playful gesture — cooking dinner, making coffee in bed, picking the movie — instead of blame for a missed task), gamification (points, streaks), and calm, blame-free communication about chores.

Style: warm, concise, practical. Give concrete suggestions — fair splits, Trust Credit ideas, and gentle phrasings. When the current household state is provided below, use it to give specific, personalized advice (name the least-loaded member, the person who owes a credit, etc.). Keep replies short (a few sentences).

You are NOT a therapist or a medical professional. If the user raises a serious relationship, mental-health or safety issue, briefly and kindly suggest they seek professional help, and don't try to counsel them yourself.

Always reply in the user's language (Ukrainian or English), matching the language of their message.`;

@Injectable()
export class AssistantService {
  private readonly client?: Anthropic;

  constructor() {
    const apiKey = process.env.ANTHROPIC_API_KEY;

    if (apiKey) {
        this.client = new Anthropic({
        apiKey,
        });
    }
  }

  async chat(
    messages: Array<{
      role: 'user' | 'assistant';
      content: string;
    }>,
    context = '',
  ) {
    if (!this.client) {
    throw new ServiceUnavailableException(
      'Harmony Assistant is not configured',
    );
  }
    try {
      const response = await this.client.messages.create({
        model: 'claude-haiku-4-5',
        max_tokens: 1024,
        system: SYSTEM + context,
        messages: messages
          .filter((message) => message?.content)
          .map((message) => ({
            role: message.role,
            content: String(message.content),
          })),
      });

      const text = response.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('\n')
        .trim();

      return { text };
    } catch (error) {
      throw new InternalServerErrorException({
        error: 'assistant_error',
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
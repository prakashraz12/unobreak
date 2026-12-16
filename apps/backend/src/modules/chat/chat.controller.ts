import {
  BadRequestException,
  Body,
  Controller,
  Header,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { JwtPayload } from '../auth/auth.types.js';

export const CHAT_BINDINGS = Symbol('CHAT_BINDINGS');
const MODEL = '@cf/google/gemma-4-26b-a4b-it';

const chatBody = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(1000),
      }),
    )
    .min(1)
    .max(7)
    .refine(
      (messages) =>
        messages.length % 2 === 1 &&
        messages.every(
          ({ role }, index) =>
            role === (index % 2 === 0 ? 'user' : 'assistant'),
        ),
      'Messages must alternate between user and assistant and end with a user message.',
    ),
});

type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export interface ChatBindings {
  ai: {
    run(
      model: string,
      input: {
        messages: ChatMessage[];
        max_completion_tokens: number;
      },
    ): Promise<{
      response?: string;
      choices?: Array<{ message: { content: string | null } }>;
    }>;
  };
  rateLimiter: {
    limit(input: { key: string }): Promise<{ success: boolean }>;
  };
}

@Controller('ai/chat')
export class ChatController {
  constructor(@Inject(CHAT_BINDINGS) private readonly bindings: ChatBindings) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async reply(@CurrentUser() { sub }: JwtPayload, @Body() body: unknown) {
    const parsed = chatBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map(({ message }) => message),
      );
    }

    const { success } = await this.bindings.rateLimiter.limit({
      key: String(sub),
    });
    if (!success) {
      throw new HttpException(
        'Chat rate limit reached. Try again in a minute.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    let completion;
    try {
      completion = await this.bindings.ai.run(MODEL, {
        messages: [
          {
            role: 'system',
            content:
              'You are a helpful chatbot. Give concise, clear answers in the user’s language.',
          },
          ...parsed.data.messages,
        ],
        max_completion_tokens: 256,
      });
    } catch {
      throw new ServiceUnavailableException(
        'The chat model is temporarily unavailable.',
      );
    }

    const reply = (
      completion.response ?? completion.choices?.[0]?.message.content
    )?.trim();
    if (!reply) {
      throw new ServiceUnavailableException(
        'The chat model returned an empty reply.',
      );
    }
    return { reply };
  }
}

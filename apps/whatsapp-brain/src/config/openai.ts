/**
 * OpenAI Client Configuration
 */

import OpenAI from 'openai';

if (!process.env.OPENAI_API_KEY) {
    console.error('[OpenAI] ERROR: OPENAI_API_KEY environment variable is required');
    process.exit(1);
}

export const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

export const MODEL = 'gpt-4o';

export const CHAT_OPTIONS = {
    temperature: 0.7,
    max_tokens: 1024,
    presence_penalty: 0.1,
    frequency_penalty: 0.1,
};

export default openai;

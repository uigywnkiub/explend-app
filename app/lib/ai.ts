import {
  GoogleGenerativeAI,
  HarmBlockThreshold,
  HarmCategory,
  SchemaType,
} from '@google/generative-ai'

import { TExpenseAdvice, TReceiptState } from './types'

const { GEMINI_API_KEY, GEMINI_MODEL, GEMINI_RICHER_MODEL } = process.env

if (!GEMINI_API_KEY) throw new Error('GEMINI_API_KEY not defined')
if (!GEMINI_MODEL) throw new Error('GEMINI_MODEL not defined')
if (!GEMINI_RICHER_MODEL) throw new Error('GEMINI_RICHER_MODEL not defined')

// Docs https://ai.google.dev/api/generate-content#safetysetting
// const safetySettings = Object.values(HarmCategory).map((category) => {
//   // Disable all possible categories blocking
//   return { category, threshold: HarmBlockThreshold.BLOCK_NONE }
// })

const safetySettings = [
  {
    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
    threshold: HarmBlockThreshold.BLOCK_NONE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
    threshold: HarmBlockThreshold.BLOCK_NONE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
    threshold: HarmBlockThreshold.BLOCK_NONE,
  },
  {
    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
    threshold: HarmBlockThreshold.BLOCK_NONE,
  },
  // {
  //   category: HarmCategory.HARM_CATEGORY_UNSPECIFIED,
  //   threshold: HarmBlockThreshold.BLOCK_NONE,
  // },
]

// Docs https://ai.google.dev/gemini-api/docs/models/gemini
// RPM: Requests per minute
// TPM: Tokens per minute
// RPD: Requests per day
// TPD: Tokens per day

const GenerativeAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)

export const CompletionAIModel = GenerativeAI.getGenerativeModel({
  model: process.env.GEMINI_MODEL,
  // Docs https://ai.google.dev/api/generate-content#v1beta.GenerationConfig
  generationConfig: {
    stopSequences: ['\n'],
    // A token is equivalent to about 4 characters for Gemini models. 100 tokens are about 60-80 English words.
    maxOutputTokens: 10,
    temperature: 0.5,
  },
  safetySettings,
})

export const TextAIModel = GenerativeAI.getGenerativeModel({
  model: process.env.GEMINI_MODEL,
  generationConfig: {
    maxOutputTokens: 60,
    temperature: 0.2,
  },
  safetySettings,
})

export const ExpenseTipsAIModel = GenerativeAI.getGenerativeModel({
  model: process.env.GEMINI_RICHER_MODEL,
  generationConfig: {
    temperature: 2,
    // Docs https://ai.google.dev/gemini-api/docs/json-mode?lang=node
    responseMimeType: 'application/json',
    responseSchema: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          category: {
            type: SchemaType.STRING,
          },
          tip: {
            type: SchemaType.STRING,
          },
          savings: {
            type: SchemaType.STRING,
          },
        },
        required: [
          'category',
          'tip',
          'savings',
        ] satisfies readonly (keyof TExpenseAdvice)[],
      },
    },
  },
  safetySettings,
})

export const UploadReceiptAIModel = GenerativeAI.getGenerativeModel({
  model: process.env.GEMINI_RICHER_MODEL,
  generationConfig: {
    // Docs https://ai.google.dev/gemini-api/docs/json-mode?lang=node
    responseMimeType: 'application/json',
    responseSchema: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          description: {
            type: SchemaType.STRING,
            description:
              'The concise printed product name, in its original language.',
          },
          amount: {
            type: SchemaType.NUMBER,
            description:
              'The positive final line total actually charged for the full quantity, with fractional units preserved.',
          },
          date: {
            type: SchemaType.STRING,
            description:
              'The receipt transaction date in YYYY-MM-DD format, or an empty string when uncertain.',
          },
        },
        required: [
          'description',
          'amount',
          'date',
        ] satisfies readonly (keyof TReceiptState)[],
      },
    },
  },
  safetySettings,
})

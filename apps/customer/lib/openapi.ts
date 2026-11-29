import { VOICE_SESSION_GREETING } from "./voice-greeting";
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_TYPES_BY_CATEGORY,
  PAYMENT_GATEWAYS,
  PAYMENT_METHODS,
} from "./complaint-form";

/** Prefilled body for Try it out. Issues a form-fill grant and does not call ElevenLabs. */
export const VOICE_SESSION_TEXT_SAMPLE = {
  mode: "text",
} as const;

/** Prefilled body that speaks the greeting and returns a microphone token. */
export const VOICE_SESSION_VOICE_SAMPLE = {
  mode: "voice",
} as const;

/**
 * Prefilled transcript for POST /api/form-fill.
 * Uses the allowed category, type, gateway, and method values.
 * Order ID and transaction ID are intentionally absent.
 */
export const FORM_FILL_SAMPLE = {
  transcript:
    "My name is Priya Sharma. My email is priya.sharma@example.com. My mobile number is 9876543210. " +
    "The complaint category is payment_failed and the complaint type is gateway_timeout. " +
    "The merchant is Swiggy. The payment gateway is phonepe and the payment method is upi. " +
    "The transaction amount is 499 rupees. The transaction date is 2026-11-20. " +
    "The payment stayed pending and the order did not confirm. I agree to data processing.",
  hints: {
    fullName: "Priya Sharma",
    email: "priya.sharma@example.com",
  },
} as const;

const categoryHelp = COMPLAINT_CATEGORIES.map(
  (category) =>
    `${category}: ${COMPLAINT_TYPES_BY_CATEGORY[category].join(", ")}`,
).join("\n");

export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "PAYMATE.AI customer voice APIs",
    version: "1.0.0",
    description: [
      "Test the voice session and form fill from this page.",
      "",
      "1. Click Authorize and paste VOICE_API_SECRET from .env.local. Do not type the word Bearer.",
      "2. POST /api/voice/session. The text example is selected. Send it.",
      "3. Copy formFillGrant from the response.",
      "4. POST /api/form-fill. Paste that grant into x-form-fill-grant and send the sample transcript.",
      "",
      "The voice example speaks the greeting and calls ElevenLabs. The text example only issues a grant.",
      "Order ID and transaction ID are not in the sample. The payment screenshot supplies them.",
      "",
      `Greeting: ${VOICE_SESSION_GREETING}`,
    ].join("\n"),
  },
  servers: [{ url: "/" }],
  security: [{ bearerAuth: [] }],
  tags: [
    {
      name: "Voice session",
      description:
        "Start a session. Text mode is the cheap test. Voice mode speaks, then returns a live transcription token.",
    },
    {
      name: "Form fill",
      description:
        "Turn a transcript into form JSON. Requires the grant from the voice session.",
    },
  ],
  paths: {
    "/api/agent/reviews": {
      get: {
        summary: "Operator review queue",
        security: [{ operatorToken: [] }],
        parameters: [
          {
            in: "query",
            name: "caseId",
            schema: { type: "string", format: "uuid" },
          },
          {
            in: "query",
            name: "limit",
            schema: { type: "integer", minimum: 1, maximum: 100 },
          },
        ],
        responses: {
          "200": { description: "Saved investigation records" },
          "401": { description: "Operator credentials required" },
        },
      },
    },
    "/api/agent/replay": {
      get: {
        security: [],
        summary: "Get simulation and tool JSON schemas",
        responses: {
          "200": { description: "Strict tool input and result contracts" },
        },
      },
      post: {
        security: [],
        summary: "Replay one isolated policy scenario",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["scenario"],
                properties: {
                  scenario: {
                    type: "string",
                    pattern: "^PM-(00[1-9]|01[0-9]|02[0-8])$",
                  },
                },
              },
              example: { scenario: "PM-001" },
            },
          },
        },
        responses: {
          "200": {
            description: "Policy decision and verified mock tool trace",
          },
          "400": { description: "Invalid scenario request" },
        },
      },
    },
    "/api/voice/session": {
      post: {
        tags: ["Voice session"],
        summary: "Start a voice or text session",
        operationId: "startVoiceSession",
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/VoiceSessionRequest" },
              examples: {
                text: {
                  summary: "Sample to send first (no ElevenLabs call)",
                  description:
                    "Returns greeting text and formFillGrant. Use this grant on POST /api/form-fill.",
                  value: VOICE_SESSION_TEXT_SAMPLE,
                },
                voice: {
                  summary: "Live voice (speaks the greeting)",
                  description:
                    "Also returns greetingAudioBase64, a single-use speech-to-text token, and formFillGrant.",
                  value: VOICE_SESSION_VOICE_SAMPLE,
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Session started",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/VoiceSessionResponse" },
                examples: {
                  text: {
                    summary: "Text session",
                    value: {
                      mode: "text",
                      greeting: VOICE_SESSION_GREETING,
                      formFillGrant: "paste-this-into-x-form-fill-grant",
                      formFillGrantExpiresInSeconds: 900,
                    },
                  },
                },
              },
            },
          },
          "400": { $ref: "#/components/responses/Error" },
          "401": { $ref: "#/components/responses/Error" },
          "429": { $ref: "#/components/responses/Error" },
          "502": { $ref: "#/components/responses/Error" },
          "503": { $ref: "#/components/responses/Error" },
        },
      },
    },
    "/api/form-fill": {
      get: {
        tags: ["Form fill"],
        summary: "List form fields and option values",
        operationId: "getFormFillMetadata",
        responses: {
          "200": {
            description:
              "Field metadata. The extraction schema stays on the server.",
          },
          "401": { $ref: "#/components/responses/Error" },
          "429": { $ref: "#/components/responses/Error" },
          "503": { $ref: "#/components/responses/Error" },
        },
      },
      post: {
        tags: ["Form fill"],
        summary: "Fill the form from a transcript",
        operationId: "fillForm",
        parameters: [
          {
            name: "x-form-fill-grant",
            in: "header",
            required: true,
            description:
              "formFillGrant from POST /api/voice/session. It lasts 15 minutes.",
            schema: { type: "string" },
            example: "paste-formFillGrant-from-voice-session",
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/FormFillRequest" },
              examples: {
                complaint: {
                  summary: "Sample transcript to send",
                  description:
                    "Says payment_failed / gateway_timeout, phonepe, and upi. Does not include an order ID or transaction ID.",
                  value: FORM_FILL_SAMPLE,
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description:
              "Extracted fields. Order ID and transaction ID are omitted.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/FormFillResponse" },
              },
            },
          },
          "400": { $ref: "#/components/responses/Error" },
          "401": { $ref: "#/components/responses/Error" },
          "403": {
            description: "Missing or expired form-fill grant",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
                example: { error: "Form fill grant required" },
              },
            },
          },
          "413": { $ref: "#/components/responses/Error" },
          "429": { $ref: "#/components/responses/Error" },
          "502": { $ref: "#/components/responses/Error" },
          "503": { $ref: "#/components/responses/Error" },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      operatorToken: {
        type: "http",
        scheme: "bearer",
        description: "Server operator credential (CRON_SECRET).",
      },
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "VOICE_API_SECRET",
        description:
          "Paste VOICE_API_SECRET from .env.local. Swagger adds the Bearer prefix.",
      },
    },
    responses: {
      Error: {
        description: "Request failed",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/Error" },
          },
        },
      },
    },
    schemas: {
      Error: {
        type: "object",
        properties: {
          error: { type: "string" },
        },
        required: ["error"],
      },
      VoiceSessionRequest: {
        type: "object",
        properties: {
          mode: {
            type: "string",
            enum: ["voice", "text"],
            description:
              "text skips ElevenLabs and only returns a grant. voice speaks the greeting and returns a microphone token.",
          },
        },
        example: VOICE_SESSION_TEXT_SAMPLE,
      },
      VoiceSessionResponse: {
        type: "object",
        properties: {
          mode: { type: "string", enum: ["voice", "text"] },
          greeting: { type: "string" },
          greetingAudioError: {
            type: "string",
            description:
              "Present when the greeting could not be spoken. The microphone token is still returned.",
          },
          greetingAudioBase64: {
            type: "string",
            description: "Present for mode voice. MP3 audio of the greeting.",
          },
          greetingAudioContentType: { type: "string", example: "audio/mpeg" },
          token: {
            type: "string",
            description:
              "Single-use ElevenLabs speech-to-text token. Present for mode voice.",
          },
          modelId: { type: "string", example: "scribe_v2_realtime" },
          websocketUrl: {
            type: "string",
            example: "wss://api.elevenlabs.io/v1/speech-to-text/realtime",
          },
          expiresInSeconds: { type: "integer", example: 900 },
          formFillGrant: { type: "string" },
          formFillGrantExpiresInSeconds: { type: "integer", example: 900 },
        },
        required: [
          "mode",
          "greeting",
          "formFillGrant",
          "formFillGrantExpiresInSeconds",
        ],
      },
      FormFillRequest: {
        type: "object",
        properties: {
          transcript: {
            type: "string",
            maxLength: 8000,
            description: [
              "What the customer said.",
              "complaintCategory and complaintType:",
              categoryHelp,
              `paymentGateway: ${PAYMENT_GATEWAYS.join(", ")}`,
              `paymentMethod: ${PAYMENT_METHODS.join(", ")}`,
            ].join("\n"),
          },
          hints: {
            type: "object",
            description:
              "Optional values already known. Unknown fields are rejected. complaintType must belong to complaintCategory.",
            additionalProperties: false,
            properties: {
              fullName: { type: "string" },
              email: { type: "string", format: "email" },
              mobileNumber: { type: "string" },
              complaintCategory: {
                type: "string",
                enum: [...COMPLAINT_CATEGORIES],
              },
              complaintType: { type: "string" },
              merchantOrPlatform: { type: "string" },
              paymentGateway: { type: "string", enum: [...PAYMENT_GATEWAYS] },
              paymentMethod: { type: "string", enum: [...PAYMENT_METHODS] },
              transactionAmount: { type: "number", minimum: 0.01 },
              transactionDate: { type: "string", format: "date" },
              complaintDescription: { type: "string" },
              dataProcessingConsent: { type: "boolean" },
            },
          },
        },
        required: ["transcript"],
        additionalProperties: false,
        example: FORM_FILL_SAMPLE,
      },
      FormFillResponse: {
        type: "object",
        properties: {
          fields: { type: "object", additionalProperties: true },
          model: { type: "string" },
        },
        required: ["fields"],
      },
    },
  },
};

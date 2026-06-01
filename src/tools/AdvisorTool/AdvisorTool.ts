import { z } from 'zod/v4'
import { buildTool, getEmptyToolPermissionContext } from '../../Tool.js'
import { queryModelWithoutStreaming } from '../../services/api/claude.js'
import { asSystemPrompt } from '../../utils/systemPromptType.js'
import {
  normalizeMessagesForAPI,
  extractTextContent,
  createUserMessage,
} from '../../utils/messages.js'
import { getInitialSettings } from '../../utils/settings/settings.js'
import {
  ASK_ADVISOR_TOOL_NAME,
  ASK_ADVISOR_DESCRIPTION,
  ADVISOR_SYSTEM_PROMPT,
  ADVISOR_TOOL_PROMPT,
} from './prompt.js'

/**
 * Number of recent messages to include in the advisor context (in addition to
 * the first message which carries the original task description).
 */
const ADVISOR_CONTEXT_WINDOW = 20

const inputSchema = z.object({
  reason: z.string().describe(
    'Why you need advisor guidance and what situation you are in right now',
  ),
})

export const AdvisorTool = buildTool({
  name: ASK_ADVISOR_TOOL_NAME,
  searchHint: 'consult a stronger model for guidance on approach or correctness',
  maxResultSizeChars: 100_000,
  description: async () => ASK_ADVISOR_DESCRIPTION,
  async prompt() {
    return ADVISOR_TOOL_PROMPT
  },
  userFacingName: () => 'AskAdvisor',
  get inputSchema() {
    return inputSchema
  },
  isConcurrencySafe: () => false,
  isReadOnly: () => true,
  isEnabled: () => true,
  renderToolUseMessage() {
    return null
  },
  renderToolResultMessage() {
    return null
  },
  mapToolResultToToolResultBlockParam(result, toolUseID) {
    const text = typeof result === 'string' ? result : (result as { data?: string }).data ?? ''
    return {
      type: 'tool_result',
      content: text,
      tool_use_id: toolUseID,
    }
  },

  async call({ reason }, context) {
    const advisorModel = context.getAppState().advisorModel
    if (!advisorModel) {
      return {
        data: 'Advisor not configured. Use /advisor <model> to set one (e.g. /advisor opus).',
      }
    }

    // If server-side advisor is active, don't duplicate via client path
    const { getAdvisorMode } = await import('../../utils/advisor.js')
    const mode = getAdvisorMode(context.options.mainLoopModel, advisorModel)
    if (mode.type === 'server') {
      return {
        data: 'Server-side advisor is active. The advisor tool will be called automatically.',
      }
    }

    // Enforce per-task call limit
    const maxUses = getInitialSettings().advisorMaxUses ?? 3
    const currentCount = context.advisorUseCount ?? 0
    if (maxUses > 0 && currentCount >= maxUses) {
      return {
        data: `Advisor call limit reached (${maxUses} per task). Proceed with your best judgment.`,
      }
    }

    // Compress context: first message (original task) + recent ADVISOR_CONTEXT_WINDOW messages
    const allMessages = context.messages
    const firstMessage = allMessages[0]
    const recentMessages = allMessages.slice(-ADVISOR_CONTEXT_WINDOW)

    // Deduplicate: if first message is already in recentMessages, don't add twice
    const messagesToSend =
      firstMessage && !recentMessages.includes(firstMessage)
        ? [firstMessage, ...recentMessages]
        : recentMessages

    const normalizedMessages = normalizeMessagesForAPI(
      messagesToSend,
      context.options.tools,
    )

    // Append the executor's specific question
    const questionMessage = createUserMessage({
      content: `The executor needs guidance on the following situation: ${reason}`,
    })

    const result = await queryModelWithoutStreaming({
      messages: [...normalizedMessages, questionMessage],
      systemPrompt: asSystemPrompt([ADVISOR_SYSTEM_PROMPT]),
      thinkingConfig: { type: 'disabled' },
      tools: [],
      signal: context.abortController.signal,
      options: {
        model: advisorModel,
        querySource: 'side_question',
        isNonInteractiveSession: context.options.isNonInteractiveSession,
        agents: [],
        hasAppendSystemPrompt: false,
        mcpTools: [],
        enablePromptCaching: false,
        async getToolPermissionContext() {
          return getEmptyToolPermissionContext()
        },
      },
    })

    // Increment use counter
    context.advisorUseCount = currentCount + 1

    const advice = extractTextContent(
      Array.isArray(result.message?.content) ? result.message.content : [],
    )
    return { data: advice || 'Advisor returned no guidance.' }
  },
})

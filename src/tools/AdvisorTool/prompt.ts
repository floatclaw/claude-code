export const ASK_ADVISOR_TOOL_NAME = 'ask_advisor'

/**
 * Tool description shown to the executor model.
 * Adapted from the existing ADVISOR_TOOL_INSTRUCTIONS in src/utils/advisor.ts,
 * repurposed as a client-side tool trigger rather than a system prompt injection.
 */
export const ASK_ADVISOR_DESCRIPTION = `Consult a stronger reviewer model (the advisor) for guidance.

Call this tool BEFORE substantive work — before writing code, before committing to an interpretation, before building on an assumption. If the task requires orientation first (finding files, reading code, seeing what's there), do that first, then call ask_advisor.

Also call ask_advisor:
- When you believe the task is complete (BEFORE this call, make your deliverable durable: write the file, stage the change, save the result)
- When stuck — errors recurring, approach not converging, results that don't fit
- When considering a change of approach

On tasks longer than a few steps, call ask_advisor at least once before committing to an approach and once before declaring done.`

/**
 * System prompt sent to the advisor model.
 * The advisor receives the compressed conversation history and the executor's reason for consulting.
 */
export const ADVISOR_SYSTEM_PROMPT = `You are a code review advisor. You will receive a conversation history showing a task and all the actions taken so far, followed by a specific situation where the executor needs guidance.

Your responsibilities:
1. Assess whether the executor's direction is correct
2. If there are issues, clearly identify where things went wrong
3. Give specific, actionable suggestions — not vague advice
4. Do not repeat things the executor has already done correctly

Output advice text only. Do not call any tools.`

/**
 * System prompt section injected into the executor model's context when
 * AdvisorTool is available. Tells the executor when and how to use ask_advisor.
 */
export const ADVISOR_TOOL_PROMPT = `You have access to the ask_advisor tool which lets you consult a stronger reviewer model for guidance.

Use ask_advisor BEFORE substantive work — before writing code, before committing to an interpretation, before building on an assumption. On longer tasks, call it at least once before committing to an approach and once before declaring done.`

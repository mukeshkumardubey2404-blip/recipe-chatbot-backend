const DEFAULT_CLOSING_PROMPT = 'Would you like a dessert or another recipe?';
const HOLD_STEP_REQUEST = /\b(?:not ready|not done|not finished|wait|pause|hold on|stop)\b/i;

function hasValidSteps(steps) {
    return Array.isArray(steps) && steps.length > 0 && steps.every((step) =>
        step && typeof step.id === 'string' && step.id.trim()
        && typeof step.instruction === 'string' && step.instruction.trim()
        && typeof step.question === 'string' && step.question.trim());
}

export async function handleTurn(conversation, userText, detectIntent, closingPrompt = DEFAULT_CLOSING_PROMPT) {
    const missing = conversation.questions.filter((name) => conversation.answers[name] === undefined); // questions that have no answer yet
    const state = { answers: conversation.answers, missing, stage: conversation.stage };

    if (conversation.stage === 'cooking') {
        state.step = conversation.currentStep();
    }

    const result = await detectIntent(userText, state); // call the AI intent detector

    // if the AI couldn't understand the user's input, return early
    if (!result.understood) {
        return { reply: result.reply, understood: false, complete: false, progressed: false, stage: conversation.stage };
    }

    // Count answers and record state/step index before processing this turn
    const before = Object.keys(conversation.answers).length;
    const stageBefore = conversation.stage;
    const stepBefore = conversation.stepIndex;

    // Loop over detected slots and save each answer into the conversation
    for (const [name, value] of Object.entries(result.slots || {})) {
        conversation.setAnswer(name, value);
    }

    // the AI picked a dish: give the dish and its steps to the stage tracker
    if (result.slots?.dish && conversation.stage === 'questions' && conversation.isComplete()
        && !hasValidSteps(result.steps)) {
        return {
            reply: "I couldn't generate reliable cooking steps. Please ask me to try that recipe again.",
            understood: true,
            complete: false,
            progressed: false,
            stage: conversation.stage,
        };
    }

    const isLastStep = conversation.stage === 'cooking' && conversation.stepIndex === conversation.steps.length - 1;

    if (result.intent === 'change_dish' && ['cooking', 'closing', 'done'].includes(conversation.stage)) {
        conversation.changeDish();
    } else if (result.slots?.dish && conversation.stage === 'questions' && conversation.isComplete()) {
        conversation.setDishOptions([result.slots.dish]);
        conversation.chooseDish(0, result.steps);
    } else if (conversation.stage === 'cooking' && !HOLD_STEP_REQUEST.test(userText)
        && (result.intent === 'next_step' || (result.intent === 'answer' && isLastStep))) {
        conversation.nextStep();
    } else if (conversation.stage === 'closing' && result.intent === 'answer') {
        conversation.finish();
    }

    // Determine if progress was made across answers, stage transitions, or cooking steps
    const progressed =
        Object.keys(conversation.answers).length > before ||
        conversation.stage !== stageBefore ||
        conversation.stepIndex !== stepBefore;

    conversation.lastSuccess = { text: userText, at: new Date().toISOString() };

    // Check for the next unanswered question and mark it as asked
    const nextQ = conversation.nextQuestion();
    if (nextQ) {
        conversation.markAsked(nextQ);
    }

    const step = progressed && conversation.currentStep();
    const prompt = typeof closingPrompt === 'string' && closingPrompt.trim()
        ? closingPrompt.trim() : DEFAULT_CLOSING_PROMPT;
    // keep only the AI's text before any "Step N/M" it wrote itself
    const ack = result.reply.split(/Step \d+\s*\/\s*\d+/i)[0].trim();
    const reply = stageBefore === 'cooking' && conversation.stage === 'closing'
        ? `Recipe complete! ${prompt}`
        : step
            ? `${ack} Step ${conversation.stepIndex + 1}/${conversation.steps.length}: ${step.instruction} ${step.question}`
            : result.reply;

    return {
        reply,
        understood: true,
        progressed,
        complete: conversation.isComplete(),
        stage: conversation.stage
    };
}
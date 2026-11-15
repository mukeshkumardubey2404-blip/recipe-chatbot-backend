const DEFAULT_CLOSING_PROMPT = 'Would you like a dessert or another recipe?';
const HOLD_STEP_REQUEST = /\b(?:not ready|not done|not finished|wait|pause|hold on|stop)\b/i;

function hasValidSteps(steps) {
    return Array.isArray(steps) && steps.length > 0 && steps.every((step) =>
        step && typeof step.id === 'string' && step.id.trim()
        && typeof step.instruction === 'string' && step.instruction.trim()
        && typeof step.question === 'string' && step.question.trim());
}

function hasValidIngredients(ingredients) {
    return Array.isArray(ingredients) && ingredients.length > 0
        && ingredients.every((item) => typeof item === 'string' && item.trim());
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
        return {
            reply: result.reply, understood: false, complete: false, progressed: false,
            stage: conversation.stage, ...(result.aiError ? { aiError: true } : {}),
        };
    }

    // Count answers and record state/step index before processing this turn
    const before = Object.keys(conversation.answers).length;
    const stageBefore = conversation.stage;
    const stepBefore = conversation.stepIndex;

    // Loop over detected slots and save each answer into the conversation
    for (const [name, value] of Object.entries(result.slots || {})) {
        conversation.setAnswer(name, value);
    }

    // Only select a dish when every part of its recipe is usable.
    const selectingDish = result.slots?.dish && conversation.stage === 'questions' && conversation.isComplete();
    if (selectingDish && (typeof result.slots.dish !== 'string' || !result.slots.dish.trim()
        || !hasValidSteps(result.steps) || !hasValidIngredients(result.ingredients))) {
        return {
            reply: "I couldn't generate reliable recipe details. Please ask me to try that recipe again.",
            understood: true,
            complete: false,
            progressed: false,
            stage: conversation.stage,
        };
    }

    let recipe;
    const isLastStep = conversation.stage === 'cooking' && conversation.stepIndex === conversation.steps.length - 1;

    if (result.intent === 'change_dish' && ['cooking', 'closing', 'done'].includes(conversation.stage)) {
        conversation.changeDish();
    } else if (selectingDish) {
        const title = result.slots.dish.trim();
        conversation.setDishOptions([title]);
        conversation.chooseDish(0, result.steps);
         recipe = {
            title,
            ingredients: result.ingredients.map((item) => item.trim()),
            steps: result.steps.map((step) => step.instruction.trim()),
        };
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
    // the AI may claim another step number while the app stays on the current one
    const fakeStep = !step && conversation.stage === 'cooking' && /Step \d+\s*\/\s*\d+/i.test(result.reply);
    const reply = stageBefore === 'cooking' && conversation.stage === 'closing'
        ? `Recipe complete! ${prompt}`
        : step
            ? `${ack} Step ${conversation.stepIndex + 1}/${conversation.steps.length}: ${step.instruction} ${step.question}`
            : fakeStep
                ? `${ack} Step ${conversation.stepIndex + 1}/${conversation.steps.length}: ${conversation.currentStep().instruction}`.trim()
                : result.reply;

    return {
        reply,
        understood: true,
        progressed,
        complete: conversation.isComplete(),
        stage: conversation.stage,
        ...(recipe ? { recipe } : {}),
    };
}